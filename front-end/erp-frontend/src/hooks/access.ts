// Keep the UI defaults aligned with the API. The server enforces every write.
import type { UserRole } from '@/lib/types/api';
export const scopeLabels = {
  stock: 'Receive, issue & adjust stock',
  staging: 'Stage & return picks',
  sales: 'Customers & material sales',
  dispatch: 'Pack, ship & dispatch',
  schedule: 'Products, recipes & schedules',
  production: 'Run lines & request materials',
  tests: 'Record lab results',
  release: 'Release batches & extend lots',
  recall: 'Holds & recall cases',
  quarantine: 'Quarantine decisions',
  rework: 'Approve rework',
};
export type Scope = keyof typeof scopeLabels;
export const scopes: Record<UserRole, Scope[]> = {
  Storekeeper: ['stock', 'staging', 'sales', 'dispatch'],
  ProductionManager: ['schedule', 'production'],
  LabTech: ['tests'],
  QualityManager: ['release', 'recall', 'quarantine'],
  GeneralManager: ['rework'],
  SuperAdmin: [],
};
export function allowed(user: { role: UserRole; disabledWrites?: string[] } | null, scope: Scope) {
  return (
    user?.role === 'SuperAdmin' ||
    (!!user && scopes[user.role]?.includes(scope) === true && !user.disabledWrites?.includes(scope))
  );
}
