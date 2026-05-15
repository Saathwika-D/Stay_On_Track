import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { updatePassword, deleteUser } from 'firebase/auth';
import { doc, updateDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { User, Lock, Bell, Moon, Sun, Trash2, Save, Loader2 } from 'lucide-react';

export const Settings: React.FC = () => {
  const { currentUser, userProfile, refreshProfile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Profile State
  const [nickname, setNickname] = useState(userProfile?.nickname || '');
  const [profession, setProfession] = useState(userProfile?.profession || '');
  const [hobbies, setHobbies] = useState(userProfile?.hobbies || '');
  const [fixedStartTime, setFixedStartTime] = useState(userProfile?.fixedStartTime || '09:00');
  const [fixedEndTime, setFixedEndTime] = useState(userProfile?.fixedEndTime || '17:00');
  const [dailyHours, setDailyHours] = useState(userProfile?.dailyHours?.toString() || '4');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  
  const navigate = useNavigate();

  // Password State
  const [newPassword, setNewPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  // Notification State
  const [notifEnabled, setNotifEnabled] = useState(Notification.permission === 'granted');

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !db) return;
    setProfileLoading(true);
    setProfileMessage('');
    try {
      const docRef = doc(db, 'users', currentUser.uid, 'profile', 'profile');
      await updateDoc(docRef, {
        nickname,
        profession,
        hobbies,
        fixedStartTime,
        fixedEndTime,
        dailyHours: parseInt(dailyHours) || 4
      });
      await refreshProfile();
      setProfileMessage('Profile updated successfully!');
      setTimeout(() => setProfileMessage(''), 3000);
    } catch (error) {
      console.error(error);
      setProfileMessage('Failed to update profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setPasswordLoading(true);
    setPasswordMessage('');
    try {
      await updatePassword(currentUser, newPassword);
      setNewPassword('');
      setPasswordMessage('Password updated successfully!');
      setTimeout(() => setPasswordMessage(''), 3000);
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/requires-recent-login') {
        setPasswordMessage('Please log out and log back in to change your password.');
      } else {
        setPasswordMessage(error.message || 'Failed to update password.');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (Notification.permission === 'denied') {
      alert("You have blocked notifications in your browser settings. Please click the site settings icon in your URL bar and allow notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotifEnabled(permission === 'granted');
  };

  const handleDeleteAccount = async () => {
    const confirmDelete = window.confirm("Are you strictly sure you want to delete your account? This action cannot be undone.");
    if (!confirmDelete || !currentUser || !db) return;
    
    try {
      // 1. Delete all tasks
      const tasksRef = collection(db, 'users', currentUser.uid, 'items');
      const tasksSnapshot = await getDocs(tasksRef);
      const deletePromises = tasksSnapshot.docs.map(taskDoc => deleteDoc(taskDoc.ref));
      await Promise.all(deletePromises);
      
      // 2. Delete streaks (if any)
      const streaksRef = collection(db, 'users', currentUser.uid, 'streaks');
      const streaksSnapshot = await getDocs(streaksRef);
      const streaksPromises = streaksSnapshot.docs.map(s => deleteDoc(s.ref));
      await Promise.all(streaksPromises);

      // 3. Delete profile doc
      await deleteDoc(doc(db, 'users', currentUser.uid, 'profile', 'profile'));
      
      // 4. Delete user auth
      await deleteUser(currentUser);
      
      // 5. Clear local cache
      localStorage.clear();
      
      navigate('/login');
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/requires-recent-login') {
        alert('Security requirement: Please log in again to verify your identity before deleting your account.');
        await signOut();
      } else {
        alert('Failed to delete account.');
      }
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-navy dark:text-white">Settings</h1>
          <p className="text-gray-500">Manage your account, preferences, and profile.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left Column: Quick Toggles & Security */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Moon size={20}/> Appearance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Dark Mode</span>
                  <button 
                    onClick={toggleTheme}
                    className={`w-12 h-6 rounded-full transition-colors relative ${theme === 'dark' ? 'bg-gold' : 'bg-gray-300'}`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-transform ${theme === 'dark' ? 'translate-x-6' : 'translate-x-0.5'}`}></div>
                  </button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Bell size={20}/> Notifications</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Push Notifications</span>
                  <button 
                    onClick={handleEnableNotifications}
                    className={`w-12 h-6 rounded-full transition-colors relative ${notifEnabled ? 'bg-gold' : 'bg-gray-300'}`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-transform ${notifEnabled ? 'translate-x-6' : 'translate-x-0.5'}`}></div>
                  </button>
                </div>
                {!notifEnabled && (
                  <p className="text-xs text-gray-500">Enable to get reminders for your tasks.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Lock size={20}/> Security</CardTitle>
                <CardDescription>Update your password</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label>New Password</Label>
                    <Input 
                      type="password" 
                      value={newPassword} 
                      onChange={e => setNewPassword(e.target.value)} 
                      placeholder="Min. 6 characters"
                      required
                      minLength={6}
                    />
                  </div>
                  {passwordMessage && <p className={`text-xs ${passwordMessage.includes('success') ? 'text-green-500' : 'text-red-500'}`}>{passwordMessage}</p>}
                  <Button type="submit" className="w-full" disabled={passwordLoading}>
                    {passwordLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Update Password'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="border-red-200 dark:border-red-900/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-red-500"><Trash2 size={20}/> Danger Zone</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500 mb-4">Permanently delete your account and all data. This cannot be undone.</p>
                <Button variant="destructive" className="w-full" onClick={handleDeleteAccount}>
                  Delete Account
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Profile Editor */}
          <div className="col-span-1 md:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><User size={20}/> Profile & Schedule</CardTitle>
                <CardDescription>Your details and time preferences</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdateProfile} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Nickname</Label>
                      <Input value={nickname} onChange={e => setNickname(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Profession/Role</Label>
                      <Input value={profession} onChange={e => setProfession(e.target.value)} required />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Hobbies / Interests (Comma separated)</Label>
                    <Input value={hobbies} onChange={e => setHobbies(e.target.value)} placeholder="e.g. Reading, Gym, Coding" />
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t dark:border-gray-800">
                    <div className="space-y-2">
                      <Label>Fixed Start Time (Work/College)</Label>
                      <Input type="time" value={fixedStartTime} onChange={e => setFixedStartTime(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Fixed End Time</Label>
                      <Input type="time" value={fixedEndTime} onChange={e => setFixedEndTime(e.target.value)} required />
                    </div>
                  </div>

                  <div className="space-y-2 pt-4 border-t dark:border-gray-800">
                    <Label>Target Flexible Hours per Day</Label>
                    <Input type="number" min="1" max="24" value={dailyHours} onChange={e => setDailyHours(e.target.value)} required />
                    <p className="text-xs text-gray-500">Number of hours outside of fixed time dedicated to tasks.</p>
                  </div>

                  {profileMessage && <p className={`text-xs ${profileMessage.includes('success') ? 'text-green-500' : 'text-red-500'}`}>{profileMessage}</p>}
                  
                  <div className="pt-4 flex justify-end">
                    <Button type="submit" disabled={profileLoading} className="gap-2">
                      {profileLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save size={16} />}
                      Save Profile
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
