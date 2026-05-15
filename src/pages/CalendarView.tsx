import React, { useState } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { useTasks } from '../contexts/TaskContext';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { AddTaskModal } from '../components/AddTaskModal';
import { Button } from '../components/ui/button';
import { Plus } from 'lucide-react';

const locales = {
  'en-US': enUS,
}

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
})

export const CalendarView: React.FC = () => {
  const { tasks } = useTasks();
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Convert tasks to react-big-calendar events format
  const events = tasks.map(task => {
    const start = new Date(task.startTime);
    const end = task.endTime ? new Date(task.endTime) : new Date(start.getTime() + task.estimatedDuration * 60000);
    return {
      id: task.id,
      title: task.title,
      start,
      end,
      allDay: false,
      resource: task
    }
  });

  // Custom styling for events based on priority
  const eventStyleGetter = (event: any) => {
    let backgroundColor = '#0A1628'; // Navy
    if (event.resource.priority === 'High') backgroundColor = '#ef4444';
    else if (event.resource.priority === 'Medium') backgroundColor = '#f59e0b';
    else if (event.resource.priority === 'Low') backgroundColor = '#22c55e';
    
    // Use gold for completed tasks
    if (event.resource.status === 'Completed') backgroundColor = '#F5C842';

    return {
      style: {
        backgroundColor,
        borderRadius: '4px',
        opacity: 0.9,
        color: event.resource.status === 'Completed' ? '#0A1628' : 'white',
        border: 'none',
        display: 'block'
      }
    };
  };

  return (
    <DashboardLayout>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-navy dark:text-white">Calendar</h1>
          <p className="text-gray-500">Your schedule at a glance.</p>
        </div>
        <Button className="gap-1" onClick={() => setIsModalOpen(true)}>
          <Plus size={16} /> Add Task
        </Button>
      </div>

      <div className="bg-white dark:bg-navy-light p-6 rounded-xl border dark:border-gray-800 shadow-sm h-[calc(100vh-220px)]">
        <Calendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          style={{ height: '100%', fontFamily: 'inherit' }}
          eventPropGetter={eventStyleGetter}
          className="dark:text-white"
        />
      </div>
      
      <AddTaskModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </DashboardLayout>
  );
};
