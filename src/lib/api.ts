import type {
  AttendanceStatus,
  NoticeAudience,
  PortalBootstrapPayload,
  PromotionAction,
  PromotionCandidate,
} from '../domain/types';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload as T;
}

export const api = {
  login(email: string, password: string) {
    return apiFetch<{ token: string; bootstrap: PortalBootstrapPayload }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  demoSwitch(email: string) {
    return apiFetch<{ token: string; bootstrap: PortalBootstrapPayload }>('/api/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  logout() {
    return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  bootstrap() {
    return apiFetch<PortalBootstrapPayload>('/api/bootstrap');
  },

  admitStudent(data: {
    first_name: string;
    last_name: string;
    dob: string;
    gender: 'male' | 'female' | 'other';
    blood_group: string;
    address: string;
    school_class_id: number;
    section_id: number;
    existing_parent_id?: number;
    parent_name?: string;
    parent_email?: string;
    parent_phone?: string;
    relationship: 'father' | 'mother' | 'guardian';
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  markStudentLeft(
    studentId: number,
    data: { left_date: string; leaving_reason: string; tc_number: string }
  ) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>(`/api/students/${studentId}/left`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  createTeachingLog(data: {
    school_class_id: number;
    section_id: number;
    subject_id: number;
    teaching_date: string;
    topic_taught: string;
    classwork_summary: string;
    homework_assigned?: string;
    attachment_path?: string;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/teaching-logs', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  saveAttendanceBulk(data: {
    school_class_id: number;
    section_id: number;
    attendance_date: string;
    entries: Array<{ student_id: number; status: AttendanceStatus }>;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/attendance/bulk', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  createExam(data: {
    name: string;
    start_date: string;
    end_date: string;
    max_marks?: number;
    pass_marks?: number;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/exams', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  saveMarksBulk(
    examId: number,
    data: {
      exam_schedule_id: number;
      entries: Array<{
        student_id: number;
        marks_obtained: number;
        is_absent: boolean;
        teacher_remarks?: string;
      }>;
    }
  ) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>(`/api/exams/${examId}/marks/bulk`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  submitClassResults(examId: number, data: { school_class_id: number; section_id: number }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>(`/api/exams/${examId}/submit-class`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  approveExam(examId: number) {
    return apiFetch<{ dispatchedCount: number; bootstrap: PortalBootstrapPayload }>(
      `/api/exams/${examId}/approve`,
      { method: 'POST' }
    );
  },

  previewPromotions(sourceSessionId: number, classId: number, sectionId: number) {
    const params = new URLSearchParams({
      source_session_id: String(sourceSessionId),
      school_class_id: String(classId),
      section_id: String(sectionId),
    });
    return apiFetch<{ candidates: PromotionCandidate[]; examName: string | null }>(
      `/api/promotions/preview?${params.toString()}`
    );
  },

  executePromotions(data: {
    source_session_id: number;
    target_session_id: number;
    decisions: Array<{
      student_id: number;
      enrollment_id: number;
      action: PromotionAction;
      target_class_id: number | null;
      target_section_name: 'A' | 'B';
    }>;
  }) {
    return apiFetch<{
      summary: { promoted: number; graduated: number; retained: number };
      bootstrap: PortalBootstrapPayload;
    }>('/api/promotions/execute', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  submitLeaveRequest(data: {
    student_id: number;
    from_date: string;
    to_date: string;
    reason: string;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/leave-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  reviewLeaveRequest(id: number, status: 'approved' | 'rejected') {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>(`/api/leave-requests/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  createFeeInvoice(data: {
    student_id: number;
    title: string;
    amount: number;
    due_date: string;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/fee-invoices', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  payFeeInvoice(invoiceId: number) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>(`/api/fee-invoices/${invoiceId}/pay`, {
      method: 'PATCH',
    });
  },

  publishNotice(data: {
    title: string;
    content: string;
    target_audience: NoticeAudience;
    school_class_id?: number | null;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/notices', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  createSession(data: {
    name: string;
    start_date: string;
    end_date: string;
    is_active: boolean;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  saveAllocation(data: {
    school_class_id: number;
    section_id: number;
    subject_id: number;
    teacher_id: number;
    is_class_teacher: boolean;
  }) {
    return apiFetch<{ bootstrap: PortalBootstrapPayload }>('/api/allocations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
