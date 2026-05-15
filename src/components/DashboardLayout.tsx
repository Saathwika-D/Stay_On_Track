import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Button } from './ui/button';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Calendar, Kanban, BarChart3, Settings, LogOut, Sun, Moon, Bell, Loader2 } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../lib/firebase';

import { ChronosChat } from './ChronosChat';

export const DashboardLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userProfile, signOut, isDemo, currentUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const [notificationStatus, setNotificationStatus] = React.useState<NotificationPermission | 'unsupported'>('unsupported');

  React.useEffect(() => {
    if ('Notification' in window) {
      setNotificationStatus(Notification.permission);
    }
  }, []);

  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      setNotificationStatus(permission);
    }
  };

  const [showDemoResetModal, setShowDemoResetModal] = React.useState(false);
  const [isResettingDemo, setIsResettingDemo] = React.useState(false);

  const handleSignOutClick = () => {
    if (isDemo) {
      setShowDemoResetModal(true);
    } else {
      signOut();
    }
  };

  const confirmDemoReset = async () => {
    if (!functions || !currentUser) return;
    setIsResettingDemo(true);
    try {
      const resetFn = httpsCallable(functions, 'resetDemoAccount');
      await resetFn({ uid: currentUser.uid });
      // The function deletes the auth user, which will automatically trigger onAuthStateChanged to log them out
    } catch (e) {
      console.error("Failed to reset demo", e);
      // Fallback signout
      await signOut();
    } finally {
      setIsResettingDemo(false);
      setShowDemoResetModal(false);
    }
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={20} /> },
    { name: 'Calendar', path: '/calendar', icon: <Calendar size={20} /> },
    { name: 'Kanban', path: '/kanban', icon: <Kanban size={20} /> },
    { name: 'Analytics', path: '/analytics', icon: <BarChart3 size={20} /> },
    { name: 'Settings', path: '/settings', icon: <Settings size={20} /> },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-navy flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white dark:bg-navy-light border-r dark:border-gray-800 flex flex-col">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-navy dark:text-gold flex items-center gap-2">
            <span className="text-3xl">⌛</span> ChronoMind
          </h1>
        </div>
        
        <nav className="flex-1 px-4 space-y-2">
          {navItems.map((item) => (
            <Link
              key={item.name}
              to={item.path}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                location.pathname === item.path
                  ? 'bg-navy text-white dark:bg-gold dark:text-navy font-medium'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {item.icon}
              {item.name}
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t dark:border-gray-800">
          <div className="flex items-center justify-between mb-4 px-2">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Theme</span>
            <button onClick={toggleTheme} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-navy dark:text-gold transition-colors">
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
          <Button variant="ghost" className="w-full justify-start text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={handleSignOutClick}>
            <LogOut size={20} className="mr-3" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Demo Banner */}
        {isDemo && (
          <div className="bg-gold text-navy px-4 py-2 flex items-center justify-between text-sm font-bold z-50 shadow-md shrink-0">
            <span>Demo Mode — Showing all ChronoMind features</span>
            <button 
              onClick={handleSignOutClick}
              className="bg-navy text-gold px-3 py-1 rounded text-xs hover:bg-navy/90 transition-colors"
            >
              Sign Out to Reset
            </button>
          </div>
        )}

        {/* Notification Permission Banner */}
        {notificationStatus === 'default' && (
          <div className="bg-blue-500 text-white px-4 py-3 flex items-center justify-between text-sm font-bold z-40 shrink-0">
            <span>Please enable desktop notifications to be alerted when tasks start or are rescheduled!</span>
            <button 
              onClick={requestNotificationPermission}
              className="bg-white text-blue-500 px-4 py-1.5 rounded-full text-xs font-bold hover:bg-blue-50 transition-colors shadow-sm"
            >
              Enable Notifications
            </button>
          </div>
        )}



        {/* Header */}
        <header className="h-16 border-b bg-white dark:bg-navy-light dark:border-gray-800 flex items-center justify-between px-8 shrink-0">
          <h2 className="text-xl font-semibold text-navy dark:text-white">
            Hello, {userProfile?.nickname || 'User'}
          </h2>
          <div className="flex items-center gap-4">
            <button className="p-2 rounded-full relative text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">
              <Bell size={20} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full"></span>
            </button>
            <div className="w-8 h-8 rounded-full bg-navy dark:bg-gold text-white dark:text-navy flex items-center justify-center font-bold">
              {userProfile?.profession?.charAt(0) || 'U'}
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-8 relative">
          {children}
        </div>
        
        {/* Floating Chat */}
        <ChronosChat />
      </main>

      {/* Demo Reset Modal */}
      {showDemoResetModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-navy-light rounded-xl p-6 max-w-sm w-full shadow-2xl border dark:border-gray-800">
            <h3 className="text-xl font-bold text-navy dark:text-white mb-2">Sign out of Demo?</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              All demo data will be cleared. The next person will start fresh.
            </p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setShowDemoResetModal(false)} disabled={isResettingDemo}>
                Stay in Demo
              </Button>
              <Button className="flex-1 bg-gold text-navy hover:bg-gold/90 font-bold" onClick={confirmDemoReset} disabled={isResettingDemo}>
                {isResettingDemo ? <Loader2 className="w-4 h-4 animate-spin" /> : "Yes, Reset"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
