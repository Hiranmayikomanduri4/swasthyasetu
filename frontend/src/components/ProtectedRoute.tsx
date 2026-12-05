import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useVoiceLanguage } from '../context/VoiceLanguageContext';
import { UserRole } from '../types';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  redirectTo: string;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  redirectTo,
  children,
}) => {
  const { user, loading } = useAuth();
  const { t } = useVoiceLanguage();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FCFA] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-4 border-[#14B8A6]/30 border-t-[#0F766E] animate-spin" />
          <p className="text-sm font-medium text-[#64748B]">{t.common.verifyingSession}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const fallback = user.role === 'CITIZEN' ? '/citizen/home' : '/authority/dashboard';
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};
