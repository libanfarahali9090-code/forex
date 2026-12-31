import { PageHeader } from '../components/ui';
import AdminDashboard from './adminDashboard';
import { useAuth } from './auth';
import TraderDashboard from './traderDashboard';

export default function Dashboard() {
  const { profile } = useAuth();
  return (
    <>
      <PageHeader title={profile?.role === 'admin' ? 'Admin dashboard' : `Welcome, ${profile?.full_name || 'trader'}`} />
      {profile?.role === 'admin' ? <AdminDashboard /> : <TraderDashboard />}
    </>
  );
}
