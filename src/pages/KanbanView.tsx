import React, { useState } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { useTasks, type TaskStatus, type Task } from '../contexts/TaskContext';
import { DragDropContext, Droppable, Draggable, type DropResult } from 'react-beautiful-dnd';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Clock, Pencil, Trash2, LayoutDashboard, Calendar as CalendarIcon, Kanban } from 'lucide-react';
import { AddTaskModal } from '../components/AddTaskModal';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';

type DisplayColumn = 'To Do' | 'In Progress' | 'Completed' | 'Missed';

const COLUMNS: { id: DisplayColumn; color: string; bg: string; borderColor: string }[] = [
  { id: 'To Do', color: 'text-blue-500', bg: 'bg-blue-500/10', borderColor: 'border-blue-500/30' },
  { id: 'In Progress', color: 'text-gold', bg: 'bg-gold/10', borderColor: 'border-gold/30' },
  { id: 'Completed', color: 'text-green-500', bg: 'bg-green-500/10', borderColor: 'border-green-500/30' },
  { id: 'Missed', color: 'text-red-500', bg: 'bg-red-500/10', borderColor: 'border-red-500/30' }
];

const mapDisplayToStatus = (display: DisplayColumn): TaskStatus => {
  if (display === 'To Do') return 'Pending';
  if (display === 'In Progress') return 'In Progress';
  if (display === 'Completed') return 'Completed';
  return 'Missed';
};

const mapStatusToDisplay = (status: TaskStatus): DisplayColumn => {
  if (status === 'Pending') return 'To Do';
  if (status === 'In Progress') return 'In Progress';
  if (status === 'Completed') return 'Completed';
  return 'Missed'; // Both 'Missed' and 'Rescheduled'
};

export const KanbanView: React.FC = () => {
  const { tasks, updateTask, deleteTask } = useTasks();
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const navigate = useNavigate();

  const handleDragEnd = async (result: DropResult) => {
    if (!result.destination) return;
    
    const sourceCol = result.source.droppableId as DisplayColumn;
    const destCol = result.destination.droppableId as DisplayColumn;
    
    if (sourceCol === destCol) return; 

    const taskId = result.draggableId;
    const newStatus = mapDisplayToStatus(destCol);
    await updateTask(taskId, { status: newStatus });
  };

  const getProgress = (displayCol: DisplayColumn) => {
    if (displayCol === 'To Do') return 'w-0';
    if (displayCol === 'In Progress') return 'w-1/2';
    if (displayCol === 'Completed') return 'w-full';
    return 'w-full bg-red-500'; // Missed
  };

  const todayTasks = tasks.filter(t => new Date(t.deadline).toDateString() === new Date().toDateString());
  const completedToday = todayTasks.filter(t => t.status === 'Completed').length;

  return (
    <DashboardLayout>
      <div className="flex flex-col h-[calc(100vh-100px)] font-serif">
        <div className="mb-6 shrink-0">
          <h1 className="text-3xl font-bold text-navy dark:text-white font-serif">Kanban Board</h1>
          <p className="text-gray-500 font-sans">Organize your workflow and track progress.</p>
        </div>

        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-6 overflow-x-auto pb-4 flex-1 items-start">
            {COLUMNS.map((col) => {
              const columnTasks = tasks.filter(t => mapStatusToDisplay(t.status) === col.id);
              
              return (
                <div key={col.id} className="w-80 shrink-0 flex flex-col h-full max-h-full">
                  <div className={`mb-4 flex items-center justify-between border-b-2 pb-2 ${col.borderColor}`}>
                    <h3 className={`font-bold text-lg uppercase tracking-wider ${col.color}`}>{col.id}</h3>
                    <span className={`text-sm py-1 px-3 rounded-full font-bold ${col.bg} ${col.color}`}>
                      {columnTasks.length}
                    </span>
                  </div>
                  
                  <Droppable droppableId={col.id}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`flex-1 overflow-y-auto p-2 rounded-xl transition-colors ${
                          snapshot.isDraggingOver 
                            ? 'bg-navy/5 dark:bg-white/5' 
                            : 'bg-gray-50 dark:bg-navy-light/50'
                        }`}
                      >
                        {columnTasks.map((task, index) => (
                          <Draggable key={task.id} draggableId={task.id} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                style={provided.draggableProps.style}
                                className={`mb-4 ${snapshot.isDragging ? 'opacity-90 shadow-2xl scale-105' : ''}`}
                              >
                                <Card className="cursor-grab active:cursor-grabbing border-gray-200 dark:border-gray-800 bg-white dark:bg-navy-light overflow-hidden">
                                  {/* Thin Progress Bar */}
                                  <div className="h-1 w-full bg-gray-100 dark:bg-gray-800">
                                    <div className={`h-full bg-gold transition-all duration-300 ${getProgress(col.id)}`}></div>
                                  </div>

                                  <CardContent className="p-4 flex flex-col gap-3">
                                    <div className="flex justify-between items-start gap-2">
                                      <h4 className="font-bold text-base text-navy dark:text-white leading-tight font-serif">{task.title}</h4>
                                      <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                        task.priority === 'High' ? 'bg-red-500/20 text-red-600 dark:text-red-400' : 
                                        task.priority === 'Medium' ? 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400' : 
                                        'bg-green-500/20 text-green-700 dark:text-green-400'
                                      }`}>
                                        {task.priority}
                                      </div>
                                    </div>

                                    {task.category && (
                                      <div className="self-start px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300 font-sans font-medium border border-transparent dark:border-gray-700">
                                        {task.category}
                                      </div>
                                    )}

                                    {/* Missed / Rescheduled specialized UI */}
                                    {col.id === 'Missed' && (
                                      <div className="space-y-2 mt-1">
                                        <div className="bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs px-2 py-1 rounded font-bold uppercase tracking-wider flex items-center">
                                          <span className="mr-1">⚠️</span> Reason: Deadline Expired
                                        </div>
                                        {task.status === 'Rescheduled' && (
                                          <div className="bg-gold/10 border border-gold/30 text-gold text-xs px-2 py-1 rounded font-bold flex items-center shadow-inner">
                                            <span className="mr-1">🤖</span> AI Rescheduled to {format(new Date(task.startTime), 'HH:mm')}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between mt-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                                      <div className="flex items-center text-xs text-gray-500 dark:text-gray-400 font-sans font-medium bg-gray-50 dark:bg-navy px-2 py-1 rounded">
                                        <Clock size={12} className="mr-1.5 text-gold" />
                                        {format(new Date(task.startTime), 'MMM d, h:mm a')} - {format(new Date(task.endTime), 'h:mm a')}
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-400 hover:text-navy dark:hover:text-gold" onClick={() => setEditingTask(task)}>
                                          <Pencil size={14} />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-400 hover:text-red-500" onClick={() => deleteTask(task.id)}>
                                          <Trash2 size={14} />
                                        </Button>
                                      </div>
                                    </div>
                                    
                                    {col.id !== 'Completed' && col.id !== 'Missed' && (
                                      <Button 
                                        variant="outline" 
                                        className="w-full h-8 text-xs font-bold text-navy dark:text-gold border-gray-200 dark:border-gray-700 hover:bg-gold hover:text-navy hover:border-gold transition-colors mt-1 font-serif uppercase tracking-widest"
                                        onClick={() => navigate(`/focus/${task.id}`)}
                                      >
                                        Enter Focus Mode
                                      </Button>
                                    )}
                                  </CardContent>
                                </Card>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              )
            })}
          </div>
        </DragDropContext>

        {/* Footer Stats & View Switcher */}
        <div className="shrink-0 mt-4 bg-white dark:bg-navy-light border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center justify-between shadow-lg font-sans">
          <div className="flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 uppercase tracking-wider font-bold">Today's Progress</span>
              <span className="text-navy dark:text-white font-bold">{completedToday} / {todayTasks.length} Tasks Completed</span>
            </div>
            <div className="h-8 w-px bg-gray-200 dark:bg-gray-800 mx-2"></div>
            <div className="text-sm text-gray-500 font-serif italic hidden md:block">
              "Focus on the step in front of you."
            </div>
          </div>
          
          <div className="flex p-1 bg-gray-100 dark:bg-navy rounded-lg border border-gray-200 dark:border-gray-800">
            <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="text-gray-500 hover:text-navy dark:hover:text-gold">
              <LayoutDashboard size={16} className="mr-2" /> Timeline
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/kanban')} className="bg-white dark:bg-navy-light text-navy dark:text-gold shadow-sm font-bold">
              <Kanban size={16} className="mr-2" /> Kanban
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/calendar')} className="text-gray-500 hover:text-navy dark:hover:text-gold">
              <CalendarIcon size={16} className="mr-2" /> Calendar
            </Button>
          </div>
        </div>
      </div>

      {editingTask && (
        <AddTaskModal 
          isOpen={true} 
          onClose={() => setEditingTask(null)} 
          taskToEdit={editingTask} 
        />
      )}
    </DashboardLayout>
  );
};
