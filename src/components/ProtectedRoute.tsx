import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export const ProtectedRoute: React.FC<{ children: React.ReactNode, requireOnboarded?: boolean }> = ({ children, requireOnboarded = false }) => {
  const { currentUser, userProfile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-navy">
        <Loader2 className="h-8 w-8 animate-spin text-navy dark:text-gold" />
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  // If we require the user to be onboarded (for dashboard) and they aren't, redirect to onboarding
  if (requireOnboarded && (!userProfile || !userProfile.isOnboarded)) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};
