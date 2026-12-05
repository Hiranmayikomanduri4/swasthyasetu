import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { VoiceLanguageProvider } from './context/VoiceLanguageContext';
import { AuthorityLayout } from './layouts/AuthorityLayout';
import { CitizenLayout } from './layouts/CitizenLayout';
import { LandingPage } from './pages/LandingPage';
import { AuthorityAlertsPage } from './pages/authority/AuthorityAlertsPage';
import { AuthorityAnalyticsPage } from './pages/authority/AuthorityAnalyticsPage';
import { AuthorityDashboardPage } from './pages/authority/AuthorityDashboardPage';
import { AuthorityLoginPage } from './pages/authority/AuthorityLoginPage';
import { AuthorityMunicipalitiesPage } from './pages/authority/AuthorityMunicipalitiesPage';
import { AuthorityProfilePage } from './pages/authority/AuthorityProfilePage';
import { AuthorityReportsPage } from './pages/authority/AuthorityReportsPage';
import { AuthorityWardsPage } from './pages/authority/AuthorityWardsPage';
import { AuthorityWaterQualityPage } from './pages/authority/AuthorityWaterQualityPage';
import { CitizenAlertsPage } from './pages/citizen/CitizenAlertsPage';
import { CitizenFeedPage } from './pages/citizen/CitizenFeedPage';
import { CitizenHomePage } from './pages/citizen/CitizenHomePage';
import { CitizenLoginPage } from './pages/citizen/CitizenLoginPage';
import { CitizenMyReportsPage } from './pages/citizen/CitizenMyReportsPage';
import { CitizenProfilePage } from './pages/citizen/CitizenProfilePage';
import { CitizenRegisterPage } from './pages/citizen/CitizenRegisterPage';
import { CitizenReportPage } from './pages/citizen/CitizenReportPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <VoiceLanguageProvider>
        <BrowserRouter>
        <Routes>
          {/* Public Landing Page */}
          <Route path="/" element={<LandingPage />} />

          {/* Citizen Authentication */}
          <Route path="/citizen/login" element={<CitizenLoginPage />} />
          <Route path="/citizen/register" element={<CitizenRegisterPage />} />

          {/* Protected Citizen Application (5 Main Screens + Profile) */}
          <Route
            path="/citizen"
            element={
              <ProtectedRoute allowedRoles={['CITIZEN']} redirectTo="/citizen/login">
                <CitizenLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/citizen/home" replace />} />
            <Route path="home" element={<CitizenHomePage />} />
            <Route path="report" element={<CitizenReportPage />} />
            <Route path="feed" element={<CitizenFeedPage />} />
            <Route path="my-reports" element={<CitizenMyReportsPage />} />
            <Route path="alerts" element={<CitizenAlertsPage />} />
            <Route path="profile" element={<CitizenProfilePage />} />
          </Route>

          {/* Authority Authentication (No Public Registration) */}
          <Route path="/authority/login" element={<AuthorityLoginPage />} />

          {/* Protected Authority Dashboard */}
          <Route
            path="/authority"
            element={
              <ProtectedRoute allowedRoles={['AUTHORITY', 'ADMIN']} redirectTo="/authority/login">
                <AuthorityLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/authority/dashboard" replace />} />
            <Route path="dashboard" element={<AuthorityDashboardPage />} />
            <Route path="municipalities" element={<AuthorityMunicipalitiesPage />} />
            <Route path="wards" element={<AuthorityWardsPage />} />
            <Route path="reports" element={<AuthorityReportsPage />} />
            <Route path="analytics" element={<AuthorityAnalyticsPage />} />
            <Route path="water-quality" element={<AuthorityWaterQualityPage />} />
            <Route path="alerts" element={<AuthorityAlertsPage />} />
            <Route path="profile" element={<AuthorityProfilePage />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </BrowserRouter>
      </VoiceLanguageProvider>
    </AuthProvider>
  );
};

export default App;
