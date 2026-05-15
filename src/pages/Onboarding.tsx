import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { motion, AnimatePresence } from 'framer-motion';

const professions = ['Student', 'Working Professional', 'Freelancer', 'Other'];

export const Onboarding: React.FC = () => {
  const [step, setStep] = useState(1);
  const [nickname, setNickname] = useState('');
  const [hobbies, setHobbies] = useState('');
  const [profession, setProfession] = useState('');
  const [fixedStartTime, setFixedStartTime] = useState('09:00');
  const [fixedEndTime, setFixedEndTime] = useState('17:00');
  const [dailyHours, setDailyHours] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { currentUser, refreshProfile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    }
  }, [currentUser, navigate]);

  const handleNext = () => {
    if (step === 1 && !nickname.trim()) {
      setError('Please enter a nickname');
      return;
    }
    if (step === 2 && !profession) {
      setError('Please select a profession');
      return;
    }
    setError('');
    setStep(s => s + 1);
  };

  const handleBack = () => {
    setError('');
    setStep(s => s - 1);
  };

  const handleComplete = async () => {
    if (!currentUser || !db) return;

    setLoading(true);
    try {
      await setDoc(doc(db, 'users', currentUser.uid, 'profile', 'profile'), {
        nickname,
        hobbies,
        profession,
        fixedStartTime,
        fixedEndTime,
        dailyHours,
        isOnboarded: true,
        createdAt: new Date()
      });
      await refreshProfile();
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Failed to save profile');
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="nickname">Nickname</Label>
              <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="What should we call you?" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hobbies">Hobbies (optional)</Label>
              <Input id="hobbies" value={hobbies} onChange={(e) => setHobbies(e.target.value)} placeholder="E.g. Reading, Gaming, Yoga" />
            </div>
          </motion.div>
        );
      case 2:
        return (
          <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {professions.map(p => (
                <div
                  key={p}
                  onClick={() => { setProfession(p); setError(''); }}
                  className={`p-4 border rounded-xl cursor-pointer text-center transition-all ${
                    profession === p ? 'border-gold bg-gold/10 dark:bg-gold/20' : 'border-gray-200 hover:border-navy dark:border-gray-700 dark:hover:border-gold'
                  }`}
                >
                  <span className={`font-medium ${profession === p ? 'text-navy dark:text-gold' : 'text-gray-700 dark:text-gray-300'}`}>
                    {p}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        );
      case 3:
        return (
          <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
            <p className="text-sm text-gray-500">What are your fixed hours for work or college?</p>
            <div className="space-y-2">
              <Label htmlFor="fixedStart">Start Time</Label>
              <Input id="fixedStart" type="time" value={fixedStartTime} onChange={(e) => setFixedStartTime(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fixedEnd">End Time</Label>
              <Input id="fixedEnd" type="time" value={fixedEndTime} onChange={(e) => setFixedEndTime(e.target.value)} />
            </div>
          </motion.div>
        );
      case 4:
        return (
          <motion.div key="step4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6 text-center">
            <div className="text-4xl font-bold text-navy dark:text-gold mb-4">
              {dailyHours} <span className="text-xl">hours</span>
            </div>
            <input
              type="range" min="1" max="16" value={dailyHours}
              onChange={(e) => setDailyHours(parseInt(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700 accent-navy dark:accent-gold"
            />
            <p className="text-sm text-gray-500">How much time do you plan to dedicate to scheduling flexible tasks daily?</p>
          </motion.div>
        );
      default:
        return null;
    }
  };

  const getStepTitle = () => {
    switch (step) {
      case 1: return "Let's get to know you!";
      case 2: return "What is your profession?";
      case 3: return "Fixed Work/College Hours";
      case 4: return "Flexible Scheduling Hours";
      default: return "";
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-navy p-4">
      <Card className="w-[500px] shadow-xl">
        <CardHeader>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-gray-500">Step {step} of 4</span>
            <div className="flex space-x-1">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className={`h-1.5 w-6 rounded-full ${i <= step ? 'bg-navy dark:bg-gold' : 'bg-gray-200 dark:bg-gray-700'}`} />
              ))}
            </div>
          </div>
          <CardTitle className="text-2xl text-navy dark:text-white">{getStepTitle()}</CardTitle>
        </CardHeader>
        <CardContent>
          {error && <div className="text-red-500 text-sm mb-4">{error}</div>}
          <div className="min-h-[200px]">
            <AnimatePresence mode="wait">
              {renderStep()}
            </AnimatePresence>
          </div>
        </CardContent>
        <CardFooter className="flex justify-between border-t p-6 mt-4">
          <Button variant="outline" onClick={handleBack} disabled={step === 1 || loading}>
            Back
          </Button>
          {step < 4 ? (
            <Button onClick={handleNext}>Next Step</Button>
          ) : (
            <Button onClick={handleComplete} isLoading={loading}>
              Complete Setup
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
};
