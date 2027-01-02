import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Layout from '../components/Layout';
import { Button, ErrorNote, Spinner } from '../components/ui';
import AnalysisFormPage from '../features/analysis/AnalysisForm';
import AnalysisPage from '../features/analysis/AnalysisPage';
import AnalysisView from '../features/analysis/AnalysisView';
import TemplatesPage from '../features/analysis/TemplatesPage';
import EventFormPage from '../features/news/EventForm';
import EventPage from '../features/news/EventPage';
import NewsPage from '../features/news/NewsPage';
import HistoryTradeFormPage from '../features/backtest/HistoryTradeForm';
import HistoryTradePage from '../features/backtest/HistoryTradePage';
import LabPage from '../features/backtest/LabPage';
import ProjectFormPage from '../features/backtest/ProjectForm';
import ProjectPage from '../features/backtest/ProjectPage';
import ChartPage from '../features/chart';
import CalculatorPage from '../features/calculator';
import { ProfilePage, SettingsPage } from '../features/account';
import { AuthShell, ForgotPasswordPage, LoginPage, ResetPasswordPage, useAuth } from '../features/auth';
import Dashboard from '../features/dashboard';
import JournalPage from '../features/journal/JournalPage';
import TradeFormPage from '../features/journal/TradeForm';
import TradePage from '../features/journal/TradePage';
import ReviewPage from '../features/journal/ReviewPage';
import BookFormPage from '../features/library/BookForm';
import BookPage from '../features/library/BookPage';
import LibraryPage from '../features/library/LibraryPage';
import EntryFormPage from '../features/personal/EntryForm';
import EntryPage from '../features/personal/EntryPage';
import PersonalPage from '../features/personal/PersonalPage';
import ActivityPage from '../features/admin/ActivityPage';
import ContentPage from '../features/admin/ContentPage';
import SystemPage from '../features/admin/SystemPage';
import LivePage from '../features/live/LivePage';
import GoalsPage from '../features/goals/GoalsPage';
import ReportsPage from '../features/reports/ReportsPage';
import PropFirmsPage from '../features/backtest/PropFirmsPage';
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

function AdminOnly({ page: Page }: { page: () => ReactNode }) {
  const { profile } = useAuth();
  return profile?.role === 'admin' ? <Page /> : <Navigate to="/" replace />;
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
        <Route path="today" element={<ReviewPage />} />
        <Route path="backtest" element={<LabPage />} />
        <Route path="backtest/new" element={<ProjectFormPage />} />
        <Route path="backtest/propfirms" element={<PropFirmsPage />} />
        <Route path="backtest/:id" element={<ProjectPage />} />
        <Route path="backtest/:id/edit" element={<ProjectFormPage />} />
        <Route path="backtest/:id/trades/new" element={<HistoryTradeFormPage />} />
        <Route path="backtest/:id/trades/:tradeId" element={<HistoryTradePage />} />
        <Route path="backtest/:id/trades/:tradeId/edit" element={<HistoryTradeFormPage />} />
        <Route path="live" element={<LivePage />} />
        <Route path="chart" element={<ChartPage />} />
        <Route path="calculator" element={<CalculatorPage />} />
        <Route path="news" element={<NewsPage />} />
        <Route path="news/new" element={<EventFormPage />} />
        <Route path="news/:id" element={<EventPage />} />
        <Route path="news/:id/edit" element={<EventFormPage />} />
        <Route path="analysis" element={<AnalysisPage />} />
        <Route path="analysis/new" element={<AnalysisFormPage />} />
        <Route path="analysis/templates" element={<TemplatesPage />} />
        <Route path="analysis/:id" element={<AnalysisView />} />
        <Route path="analysis/:id/edit" element={<AnalysisFormPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="library/new" element={<BookFormPage />} />
        <Route path="library/:id" element={<BookPage />} />
        <Route path="library/:id/edit" element={<BookFormPage />} />
        <Route path="personal" element={<PersonalPage />} />
        <Route path="personal/new" element={<EntryFormPage />} />
        <Route path="personal/:id" element={<EntryPage />} />
        <Route path="personal/:id/edit" element={<EntryFormPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="admin/traders" element={<AdminOnly page={TradersPage} />} />
        <Route path="admin/content" element={<AdminOnly page={ContentPage} />} />
        <Route path="admin/activity" element={<AdminOnly page={ActivityPage} />} />
        <Route path="admin/system" element={<AdminOnly page={SystemPage} />} />
        <Route path="*" element={<p className="text-sm text-muted">Page not found. <Link to="/" className="text-accent">Go to dashboard</Link></p>} />
      </Route>
    </Routes>
  );
}
