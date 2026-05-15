import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTasks, type TaskCategory, type TaskPriority } from '../contexts/TaskContext';
import { getGroqClient, DEFAULT_GROQ_MODEL } from '../lib/groq';
import { MessageSquare, X, Send, Bot, User as UserIcon } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';

interface Message {
  role: 'user' | 'model';
  text: string;
  isStreaming?: boolean;
}

export const ChronosChat: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', text: 'Hello! I am Chronos, your AI assistant. How can I help you manage your time today?' }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const { userProfile } = useAuth();
  const { tasks, addTask } = useTasks();

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !userProfile) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMessage }]);
    setIsTyping(true);

    try {
      const groq = getGroqClient();
      if (!groq) throw new Error("Groq not configured");

      // Build context
      const todayTasks = tasks.filter(t => new Date(t.deadline).toDateString() === new Date().toDateString());
      const tasksContext = todayTasks.map(t => `- ${t.title} (${t.status}) at ${format(new Date(t.deadline), 'HH:mm')}`).join('\n');
      
      const systemPrompt = `
You are Chronos, an elite AI Smart Schedule Planner.
User Profile: Profession: ${userProfile.profession}, Working Hours: ${userProfile.dailyHours || 8}, Fixed Hours: ${userProfile.fixedStartTime} - ${userProfile.fixedEndTime}.
Hobbies: ${userProfile.hobbies || ''}.
Today's Tasks:
${tasksContext || 'No tasks yet.'}

You can analyze their schedule, give advice, and IF the user asks to add a task, you MUST reply with a JSON block at the END of your message wrapped in \`\`\`json ... \`\`\`.
Format:
\`\`\`json
{
  "action": "add_task",
  "task": {
    "title": "Task Title",
    "description": "Short desc",
    "category": "Work",
    "priority": "Medium",
    "deadline": "YYYY-MM-DDTHH:mm:ss.sssZ",
    "estimatedDuration": 60
  }
}
\`\`\`
Ensure the JSON is strictly valid. Do not use JSON if you are just conversing.
`;

      const apiMessages = [
        { role: 'system' as const, content: systemPrompt },
        ...messages.slice(1).map(m => ({ 
          role: (m.role === 'model' ? 'assistant' : 'user') as 'assistant'|'user', 
          content: m.text 
        })),
        { role: 'user' as const, content: userMessage }
      ];

      const stream = await groq.chat.completions.create({
        messages: apiMessages,
        model: DEFAULT_GROQ_MODEL,
        stream: true,
      });
      
      setMessages(prev => [...prev, { role: 'model', text: '', isStreaming: true }]);
      
      let fullResponseText = '';
      for await (const chunk of stream) {
        const chunkText = chunk.choices[0]?.delta?.content || '';
        if (chunkText) {
          fullResponseText += chunkText;
          setMessages(prev => {
            const newMessages = [...prev];
            const lastMsg = newMessages[newMessages.length - 1];
            lastMsg.text = fullResponseText;
            return newMessages;
          });
        }
      }

      setMessages(prev => {
        const newMessages = [...prev];
        const lastMsg = newMessages[newMessages.length - 1];
        lastMsg.isStreaming = false;
        return newMessages;
      });

      // Parse JSON for actions
      const jsonMatch = fullResponseText.match(/```json\n([\s\S]*?)\n```/);
      if (jsonMatch && jsonMatch[1]) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          if (parsed.action === 'add_task' && parsed.task) {
            await addTask({
              title: parsed.task.title,
              description: parsed.task.description || '',
              category: (parsed.task.category as TaskCategory) || 'Work',
              priority: (parsed.task.priority as TaskPriority) || 'Medium',
              deadline: parsed.task.deadline || new Date().toISOString(),
              startTime: parsed.task.deadline || new Date().toISOString(),
              endTime: new Date(new Date(parsed.task.deadline || new Date()).getTime() + (parsed.task.estimatedDuration || 60) * 60000).toISOString(),
              estimatedDuration: parsed.task.estimatedDuration || 60,
              status: 'Pending',
              repeat: 'none'
            });
            
            // Append an internal message confirming it
            setMessages(prev => [...prev, { role: 'model', text: `*(I've added "${parsed.task.title}" to your schedule!)*` }]);
          }
        } catch (e) {
          console.error("Failed to parse AI action JSON", e);
        }
      }

    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'model', text: 'Sorry, I encountered an error. Please check your API configuration.' }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      {/* Floating Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-6 right-6 w-14 h-14 bg-navy text-gold dark:bg-gold dark:text-navy rounded-full shadow-2xl flex items-center justify-center hover:scale-110 transition-transform z-50"
          >
            <MessageSquare size={24} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Sidebar */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
            className="fixed top-0 right-0 w-96 h-full bg-white dark:bg-navy border-l dark:border-gray-800 shadow-2xl flex flex-col z-50"
          >
            <div className="p-4 border-b dark:border-gray-800 flex justify-between items-center bg-navy text-white dark:bg-gold dark:text-navy">
              <div className="flex items-center gap-2">
                <Bot size={24} />
                <h3 className="font-bold text-lg">Chronos AI</h3>
              </div>
              <button onClick={() => setIsOpen(false)} className="p-1 hover:bg-white/20 rounded">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex max-w-[80%] gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      msg.role === 'user' ? 'bg-navy dark:bg-gold text-white dark:text-navy' : 'bg-gray-200 dark:bg-gray-800 text-navy dark:text-white'
                    }`}>
                      {msg.role === 'user' ? <UserIcon size={16} /> : <Bot size={16} />}
                    </div>
                    <div className={`p-3 rounded-2xl text-sm ${
                      msg.role === 'user' 
                        ? 'bg-navy text-white dark:bg-gold dark:text-navy rounded-tr-none' 
                        : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 rounded-tl-none'
                    }`}>
                      {/* Strip out the JSON block from UI */}
                      {msg.text.replace(/```json\n[\s\S]*?\n```/, '')}
                      {msg.isStreaming && <span className="inline-block w-1.5 h-4 ml-1 bg-current animate-pulse align-middle"></span>}
                    </div>
                  </div>
                </div>
              ))}
              {isTyping && messages[messages.length - 1]?.role === 'user' && (
                <div className="flex justify-start">
                  <div className="flex gap-2 flex-row">
                    <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 flex items-center justify-center shrink-0 text-navy dark:text-white">
                      <Bot size={16} />
                    </div>
                    <div className="p-4 rounded-2xl bg-gray-100 dark:bg-gray-800 rounded-tl-none flex items-center gap-1">
                      <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t dark:border-gray-800 bg-gray-50 dark:bg-navy-light">
              <form onSubmit={handleSend} className="flex gap-2">
                <Input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Ask Chronos to schedule..."
                  className="bg-white dark:bg-navy"
                  disabled={isTyping}
                />
                <Button type="submit" size="icon" disabled={!input.trim() || isTyping}>
                  <Send size={18} />
                </Button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
