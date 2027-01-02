// Practice employee access edits in an isolated, password-free roster.
import { scopes, type Scope } from '@/hooks/access';
import { largePlant } from './scenario';
const roles = Object.entries(scopes).map(([name, scopes], i) => ({ id: i + 1, name, scopes }));
const employees = Array.from({ length: largePlant ? 180 : 12 }, (_, i) => {
  const role = roles[i ? (i - 1) % 5 : 5];
  const first = [
    'Nour',
    'Omar',
    'Mariam',
    'Youssef',
    'Ziad',
    'Salma',
    'Hassan',
    'Farah',
    'Nada',
    'Amr',
    'Hana',
    'Hany',
  ];
  const last = [
    'Ali',
    'Kamal',
    'Saeed',
    'Mostafa',
    'Adel',
    'Sherif',
    'Mahmoud',
    'Farouk',
    'Mohamed',
    'Hassan',
    'Hamdy',
    'Fahmy',
    'Salah',
    'Amin',
    'Khaled',
  ];
  return {
    id: i + 1,
    roleId: role.id,
    version: 0,
    username: 'staff' + (i + 100),
    fullName: i ? first[i % 12] + ' ' + last[Math.floor(i / 12)] : 'Training Administrator',
    active: i % 13 !== 12,
    disabledWrites: i % 4 === 1 ? role.scopes.slice(0, 1) : [],
  };
});
const changes: { id: number; actor: string; timestamp: string; action: string; details: string }[] =
  [];
export function staff(
  path: string,
  x?: {
    username: string;
    fullName: string;
    roleId: number;
    version: number;
    active: boolean;
    disabledWrites: Scope[];
    reason: string;
  }
) {
  if (!x) return { currentId: 1, roles, employees, changes: changes.slice(0, 100) };
  const role = roles.find((r) => r.id === x.roleId);
  if (!role || x.disabledWrites.some((s) => !role.scopes.includes(s)))
    throw Error('Check the department and permissions.');
  const create = path === '/auth/register';
  const row = employees.find((e) => e.id === Number(path.split('/')[2]));
  if (create) {
    if (
      !x.username.trim() ||
      !x.fullName.trim() ||
      employees.some((e) => e.username.toLowerCase() === x.username.trim().toLowerCase())
    )
      throw Error('Enter a name and a unique username.');
    employees.unshift({
      id: employees.length + 1,
      roleId: role.id,
      version: 0,
      username: x.username.trim(),
      fullName: x.fullName.trim(),
      active: true,
      disabledWrites: x.disabledWrites,
    });
  } else {
    if (!row || row.id === 1 || x.version !== row.version || !x.reason.trim())
      throw Error('Review the employee and reason.');
    Object.assign(row, {
      active: x.active,
      roleId: x.roleId,
      version: x.version + 1,
      disabledWrites: x.disabledWrites,
    });
  }
  changes.unshift({
    id: changes.length + 1,
    actor: 'Training Administrator',
    timestamp: new Date().toISOString(),
    action: create ? 'Employee_Created' : 'Employee_Access',
    details: [
      row?.username ?? x.username,
      role.name,
      x.active === false ? 'Suspended' : 'Active',
      ...x.disabledWrites,
      x.reason,
    ]
      .filter(Boolean)
      .join(' · '),
  });
  return true;
}
export function preview(token: string) {
  if (!token.startsWith('employee-')) return;
  const row = employees.find((e) => e.id === Number(token.slice(9)));
  if (!row?.active) return;
  return {
    fullName: row.fullName,
    userId: row.id,
    disabledWrites: row.disabledWrites,
    role: roles.find((r) => r.id === row.roleId)?.name,
  };
}
export function operation(path: string): Scope | undefined {
  if (path.startsWith('/recalls') || path.endsWith('/hold')) return 'recall';
  if (path.startsWith('/bottling/') || path.startsWith('/shipping/')) return 'dispatch';
  if (path.startsWith('/planning/')) {
    if (/\/(stage|reverse)$/.test(path)) return 'staging';
    return /\/(orders|recipes)$/.test(path) ? 'schedule' : 'production';
  }
  if (path.startsWith('/lab/')) return 'tests';
  if (path.startsWith('/manager/') || path.endsWith('/extend')) return 'release';
  if (path.startsWith('/scrap/')) return path.includes('approve-rework') ? 'rework' : 'quarantine';
  if (path.startsWith('/production/') || path === '/operations/requests') return 'production';
  if (path === '/operations/products') return 'schedule';
  if (path === '/operations/customers' || path === '/operations/sales') return 'sales';
  if (path.startsWith('/store/') || path.startsWith('/operations/')) return 'stock';
}
