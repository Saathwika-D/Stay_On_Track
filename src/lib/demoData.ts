import { Firestore, doc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';

export const seedDemoAccount = async (uid: string, db: Firestore) => {
  const batch = writeBatch(db);

  // 1. Mark as Demo Session
  batch.set(doc(db, 'demoSessions', uid), {
    createdAt: serverTimestamp(),
    isDemo: true
  });

  // 2. Profile
  batch.set(doc(db, 'users', uid, 'profile', 'profile'), {
    nickname: "Alex Demo",
    profession: "Student",
    dailyHours: 8,
    fixedStartTime: "07:00",
    fixedEndTime: "23:00",
    hobbies: "Reading, Coding",
    isOnboarded: true,
    goals: ["Complete final year project", "Score 90% in exams", "Build productive daily habits"],
    rank: "Achiever",
    rankTheme: "Navy/Purple",
    rankUpdatedAt: new Date().toISOString()
  });

  // 3. Streak Data
  batch.set(doc(db, 'users', uid, 'streaks', 'current'), {
    currentStreak: 18,
    longestStreak: 24,
    shields: 2,
    totalDays: 42,
    lastCompletedDate: new Date().toISOString(),
    count: 18 // legacy
  });

  // 4. Productivity Score
  batch.set(doc(db, 'users', uid, 'score', 'current'), {
    current: 742,
    lastWeek: 695,
    allTimeHigh: 780,
    lastUpdated: new Date().toISOString()
  });

  // 5. Unlocked Features
  batch.set(doc(db, 'users', uid, 'unlockedFeatures', 'features'), {
    focusMode: true,
    advancedAnalytics: true,
    chronosPriorityMode: false,
    unlockedAt: {
      focusMode: new Date(Date.now() - 11 * 86400000).toISOString(),
      advancedAnalytics: new Date(Date.now() - 4 * 86400000).toISOString()
    }
  });

  // 6. Badges
  batch.set(doc(db, 'users', uid, 'badges', 'earned'), {
    badges: [
      "Early Bird", "Consistency King", "Perfect Week",
      "Shield Bearer", "Score Hunter", "Pattern Unlocked",
      "Deadline Crusher", "Iron Will"
    ]
  });

  // 7. Weekly Challenge
  const weekId = new Date().toISOString().split('T')[0];
  batch.set(doc(db, 'users', uid, 'challenges', weekId), {
    title: "Complete all High Priority tasks before 5 PM",
    description: "Focus your energy early in the day when it matters most.",
    goal: "5 days",
    progress: 3,
    xpReward: 125,
    completed: false,
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString()
  });

  // 8. Personalization Profile
  batch.set(doc(db, 'users', uid, 'personalization', 'profile'), {
    bestHours: "9 AM – 11 AM",
    worstHours: "3 PM – 4 PM",
    bestDay: "Tuesday",
    weakDay: "Thursday",
    recommendation: "Schedule all high-priority study tasks before noon for best results",
    daysAnalyzed: 42
  });

  // 9. Tasks (Relative to today)
  const todayStr = new Date().toISOString().split('T')[0];
  const t = (hour: number, min: number = 0) => {
    const d = new Date();
    d.setHours(hour, min, 0, 0);
    return d.toISOString();
  };

  const tasks = [
    { id: 't1', title: 'Mathematics Assignment', category: 'Study', priority: 'High', status: 'Completed', start: t(9), end: t(10, 30), dur: 90 },
    { id: 't2', title: 'Project Report Writing', category: 'Project', priority: 'High', status: 'In Progress', start: t(11), end: t(13), dur: 120 },
    { id: 't3', title: 'Lunch Break', category: 'Free Time', priority: 'Medium', status: 'Completed', start: t(13), end: t(14), dur: 60 },
    { id: 't4', title: 'Algorithm Study', category: 'Study', priority: 'Medium', status: 'Pending', start: t(14), end: t(16), dur: 120 },
    { id: 't5', title: 'Group Meeting', category: 'Project', priority: 'High', status: 'Pending', start: t(16), end: t(17), dur: 60 },
    { id: 't6', title: 'Evening Walk', category: 'Free Time', priority: 'Low', status: 'Pending', start: t(17), end: t(17, 30), dur: 30 },
    { id: 't7', title: 'Revision Session', category: 'Study', priority: 'Medium', status: 'Pending', start: t(19), end: t(21), dur: 120 },
    { id: 't8', title: 'Database Assignment', category: 'Assignment', priority: 'Low', status: 'Rescheduled', start: t(21), end: t(22), dur: 60 }
  ];

  tasks.forEach(task => {
    batch.set(doc(db, 'tasks', uid, 'items', task.id), {
      title: task.title,
      description: "Demo task",
      category: task.category,
      priority: task.priority,
      status: task.status,
      startTime: task.start,
      endTime: task.end,
      deadline: task.end,
      estimatedDuration: task.dur,
      repeat: 'none'
    });
  });

  // 10. Weekly Streak Log (for Analytics charts)
  const days = [
    { offset: 6, comp: 6, tot: 7 }, // Monday
    { offset: 5, comp: 7, tot: 7 }, // Tuesday
    { offset: 4, comp: 5, tot: 7 }, // Wednesday
    { offset: 3, comp: 4, tot: 6 }, // Thursday
    { offset: 2, comp: 7, tot: 8 }, // Friday
    { offset: 1, comp: 6, tot: 6 }, // Saturday
    { offset: 0, comp: 3, tot: 8 }  // Sunday
  ];

  days.forEach(d => {
    const dDate = new Date();
    dDate.setDate(dDate.getDate() - d.offset);
    const dStr = dDate.toISOString().split('T')[0];
    batch.set(doc(db, 'users', uid, 'streakLog', dStr), {
      completed: d.comp,
      total: d.tot,
      percent: d.comp / d.tot,
      streakKept: (d.comp / d.tot) >= 0.8
    });
  });

  // 11. Notifications
  const notifs = [
    { title: "Algorithm Study starts in 15 minutes", read: false },
    { title: "Database Assignment was missed — rescheduled to 9 PM", read: false },
    { title: "You are on an 18-day streak — amazing!", read: true },
    { title: "Weekly Challenge: 3/5 days done — keep going!", read: true },
    { title: "Shield Earned! You now have 2 shields", read: true }
  ];

  notifs.forEach((n, i) => {
    batch.set(doc(collection(db, 'notifications', uid, 'items')), {
      title: n.title,
      read: n.read,
      timestamp: new Date(Date.now() - i * 3600000).toISOString()
    });
  });

  await batch.commit();
};
