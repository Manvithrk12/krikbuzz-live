import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { AboutPage } from '@/pages/AboutPage';
import { AdminPage } from '@/pages/AdminPage';
import { AdminSystemPage } from '@/pages/AdminSystemPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LandingPage } from '@/pages/LandingPage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { MatchCentrePage } from '@/pages/MatchCentrePage';
import { PredictionsHistoryPage } from '@/pages/PredictionsHistoryPage';
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage';
import { SignupPage } from '@/pages/SignupPage';

function MatchRouteWrapper() {
  const { id } = useParams();
  return <MatchCentrePage matchId={id || 'demo'} />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MatchCentrePage matchId="demo" />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/matches/:id" element={<MatchRouteWrapper />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/predictions" element={<PredictionsHistoryPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/system" element={<AdminSystemPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/status" element={<DashboardPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
