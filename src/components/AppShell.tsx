import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Settings2,
  Users,
  X,
} from 'lucide-react';
import type { PortalBootstrapPayload, Student } from '../domain/types';
import { formatDate } from '../domain/academicRules';
import { Modal } from './Modal';

export type NavPageId =
  | 'dashboard'
  | 'students'
  | 'teaching-logs'
  | 'attendance'
  | 'exams'
  | 'approvals'
  | 'promotions'
  | 'fees'
  | 'leaves'
  | 'notices'
  | 'academics';

export interface DemoAccountOption {
  email: string;
  label: string;
  roleTitle: string;
}

export const DEMO_ACCOUNTS: DemoAccountOption[] = [
  { email: 'admin@school.edu', label: 'Elena Vance', roleTitle: 'Administrator' },
  { email: 'principal@school.edu', label: 'Dr. Margaret Sterling', roleTitle: 'Principal' },
  {
    email: 'classteacher@school.edu',
    label: 'Priya Menon',
    roleTitle: 'Class Teacher (5-A) & Math',
  },
  { email: 'teacher1@school.edu', label: 'David Brooks', roleTitle: 'Science & CS Teacher' },
  { email: 'teacher2@school.edu', label: 'Claire Bennett', roleTitle: 'English & Social Studies' },
  { email: 'staff@school.edu', label: 'Marcus Reid', roleTitle: 'Office Staff / Registrar' },
  { email: 'parent@school.edu', label: 'Sarah Sharma', roleTitle: 'Parent (3 Children)' },
];

interface NavItem {
  id: NavPageId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<PortalBootstrapPayload['currentUser']['role']>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    group: 'Workspace',
    icon: LayoutDashboard,
    roles: ['admin', 'principal', 'teacher', 'staff', 'parent'],
  },
  {
    id: 'students',
    label: 'Students',
    group: 'Academic Operations',
    icon: Users,
    roles: ['admin', 'principal', 'staff', 'teacher'],
  },
  {
    id: 'teaching-logs',
    label: 'Class Diary',
    group: 'Academic Operations',
    icon: BookOpen,
    roles: ['admin', 'principal', 'teacher', 'parent'],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    group: 'Academic Operations',
    icon: CalendarCheck,
    roles: ['admin', 'principal', 'teacher', 'parent'],
  },
  {
    id: 'exams',
    label: 'Exams & Marks',
    group: 'Examinations',
    icon: ClipboardCheck,
    roles: ['admin', 'principal', 'teacher', 'parent'],
  },
  {
    id: 'approvals',
    label: 'Result Approvals',
    group: 'Examinations',
    icon: FileCheck2,
    roles: ['principal', 'admin'],
  },
  {
    id: 'promotions',
    label: 'Promotion Wizard',
    group: 'Examinations',
    icon: GraduationCap,
    roles: ['admin', 'principal'],
  },
  {
    id: 'fees',
    label: 'Fees & Receipts',
    group: 'Administration',
    icon: CreditCard,
    roles: ['admin', 'staff', 'parent'],
  },
  {
    id: 'leaves',
    label: 'Leave Requests',
    group: 'Administration',
    icon: Award,
    roles: ['admin', 'principal', 'teacher', 'parent'],
  },
  {
    id: 'notices',
    label: 'Notices',
    group: 'Administration',
    icon: Megaphone,
    roles: ['admin', 'principal', 'teacher', 'staff', 'parent'],
  },
  {
    id: 'academics',
    label: 'Academics Setup',
    group: 'Administration',
    icon: Settings2,
    roles: ['admin'],
  },
];

interface AppShellProps {
  data: PortalBootstrapPayload;
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  activeChildId: number | null;
  onSelectChild: (studentId: number) => void;
  onSwitchDemoRole: (email: string) => void;
  onSignOut: () => void;
  switchingRole: boolean;
  children: React.ReactNode;
}

export function AppShell({
  data,
  activePage,
  onNavigate,
  activeChildId,
  onSelectChild,
  onSwitchDemoRole,
  onSignOut,
  switchingRole,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [childMenuOpen, setChildMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { currentUser, activeSession } = data;

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role)),
    [currentUser.role]
  );

  const groupedNav = useMemo(() => {
    const groups = new Map<string, NavItem[]>();
    for (const item of visibleNav) {
      const existing = groups.get(item.group) ?? [];
      existing.push(item);
      groups.set(item.group, existing);
    }
    return Array.from(groups.entries());
  }, [visibleNav]);

  const parentChildren: Array<{ student: Student; classLabel: string }> = useMemo(() => {
    if (currentUser.role !== 'parent') return [];
    const activeEnr = data.student_enrollments.filter(
      (e) => e.academic_session_id === activeSession.id
    );
    return data.students
      .filter((s) => s.status === 'active')
      .map((student) => {
        const enr = activeEnr.find((e) => e.student_id === student.id);
        const cls = data.school_classes.find((c) => c.id === enr?.school_class_id);
        const sec = data.sections.find((s) => s.id === enr?.section_id);
        return {
          student,
          classLabel: cls ? `${cls.name}-${sec?.name ?? 'A'}` : 'Enrolled',
        };
      });
  }, [currentUser.role, data, activeSession.id]);

  const selectedChild =
    parentChildren.find((c) => c.student.id === activeChildId) ?? parentChildren[0] ?? null;

  const currentNavLabel =
    NAV_ITEMS.find((i) => i.id === activePage)?.label ?? 'Overview';

  // Notifications summary derived from real live data
  const notifications = useMemo(() => {
    const items: Array<{ id: string; title: string; meta: string; page: NavPageId }> = [];
    const pendingApprovalExams = data.exams.filter(
      (e) => e.result_status === 'submitted_for_approval'
    );
    if (currentUser.role === 'principal' || currentUser.role === 'admin') {
      pendingApprovalExams.forEach((ex) => {
        items.push({
          id: `exam-${ex.id}`,
          title: `${ex.name} awaiting Principal approval`,
          meta: 'Examinations · Ready for review',
          page: 'approvals',
        });
      });
    }
    const pendingLeaves = data.leave_requests.filter((l) => l.status === 'pending');
    if (pendingLeaves.length > 0 && currentUser.role !== 'staff') {
      items.push({
        id: 'leaves-pending',
        title: `${pendingLeaves.length} student leave request${pendingLeaves.length > 1 ? 's' : ''} pending review`,
        meta: 'Leave Requests',
        page: 'leaves',
      });
    }
    data.notices.slice(0, 3).forEach((n) => {
      items.push({
        id: `notice-${n.id}`,
        title: n.title,
        meta: `Notice · ${formatDate(n.published_at)}`,
        page: 'notices',
      });
    });
    return items;
  }, [data, currentUser.role]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { students: [], subjects: [], notices: [] };
    return {
      students: data.students
        .filter(
          (s) =>
            `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
            s.admission_no.toLowerCase().includes(q) ||
            (s.tc_number ?? '').toLowerCase().includes(q)
        )
        .slice(0, 6),
      subjects: data.subjects
        .filter(
          (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
        )
        .slice(0, 4),
      notices: data.notices
        .filter(
          (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [searchQuery, data]);

  const roleBadgeLabel = useMemo(() => {
    if (currentUser.role === 'teacher') {
      const isClassTeacher = data.class_subject_teacher.some(
        (a) =>
          a.academic_session_id === activeSession.id &&
          a.teacher_id === currentUser.id &&
          a.is_class_teacher
      );
      return isClassTeacher ? 'Class Teacher' : 'Subject Teacher';
    }
    const labels: Record<string, string> = {
      admin: 'Administrator',
      principal: 'Principal',
      staff: 'Office Staff',
      parent: 'Parent Portal',
    };
    return labels[currentUser.role] ?? currentUser.role;
  }, [currentUser, data.class_subject_teacher, activeSession.id]);

  const renderSidebarNav = (mobile = false) => (
    <div className="flex flex-col h-full">
      <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src="/src/assets/images/school_crest_emblem_1796009461852.jpg"
              alt="Oakridge Academy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          {(!sidebarCollapsed || mobile) && (
            <span className="font-bold text-sm tracking-tight text-slate-900 truncate">
              Oakridge Academy
            </span>
          )}
        </div>
        {mobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation drawer"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groupedNav.map(([groupName, items]) => (
          <div key={groupName}>
            {(!sidebarCollapsed || mobile) && (
              <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                {groupName}
              </p>
            )}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      title={sidebarCollapsed && !mobile ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      />
                      {(!sidebarCollapsed || mobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Role Switcher Quick Footer */}
      {(!sidebarCollapsed || mobile) && (
        <div className="p-3 border-t border-slate-200/80 bg-slate-50/70">
          <label
            htmlFor={mobile ? 'mobile-role-switcher' : 'desktop-role-switcher'}
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            Switch Demo Portal Role
          </label>
          <select
            id={mobile ? 'mobile-role-switcher' : 'desktop-role-switcher'}
            value={currentUser.email}
            disabled={switchingRole}
            onChange={(e) => {
              onSwitchDemoRole(e.target.value);
              setMobileMenuOpen(false);
            }}
            className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg px-2.5 py-2 hover:border-slate-300 transition-colors"
          >
            {DEMO_ACCOUNTS.map((acc) => (
              <option key={acc.email} value={acc.email}>
                {acc.roleTitle} — {acc.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white border-r border-slate-200/80 transition-[width] duration-200 no-print ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-xl z-10">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Oakridge ERP
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentNavLabel}
              </span>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-mono text-slate-500 hidden md:inline whitespace-nowrap">
                Session {activeSession.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Parent Active Child Switcher in Top Bar */}
            {currentUser.role === 'parent' && selectedChild && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setChildMenuOpen((v) => !v);
                    setNotifOpen(false);
                    setProfileOpen(false);
                  }}
                  aria-expanded={childMenuOpen}
                  aria-label="Switch active child"
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100/70 transition-colors whitespace-nowrap"
                >
                  <span>
                    {selectedChild.student.first_name} ({selectedChild.classLabel})
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                </button>
                {childMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                    <p className="px-3 py-1.5 text-[11px] font-medium text-slate-400">
                      Select Active Child
                    </p>
                    {parentChildren.map(({ student, classLabel }) => {
                      const active = student.id === selectedChild.student.id;
                      return (
                        <button
                          key={student.id}
                          type="button"
                          onClick={() => {
                            onSelectChild(student.id);
                            setChildMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors ${
                            active ? 'bg-indigo-50/70 text-indigo-700 font-semibold' : 'text-slate-700'
                          }`}
                        >
                          <span>
                            {student.first_name} {student.last_name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {classLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search"
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search records…</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                  setChildMenuOpen(false);
                }}
                aria-label="Open notifications"
                aria-expanded={notifOpen}
                className="relative p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="sr-only">{notifications.length} notifications</span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Portal Notifications
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {notifications.length} items
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onNavigate(n.page);
                          setNotifOpen(false);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors block"
                      >
                        <p className="text-xs font-medium text-slate-900 leading-snug">
                          {n.title}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">{n.meta}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                  setChildMenuOpen(false);
                }}
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                {currentUser.avatar ? (
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center">
                    {currentUser.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)}
                  </span>
                )}
                <div className="hidden md:block text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {currentUser.name}
                  </p>
                  <p className="text-[11px] text-slate-500 whitespace-nowrap">
                    {roleBadgeLabel}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">{currentUser.name}</p>
                    <p className="text-[11px] text-slate-500">{currentUser.email}</p>
                  </div>
                  <div className="py-1 border-b border-slate-100">
                    <p className="px-3.5 py-1 text-[11px] font-medium text-slate-400">
                      Quick Switch Demo Role
                    </p>
                    {DEMO_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          onSwitchDemoRole(acc.email);
                          setProfileOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-1.5 text-xs hover:bg-slate-50 transition-colors flex items-center justify-between ${
                          acc.email === currentUser.email
                            ? 'text-indigo-700 font-semibold bg-indigo-50/50'
                            : 'text-slate-700'
                        }`}
                      >
                        <span className="truncate">{acc.roleTitle}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setSearchQuery('');
        }}
        title="Search Academic Portal"
        subtitle="Find students (including historical alumni & TC records), subjects, or school notices"
        size="lg"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, admission no (OAK-2025-101), TC number, or subject…"
              aria-label="Search portal records"
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500"
            />
          </div>

          {!searchQuery.trim() ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Start typing to search across {data.students.length} student records,{' '}
              {data.subjects.length} subjects, and {data.notices.length} notices.
            </p>
          ) : (
            <div className="space-y-4">
              {searchResults.students.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">Students</p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {searchResults.students.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          if (currentUser.role === 'parent') {
                            onSelectChild(st.id);
                            onNavigate('dashboard');
                          } else {
                            onNavigate('students');
                          }
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">
                            {st.first_name} {st.last_name}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="font-mono text-slate-500">{st.admission_no}</span>
                          {st.tc_number && (
                            <>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="font-mono text-rose-600">{st.tc_number}</span>
                            </>
                          )}
                        </div>
                        <span className="text-slate-500 capitalize">{st.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.subjects.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">Subjects</p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {searchResults.subjects.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          onNavigate('teaching-logs');
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-slate-900">{sub.name}</span>
                        <span className="font-mono text-slate-500">{sub.code}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.notices.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">Notices</p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {searchResults.notices.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onNavigate('notices');
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 block text-xs"
                      >
                        <p className="font-medium text-slate-900">{n.title}</p>
                        <p className="text-slate-500 truncate mt-0.5">{n.content}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.students.length === 0 &&
                searchResults.subjects.length === 0 &&
                searchResults.notices.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No matching records found for “{searchQuery}”.
                  </p>
                )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
