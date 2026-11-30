import React, { useState } from 'react';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { DEMO_ACCOUNTS } from './AppShell';

interface SignInViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onDemoLogin: (email: string) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function SignInView({ onLogin, onDemoLogin, busy, error }: SignInViewProps) {
  const [email, setEmail] = useState('principal@school.edu');
  const [password, setPassword] = useState('password');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-2 items-stretch">
      {/* Left institutional campus visual */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 bg-slate-900 text-white overflow-hidden">
        <img
          src="/src/assets/images/campus_banner_1796009462860.jpg"
          alt="Oakridge Academy Campus Courtyard"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/50 to-slate-950/70"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center">
            <img
              src="/src/assets/images/school_crest_emblem_1796009461852.jpg"
              alt="Oakridge Academy Crest"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-bold text-lg tracking-tight">Oakridge Academy</span>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="text-3xl font-bold tracking-tight leading-tight text-balance">
            Unified Academic Operations & Family Portal
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Session 2026–2027 administration, daily classwork diaries, examination marksheets,
            Principal approval workflows, and annual cohort promotions in one workspace.
          </p>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Oakridge Academy · Est. 1928 · Institutional ERP
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 bg-white">
        <div className="w-full max-w-md mx-auto space-y-8">
          <div>
            <div className="flex items-center gap-2.5 lg:hidden mb-6">
              <div className="w-9 h-9 rounded-lg border border-slate-200 p-1">
                <img
                  src="/src/assets/images/school_crest_emblem_1796009461852.jpg"
                  alt="Oakridge Academy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-bold text-base text-slate-900">Oakridge Academy</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to Academic Portal
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Enter your institutional email and password, or choose a demo role below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Institutional Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-indigo-500"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {busy ? 'Signing in…' : 'Sign in'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-slate-700">Demo Role Accounts</p>
              <span className="text-[11px] font-mono text-slate-400">password: password</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => onDemoLogin(acc.email)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
                >
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {acc.roleTitle}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                    {acc.email}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
