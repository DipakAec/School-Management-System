import React, { useCallback, useEffect, useState } from 'react';
import type { PortalBootstrapPayload } from './domain/types';
import { api, setAuthToken } from './lib/api';
import { ToastProvider, useToast } from './components/ToastProvider';
import { AppShell, type NavPageId } from './components/AppShell';
import { SignInView } from './components/SignInView';
import { DashboardView } from './views/DashboardView';
import { StudentsView } from './views/StudentsView';
import { TeachingLogsView } from './views/TeachingLogsView';
import { AttendanceView } from './views/AttendanceView';
import { ExamsAndMarksView } from './views/ExamsAndMarksView';
import { PrincipalApprovalView } from './views/PrincipalApprovalView';
import { PromotionWizardView } from './views/PromotionWizardView';
import { FeesView } from './views/FeesView';
import {
  AcademicsSetupView,
  LeavesView,
  NoticesView,
} from './views/LeavesAndNoticesView';

const ROLE_QUERY_MAP: Record<string, string> = {
  admin: 'admin@school.edu',
  principal: 'principal@school.edu',
  classteacher: 'classteacher@school.edu',
  teacher1: 'teacher1@school.edu',
  teacher2: 'teacher2@school.edu',
  staff: 'staff@school.edu',
  parent: 'parent@school.edu',
};

function PortalApp() {
  const { notify } = useToast();
  const [data, setData] = useState<PortalBootstrapPayload | null>(null);
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [activeChildId, setActiveChildId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const applyBootstrap = useCallback((payload: PortalBootstrapPayload) => {
    setData(payload);
    if (payload.currentUser.role === 'parent') {
      const activeKids = payload.students.filter((s) => s.status === 'active');
      setActiveChildId((prev) =>
        prev && activeKids.some((k) => k.id === prev)
          ? prev
          : (activeKids[0]?.id ?? null)
      );
    } else {
      setActiveChildId(null);
    }
  }, []);

  // Auto-authenticate into demo Principal workspace unless ?login=1 is specified
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('login') === '1') {
      setLoading(false);
      return;
    }
    const requestedRole = params.get('role')?.toLowerCase() ?? 'principal';
    const initialEmail = ROLE_QUERY_MAP[requestedRole] ?? 'principal@school.edu';

    api
      .demoSwitch(initialEmail)
      .then((res) => {
        setAuthToken(res.token);
        applyBootstrap(res.bootstrap);
      })
      .catch(() => {
        // Fall back to SignInView if server unavailable
      })
      .finally(() => setLoading(false));
  }, [applyBootstrap]);

  const handleLogin = async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await api.login(email, password);
      setAuthToken(res.token);
      applyBootstrap(res.bootstrap);
      setActivePage('dashboard');
      notify(`Signed in as ${res.bootstrap.currentUser.name}`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDemoSwitch = async (email: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await api.demoSwitch(email);
      setAuthToken(res.token);
      applyBootstrap(res.bootstrap);
      setActivePage('dashboard');
      notify(
        `Switched workspace to ${res.bootstrap.currentUser.name}`,
        'info',
        `Active role: ${res.bootstrap.currentUser.role}`
      );
    } catch (err) {
      notify('Unable to switch role', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on sign out
    }
    setAuthToken(null);
    setData(null);
    setActivePage('dashboard');
    notify('Signed out of Oakridge Academic ERP', 'info');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200/80 rounded-xl px-6 py-5 text-center space-y-2 max-w-xs w-full">
          <p className="text-sm font-semibold text-slate-900">Oakridge Academic ERP</p>
          <p className="text-xs text-slate-500">Loading academic session 2026–2027…</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <SignInView
        onLogin={handleLogin}
        onDemoLogin={handleDemoSwitch}
        busy={authBusy}
        error={authError}
      />
    );
  }

  return (
    <AppShell
      data={data}
      activePage={activePage}
      onNavigate={setActivePage}
      activeChildId={activeChildId}
      onSelectChild={setActiveChildId}
      onSwitchDemoRole={handleDemoSwitch}
      onSignOut={handleSignOut}
      switchingRole={authBusy}
    >
      {activePage === 'dashboard' && (
        <DashboardView
          data={data}
          activeChildId={activeChildId}
          onSelectChild={setActiveChildId}
          onNavigate={setActivePage}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'students' && (
        <StudentsView data={data} onRefresh={applyBootstrap} />
      )}
      {activePage === 'teaching-logs' && (
        <TeachingLogsView
          data={data}
          activeChildId={activeChildId}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'attendance' && (
        <AttendanceView
          data={data}
          activeChildId={activeChildId}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'exams' && (
        <ExamsAndMarksView
          data={data}
          activeChildId={activeChildId}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'approvals' && (
        <PrincipalApprovalView data={data} onRefresh={applyBootstrap} />
      )}
      {activePage === 'promotions' && (
        <PromotionWizardView data={data} onRefresh={applyBootstrap} />
      )}
      {activePage === 'fees' && (
        <FeesView
          data={data}
          activeChildId={activeChildId}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'leaves' && (
        <LeavesView
          data={data}
          activeChildId={activeChildId}
          onRefresh={applyBootstrap}
        />
      )}
      {activePage === 'notices' && (
        <NoticesView data={data} onRefresh={applyBootstrap} />
      )}
      {activePage === 'academics' && (
        <AcademicsSetupView data={data} onRefresh={applyBootstrap} />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PortalApp />
    </ToastProvider>
  );
}
