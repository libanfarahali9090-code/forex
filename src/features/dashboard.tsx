import AdminDashboard from './adminDashboard';
import { useAuth } from './auth';
import TraderDashboard from './traderDashboard';

// Each dashboard opens with its own heading, so there is no page title here.
export default function Dashboard() {
  const { profile } = useAuth();
  return profile?.role === 'admin' ? <AdminDashboard /> : <TraderDashboard />;
}
