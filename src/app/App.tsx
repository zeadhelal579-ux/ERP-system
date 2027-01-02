import { EmployeesPage } from '@/features/employees/EmployeesPage';
import { MyWorkPage } from '@/features/work/MyWorkPage';
import { Navigate, Route, Routes } from 'react-router-dom';
import { isDemoMode } from '@/lib/api-client';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/lib/types/api';
import { AppLayout } from '@/components/Layout';
import { RequireAuth } from './RequireAuth';
import { ProtectedRoute } from './ProtectedRoute';
import { LoginPage } from '@/features/auth/LoginPage';
import { SalesPage } from '@/features/operations/SalesPage';
import { InventoryPage } from '@/features/store/InventoryPage';
import { PlanningPage } from '@/features/planning/PlanningPage';
import { ProductionPage } from '@/features/production/ProductionPage';
import { LabPage } from '@/features/lab/LabPage';
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage';
import { QuarantinePage } from '@/features/quarantine/QuarantinePage';
import { ShippingPage } from '@/features/shipping/ShippingPage';
import { OverviewPage } from '@/features/reports/OverviewPage';
import { PalletPage } from '@/features/bottling/PalletPage';
import { RecallPage } from '@/features/bottling/RecallPage';
import { TraceabilityPage } from '@/features/reports/TraceabilityPage';

const ROLE_HOME: Record<UserRole, string> = {
  Storekeeper: '/inventory',
  ProductionManager: '/production',
  LabTech: '/lab',
  QualityManager: isDemoMode ? '/recall' : '/approvals',
  GeneralManager: '/overview',
  SuperAdmin: isDemoMode ? '/overview' : '/inventory',
};

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route element={<ProtectedRoute allowedRoles={['SuperAdmin']} />}>
            <Route path="/employees" element={<EmployeesPage />} />
          </Route>
          <Route path="/work" element={<MyWorkPage />} />
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['ProductionManager', 'GeneralManager', 'Storekeeper']}
              />
            }
          >
            <Route path="/planning" element={<PlanningPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Storekeeper', 'GeneralManager']} />}>
            <Route path="/sales" element={<SalesPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
          </Route>

          <Route
            element={<ProtectedRoute allowedRoles={['ProductionManager', 'GeneralManager']} />}
          >
            <Route path="/production" element={<ProductionPage />} />
          </Route>

          <Route
            element={
              <ProtectedRoute allowedRoles={['LabTech', 'QualityManager', 'GeneralManager']} />
            }
          >
            <Route path="/lab" element={<LabPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['QualityManager']} />}>
            <Route path="/approvals" element={<ApprovalsPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['QualityManager', 'GeneralManager']} />}>
            <Route path="/quarantine" element={<QuarantinePage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Storekeeper', 'GeneralManager']} />}>
            <Route path="/shipping" element={<ShippingPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Storekeeper']} />}>
            <Route path="/pallets" element={<PalletPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['QualityManager', 'GeneralManager']} />}>
            <Route path="/recall" element={<RecallPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['GeneralManager']} />}>
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/traceability" element={<TraceabilityPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
