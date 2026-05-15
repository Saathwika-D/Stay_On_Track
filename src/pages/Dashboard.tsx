import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTasks } from '../contexts/TaskContext';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, limit, doc, getDoc, updateDoc } from 'firebase/firestore';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Plus, CheckCircle2, XCircle, Flame, Target, Sparkles, Clock, CalendarDays, Shield, Trophy, Lock, Star, Award, ChevronRight } from 'lucide-react';
import { isToday, isBefore, addDays, parseISO, format } from 'date-fns';
import { getGroqClient, DEFAULT_GROQ_MODEL } from '../lib/groq';
import { AddTaskModal } from '../components/AddTaskModal';

export const Dashboard: React.FC = () => {
  const { userProfile, streakData, score, features, currentUser } = useAuth();
  const { tasks, addTask } = useTasks();
  
  const [activeChallenge, setActiveChallenge] = useState<any>(null);
  const [comebackPlan, setComebackPlan] = useState<any>(null);
  
  const [aiQuote, setAiQuote] = useState("Loading your daily motivation...");
  const [aiInsight, setAiInsight] = useState("Analyzing your schedule...");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Metrics calculation
  const todayTasks = tasks.filter(t => t.deadline && isToday(new Date(t.deadline)));
  const completedToday = todayTasks.filter(t => t.status === 'Completed').length;
  const missedToday = todayTasks.filter(t => t.status === 'Missed').length;
  const totalToday = todayTasks.length;
  const completionPercentage = totalToday === 0 ? 0 : Math.round((completedToday / totalToday) * 100);
  
  const currentStreak = streakData?.currentStreak || userProfile?.streak || 0;
  const shields = streakData?.shields || 0;
  const rank = userProfile?.rank || 'Beginner';
  const prodScore = score?.current || 0;
  
  // Next feature unlock calculation
  let nextUnlockGoal = 7;
  let nextUnlockName = "Focus Mode";
  
  if (currentStreak >= 30) {
    nextUnlockGoal = 60;
    nextUnlockName = "Productivity Master Rank";
  } else if (currentStreak >= 14) {
    nextUnlockGoal = 30;
    nextUnlockName = "Chronos AI Priority Mode";
  } else if (currentStreak >= 7) {
    nextUnlockGoal = 14;
    nextUnlockName = "Advanced Analytics";
  }

  const unlockProgress = Math.min((currentStreak / nextUnlockGoal) * 100, 100);

  // Calculate remaining flexible hours
  const totalMinutesScheduled = todayTasks.reduce((acc, task) => {
    if (task.startTime && task.endTime) {
      const s = new Date(task.startTime).getTime();
      const e = new Date(task.endTime).getTime();
      return acc + Math.max(0, (e - s) / 60000);
    }
    return acc + (task.estimatedDuration || 0);
  }, 0);
  
  const flexibleHoursScheduled = totalMinutesScheduled / 60;
  const remainingFlexibleHours = Math.max(0, (userProfile?.dailyHours || 8) - flexibleHoursScheduled);

  // Upcoming deadlines (next 72 hours)
  const upcomingDeadlineTasks = tasks
    .filter(t => t.status !== 'Completed' && t.deadline && isBefore(new Date(t.deadline), addDays(new Date(), 3)) && !isBefore(new Date(t.deadline), new Date()))
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 3);

  useEffect(() => {
    const generateAiContent = async () => {
      const groq = getGroqClient();
      if (!groq || !userProfile) {
        setAiQuote("Your time is limited, don't waste it living someone else's life.");
        setAiInsight("Unable to connect to Chronos AI. Please check your API key.");
        return;
      }
      
      const todayString = new Date().toDateString();
      const cachedQuoteObj = localStorage.getItem('dailyAiQuote');
      
      try {
        if (cachedQuoteObj) {
          const { date, quote } = JSON.parse(cachedQuoteObj);
          if (date === todayString) {
            setAiQuote(quote);
          } else {
            // Fetch new quote
            const quotePrompt = `Generate a short, powerful, original motivational quote (max 15 words) tailored for a ${userProfile.profession} whose top goal is: "${userProfile.goals?.[0] || 'success'}". Don't use quotes marks in the response.`;
            const quoteResult = await groq.chat.completions.create({
              messages: [{ role: "user", content: quotePrompt }],
              model: DEFAULT_GROQ_MODEL,
            });
            const newQuote = quoteResult.choices[0]?.message?.content?.trim() || "";
            setAiQuote(newQuote);
            localStorage.setItem('dailyAiQuote', JSON.stringify({ date: todayString, quote: newQuote }));
          }
        } else {
          // Fetch initial quote
          const quotePrompt = `Generate a short, powerful, original motivational quote (max 15 words) tailored for a ${userProfile.profession} whose top goal is: "${userProfile.goals?.[0] || 'success'}". Don't use quotes marks in the response.`;
          const quoteResult = await groq.chat.completions.create({
            messages: [{ role: "user", content: quotePrompt }],
            model: DEFAULT_GROQ_MODEL,
          });
          const newQuote = quoteResult.choices[0]?.message?.content?.trim() || "";
          setAiQuote(newQuote);
          localStorage.setItem('dailyAiQuote', JSON.stringify({ date: todayString, quote: newQuote }));
        }

        const insightPrompt = `I have ${totalToday} tasks today, ${completedToday} completed. My profession is ${userProfile.profession}. Give me one highly specific, actionable, one-sentence productivity tip (max 20 words) based on this.`;
        const insightResult = await groq.chat.completions.create({
          messages: [{ role: "user", content: insightPrompt }],
          model: DEFAULT_GROQ_MODEL,
        });
        setAiInsight(insightResult.choices[0]?.message?.content?.trim() || "");
      } catch (error) {
        console.error("AI Generation failed:", error);
      }
    };
    generateAiContent();

    // Fetch active challenge & comeback plan
    const fetchGamificationData = async () => {
      if (!currentUser || !db) return;
      
      const challengesRef = collection(db, 'users', currentUser.uid, 'challenges');
      const q = query(challengesRef, limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        setActiveChallenge(snap.docs[0].data());
      }

      const planDoc = await getDoc(doc(db, 'users', currentUser.uid, 'comebackPlan', 'current'));
      if (planDoc.exists() && planDoc.data()?.active) {
        setComebackPlan({ id: planDoc.id, ...planDoc.data() });
      }
    };
    fetchGamificationData();
  }, [userProfile, totalToday, completedToday, currentUser]);

  const handleAcceptComebackPlan = async () => {
    if (!currentUser || !comebackPlan || !db) return;
    
    // Create the tasks
    const today = new Date();
    for (let i = 0; i < comebackPlan.plan.length; i++) {
      const taskDate = addDays(today, i);
      taskDate.setHours(10, 0, 0, 0); // 10 AM
      const end = new Date(taskDate);
      end.setHours(11, 0, 0, 0);

      await addTask({
        title: `Comeback Day ${i+1}: ${comebackPlan.plan[i]}`,
        description: 'Auto-scheduled by Chronos AI to rebuild your momentum.',
        category: 'Personal',
        priority: 'High',
        deadline: end.toISOString(),
        startTime: taskDate.toISOString(),
        endTime: end.toISOString(),
        estimatedDuration: 60,
        status: 'Pending',
        repeat: 'none'
      });
    }

    // Mark plan as inactive
    await updateDoc(doc(db, 'users', currentUser.uid, 'comebackPlan', 'current'), { active: false });
    setComebackPlan(null);
  };

  return (
    <DashboardLayout>
      {/* Comeback Plan Intercept Modal */}
      {comebackPlan && (
        <div className="fixed inset-0 bg-navy/90 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <Card className="max-w-md w-full bg-navy-light border-gold shadow-[0_0_50px_rgba(245,200,66,0.15)] text-center">
            <CardContent className="pt-8 pb-8 flex flex-col items-center">
              <div className="w-20 h-20 bg-gold/10 rounded-full flex items-center justify-center mb-6">
                <Flame size={40} className="text-gold" />
              </div>
              <h2 className="text-3xl font-bold text-white mb-2">Streak Broken.</h2>
              <p className="text-gray-400 mb-8 px-4 text-sm leading-relaxed">
                "{comebackPlan.message}"
              </p>
              
              <div className="bg-navy rounded-xl p-4 w-full mb-8 text-left space-y-3">
                <h4 className="text-gold font-semibold uppercase text-xs tracking-wider mb-2">Chronos 3-Day Comeback Plan</h4>
                {comebackPlan.plan.map((item: string, i: number) => (
                  <div key={i} className="flex gap-3 text-sm text-gray-300">
                    <span className="text-gray-500 font-bold">D{i+1}</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <Button 
                onClick={handleAcceptComebackPlan}
                className="w-full bg-gold text-navy hover:bg-gold/90 font-bold py-6 text-lg rounded-xl shadow-[0_0_20px_rgba(245,200,66,0.3)]"
              >
                Accept Plan & Restart
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="space-y-6">
        
        {/* Date Header */}
        <div className="flex items-center text-gray-500 dark:text-gray-400 font-medium">
          <CalendarDays size={18} className="mr-2 text-navy dark:text-gold" />
          {format(new Date(), 'EEEE, MMMM do, yyyy')}
        </div>
        
        {/* Top Section: Banner & Quote */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-gradient-to-r from-navy to-navy-light dark:from-navy-dark dark:to-navy text-white rounded-xl p-6 shadow-lg relative overflow-hidden flex flex-col justify-center">
            <Sparkles className="absolute top-4 right-4 text-gold opacity-50" size={32} />
            <h2 className="text-sm font-medium text-gold mb-2 uppercase tracking-wider">Chronos AI Insight</h2>
            <p className="text-lg md:text-xl font-medium">"{aiInsight}"</p>
          </div>
          
          <Card className="bg-gold/10 border-gold/20 dark:bg-gold/5 dark:border-gold/10 flex flex-col justify-center text-center">
            <CardContent className="pt-6">
              <p className="text-navy dark:text-gold font-serif italic text-lg leading-snug">"{aiQuote}"</p>
            </CardContent>
          </Card>
        </div>

        {/* Metrics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 rounded-lg">
                <Target size={24} />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Tasks Today</p>
                <h3 className="text-2xl font-bold text-navy dark:text-white">{totalToday}</h3>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400 rounded-lg">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Completed</p>
                <h3 className="text-2xl font-bold text-navy dark:text-white">{completedToday}</h3>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 rounded-lg">
                <XCircle size={24} />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Missed</p>
                <h3 className="text-2xl font-bold text-navy dark:text-white">{missedToday}</h3>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400 rounded-lg">
                <Flame size={24} />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Current Streak</p>
                <h3 className="text-2xl font-bold text-navy dark:text-white">{currentStreak} days</h3>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Gamification Hub */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-navy dark:text-gold flex items-center gap-2">
            <Trophy size={20} /> My Motivation Hub
          </h3>
          
          {/* Row 1: Streak, Shields, Rank */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950/30 dark:to-orange-900/10 border-orange-200 dark:border-orange-800/50">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-orange-600 dark:text-orange-400">Current Streak</p>
                  <p className="text-3xl font-bold text-navy dark:text-white mt-1">{currentStreak} <span className="text-lg font-medium text-orange-500">Days</span></p>
                </div>
                <Flame size={40} className="text-orange-500" />
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950/30 dark:to-blue-900/10 border-blue-200 dark:border-blue-800/50">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Streak Shields</p>
                  <div className="flex items-center gap-1 mt-2">
                    {[1, 2, 3].map(i => (
                      <Shield key={i} size={24} className={i <= shields ? "text-blue-500 fill-blue-500" : "text-gray-300 dark:text-gray-700"} />
                    ))}
                  </div>
                </div>
                <div className="text-center">
                  <p className="text-sm text-blue-600 dark:text-blue-400 font-medium">Max: 3</p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950/30 dark:to-purple-900/10 border-purple-200 dark:border-purple-800/50">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-purple-600 dark:text-purple-400">My Rank</p>
                  <p className="text-2xl font-bold text-navy dark:text-white mt-1 font-serif">{rank}</p>
                </div>
                <Award size={40} className="text-purple-500" />
              </CardContent>
            </Card>
          </div>

          {/* Row 2: Score & Challenge */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-1">Productivity Score</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-navy dark:text-white">{prodScore}</span>
                    <span className="text-gray-400 text-sm">/ 1000</span>
                  </div>
                  <Button variant="link" className="p-0 h-auto text-gold mt-2 flex items-center gap-1" onClick={() => window.location.href = '/analytics'}>
                    View Analytics <ChevronRight size={14} />
                  </Button>
                </div>
                <div className="w-20 h-20 rounded-full border-4 border-gold flex items-center justify-center bg-gold/10">
                  <Star size={32} className="text-gold fill-gold" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-gold/30 bg-navy/5 dark:bg-gold/5">
              <CardContent className="p-6 relative overflow-hidden">
                <Sparkles className="absolute -top-4 -right-4 text-gold opacity-20 w-32 h-32" />
                <p className="text-sm font-semibold text-gold mb-2 uppercase tracking-wider">Weekly Challenge</p>
                {activeChallenge ? (
                  <>
                    <h4 className="font-bold text-lg text-navy dark:text-white mb-1">{activeChallenge.title}</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-3 line-clamp-2">{activeChallenge.description}</p>
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold bg-gold/20 text-gold px-2 py-1 rounded">+{activeChallenge.xpReward} XP</span>
                      <Button size="sm" variant="outline" className="border-gold text-gold hover:bg-gold hover:text-navy">
                        View Challenge
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="py-4">
                    <h4 className="font-medium text-gray-500">Your AI coach is preparing your next challenge...</h4>
                    <p className="text-xs text-gray-400 mt-2">Check back on Monday morning.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 3: Next Feature Unlock */}
          <Card>
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-full">
                <Lock size={20} className="text-gray-500" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-end mb-2">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase">Next Milestone</p>
                    <p className="text-sm font-bold text-navy dark:text-white">Unlock {nextUnlockName}</p>
                  </div>
                  <span className="text-sm font-bold text-gold">{currentStreak} / {nextUnlockGoal} Days</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-800 rounded-full h-2.5">
                  <div className="bg-gold h-2.5 rounded-full transition-all duration-1000" style={{ width: `${unlockProgress}%` }}></div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Split Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Vertical Timeline (Takes up 2 cols) */}
          <Card className="col-span-1 lg:col-span-2 flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between border-b dark:border-gray-800 pb-4">
              <div>
                <CardTitle>Today's Schedule</CardTitle>
                <p className="text-sm text-gray-500 mt-1 font-medium">
                  {remainingFlexibleHours > 0 
                    ? `${remainingFlexibleHours.toFixed(1)} flexible hours remaining to schedule`
                    : "Flexible hours fully scheduled!"}
                </p>
              </div>
              <Button size="sm" className="gap-1" onClick={() => setIsModalOpen(true)}>
                <Plus size={16} /> Add Task
              </Button>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto p-0 min-h-[400px]">
              {todayTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-500 py-12">
                  <div className="w-16 h-16 mb-4 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                    <Clock size={32} className="text-gray-400" />
                  </div>
                  <p>No tasks scheduled for today.</p>
                  <Button variant="link" className="text-navy dark:text-gold mt-2">Let Chronos plan your day</Button>
                </div>
              ) : (
                <div className="p-6">
                  {/* Timeline UI */}
                  <div className="border-l-2 border-gray-200 dark:border-gray-800 ml-3 pl-6 space-y-6 relative">
                    
                    {/* Fixed Hours Block (Low Fade) */}
                    {userProfile?.fixedStartTime && userProfile?.fixedEndTime && (
                      <div className="relative opacity-50">
                        <div className="absolute -left-[31px] bg-gray-200 dark:bg-gray-700 w-4 h-4 rounded-full border-2 border-gray-400 dark:border-gray-500"></div>
                        <div className="bg-gray-100 dark:bg-gray-800/30 p-4 rounded-lg border border-dashed border-gray-300 dark:border-gray-700">
                          <div className="flex justify-between items-start mb-1">
                            <h4 className="font-semibold text-gray-600 dark:text-gray-400">Fixed Hours (Work/College)</h4>
                          </div>
                          <div className="text-xs text-gray-500 flex items-center gap-2">
                            <Clock size={12} /> {userProfile.fixedStartTime} - {userProfile.fixedEndTime}
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Scheduled Tasks */}
                    {todayTasks.map(task => (
                      <div key={task.id} className="relative">
                        <div className="absolute -left-[31px] bg-white dark:bg-navy-light w-4 h-4 rounded-full border-2 border-navy dark:border-gold"></div>
                        <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-lg border dark:border-gray-700">
                          <div className="flex justify-between items-start mb-2">
                            <h4 className="font-semibold text-navy dark:text-white">{task.title}</h4>
                            <span className="text-xs px-2 py-1 rounded-full bg-gray-200 dark:bg-gray-700">{task.status}</span>
                          </div>
                          <p className="text-sm text-gray-500 mb-2">{task.description}</p>
                          <div className="text-xs text-gray-400 flex items-center gap-2">
                            <Clock size={12} /> {new Date(task.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right Column: Progress & Deadlines */}
          <div className="col-span-1 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-center">Today's Progress</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center pb-8">
                {/* Custom SVG Circular Progress */}
                <div className="relative w-48 h-48">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" className="stroke-current text-gray-100 dark:text-gray-800" strokeWidth="8" fill="none" />
                    <circle 
                      cx="50" 
                      cy="50" 
                      r="40" 
                      className="stroke-current text-navy dark:text-gold transition-all duration-1000 ease-out" 
                      strokeWidth="8" 
                      strokeLinecap="round" 
                      fill="none" 
                      strokeDasharray="251.2" 
                      strokeDashoffset={251.2 - (251.2 * completionPercentage) / 100}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-bold text-navy dark:text-white">{completionPercentage}%</span>
                    <span className="text-sm text-gray-500">Completed</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Upcoming Deadlines</CardTitle>
              </CardHeader>
              <CardContent>
                {upcomingDeadlineTasks.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">No upcoming deadlines.</p>
                ) : (
                  <div className="space-y-4">
                    {upcomingDeadlineTasks.map(task => (
                      <div key={task.id} className="flex justify-between items-center p-3 border rounded-lg dark:border-gray-800">
                        <div>
                          <h4 className="font-medium text-sm text-navy dark:text-white">{task.title}</h4>
                          <p className="text-xs text-gray-500">{new Date(task.deadline).toLocaleDateString()}</p>
                        </div>
                        <div className={`w-3 h-3 rounded-full ${task.priority === 'High' ? 'bg-red-500' : task.priority === 'Medium' ? 'bg-yellow-500' : 'bg-green-500'}`}></div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          
        </div>
      </div>
      
      <AddTaskModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </DashboardLayout>
  );
};
