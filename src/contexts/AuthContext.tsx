import React, { createContext, useContext, useEffect, useState } from 'react';
import { type User, onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, db, messaging } from '../lib/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getToken } from 'firebase/messaging';

export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string;
  totalDays: number;
  shields: number;
}

export interface FeatureUnlocks {
  focusMode: boolean;
  advancedAnalytics: boolean;
  chronosPriorityMode: boolean;
  unlockedAt: Record<string, string>;
}

export interface ProductivityScore {
  current: number;
  lastWeek: number;
  allTimeHigh: number;
}

export interface UserRank {
  rank: string;
  rankTheme: string;
}

export interface UserProfile extends Partial<UserRank> {
  nickname: string;
  hobbies: string;
  profession: string;
  dailyHours: number;
  fixedStartTime: string;
  fixedEndTime: string;
  isOnboarded: boolean;
  fcmToken?: string;
  streak?: number; // Legacy compatibility
  goals?: string[];
}

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  streakData: StreakData | null;
  features: FeatureUnlocks | null;
  score: ProductivityScore | null;
  loading: boolean;
  isDemo: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  userProfile: null,
  streakData: null,
  features: null,
  score: null,
  loading: true,
  isDemo: false,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [streakData, setStreakData] = useState<StreakData | null>(null);
  const [features, setFeatures] = useState<FeatureUnlocks | null>(null);
  const [score, setScore] = useState<ProductivityScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);

  const fetchProfile = async (uid: string) => {
    try {
      if (!db) return;
      
      // Check if this is a demo session
      try {
        const demoSnap = await getDoc(doc(db, 'demoSessions', uid));
        if (demoSnap.exists() && demoSnap.data().isDemo) {
          setIsDemo(true);
        } else {
          setIsDemo(false);
        }
      } catch (e) {
        setIsDemo(false);
      }

      const docRef = doc(db, 'users', uid, 'profile', 'profile');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const profileData = docSnap.data() as UserProfile;
        
        // Fetch streak
        let streakCount = 0;
        try {
          const streakDoc = await getDoc(doc(db, 'users', uid, 'streaks', 'current'));
          if (streakDoc.exists()) {
            const data = streakDoc.data();
            streakCount = data.currentStreak || data.count || 0;
            setStreakData(data as StreakData);
          } else {
            setStreakData(null);
          }
        } catch (e) {
          console.warn('Failed to fetch streak', e);
        }

        // Fetch score
        try {
          const scoreDoc = await getDoc(doc(db, 'users', uid, 'score', 'current'));
          if (scoreDoc.exists()) {
            setScore(scoreDoc.data() as ProductivityScore);
          } else {
            setScore(null);
          }
        } catch (e) {
          console.warn('Failed to fetch score', e);
        }

        // Fetch unlocked features
        try {
          const featsDoc = await getDoc(doc(db, 'users', uid, 'unlockedFeatures', 'features'));
          if (featsDoc.exists()) {
            setFeatures(featsDoc.data() as FeatureUnlocks);
          } else {
            setFeatures(null);
          }
        } catch (e) {
          console.warn('Failed to fetch features', e);
        }

        setUserProfile({ ...profileData, streak: streakCount });
        
        // Request FCM Token non-blocking
        (async () => {
          try {
            const permission = await Notification.requestPermission();
            if (permission === 'granted' && messaging) {
              const token = await getToken(messaging, {
                // VAPID key usually required, omitting for placeholder
              });
              if (token) {
                await updateDoc(docRef, { fcmToken: token });
              }
            }
          } catch (fcmError) {
            console.log("FCM error:", fcmError);
          }
        })();
      } else {
        // If profile doesn't exist, they might be new, but still set isDemo if applicable
        setUserProfile(null);
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
    }
  };

  const refreshProfile = async () => {
    if (currentUser) {
      await fetchProfile(currentUser.uid);
    }
  };

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true); // Ensure loading is true while we fetch profile
      setCurrentUser(user);
      if (user) {
        await fetchProfile(user.uid);
      } else {
        setUserProfile(null);
        setStreakData(null);
        setFeatures(null);
        setScore(null);
        setIsDemo(false);
      }
      setLoading(false);
    }, (error) => {
      console.error("Firebase auth error:", error);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signOut = async () => {
    if (auth) {
      await firebaseSignOut(auth);
    }
  };

  const value = {
    currentUser,
    userProfile,
    streakData,
    features,
    score,
    loading,
    isDemo,
    signOut,
    refreshProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {loading ? (
        <div className="min-h-screen flex items-center justify-center bg-navy text-white">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-gold mb-4"></div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
