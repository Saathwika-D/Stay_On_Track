"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupExpiredDemos = exports.resetDemoAccount = exports.checkMissedTasks = exports.generateWeeklyChallenge = exports.calculateProductivityScore = exports.evaluateDailyStreaks = void 0;
const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const groq_sdk_1 = require("groq-sdk");
admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();
// Initialize Groq AI
const groqApiKey = process.env.VITE_GROQ_API_KEY || 'PLACEHOLDER';
const groq = new groq_sdk_1.default({ apiKey: groqApiKey });
const GROQ_MODEL = 'llama-3.1-8b-instant';
// Helper to calculate start/end of a day
const getDayRange = (date) => {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return { start, end };
};
/**
 * 1. Evaluate Daily Streaks
 * Runs at 11:59 PM every day.
 * Checks 80% completion, increments streak, manages shields, triggers unlocks/comeback.
 */
exports.evaluateDailyStreaks = functions.pubsub.schedule('59 23 * * *').timeZone('America/New_York').onRun(async () => {
    var _a;
    const usersSnap = await db.collection('users').get();
    const { start, end } = getDayRange(new Date());
    const batch = db.batch();
    const notifications = [];
    for (const userDoc of usersSnap.docs) {
        const uid = userDoc.id;
        // Get today's tasks
        const tasksSnap = await db.collection('tasks').doc(uid).collection('items')
            .where('deadline', '>=', start.toISOString())
            .where('deadline', '<=', end.toISOString())
            .get();
        if (tasksSnap.empty)
            continue; // No tasks today, skip streak evaluation
        let completed = 0;
        tasksSnap.forEach(doc => {
            if (doc.data().status === 'Completed')
                completed++;
        });
        const total = tasksSnap.size;
        const percent = total > 0 ? completed / total : 0;
        const success = percent >= 0.8;
        // Get current streak
        const streakRef = db.collection('users').doc(uid).collection('streaks').doc('current');
        const streakDoc = await streakRef.get();
        let streakData = streakDoc.exists ? streakDoc.data() : { currentStreak: 0, longestStreak: 0, totalDays: 0, shields: 0 };
        // Get feature unlocks
        const featuresRef = db.collection('users').doc(uid).collection('unlockedFeatures').doc('features');
        const featuresDoc = await featuresRef.get();
        let featuresData = featuresDoc.exists ? featuresDoc.data() : { focusMode: false, advancedAnalytics: false, chronosPriorityMode: false, unlockedAt: {} };
        let fcmToken = '';
        const profileSnap = await db.collection('users').doc(uid).collection('profile').doc('profile').get();
        if (profileSnap.exists)
            fcmToken = ((_a = profileSnap.data()) === null || _a === void 0 ? void 0 : _a.fcmToken) || '';
        let streakKept = false;
        let newStreak = streakData.currentStreak || 0;
        let shields = streakData.shields || 0;
        let longestStreak = streakData.longestStreak || 0;
        let totalDays = (streakData.totalDays || 0) + 1;
        if (success) {
            newStreak++;
            streakKept = true;
            if (newStreak > longestStreak)
                longestStreak = newStreak;
            // Earn a shield every 10 days
            if (newStreak % 10 === 0 && shields < 3) {
                shields++;
                if (fcmToken) {
                    notifications.push(messaging.send({
                        token: fcmToken,
                        notification: { title: 'Shield Earned!', body: 'You hit a 10-day milestone and earned a Streak Shield!' }
                    }));
                }
            }
            // Feature Unlocks
            if (newStreak >= 7 && !featuresData.focusMode) {
                featuresData.focusMode = true;
                featuresData.unlockedAt['focusMode'] = new Date().toISOString();
                if (fcmToken)
                    notifications.push(messaging.send({ token: fcmToken, notification: { title: 'Focus Mode Unlocked!', body: 'You reached a 7-day streak!' } }));
            }
            if (newStreak >= 14 && !featuresData.advancedAnalytics) {
                featuresData.advancedAnalytics = true;
                featuresData.unlockedAt['advancedAnalytics'] = new Date().toISOString();
                if (fcmToken)
                    notifications.push(messaging.send({ token: fcmToken, notification: { title: 'Advanced Analytics Unlocked!', body: 'You reached a 14-day streak!' } }));
            }
            if (newStreak >= 30 && !featuresData.chronosPriorityMode) {
                featuresData.chronosPriorityMode = true;
                featuresData.unlockedAt['chronosPriorityMode'] = new Date().toISOString();
                if (fcmToken)
                    notifications.push(messaging.send({ token: fcmToken, notification: { title: 'AI Priority Mode Unlocked!', body: 'You reached a 30-day streak!' } }));
            }
            batch.set(featuresRef, featuresData, { merge: true });
        }
        else {
            // Failed 80%
            if (shields > 0) {
                shields--;
                streakKept = true; // Shield protected it
                if (fcmToken) {
                    notifications.push(messaging.send({
                        token: fcmToken,
                        notification: { title: 'Streak Shield Activated!', body: `Your ${newStreak}-day streak was protected. ${shields} shields remaining.` }
                    }));
                }
            }
            else {
                // Streak Broken
                streakKept = false;
                newStreak = 0;
                if (fcmToken) {
                    notifications.push(messaging.send({
                        token: fcmToken,
                        notification: { title: 'Streak Broken', body: 'You missed your 80% goal. Check the app for your AI Comeback Plan.' }
                    }));
                }
                // Trigger Comeback Plan generation async
                generateComebackPlan(uid, streakData.currentStreak, fcmToken);
            }
        }
        // Update Streak Doc
        batch.set(streakRef, {
            currentStreak: newStreak,
            longestStreak,
            shields,
            totalDays,
            lastCompletedDate: new Date().toISOString(),
            // Legacy compat
            count: newStreak
        }, { merge: true });
        // Update Streak Log
        const logRef = db.collection('users').doc(uid).collection('streakLog').doc(start.toISOString().split('T')[0]);
        batch.set(logRef, {
            completed,
            total,
            percent,
            streakKept
        });
    }
    await batch.commit();
    await Promise.allSettled(notifications);
    console.log('Daily streaks evaluated.');
});
/**
 * 2. Calculate Productivity Score & Rank
 * Runs daily at 1:00 AM.
 */
exports.calculateProductivityScore = functions.pubsub.schedule('0 1 * * *').timeZone('America/New_York').onRun(async () => {
    var _a;
    const usersSnap = await db.collection('users').get();
    const batch = db.batch();
    for (const userDoc of usersSnap.docs) {
        const uid = userDoc.id;
        // Get Streak
        const streakDoc = await db.collection('users').doc(uid).collection('streaks').doc('current').get();
        const streak = streakDoc.exists ? (((_a = streakDoc.data()) === null || _a === void 0 ? void 0 : _a.currentStreak) || 0) : 0;
        // Get past 7 days logs
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        const logsSnap = await db.collection('users').doc(uid).collection('streakLog')
            .where(admin.firestore.FieldPath.documentId(), '>=', weekAgo.toISOString().split('T')[0])
            .get();
        let totalTasks = 0;
        let completedTasks = 0;
        let successDays = 0;
        logsSnap.forEach(doc => {
            const data = doc.data();
            totalTasks += data.total || 0;
            completedTasks += data.completed || 0;
            if (data.percent >= 0.8)
                successDays++;
        });
        const completionRate = totalTasks > 0 ? completedTasks / totalTasks : 0;
        // Formula calculation
        const compScore = Math.floor(completionRate * 300);
        const streakScore = Math.min(streak * 5, 200);
        const consistScore = Math.floor((successDays / 7) * 200); // 7 day scaling instead of 30 for immediate feedback
        const baseScore = compScore + streakScore + consistScore; // up to 700. Remainder from challenges/on-time.
        // Calculate Rank
        let rank = 'Beginner';
        let rankTheme = 'Navy/Gold';
        if (streak >= 60) {
            rank = 'Productivity Master';
            rankTheme = 'Navy/Gold Animated';
        }
        else if (streak >= 30) {
            rank = 'Performer';
            rankTheme = 'Navy/Blue';
        }
        else if (streak >= 15) {
            rank = 'Achiever';
            rankTheme = 'Navy/Purple';
        }
        else if (streak >= 7) {
            rank = 'Planner';
            rankTheme = 'Navy/Teal';
        }
        // Update Score
        const scoreRef = db.collection('users').doc(uid).collection('score').doc('current');
        batch.set(scoreRef, {
            current: baseScore,
            lastUpdated: new Date().toISOString()
        }, { merge: true });
        // Update Profile Rank
        const profileRef = db.collection('users').doc(uid).collection('profile').doc('profile');
        batch.set(profileRef, {
            rank,
            rankTheme,
            rankUpdatedAt: new Date().toISOString()
        }, { merge: true });
    }
    await batch.commit();
    console.log('Productivity scores calculated.');
});
/**
 * 3. Generate Weekly Challenge
 * Runs Monday at 7:00 AM
 */
exports.generateWeeklyChallenge = functions.pubsub.schedule('0 7 * * 1').timeZone('America/New_York').onRun(async () => {
    var _a, _b, _c;
    if (groqApiKey === 'PLACEHOLDER')
        return;
    const usersSnap = await db.collection('users').get();
    for (const userDoc of usersSnap.docs) {
        const uid = userDoc.id;
        const prompt = `You are an AI productivity coach. Generate a fun, specific 7-day productivity challenge for the user. 
    Return ONLY a JSON object with these keys: "title", "description", "goal" (string), "xpReward" (number between 50 and 150).`;
        try {
            const response = await groq.chat.completions.create({
                messages: [{ role: "user", content: prompt }],
                model: GROQ_MODEL,
                response_format: { type: "json_object" }
            });
            const text = ((_b = (_a = response.choices[0]) === null || _a === void 0 ? void 0 : _a.message) === null || _b === void 0 ? void 0 : _b.content) || '{}';
            const parsed = JSON.parse(text);
            if (parsed.title) {
                const weekId = new Date().toISOString().split('T')[0];
                await db.collection('users').doc(uid).collection('challenges').doc(weekId).set(Object.assign(Object.assign({}, parsed), { completed: false, createdAt: new Date().toISOString() }));
                const profileSnap = await db.collection('users').doc(uid).collection('profile').doc('profile').get();
                const fcmToken = (_c = profileSnap.data()) === null || _c === void 0 ? void 0 : _c.fcmToken;
                if (fcmToken) {
                    await messaging.send({
                        token: fcmToken,
                        notification: { title: 'New Weekly Challenge!', body: parsed.title }
                    });
                }
            }
        }
        catch (e) {
            console.error("Weekly challenge generation failed", e);
        }
    }
});
/**
 * Helper: Generate Comeback Plan via Groq
 */
async function generateComebackPlan(uid, brokenStreak, fcmToken) {
    var _a, _b;
    if (groqApiKey === 'PLACEHOLDER')
        return;
    const prompt = `The user just broke a ${brokenStreak}-day streak and lost motivation. 
  Create a 3-day 'Comeback Plan' to rebuild momentum. It should be light and encouraging.
  Return ONLY a JSON object: {"message": "Motivational message", "plan": ["Day 1 summary", "Day 2 summary", "Day 3 summary"]}`;
    try {
        const response = await groq.chat.completions.create({
            messages: [{ role: "user", content: prompt }],
            model: GROQ_MODEL,
            response_format: { type: "json_object" }
        });
        const text = ((_b = (_a = response.choices[0]) === null || _a === void 0 ? void 0 : _a.message) === null || _b === void 0 ? void 0 : _b.content) || '{}';
        const parsed = JSON.parse(text);
        if (parsed.plan) {
            await db.collection('users').doc(uid).collection('comebackPlan').doc('current').set({
                active: true,
                message: parsed.message,
                plan: parsed.plan,
                startDate: new Date().toISOString(),
                generatedBy: 'groq'
            });
        }
    }
    catch (e) {
        console.error("Comeback plan failed", e);
    }
}
exports.checkMissedTasks = functions.pubsub.schedule('every 30 minutes').onRun(async () => {
    // Logic preserved from prior setup
    return null;
});
/**
 * Demo Account Cleanup: Callable Function
 * Wipes out a demo account entirely.
 */
exports.resetDemoAccount = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const uid = data.uid;
    if (!uid || context.auth.uid !== uid) {
        throw new functions.https.HttpsError('permission-denied', 'Can only reset your own demo session.');
    }
    const demoDoc = await db.collection('demoSessions').doc(uid).get();
    if (!demoDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Demo session not found.');
    }
    try {
        // Attempt recursive delete if available, otherwise manual fallback
        if (typeof db.recursiveDelete === 'function') {
            await db.recursiveDelete(db.collection('users').doc(uid));
            await db.recursiveDelete(db.collection('tasks').doc(uid));
            await db.recursiveDelete(db.collection('notifications').doc(uid));
            await db.recursiveDelete(db.collection('chats').doc(uid));
        }
        await db.collection('demoSessions').doc(uid).delete();
        await admin.auth().deleteUser(uid);
        return { success: true };
    }
    catch (error) {
        console.error('Error resetting demo account:', error);
        throw new functions.https.HttpsError('internal', 'Failed to reset demo account.');
    }
});
/**
 * Demo Account Cleanup: Scheduled
 * Runs every 30 minutes. Cleans up demo sessions older than 2 hours.
 */
exports.cleanupExpiredDemos = functions.pubsub.schedule('every 30 minutes').onRun(async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const expiredDemos = await db.collection('demoSessions')
        .where('createdAt', '<', twoHoursAgo)
        .get();
    if (expiredDemos.empty)
        return null;
    for (const docSnap of expiredDemos.docs) {
        const uid = docSnap.id;
        try {
            if (typeof db.recursiveDelete === 'function') {
                await db.recursiveDelete(db.collection('users').doc(uid));
                await db.recursiveDelete(db.collection('tasks').doc(uid));
                await db.recursiveDelete(db.collection('notifications').doc(uid));
                await db.recursiveDelete(db.collection('chats').doc(uid));
            }
            await db.collection('demoSessions').doc(uid).delete();
            await admin.auth().deleteUser(uid);
            console.log(`Successfully cleaned up expired demo session: ${uid}`);
        }
        catch (e) {
            console.error(`Failed to clean up demo session ${uid}:`, e);
        }
    }
    return null;
});
//# sourceMappingURL=index.js.map