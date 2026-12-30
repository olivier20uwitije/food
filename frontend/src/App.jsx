import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { roleHome } from './utils/format';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './components/DashboardLayout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import StudentOverview from './pages/student/StudentOverview';
import MealCard from './pages/student/MealCard';
import MealHistory from './pages/student/MealHistory';
import Assistant from './pages/student/Assistant';
import Profile from './pages/student/Profile';
import StaffScanner from './pages/staff/StaffScanner';
import StaffRecords from './pages/staff/StaffRecords';
import AdminOverview from './pages/admin/AdminOverview';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminStudents from './pages/admin/AdminStudents';
import AdminStaff from './pages/admin/AdminStaff';
import AdminStockManagers from './pages/admin/AdminStockManagers';
import AdminPackages from './pages/admin/AdminPackages';
import AdminPayments from './pages/admin/AdminPayments';
import AdminMeals from './pages/admin/AdminMeals';
import AdminAnnouncements from './pages/admin/AdminAnnouncements';
import AdminKnowledge from './pages/admin/AdminKnowledge';
import AdminAudit from './pages/admin/AdminAudit';
import StockDashboard from './pages/stock/StockDashboard';
import StockItems from './pages/stock/StockItems';
import StockMovements from './pages/stock/StockMovements';
import StockPurchases from './pages/stock/StockPurchases';
import StockSuppliers from './pages/stock/StockSuppliers';
import StockAlerts from './pages/stock/StockAlerts';
import StockReports from './pages/stock/StockReports';

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={roleHome(user.role)} replace />;
  return children;
}

function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? roleHome(user.role) : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route path="/app" element={<RoleRedirect />} />

      <Route
        path="/student"
        element={
          <ProtectedRoute roles={['student']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StudentOverview />} />
        <Route path="meal-card" element={<MealCard />} />
        <Route path="history" element={<MealHistory />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route
        path="/staff"
        element={
          <ProtectedRoute roles={['staff']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StaffScanner />} />
        <Route path="records" element={<StaffRecords />} />
      </Route>

      <Route
        path="/stock"
        element={
          <ProtectedRoute roles={['stock_manager']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StockDashboard />} />
        <Route path="items" element={<StockItems />} />
        <Route path="movements" element={<StockMovements />} />
        <Route path="purchases" element={<StockPurchases />} />
        <Route path="suppliers" element={<StockSuppliers />} />
        <Route path="alerts" element={<StockAlerts />} />
        <Route path="reports" element={<StockReports />} />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['admin']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="analytics" element={<AdminAnalytics />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="staff" element={<AdminStaff />} />
        <Route path="stock-managers" element={<AdminStockManagers />} />
        <Route path="packages" element={<AdminPackages />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="meals" element={<AdminMeals />} />
        <Route path="announcements" element={<AdminAnnouncements />} />
        <Route path="knowledge" element={<AdminKnowledge />} />
        <Route path="audit" element={<AdminAudit />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
