import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { collection, onSnapshot, query, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { isBefore, isAfter, addMinutes, addDays, startOfDay } from 'date-fns';

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Missed' | 'Rescheduled';
export type TaskCategory = 'Study' | 'Assignment' | 'Project' | 'Work' | 'Personal' | 'Free Time';
export type TaskPriority = 'High' | 'Medium' | 'Low';

export interface Task {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  priority: TaskPriority;
  deadline: string; // ISO string
  startTime: string; // ISO string for timeline placement
  endTime: string; // ISO string for explicit end time
  estimatedDuration: number; // in minutes
  status: TaskStatus;
  repeat: 'none' | 'daily' | 'weekly' | 'custom';
}

interface TaskContextType {
  tasks: Task[];
  loading: boolean;
  addTask: (task: Omit<Task, 'id'>) => Promise<string>;
  updateTask: (id: string, updates: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
}

const TaskContext = createContext<TaskContextType>({
  tasks: [],
  loading: true,
  addTask: async () => '',
  updateTask: async () => {},
  deleteTask: async () => {},
});

export const useTasks = () => useContext(TaskContext);

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentUser, userProfile } = useAuth();

  useEffect(() => {
    if (!currentUser || !db) {
      setTasks([]);
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'tasks', currentUser.uid, 'items'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const tasksData: Task[] = [];
      snapshot.forEach((doc) => {
        tasksData.push({ id: doc.id, ...doc.data() } as Task);
      });
      setTasks(tasksData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching tasks:", error);
      setLoading(false);
    });

    return unsubscribe;
  }, [currentUser]);

  const addTask = async (task: Omit<Task, 'id'>) => {
    if (!currentUser || !db) throw new Error("Not authenticated");
    const docRef = await addDoc(collection(db, 'tasks', currentUser.uid, 'items'), task);
    return docRef.id;
  };

  const updateTask = async (id: string, updates: Partial<Task>) => {
    if (!currentUser || !db) throw new Error("Not authenticated");
    await updateDoc(doc(db, 'tasks', currentUser.uid, 'items', id), updates);
  };

  const deleteTask = async (id: string) => {
    if (!currentUser || !db) throw new Error("Not authenticated");
    await deleteDoc(doc(db, 'tasks', currentUser.uid, 'items', id));
  };

  const notifiedTasks = useRef(new Set<string>());
  const tasksRef = useRef(tasks);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // Background Engine: Notifications & Auto-Rescheduler
  useEffect(() => {
    if (!currentUser) return;

    const checkTasks = () => {
      const currentTasks = tasksRef.current;
      if (currentTasks.length === 0) return;

      const now = new Date();
      const todayTasks = currentTasks.filter(t => new Date(t.startTime).toDateString() === now.toDateString());

      // Next Free Slot Helper for Auto-Rescheduling
      const findNextFreeSlot = (durationMins: number, baseDate: Date): { start: Date, end: Date } => {
        let candidateStart = new Date(baseDate);
        const [startHour, startMin] = (userProfile?.fixedStartTime || "09:00").split(':').map(Number);
        const [endHour, endMin] = (userProfile?.fixedEndTime || "17:00").split(':').map(Number);
        
        while (true) {
          const dayFixedEnd = new Date(candidateStart);
          dayFixedEnd.setHours(endHour, endMin, 0, 0);

          if (isBefore(candidateStart, dayFixedEnd)) {
            candidateStart = new Date(dayFixedEnd);
          }

          const candidateEnd = addMinutes(candidateStart, durationMins);
          
          if (candidateEnd.getDate() !== candidateStart.getDate() || isAfter(candidateEnd, startOfDay(addDays(candidateStart, 1)))) {
            // ONLY rollover if we were pushed past the fixed end time by overlaps.
            // If we are exactly at fixed end time and it still crosses midnight, we MUST allow it to exceed to prevent an infinite loop.
            if (candidateStart.getTime() > dayFixedEnd.getTime()) {
              candidateStart = addDays(new Date(dayFixedEnd), 1);
              continue;
            }
          }
          
          let overlap = false;
          for (const t of currentTasks) {
            const tStart = new Date(t.startTime);
            const tEnd = new Date(t.endTime);
            if (candidateStart < tEnd && tStart < candidateEnd) {
              overlap = true;
              candidateStart = new Date(tEnd); 
              break;
            }
          }

          if (!overlap) {
            return { start: candidateStart, end: candidateEnd };
          }
        }
      };

      todayTasks.forEach(async (task) => {
        // 1. Notifications (Exactly at start time)
        if (Notification.permission === 'granted' && task.status === 'Pending') {
          const startTime = new Date(task.startTime);
          const diffMs = startTime.getTime() - now.getTime();
          
          if (!notifiedTasks.current.has(task.id)) {
            if (diffMs > 0 && diffMs <= 60000) {
              // Task starts within the next 60 seconds. Set a precise timeout.
              notifiedTasks.current.add(task.id);
              setTimeout(() => {
                try {
                  new Notification(`Task Started: ${task.title}`, {
                    body: `It's time to start your task! Let's get to work.`,
                    icon: '/favicon.ico'
                  });
                } catch (e) {
                  console.error("Notification failed", e);
                }
              }, diffMs);
            } else if (diffMs <= 0 && diffMs > -120000) {
              // Task started in the last 2 minutes (catch-up if app was just opened)
              notifiedTasks.current.add(task.id);
              try {
                new Notification(`Task Started: ${task.title}`, {
                  body: `It's time to start your task! Let's get to work.`,
                  icon: '/favicon.ico'
                });
              } catch (e) {
                console.error("Notification failed", e);
              }
            }
          }
        }

        // 2. Auto-Missed Tracker & Rescheduler
        if (task.status === 'Pending') {
          const endTime = new Date(task.endTime);
          if (endTime < now) {
            try {
              // Automatically find a new slot
              const newSlot = findNextFreeSlot(task.estimatedDuration || 60, now);
              
              await updateTask(task.id, {
                status: 'Rescheduled',
                startTime: newSlot.start.toISOString(),
                endTime: newSlot.end.toISOString(),
                deadline: newSlot.end.toISOString() // push deadline as well
              });
              
              if (Notification.permission === 'granted') {
                new Notification(`Task Rescheduled: ${task.title}`, {
                  body: `You missed this task. AI has rescheduled it to ${newSlot.start.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}.`,
                  icon: '/favicon.ico'
                });
              }
            } catch (err) {
              console.error("Failed to auto-reschedule task", err);
              // Fallback to just missing it if something fails
              await updateTask(task.id, { status: 'Missed' });
            }
          }
        }
      });
    };

    // Run immediately and then every minute
    checkTasks();
    const interval = setInterval(checkTasks, 60000);

    return () => clearInterval(interval);
  }, [currentUser]);

  return (
    <TaskContext.Provider value={{ tasks, loading, addTask, updateTask, deleteTask }}>
      {children}
    </TaskContext.Provider>
  );
};
