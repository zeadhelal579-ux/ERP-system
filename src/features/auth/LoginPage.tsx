import { useState, type FormEvent } from 'react';
import { largePlant } from '@/demo/scenario';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { isDemoMode } from '@/lib/api-client';
import { demoRoles } from '@/demo/roles';
import { FormField } from '@/components/FormField';

export function LoginPage() {
  const { login, isLoading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e?: FormEvent, demoRole?: string) {
    e?.preventDefault();
    setError(null);
    try {
      await login(demoRole ?? username, password);
      navigate(isDemoMode && demoRole === 'QualityManager' ? '/recall' : '/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password');
    }
  }

  return (
    <div
      role="main"
      className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-teal-950 to-teal-800 p-4"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="h-1.5 bg-gradient-to-r from-teal-600 to-lime-300" />
        <div className="p-5 sm:p-8">
          <div className="mb-6 text-center">
            <img src="/favicon.svg" alt="" className="mx-auto mb-3" width="68" height="68" />
            <h1 className="text-3xl font-extrabold tracking-[.15em] text-slate-900">
              QATRA <span className="block text-xs tracking-[.3em] text-brand-600">BEVERAGES</span>
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isDemoMode
                ? 'قطرة للمشروبات · Plant operations'
                : 'Plant operations · Sign in to continue'}
            </p>
          </div>

          {isDemoMode ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-950">
                <div className="flex items-center justify-between gap-2">
                  <b>{largePlant ? 'Large factory' : 'Sample line'}</b>
                  <a
                    href={largePlant ? '/?plant=small' : '/?plant=large'}
                    className="font-semibold underline underline-offset-4"
                  >
                    {largePlant ? 'Use small sample' : 'Open large factory'}
                  </a>
                </div>
                <p className="mt-2">
                  {largePlant
                    ? '12 filling lines · 3 shifts · 72 days of production.'
                    : 'Explore all six departments.'}{' '}
                  Training data resets on reload.
                </p>
              </div>
              {error && (
                <p role="alert" className="notice danger">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Choose a role</h2>
                <button
                  aria-label="zead"
                  title="Open the recall exercise"
                  className="text-link"
                  onClick={() => void handleSubmit(undefined, 'QualityManager')}
                >
                  zead<span aria-hidden="true"> →</span>
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2" aria-label="Demo roles">
                {Object.entries(demoRoles).map(([role, label]) => (
                  <button
                    key={role}
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleSubmit(undefined, role)}
                    className="flex min-h-11 items-center justify-between rounded-md border border-gray-200 px-3 text-sm font-medium text-gray-800 hover:border-brand-600 hover:bg-brand-50"
                  >
                    {label} <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField
                label="Username"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />

              <div className="relative">
                <FormField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-[34px] text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && (
                <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-brand-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
              >
                {isLoading ? 'Signing in...' : 'Sign In'}
                {!isLoading && <ArrowRight size={16} />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
