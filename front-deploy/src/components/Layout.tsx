import { PasswordDialog } from '@/features/employees/PasswordDialog';
import { largePlant } from '@/demo/scenario';
import { useState, useLayoutEffect } from 'react';
import { scopeLabels, type Scope } from '@/hooks/access';
import clsx from 'clsx';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import {
  Users,
  ListChecks,
  Boxes,
  CalendarDays,
  Menu,
  Receipt,
  PackageCheck,
  Factory,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  PackageX,
  Search,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { isDemoMode } from '@/lib/api-client';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/lib/types/api';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/work',
    label: 'My work',
    icon: ListChecks,
    roles: ['Storekeeper', 'ProductionManager', 'QualityManager', 'LabTech', 'GeneralManager'],
  },
  {
    to: '/planning',
    label: 'Planning',
    icon: CalendarDays,
    roles: ['Storekeeper', 'ProductionManager', 'GeneralManager'],
  },
  { to: '/inventory', label: 'Inventory', icon: Boxes, roles: ['Storekeeper', 'GeneralManager'] },
  {
    to: '/production',
    label: 'Production',
    icon: Factory,
    roles: ['ProductionManager', 'GeneralManager'],
  },
  {
    to: '/lab',
    label: 'Lab / QC',
    icon: FlaskConical,
    roles: ['LabTech', 'QualityManager', 'GeneralManager'],
  },
  { to: '/approvals', label: 'Approvals', icon: ShieldCheck, roles: ['QualityManager'] },
  {
    to: '/quarantine',
    label: 'Quarantine & Scrap',
    icon: PackageX,
    roles: ['QualityManager', 'GeneralManager'],
  },
  {
    to: '/sales',
    label: 'Sales & customers',
    icon: Receipt,
    roles: ['Storekeeper', 'GeneralManager'],
  },
  { to: '/shipping', label: 'Shipping', icon: Truck, roles: ['Storekeeper', 'GeneralManager'] },
  { to: '/pallets', label: 'Pallets & dispatch', icon: PackageCheck, roles: ['Storekeeper'] },
  { to: '/recall', label: 'Lot recall', icon: Search, roles: ['QualityManager', 'GeneralManager'] },
  { to: '/overview', label: 'Overview', icon: LayoutDashboard, roles: ['GeneralManager'] },
  { to: '/employees', label: 'Employee access', icon: Users, roles: ['SuperAdmin'] },
  { to: '/traceability', label: 'Traceability', icon: Search, roles: ['GeneralManager'] },
];

const ROLE_LABELS: Record<UserRole, string> = {
  SuperAdmin: 'Super Admin',
  Storekeeper: 'Storekeeper',
  ProductionManager: 'Production Manager',
  LabTech: 'Lab Technician',
  QualityManager: 'Quality Manager',
  GeneralManager: 'General Manager',
};

export function AppLayout() {
  const location = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const back = location.state?.queue;
  const { user, logout } = useAuth();

  const visibleItems = NAV_ITEMS.filter(
    (item) => user?.role === 'SuperAdmin' || (user && item.roles.includes(user.role))
  );

  const [password, changePassword] = useState(false);
  const [open, toggle] = useState(false);
  return (
    <div className="workspace">
      <aside className="rail">
        <div className="brand">
          <img
            alt=""
            width="44"
            height="44"
            src="/favicon.svg"
            className="rounded-xl ring-1 ring-teal-300/30"
          />
          <div className="leading-none">
            <div className="text-xl tracking-[.15em] font-extrabold">QATRA</div>
            <div className="text-[10px] tracking-[.22em] text-teal-200 font-bold">BEVERAGES</div>
          </div>
          <button
            className="lg:hidden ml-auto p-2"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            <Menu />
          </button>
        </div>
        <nav aria-label="Workspace" className={clsx(!open && 'mobile-fold')}>
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => toggle(false)}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className={clsx('profile', !open && 'mobile-fold')}>
          <div className="min-w-0">
            <b className="block truncate">{user?.fullName}</b>
            <span>{user ? ROLE_LABELS[user.role] : ''}</span>
            {!isDemoMode && (
              <button
                className="mt-1 block text-xs text-teal-200 underline"
                onClick={() => changePassword(true)}
              >
                Change password
              </button>
            )}
          </div>
          <button aria-label="Logout" title="Logout" className="p-2" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      {password && <PasswordDialog close={() => changePassword(false)} />}
      <main className="min-w-0">
        <div className="mx-auto max-w-[1420px] p-4 sm:p-6 xl:p-9">
          {isDemoMode && (
            <p className="mb-5 text-xs font-medium text-teal-800">
              {largePlant ? 'Qatra · Large factory' : 'Qatra · Sample plant'} · Training data resets
              on reload.
            </p>
          )}
          <div key={location.pathname === '/work' ? 'work' : location.key}>
            {typeof back === 'string' && back.startsWith('/work?') && (
              <Link className="text-link mb-4" to={back}>
                ← Back to my work
              </Link>
            )}
            {!!user?.disabledWrites?.length && (
              <p className="notice mb-4">
                View only ·{' '}
                {user.disabledWrites.map((s) => scopeLabels[s as Scope] ?? s).join(' · ')}
              </p>
            )}
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
