import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { Login } from './pages/Login';
import { SignUp } from './pages/SignUp';
import { Onboarding } from './pages/Onboarding';
import { Dashboard } from './pages/Dashboard';
import { KanbanView } from './pages/KanbanView';
import { CalendarView } from './pages/CalendarView';
import { FocusMode } from './pages/FocusMode';
import { Analytics } from './pages/Analytics';
import { Settings } from './pages/Settings';
import { TaskProvider } from './contexts/TaskContext';
import { ProtectedRoute } from './components/ProtectedRoute';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <TaskProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            
            <Route 
              path="/focus/:taskId" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <FocusMode />
                </ProtectedRoute>
              } 
            />

            <Route 
              path="/analytics" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <Analytics />
                </ProtectedRoute>
              } 
            />
            
            <Route 
              path="/onboarding" 
              element={
                <ProtectedRoute>
                  <Onboarding />
                </ProtectedRoute>
              } 
            />

            <Route 
              path="/settings" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <Settings />
                </ProtectedRoute>
              } 
            />
            
            <Route 
              path="/" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <Dashboard />
                </ProtectedRoute>
              } 
            />

            <Route 
              path="/kanban" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <KanbanView />
                </ProtectedRoute>
              } 
            />

            <Route 
              path="/calendar" 
              element={
                <ProtectedRoute requireOnboarded={true}>
                  <CalendarView />
                </ProtectedRoute>
              } 
            />
            
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        </TaskProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
