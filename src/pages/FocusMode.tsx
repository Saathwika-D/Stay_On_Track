import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTasks } from '../contexts/TaskContext';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Play, Pause, X, CheckCircle2, Lock } from 'lucide-react';
import confetti from 'canvas-confetti';

type TimerMode = 'work' | 'shortBreak' | 'longBreak';

export const FocusMode: React.FC = () => {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { tasks, updateTask } = useTasks();
  const { features } = useAuth();
  
  const task = tasks.find(t => t.id === taskId);

  // Settings
  const [workDuration] = useState(25 * 60);
  const [shortBreakDuration] = useState(5 * 60);
  const [longBreakDuration] = useState(15 * 60);

  // Timer State (persisted ideally, but using standard state for brevity)
  const [timeLeft, setTimeLeft] = useState(workDuration);
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<TimerMode>('work');
  const [rounds, setRounds] = useState(0);
  const [showCompletionPrompt, setShowCompletionPrompt] = useState(false);

  useEffect(() => {
    // Auto-mark task In Progress when entering focus mode
    if (task && task.status !== 'In Progress' && task.status !== 'Completed') {
      updateTask(task.id, { status: 'In Progress' });
    }
  }, [task]);

  useEffect(() => {
    // Load from localStorage if exists
    const savedState = localStorage.getItem(`focus-timer-${taskId}`);
    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        setTimeLeft(parsed.timeLeft);
        setMode(parsed.mode);
        setRounds(parsed.rounds);
      } catch (e) {}
    }
  }, [taskId]);

  useEffect(() => {
    // Save to localStorage
    localStorage.setItem(`focus-timer-${taskId}`, JSON.stringify({ timeLeft, mode, rounds }));
  }, [timeLeft, mode, rounds, taskId]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (isRunning && timeLeft === 0) {
      setIsRunning(false);
      handleTimerComplete();
    }
    return () => clearInterval(interval);
  }, [isRunning, timeLeft]);

  const handleTimerComplete = () => {
    if (mode === 'work') {
      const newRounds = rounds + 1;
      setRounds(newRounds);
      if (newRounds % 4 === 0) {
        setMode('longBreak');
        setTimeLeft(longBreakDuration);
      } else {
        setMode('shortBreak');
        setTimeLeft(shortBreakDuration);
      }
      setShowCompletionPrompt(true); // Prompt after a work session
    } else {
      setMode('work');
      setTimeLeft(workDuration);
    }
  };

  const toggleTimer = () => setIsRunning(!isRunning);

  const handleCompleteTask = async () => {
    if (task) {
      await updateTask(task.id, { status: 'Completed' });
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#F5C842', '#0A1628', '#FFFFFF']
      });
      setTimeout(() => {
        navigate('/');
      }, 3000);
    }
  };

  if (!features?.focusMode) {
    return (
      <div className="h-screen flex flex-col items-center justify-center text-white bg-navy p-6 text-center">
        <Lock size={64} className="text-gray-500 mb-6" />
        <h2 className="text-3xl font-bold mb-4">Focus Mode Locked</h2>
        <p className="text-gray-400 mb-8 max-w-md">Reach a 7-day streak to unlock the immersive Pomodoro Focus Mode and supercharge your productivity.</p>
        <Button onClick={() => navigate('/')} className="bg-gold text-navy hover:bg-gold/90 font-bold px-8 py-6 rounded-full">
          Return to Dashboard
        </Button>
      </div>
    );
  }

  if (!task) {
    return <div className="h-screen flex flex-col items-center justify-center text-white bg-navy">Task not found. <Button onClick={() => navigate('/')} className="mt-4">Go Back</Button></div>;
  }

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-navy text-white flex flex-col items-center justify-center p-4">
      <button 
        onClick={() => navigate('/')} 
        className="absolute top-8 left-8 text-gray-400 hover:text-white transition-colors"
      >
        <X size={32} />
      </button>

      <div className="text-center mb-12">
        <h2 className="text-gold uppercase tracking-widest text-sm font-semibold mb-2">Focusing On</h2>
        <h1 className="text-4xl md:text-5xl font-bold">{task.title}</h1>
        {task.category && <span className="inline-block mt-4 px-3 py-1 bg-white/10 rounded-full text-sm">{task.category}</span>}
      </div>

      <div className="relative mb-12">
        {/* Timer SVG */}
        <div className="w-64 h-64 md:w-96 md:h-96 relative flex items-center justify-center">
          <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45" className="stroke-current text-white/10" strokeWidth="2" fill="none" />
            <circle 
              cx="50" cy="50" r="45" 
              className={`stroke-current transition-all duration-1000 ease-linear ${mode === 'work' ? 'text-gold' : 'text-green-400'}`}
              strokeWidth="4" strokeLinecap="round" fill="none" 
              strokeDasharray="282.7" 
              strokeDashoffset={282.7 - (282.7 * (timeLeft / (mode === 'work' ? workDuration : mode === 'shortBreak' ? shortBreakDuration : longBreakDuration)))}
            />
          </svg>
          <div className="text-center z-10">
            <div className="text-6xl md:text-8xl font-bold tracking-tighter tabular-nums">{formatTime(timeLeft)}</div>
            <div className="text-gray-400 mt-2 uppercase tracking-widest">
              {mode === 'work' ? 'Focus' : mode === 'shortBreak' ? 'Short Break' : 'Long Break'}
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-4 items-center flex-wrap justify-center">
        <Button 
          onClick={toggleTimer}
          size="lg"
          className="bg-gold text-navy hover:bg-gold/90 font-bold px-8 py-6 rounded-full shadow-[0_0_20px_rgba(245,200,66,0.3)]"
        >
          {isRunning ? <><Pause className="mr-2" /> Pause</> : <><Play className="mr-2" /> Start Focus</>}
        </Button>
        <Button 
          variant="outline"
          size="lg"
          onClick={() => {
            setIsRunning(false);
            setTimeLeft(mode === 'work' ? workDuration : mode === 'shortBreak' ? shortBreakDuration : longBreakDuration);
          }}
          className="border-gray-600 text-gray-300 hover:bg-gray-800 px-8 py-6 rounded-full"
        >
          Reset Timer
        </Button>
      </div>

      <div className="mt-8 mb-4 text-gray-400 flex items-center gap-2">
        <span className="font-bold text-white">{rounds}</span> Pomodoros completed
      </div>

      {task.status !== 'Completed' && (
        <Button 
          variant="ghost" 
          className="text-green-400 hover:text-green-300 hover:bg-green-400/10 border border-green-400/30 rounded-full mt-4"
          onClick={handleCompleteTask}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" /> Mark Task as Completed
        </Button>
      )}

      {showCompletionPrompt && task.status !== 'Completed' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-navy-light border border-gray-700 p-8 rounded-2xl max-w-sm w-full text-center">
            <h3 className="text-2xl font-bold mb-2">Session Complete!</h3>
            <p className="text-gray-400 mb-6">Did you finish "{task.title}"?</p>
            <div className="flex flex-col gap-3">
              <Button onClick={handleCompleteTask} className="w-full bg-gold text-navy hover:bg-gold/90 font-bold py-6">
                <CheckCircle2 className="mr-2" /> Yes, Mark as Completed!
              </Button>
              <Button variant="outline" onClick={() => setShowCompletionPrompt(false)} className="w-full border-gray-600 text-gray-300 hover:bg-gray-800">
                No, I need more time
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
