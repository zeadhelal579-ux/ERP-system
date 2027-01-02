// Manage a department role, individual write restrictions and access history.
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { useState, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { UserPlus, ShieldCheck, History, Users } from 'lucide-react';
import { apiClient, isDemoMode, unwrap } from '@/lib/api-client';
import type { ApiResponse, UserRole } from '@/lib/types/api';
import { scopeLabels, type Scope } from '@/hooks/access';
import { Dialog, Feedback, Filter, Segments } from '../operations/Controls';
import { stamp, matches } from '../operations/api';

type Role = { id: number; name: UserRole; scopes: Scope[] };
type Employee = {
  id: number;
  username: string;
  fullName: string;
  active: boolean;
  roleId: number;
  version: number;
  disabledWrites: Scope[];
};
type Directory = {
  employees: Employee[];
  currentId: number;
  roles: Role[];
  changes: { id: number; action: string; timestamp: string; actor: string; details: string }[];
};
const label = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2');
export function EmployeesPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  async function preview(id: number) {
    try {
      await login('employee-' + id, '');
      navigate('/', { replace: true });
    } catch {
      notice('Cannot open this training account.');
    }
  }
  const query = useQuery({
    queryKey: ['employees'],
    queryFn: ({ signal }) =>
      unwrap(apiClient.get<ApiResponse<Directory>>('/employees', { signal })),
    staleTime: 0,
  });
  const { employees = [], roles = [], changes = [], currentId } = query.data ?? {};
  const [term, search] = useState(''),
    [role, filter] = useState(''),
    [status, set] = useState('All'),
    [message, notice] = useState(''),
    [limit, more] = useState(24);
  const [edit, select] = useState<Employee | null | undefined>();
  const rows = employees.filter(
    (e) =>
      (!role || String(e.roleId) === role) &&
      matches(term, e.username, e.fullName) &&
      (status === 'All' ||
        (status === 'Active'
          ? e.active
          : status === 'Suspended'
            ? !e.active
            : e.active && e.disabledWrites.length))
  );
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>Employee access</h1>
          <p>Assign a department and choose what each person can change.</p>
        </div>
        <button className="primary" disabled={!roles.length} onClick={() => select(null)}>
          <UserPlus size={18} />
          Add employee
        </button>
      </header>
      {isDemoMode && (
        <p className="notice">
          Use Try role to see this employee’s workspace. Log out to return to the role picker.
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <div className="metrics">
        {[
          ['Employees', employees.length, Users],
          ['Active', employees.filter((e) => e.active).length, ShieldCheck],
          [
            'Restricted',
            employees.filter((e) => e.active && e.disabledWrites.length).length,
            Users,
          ],
          ['Suspended', employees.filter((e) => !e.active).length, History],
        ].map(([name, n, icon]) => {
          const Icon = icon as typeof Users;
          return (
            <button
              aria-pressed={status === (name === 'Employees' ? 'All' : name)}
              key={String(name)}
              onClick={() => {
                search('');
                filter('');
                set(name === 'Employees' ? 'All' : String(name));
              }}
            >
              <Icon size={18} />
              <span>{String(name)}</span>
              <strong>{String(n)}</strong>
            </button>
          );
        })}
      </div>
      <details className="panel p-4">
        <summary className="text-link cursor-pointer">
          Access history · {changes.length} latest changes
        </summary>
        {!changes.length && <p className="notice">No changes yet.</p>}
        {changes.map((c) => (
          <article key={c.id} className="border-t py-3 text-sm break-words">
            <b>
              {c.actor} · {c.action.replace('_', ' ')}
            </b>
            <small>{stamp(c.timestamp)}</small>
            <p>{c.details}</p>
          </article>
        ))}
      </details>
      <section className="panel">
        <div className="toolbar">
          <Filter placeholder="Name or username" value={term} set={search} />
          <select
            className="control"
            aria-label="Filter department"
            value={role}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All departments</option>
            {roles.map((r) => (
              <option value={r.id} key={r.id}>
                {label(r.name)}
              </option>
            ))}
          </select>
          <Segments
            active={status}
            set={set}
            items={['All', 'Active', 'Restricted', 'Suspended']}
          />
        </div>
        <Feedback
          query={query}
          empty={!rows.length ? 'No matching staff. Try a different name or department.' : ''}
        />
        {rows.slice(0, limit).map((e) => {
          const r = roles.find((r) => r.id === e.roleId);
          return (
            <article key={e.id} className="record">
              <div className="break-words">
                <b>{e.fullName}</b>
                <small>@{e.username}</small>
              </div>
              <div>
                {label(r?.name ?? 'Unknown')}
                <small>
                  {e.disabledWrites.length
                    ? 'View only · ' + e.disabledWrites.map((s) => scopeLabels[s]).join(', ')
                    : 'Full role access'}
                </small>
              </div>
              <div>
                <span className={e.active ? 'flag' : 'flag danger'}>
                  {e.active ? 'Active' : 'Suspended'}
                </span>
              </div>
              <div>
                {e.id === currentId ? (
                  <small>Your account</small>
                ) : (
                  <div className="actions">
                    <button className="secondary" onClick={() => select(e)}>
                      Edit access
                    </button>
                    {isDemoMode && e.active && r?.name !== 'SuperAdmin' && (
                      <button className="text-link" onClick={() => void preview(e.id)}>
                        Try role
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
        {rows.length > limit && (
          <button className="secondary m-4" onClick={() => more(limit + 24)}>
            Show more employees
          </button>
        )}
      </section>
      {edit !== undefined && (
        <Editor
          employee={edit}
          roles={roles}
          close={() => select(undefined)}
          done={() => {
            notice(edit ? 'Access updated for ' + edit.username : 'Employee created');
            select(undefined);
            void query.refetch();
          }}
        />
      )}
    </div>
  );
}
function Editor({
  employee: e,
  roles,
  close,
  done,
}: {
  employee: Employee | null;
  roles: Role[];
  close: () => void;
  done: () => void;
}) {
  const [role, choose] = useState(
    roles.find((r) => (e ? r.id === e.roleId : r.name === 'Storekeeper')) ?? roles[0]
  );
  const [disabled, restrict] = useState(e?.disabledWrites ?? []);
  const [active, toggle] = useState(e?.active ?? true);
  const ref = useRef<HTMLFormElement>(null);
  const mutation = useMutation({
    mutationFn: async () => {
      const form = new FormData(ref.current!);
      const access = { roleId: role.id, disabledWrites: disabled };
      if (e)
        await apiClient.post('/employees/' + e.id + '/access', {
          ...access,
          active,
          version: e.version,
          reason: form.get('reason'),
        });
      else
        await apiClient.post('/auth/register', {
          ...access,
          fullName: form.get('name'),
          username: form.get('username'),
          password: form.get('password'),
        });
    },
    onSuccess: done,
  });
  return (
    <Dialog
      title={e ? 'Edit access · ' + e.fullName : 'Add employee'}
      close={close}
      busy={mutation.isPending}
    >
      <form
        ref={ref}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        {!e && (
          <>
            <label className="field">
              Full name
              <input className="control" name="name" required maxLength={100} />
            </label>
            <label className="field">
              Username
              <input
                className="control"
                name="username"
                autoComplete="off"
                required
                maxLength={50}
              />
            </label>
            {!isDemoMode && (
              <label className="field">
                Initial password
                <input
                  type="password"
                  name="password"
                  className="control"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                />
                <small>12–128 characters, at least 5 different characters.</small>
              </label>
            )}
          </>
        )}
        <label className="field">
          Department role
          <select
            className="control"
            value={role.id}
            onChange={(ev) => {
              choose(roles.find((r) => String(r.id) === ev.target.value)!);
              restrict([]);
            }}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {label(r.name)}
              </option>
            ))}
          </select>
        </label>
        {role.name === 'SuperAdmin' ? (
          <p className="notice danger">
            Administrator · Full access to every department and employee account.
          </p>
        ) : (
          <fieldset>
            <legend className="font-semibold">Allowed actions</legend>
            <p className="text-sm text-slate-600">Unchecked actions are view only.</p>
            {role.scopes.map((s) => (
              <label className="flex gap-3 py-2" key={s}>
                <input
                  className="accent-teal-700 w-5"
                  type="checkbox"
                  checked={!disabled.includes(s)}
                  onChange={() =>
                    restrict(
                      disabled.includes(s) ? disabled.filter((x) => x !== s) : [...disabled, s]
                    )
                  }
                />
                {scopeLabels[s]}
              </label>
            ))}
            <button type="button" className="text-link" onClick={() => restrict(role.scopes)}>
              Make read only
            </button>
          </fieldset>
        )}
        {e && (
          <>
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={active}
                onChange={(ev) => toggle(ev.target.checked)}
              />
              Account active
            </label>
            <label className="field">
              Reason for change
              <input name="reason" required maxLength={300} className="control" />
            </label>
            <p className="notice">Saving ends existing sessions on the next request.</p>
          </>
        )}
        {mutation.error && (
          <p className="notice danger" role="alert">
            {mutation.error.message}
          </p>
        )}
        <button className="primary w-full" disabled={mutation.isPending}>
          {e ? 'Save access' : 'Create employee'}
        </button>
      </form>
    </Dialog>
  );
}
