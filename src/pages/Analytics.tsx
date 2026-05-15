import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { useTasks } from '../contexts/TaskContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { format, subDays, isSameDay } from 'date-fns';
import { Download, Sparkles, Trophy, Award, Medal, Flame, Lock } from 'lucide-react';
import { getGroqClient, DEFAULT_GROQ_MODEL } from '../lib/groq';
import { useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export const Analytics: React.FC = () => {
  const { tasks } = useTasks();
  const { userProfile, features } = useAuth();
  const navigate = useNavigate();
  
  const [aiReport, setAiReport] = useState("Generating your weekly performance analysis...");
  const [reportLoading, setReportLoading] = useState(true);

  // 1. Prepare Bar Chart Data (Last 7 days)
  const barData = Array.from({ length: 7 }).map((_, i) => {
    const date = subDays(new Date(), 6 - i);
    const dayTasks = tasks.filter(t => t.deadline && isSameDay(new Date(t.deadline), date));
    return {
      name: format(date, 'EEE'),
      Completed: dayTasks.filter(t => t.status === 'Completed').length,
      Missed: dayTasks.filter(t => t.status === 'Missed').length,
    };
  });

  // 2. Prepare Pie Chart Data (Category split for completed tasks)
  const completedTasks = tasks.filter(t => t.status === 'Completed');
  const categoryCount: Record<string, number> = {};
  completedTasks.forEach(t => {
    categoryCount[t.category] = (categoryCount[t.category] || 0) + 1;
  });
  const pieData = Object.entries(categoryCount).map(([name, value]) => ({ name, value }));
  const COLORS = ['#0A1628', '#F5C842', '#3b82f6', '#10b981', '#f43f5e', '#8b5cf6'];

  // AI Report Generation
  useEffect(() => {
      const generateReport = async () => {
      const groq = getGroqClient();
      if (!groq || !userProfile) return;

      const totalCompleted = completedTasks.length;
      const totalMissed = tasks.filter(t => t.status === 'Missed').length;

      const prompt = `
        User Profession: ${userProfile.profession}.
        Weekly Stats: ${totalCompleted} tasks completed, ${totalMissed} tasks missed.
        Categories worked on: ${Object.keys(categoryCount).join(', ')}.
        Write a short "Weekly AI Report Card" (max 3 short paragraphs). 
        Include a supportive but objective performance summary and exactly 3 bullet-point improvement suggestions.
      `;

      try {
        const result = await groq.chat.completions.create({
          messages: [{ role: "user", content: prompt }],
          model: DEFAULT_GROQ_MODEL,
        });
        setAiReport(result.choices[0]?.message?.content || "No report generated.");
      } catch (error) {
        setAiReport("Failed to generate report. Please try again later.");
      } finally {
        setReportLoading(false);
      }
    };
    generateReport();
  }, [tasks, userProfile]);

  const exportPDF = () => {
    const input = document.getElementById('analytics-content');
    if (!input) return;
    
    html2canvas(input, { scale: 2 }).then((canvas) => {
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`ChronoMind_Analytics_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    });
  };

  if (!features?.advancedAnalytics) {
    return (
      <DashboardLayout>
        <div className="h-[80vh] flex flex-col items-center justify-center text-center">
          <Lock size={64} className="text-gray-400 mb-6" />
          <h2 className="text-3xl font-bold text-navy dark:text-white mb-4">Advanced Analytics Locked</h2>
          <p className="text-gray-500 mb-8 max-w-md">Reach a 14-day streak to unlock deep insights, AI report cards, and productivity heatmaps.</p>
          <Button onClick={() => navigate('/')} className="bg-gold text-navy hover:bg-gold/90 font-bold px-8 py-6 rounded-full">
            Return to Dashboard
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-navy dark:text-white">Analytics & Progress</h1>
          <p className="text-gray-500">Track your productivity over time.</p>
        </div>
        <Button onClick={exportPDF} className="gap-2 bg-navy text-white hover:bg-navy-light dark:bg-gold dark:text-navy">
          <Download size={16} /> Export PDF
        </Button>
      </div>

      <div id="analytics-content" className="space-y-6">
        
        {/* Top Row: AI Report & Badges */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="col-span-1 lg:col-span-2 bg-gradient-to-br from-navy to-navy-light text-white border-none shadow-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-gold">
                <Sparkles size={20} /> Weekly AI Report Card
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reportLoading ? (
                <div className="animate-pulse space-y-2">
                  <div className="h-4 bg-white/20 rounded w-3/4"></div>
                  <div className="h-4 bg-white/20 rounded w-full"></div>
                  <div className="h-4 bg-white/20 rounded w-5/6"></div>
                </div>
              ) : (
                <div className="prose prose-invert prose-sm max-w-none font-serif leading-relaxed" dangerouslySetInnerHTML={{__html: aiReport.replace(/\n/g, '<br/>')}} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-navy dark:text-white">
                <Trophy size={20} className="text-gold" /> Achievements
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col items-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-center border border-gold/30">
                  <Award size={32} className="text-gold mb-2" />
                  <span className="text-xs font-semibold text-navy dark:text-white">Early Bird</span>
                </div>
                <div className="flex flex-col items-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-center">
                  <Medal size={32} className="text-gray-400 mb-2" />
                  <span className="text-xs font-semibold text-gray-500">Perfect Week</span>
                </div>
                <div className="flex flex-col items-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-center border border-gold/30">
                  <Flame size={32} className="text-orange-500 mb-2" />
                  <span className="text-xs font-semibold text-navy dark:text-white">5 Day Streak</span>
                </div>
                <div className="flex flex-col items-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-center">
                  <Trophy size={32} className="text-gray-400 mb-2" />
                  <span className="text-xs font-semibold text-gray-500">Deadline Crusher</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Completion Trend (Last 7 Days)</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}`} />
                  <RechartsTooltip cursor={{fill: 'transparent'}} />
                  <Bar dataKey="Completed" fill="#F5C842" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Missed" fill="#0A1628" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Time Split by Category</CardTitle>
            </CardHeader>
            <CardContent className="h-72 flex items-center justify-center">
              {pieData.length === 0 ? (
                <p className="text-gray-500">No completed tasks yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

      </div>
    </DashboardLayout>
  );
};
