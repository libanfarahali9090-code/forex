import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Layout from '../components/Layout';
import { Button, ErrorNote, Spinner } from '../components/ui';
import { ProfilePage, SettingsPage } from '../features/account';
import { AuthShell, ForgotPasswordPage, LoginPage, ResetPasswordPage, useAuth } from '../features/auth';
import Dashboard from '../features/dashboard';
import JournalPage from '../features/journal/JournalPage';
import TradeFormPage from '../features/journal/TradeForm';
import TradePage from '../features/journal/TradePage';
import TradersPage from '../features/traders';

// Navigation guards only. Real enforcement is row level security in the database.
function Protected() {
  const { session, profile, loading, error, signOut, refresh } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) {
    return (
      <AuthShell title="Something went wrong">
        <ErrorNote>{error || 'Your profile could not be found.'}</ErrorNote>
        <div className="mt-4 grid gap-2">
          <Button onClick={refresh}>Try again</Button>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </div>
      </AuthShell>
    );
  }
  if (profile.status !== 'active') {
    return (
      <AuthShell title={profile.status === 'suspended' ? 'Account suspended' : 'Awaiting activation'}>
        <p className="mb-4 text-sm text-muted">Contact your administrator to restore access.</p>
        <Button variant="secondary" onClick={signOut} className="w-full">Sign out</Button>
      </AuthShell>
    );
  }
  return <Layout />;
}

function AdminOnly() {
  const { profile } = useAuth();
  return profile?.role === 'admin' ? <TradersPage /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<Protected />}>
        <Route index element={<Dashboard />} />
        <Route path="journal" element={<JournalPage />} />
        <Route path="journal/new" element={<TradeFormPage />} />
        <Route path="journal/:id" element={<TradePage />} />
        <Route path="journal/:id/edit" element={<TradeFormPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="admin/traders" element={<AdminOnly />} />
        <Route path="*" element={<p className="text-sm text-muted">Page not found. <Link to="/" className="text-accent">Go to dashboard</Link></p>} />
      </Route>
    </Routes>
  );
}
