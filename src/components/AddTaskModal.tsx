import React, { useState, useEffect } from 'react';
import { useTasks, type TaskCategory, type TaskPriority, type Task } from '../contexts/TaskContext';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from './ui/card';
import { X, Sparkles, Loader2, Wand2, CalendarDays } from 'lucide-react';
import { getGroqClient, DEFAULT_GROQ_MODEL } from '../lib/groq';
import { format, addHours, addMinutes, addDays, addWeeks, startOfDay, isBefore, isAfter, isSameDay } from 'date-fns';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskToEdit?: Task;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({ isOpen, onClose, taskToEdit }) => {
  const { addTask, updateTask, tasks } = useTasks();
  const { userProfile, features, streakData } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'manual'|'ai'>('manual');
  
  // ===================== MANUAL TAB STATE =====================
  const [title, setTitle] = useState(taskToEdit?.title || '');
  const [description, setDescription] = useState(taskToEdit?.description || '');
  const [category, setCategory] = useState<TaskCategory>(taskToEdit?.category || 'Work');
  const [priority, setPriority] = useState<TaskPriority>(taskToEdit?.priority || 'Medium');
  
  const defaultStart = taskToEdit?.startTime ? new Date(taskToEdit.startTime) : addHours(new Date(), 1);
  const defaultEnd = taskToEdit?.endTime ? new Date(taskToEdit.endTime) : addMinutes(defaultStart, taskToEdit?.estimatedDuration || 60);
  
  const [startTime, setStartTime] = useState(format(defaultStart, "yyyy-MM-dd'T'HH:mm"));
  const [endTime, setEndTime] = useState(format(defaultEnd, "yyyy-MM-dd'T'HH:mm"));
  const [repeat, setRepeat] = useState<'none'|'daily'|'weekly'>(taskToEdit?.repeat as any || 'none');
  const [repeatCount, setRepeatCount] = useState<number>(1);
  const [loading, setLoading] = useState(false);

  // ===================== AI WIZARD TAB STATE =====================
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [selectedAiTasks, setSelectedAiTasks] = useState<string[]>([]);
  const [customTaskInput, setCustomTaskInput] = useState('');
  const [aiTaskConfigs, setAiTaskConfigs] = useState<Record<string, { priority: TaskPriority, repeat: 'none'|'daily'|'weekly', repeatCount: number }>>({});
  const [aiScheduleLoading, setAiScheduleLoading] = useState(false);

  // Reset state when opened
  useEffect(() => {
    if (isOpen) {
      if (taskToEdit) {
        setActiveTab('manual');
        setTitle(taskToEdit.title);
        setDescription(taskToEdit.description);
        setCategory(taskToEdit.category);
        setPriority(taskToEdit.priority);
        setStartTime(format(new Date(taskToEdit.startTime), "yyyy-MM-dd'T'HH:mm"));
        setEndTime(format(new Date(taskToEdit.endTime), "yyyy-MM-dd'T'HH:mm"));
        setRepeat(taskToEdit.repeat as any || 'none');
        setRepeatCount(1);
      } else {
        setTitle('');
        setDescription('');
        setWizardStep(1);
        setSelectedAiTasks([]);
        setAiTaskConfigs({});
        setCustomTaskInput('');
      }
    }
  }, [isOpen, taskToEdit]);

  // When AI tab is opened for the first time, generate suggestions
  useEffect(() => {
    if (activeTab === 'ai' && wizardStep === 1 && aiSuggestions.length === 0) {
      generateAiSuggestions();
    }
  }, [activeTab]);

  const generateAiSuggestions = async () => {
    setSuggestionsLoading(true);
    try {
      const groq = getGroqClient();
      if (!groq || !userProfile) throw new Error("Groq not configured");

      const isPriorityMode = features?.chronosPriorityMode === true;
      const streakWarning = isPriorityMode && (streakData?.currentStreak || 0) > 0 ? `They are currently on a ${streakData?.currentStreak}-day streak and need to protect it!` : '';
      
      const prompt = `You are an AI task assistant. The user is a ${userProfile.profession || 'Professional'}. ${streakWarning}
${isPriorityMode ? 'You are in Hyper-Priority Mode. Suggest exactly 4 tasks structured to match their energy levels (e.g., hard tasks first, easy tasks later).' : 'Suggest exactly 4 short, highly specific, actionable task titles they could schedule today to advance in their specific profession.'}
Respond ONLY with a JSON object containing a single array called "tasks". Do not include any other text.
Example:
{"tasks": ["Review latest industry news", "Organize workspace", "Draft weekly report", "Study new framework"]}`;
      
      const result = await groq.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        model: DEFAULT_GROQ_MODEL,
        response_format: { type: "json_object" }
      });
      let text = result.choices[0]?.message?.content || "";
      const parsed = JSON.parse(text);
      if (parsed.tasks && Array.isArray(parsed.tasks)) {
        setAiSuggestions(parsed.tasks.slice(0, 4));
      } else {
        setAiSuggestions(["Organize workspace", "Plan tomorrow's schedule", "Read for 30 minutes", "Clear email inbox"]);
      }
    } catch (error) {
      console.error("Suggestion error:", error);
      setAiSuggestions(["Review priorities", "Clear email inbox", "Take a 15-min walk", "Organize files"]);
    } finally {
      setSuggestionsLoading(false);
    }
  };

  const handleAiSchedule = async () => {
    if (selectedAiTasks.length === 0) return;
    setAiScheduleLoading(true);
    try {
      if (!userProfile) throw new Error("Profile not configured");

      const [endHour, endMin] = (userProfile.fixedEndTime || "17:00").split(':').map(Number);
      const [startHour, startMin] = (userProfile.fixedStartTime || "09:00").split(':').map(Number);
      const dailyHoursLimit = userProfile.dailyHours || 4;

      let currentScheduleDate = new Date();
      // Ensure we don't start scheduling in the past
      currentScheduleDate = new Date(Math.max(Date.now(), currentScheduleDate.getTime()));
      
      const existingTasks = tasks.map(t => ({
        start: new Date(t.startTime),
        end: new Date(t.endTime)
      }));

      // Find Next Free Slot Helper
      const findNextFreeSlot = (durationMins: number, baseDate: Date): { start: Date, end: Date } => {
        let candidateStart = new Date(baseDate);
        
        while (true) {
          // Adjust to working hours (Starts exactly at fixedEndTime)
          const dayFixedEnd = new Date(candidateStart);
          dayFixedEnd.setHours(endHour, endMin, 0, 0);

          // If we are before today's fixedEndTime, jump to fixedEndTime
          if (isBefore(candidateStart, dayFixedEnd)) {
            candidateStart = new Date(dayFixedEnd);
          }

          const candidateEnd = addMinutes(candidateStart, durationMins);
          
          // MIDNIGHT CHECK: If the task ends on a different calendar day than it started,
          // it crossed midnight. Jump to the NEXT day's fixedEndTime.
          if (candidateEnd.getDate() !== candidateStart.getDate() || isAfter(candidateEnd, startOfDay(addDays(candidateStart, 1)))) {
            // ONLY rollover if we were pushed past the fixed end time by overlaps.
            // If we are exactly at fixed end time and it still crosses midnight, we MUST allow it to exceed to prevent an infinite loop.
            if (candidateStart.getTime() > dayFixedEnd.getTime()) {
              candidateStart = addDays(new Date(dayFixedEnd), 1);
              continue;
            }
          }
          
          // Check for overlaps with existing tasks
          let overlap = false;
          for (const t of existingTasks) {
            if (candidateStart < t.end && t.start < candidateEnd) {
              overlap = true;
              candidateStart = new Date(t.end); // Jump to end of overlapping task
              break;
            }
          }

          if (!overlap) {
            // Found a valid slot!
            return { start: candidateStart, end: candidateEnd };
          }
        }
      };

      for (const taskTitle of selectedAiTasks) {
        const config = aiTaskConfigs[taskTitle];
        const repeatCount = config?.repeat === 'none' ? 1 : (config?.repeatCount || 1);
        const repeatType = config?.repeat || 'none';
        const estDuration = 60; // 1 hour per AI task
        
        // Find the slot for the base task
        const slot = findNextFreeSlot(estDuration, currentScheduleDate);
        
        // Push to local list to prevent next AI task in loop from overlapping
        existingTasks.push({ start: slot.start, end: slot.end });
        
        // Advance current schedule date for the next task in the batch to start searching AFTER this one
        currentScheduleDate = new Date(slot.end);

        // 3. Generate occurrences
        for (let i = 0; i < repeatCount; i++) {
          let occStart = new Date(slot.start);
          let occEnd = new Date(slot.end);
          
          if (i > 0) {
            if (repeatType === 'daily') {
              occStart = addDays(occStart, i);
              occEnd = addDays(occEnd, i);
            }
            if (repeatType === 'weekly') {
              occStart = addWeeks(occStart, i);
              occEnd = addWeeks(occEnd, i);
            }
            // For repeats, we are aggressively assuming the slot is free.
            // A more robust system would re-run findNextFreeSlot for each occurrence.
          }
          
          await addTask({
            title: repeatCount > 1 ? `${taskTitle} (Day ${i+1})` : taskTitle,
            description: 'Auto-Scheduled based on priority',
            category: 'Work',
            priority: config?.priority || 'Medium',
            deadline: occEnd.toISOString(),
            startTime: occStart.toISOString(),
            endTime: occEnd.toISOString(),
            estimatedDuration: estDuration,
            status: 'Pending',
            repeat: repeatType
          });
        }
      }

      alert('Task(s) successfully scheduled!');
      onClose();
    } catch (error) {
      console.error("Scheduling failed:", error);
      alert("Failed to schedule properly. Falling back to manual creation.");
      setTitle(selectedAiTasks[0]);
      setActiveTab('manual');
    } finally {
      setAiScheduleLoading(false);
    }
  };

  const toggleAiTaskSelection = (t: string) => {
    setSelectedAiTasks(prev => {
      const isSelected = prev.includes(t);
      if (isSelected) {
        const newConfigs = { ...aiTaskConfigs };
        delete newConfigs[t];
        setAiTaskConfigs(newConfigs);
        return prev.filter(x => x !== t);
      } else {
        setAiTaskConfigs(configs => ({
          ...configs,
          [t]: { priority: 'Medium', repeat: 'none', repeatCount: 1 }
        }));
        return [...prev, t];
      }
    });
  };

  const handleAddCustomAiTask = () => {
    if (customTaskInput.trim() && !selectedAiTasks.includes(customTaskInput.trim())) {
      const t = customTaskInput.trim();
      setAiTaskConfigs(configs => ({
        ...configs,
        [t]: { priority: 'Medium', repeat: 'none', repeatCount: 1 }
      }));
      setSelectedAiTasks(prev => [...prev, t]);
      setCustomTaskInput('');
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;
    
    setLoading(true);
    try {
      const startMs = new Date(startTime).getTime();
      const endMs = new Date(endTime).getTime();
      const estDur = Math.max(0, Math.floor((endMs - startMs) / 60000));

      const totalLoops = repeat !== 'none' ? repeatCount : 1;

      for (let i = 0; i < totalLoops; i++) {
        let taskStart = new Date(startMs);
        let taskEnd = new Date(endMs);

        if (i > 0) {
          if (repeat === 'daily') {
            taskStart = addDays(taskStart, i);
            taskEnd = addDays(taskEnd, i);
          } else if (repeat === 'weekly') {
            taskStart = addWeeks(taskStart, i);
            taskEnd = addWeeks(taskEnd, i);
          }
        }

        let newStatus = taskToEdit && i === 0 ? taskToEdit.status : 'Pending' as const;
        
        if (taskToEdit && i === 0) {
           const timeChanged = new Date(taskToEdit.startTime).getTime() !== taskStart.getTime();
           if (timeChanged && (taskToEdit.status === 'Missed' || taskToEdit.status === 'Pending')) {
             newStatus = 'Rescheduled';
           }
        }

        const taskData = {
          title: totalLoops > 1 ? `${title} (Day ${i+1})` : title,
          description,
          category,
          priority,
          deadline: taskEnd.toISOString(),
          startTime: taskStart.toISOString(),
          endTime: taskEnd.toISOString(),
          estimatedDuration: estDur,
          status: newStatus,
          repeat
        };

        if (taskToEdit && i === 0) {
          await updateTask(taskToEdit.id, taskData);
        } else {
          await addTask(taskData);
        }
      }

      alert('Task(s) successfully created!');
      onClose();
    } catch (error) {
      console.error("Failed to add task:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <Card className="w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-navy dark:hover:text-white z-10">
          <X size={20} />
        </button>
        
        {!taskToEdit && (
          <div className="flex border-b dark:border-gray-800">
            <button
              onClick={() => setActiveTab('manual')}
              className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${activeTab === 'manual' ? 'bg-navy text-white dark:bg-gold dark:text-navy' : 'bg-gray-100 text-gray-500 dark:bg-gray-900 dark:text-gray-400'}`}
            >
              <CalendarDays size={16} /> Manual Create
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 ${activeTab === 'ai' ? 'bg-navy text-white dark:bg-gold dark:text-navy' : 'bg-gray-100 text-gray-500 dark:bg-gray-900 dark:text-gray-400'}`}
            >
              <Wand2 size={16} /> Auto-Schedule Wizard
            </button>
          </div>
        )}

        <div className="overflow-y-auto p-1">
          {activeTab === 'manual' ? (
            <div className="p-4">
              <CardHeader className="px-0 pt-0">
                <CardTitle>{taskToEdit ? 'Edit Task' : 'Configure Task Details'}</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <form id="add-task-form" onSubmit={handleManualSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">Task Title</Label>
                    <Input id="title" value={title} onChange={e => setTitle(e.target.value)} required placeholder="E.g., Complete UI mockups" />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Input id="description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Add details..." />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy dark:border-gray-700 dark:focus:ring-gold"
                        value={category}
                        onChange={e => setCategory(e.target.value as TaskCategory)}
                      >
                        <option value="Work">Work</option>
                        <option value="Study">Study</option>
                        <option value="Assignment">Assignment</option>
                        <option value="Project">Project</option>
                        <option value="Personal">Personal</option>
                        <option value="Free Time">Free Time</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>Priority</Label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy dark:border-gray-700 dark:focus:ring-gold"
                        value={priority}
                        onChange={e => setPriority(e.target.value as TaskPriority)}
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Start Time</Label>
                      <Input type="datetime-local" value={startTime} onChange={e => setStartTime(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>End Time</Label>
                      <Input type="datetime-local" value={endTime} onChange={e => setEndTime(e.target.value)} required />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2 border-t dark:border-gray-800">
                    <div className="space-y-2">
                      <Label>Repeat</Label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy dark:border-gray-700 dark:focus:ring-gold"
                        value={repeat}
                        onChange={e => setRepeat(e.target.value as any)}
                        disabled={!!taskToEdit}
                      >
                        <option value="none">None</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                      </select>
                    </div>
                    {repeat !== 'none' && !taskToEdit && (
                      <div className="space-y-2">
                        <Label>For how many times?</Label>
                        <Input type="number" min="2" max="30" value={repeatCount} onChange={e => setRepeatCount(parseInt(e.target.value))} required />
                      </div>
                    )}
                  </div>
                </form>
              </CardContent>
              <CardFooter className="flex justify-end gap-2 pt-6 px-0 pb-0">
                <Button variant="outline" onClick={onClose} type="button">Cancel</Button>
                <Button type="submit" form="add-task-form" isLoading={loading}>{taskToEdit ? 'Save Changes' : 'Create Task'}</Button>
              </CardFooter>
            </div>
          ) : (
            <div className="p-4">
              {wizardStep === 1 && (
                <div className="space-y-6">
                  <div className="text-center space-y-2 mt-4">
                    <Wand2 className="w-12 h-12 text-gold mx-auto" />
                    <h3 className="text-xl font-bold flex items-center justify-center gap-2">
                      What should we schedule? 
                      {features?.chronosPriorityMode && <span className="text-[10px] bg-gold text-navy px-2 py-0.5 rounded-full uppercase tracking-wider">Priority Mode Active</span>}
                    </h3>
                    <p className="text-sm text-gray-500">I looked at your profile and prepared these tailored suggestions.</p>
                  </div>
                  
                  {suggestionsLoading ? (
                    <div className="flex justify-center p-8"><Loader2 className="w-8 h-8 animate-spin text-gold" /></div>
                  ) : (
                    <div className="space-y-3">
                      {aiSuggestions.map((sug, i) => (
                        <button
                          key={i}
                          onClick={() => toggleAiTaskSelection(sug)}
                          className={`w-full text-left p-4 rounded-xl border-2 transition-colors font-medium text-navy dark:text-white ${
                            selectedAiTasks.includes(sug) ? 'border-gold bg-gold/10' : 'border-transparent bg-gray-50 dark:bg-gray-800 hover:border-gold/50'
                          }`}
                        >
                          {sug}
                        </button>
                      ))}
                      
                      {selectedAiTasks.filter(t => !aiSuggestions.includes(t)).map((custom, i) => (
                        <button
                          key={`custom-${i}`}
                          onClick={() => toggleAiTaskSelection(custom)}
                          className="w-full text-left p-4 rounded-xl border-2 border-gold bg-gold/10 font-medium text-navy dark:text-white flex justify-between items-center"
                        >
                          {custom} <X size={16} />
                        </button>
                      ))}

                      <div className="text-center text-sm font-bold text-gray-400">OR</div>
                      <div className="flex gap-2">
                        <Input placeholder="Type your own task..." value={customTaskInput} onChange={e => setCustomTaskInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddCustomAiTask()} />
                        <Button onClick={handleAddCustomAiTask} disabled={!customTaskInput.trim()}>Add</Button>
                      </div>
                    </div>
                  )}
                  
                  <div className="flex justify-end pt-4">
                    <Button onClick={() => setWizardStep(2)} disabled={selectedAiTasks.length === 0} className="w-full">Next ({selectedAiTasks.length} selected)</Button>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-6">
                  <div className="mt-4">
                    <h3 className="text-lg font-bold">Configure {selectedAiTasks.length} Tasks</h3>
                    <p className="text-sm text-gray-500">Set the priority for these tasks before scheduling.</p>
                  </div>
                  
                  <div className="space-y-6 overflow-y-auto max-h-[50vh] pr-2">
                    {selectedAiTasks.map((t, idx) => (
                      <div key={idx} className="p-4 border rounded-xl dark:border-gray-800 space-y-4">
                        <h4 className="font-bold text-navy dark:text-gold truncate">{t}</h4>
                        
                        <div className="space-y-2">
                          <Label>Priority Level</Label>
                          <select 
                            className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy dark:border-gray-700 dark:focus:ring-gold"
                            value={aiTaskConfigs[t]?.priority || 'Medium'}
                            onChange={e => setAiTaskConfigs(c => ({...c, [t]: {...c[t], priority: e.target.value as TaskPriority}}))}
                          >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Repeat</Label>
                            <select 
                              className="flex h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy dark:border-gray-700 dark:focus:ring-gold"
                              value={aiTaskConfigs[t]?.repeat || 'none'}
                              onChange={e => setAiTaskConfigs(c => ({...c, [t]: {...c[t], repeat: e.target.value as any}}))}
                            >
                              <option value="none">One time</option>
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                            </select>
                          </div>
                          {aiTaskConfigs[t]?.repeat !== 'none' && (
                            <div className="space-y-2">
                              <Label>Occurrences</Label>
                              <Input 
                                type="number" min="2" max="30" 
                                value={aiTaskConfigs[t]?.repeatCount || 2} 
                                onChange={e => setAiTaskConfigs(c => ({...c, [t]: {...c[t], repeatCount: parseInt(e.target.value)}}))} 
                                required 
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between pt-4">
                    <Button variant="outline" onClick={() => setWizardStep(1)}>Back</Button>
                    <Button onClick={handleAiSchedule} disabled={aiScheduleLoading} className="gap-2 bg-gold text-navy hover:bg-yellow-500">
                      {aiScheduleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles size={16} />}
                      Auto-Schedule Now
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};
