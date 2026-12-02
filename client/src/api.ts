import type {
  AccountRole,
  Advocate,
  CaseActivityLog,
  CaseAiSummary,
  CaseDocument,
  CaseNote,
  CaseShare,
  CaseStats,
  CaseStatus,
  Client,
  DashboardOverview,
  DocumentCategory,
  Hearing,
  JuniorWorkItem,
  LegalCase,
  Reminder,
  SharePermissions,
  TodoItem,
} from './types';

const TOKEN_KEY = 'vakilis_advocate_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  generatePassword(length = 16) {
    return request<{ password: string }>(`/api/auth/generate-password?length=${length}`);
  },
  register(payload: {
    name: string;
    email: string;
    password: string;
    officeName: string;
    role: AccountRole;
    profilePicture?: string;
  }) {
    return request<{
      token: string;
      advocate: Advocate;
      verification?: {
        verified: boolean;
        delivery: string;
        verificationUrl: string;
        message: string;
      };
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string; role?: AccountRole }) {
    return request<{ token: string; advocate: Advocate }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  confirmEmailVerification(verificationToken?: string) {
    return request<{ verified: boolean; advocate: Advocate }>('/api/auth/verify-confirm', {
      method: 'POST',
      body: JSON.stringify({ verificationToken }),
    });
  },
  me() {
    return request<{ advocate: Advocate }>('/api/auth/me');
  },
  updateProfile(payload: { name?: string; office_name?: string; profile_picture?: string }) {
    return request<{ advocate: Advocate }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Dashboard
  getDashboardOverview() {
    return request<DashboardOverview>('/api/dashboard/overview');
  },
  createReminder(payload: {
    title: string;
    reminder_type: 'Important Date' | 'Follow-up';
    due_date: string;
    due_time?: string;
    case_id?: string | null;
  }) {
    return request<{ reminder: Reminder }>('/api/dashboard/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  toggleReminder(id: string, is_completed: boolean) {
    return request<{ reminder: Reminder }>(`/api/dashboard/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_completed }),
    });
  },
  deleteReminder(id: string) {
    return request<{ deleted: boolean }>(`/api/dashboard/reminders/${id}`, {
      method: 'DELETE',
    });
  },
  createTodo(payload: {
    title: string;
    priority: 'High' | 'Medium' | 'Low';
    due_date?: string;
    case_id?: string | null;
  }) {
    return request<{ todo: TodoItem }>('/api/dashboard/todos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  toggleTodo(id: string, is_completed: boolean) {
    return request<{ todo: TodoItem }>(`/api/dashboard/todos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_completed }),
    });
  },
  deleteTodo(id: string) {
    return request<{ deleted: boolean }>(`/api/dashboard/todos/${id}`, {
      method: 'DELETE',
    });
  },
  markAllNotificationsRead() {
    return request<{ ok: boolean }>('/api/dashboard/notifications/read-all', {
      method: 'PATCH',
    });
  },
  markNotificationRead(id: string) {
    return request<{ ok: boolean }>(`/api/dashboard/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  // Clients
  getClients() {
    return request<{ clients: Client[] }>('/api/clients');
  },
  createClient(payload: Partial<Client>) {
    return request<{ client: Client }>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateClient(id: string, payload: Partial<Client>) {
    return request<{ client: Client }>(`/api/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteClient(id: string) {
    return request<{ deleted: boolean }>(`/api/clients/${id}`, {
      method: 'DELETE',
    });
  },

  // Cases & Lifecycle
  getCases(params: { search?: string; status?: string; clientId?: string; sort?: string } = {}) {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.clientId) q.set('clientId', params.clientId);
    if (params.sort) q.set('sort', params.sort);
    const qs = q.toString();
    return request<{ cases: LegalCase[]; stats: CaseStats }>(`/api/cases${qs ? `?${qs}` : ''}`);
  },
  createCase(payload: Partial<LegalCase>) {
    return request<{ case: LegalCase }>('/api/cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getCaseDetails(id: string) {
    return request<{
      case: LegalCase;
      hearings: Hearing[];
      documents: CaseDocument[];
      notes: CaseNote[];
      activityLogs: CaseActivityLog[];
      shares: CaseShare[];
      permissions: SharePermissions;
    }>(`/api/cases/${id}`);
  },
  updateCase(id: string, payload: Partial<LegalCase>) {
    return request<{ case: LegalCase }>(`/api/cases/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  updateCaseStatus(id: string, status: Exclude<CaseStatus, 'Closed'>, remarks = '') {
    return request<{ case: LegalCase }>(`/api/cases/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, remarks }),
    });
  },
  closeCase(id: string, payload: { confirmed: boolean; closure_date: string; closure_remarks: string }) {
    return request<{ case: LegalCase }>(`/api/cases/${id}/close`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  reopenCase(id: string, payload: { reopened_date: string; status: Exclude<CaseStatus, 'Closed'>; remarks?: string }) {
    return request<{ case: LegalCase }>(`/api/cases/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteCase(id: string) {
    return request<{ deleted: boolean }>(`/api/cases/${id}`, {
      method: 'DELETE',
    });
  },
  createCaseNote(caseId: string, payload: { title?: string; content: string; visibility?: 'shared' | 'private' }) {
    return request<{ note: CaseNote }>(`/api/cases/${caseId}/notes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteCaseNote(caseId: string, noteId: string) {
    return request<{ deleted: boolean }>(`/api/cases/${caseId}/notes/${noteId}`, {
      method: 'DELETE',
    });
  },
  getCaseAiSummary(caseId: string) {
    return request<{ summary: CaseAiSummary }>(`/api/cases/${caseId}/ai-summary`, {
      method: 'POST',
    });
  },

  // Junior Work & Case Sharing
  getJuniorWork(params: { search?: string; status?: string } = {}) {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    const qs = q.toString();
    return request<{ items: JuniorWorkItem[] }>(`/api/shares/junior-work${qs ? `?${qs}` : ''}`);
  },
  getMySharedCases() {
    return request<{ shares: CaseShare[] }>('/api/shares/my-shared');
  },
  shareCaseWithAdvocate(payload: {
    caseId: string;
    advocateEmail: string;
    permissions: Partial<SharePermissions>;
  }) {
    return request<{ share: CaseShare }>('/api/shares', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateSharePermissions(shareId: string, permissions: Partial<SharePermissions>) {
    return request<{ share: CaseShare }>(`/api/shares/${shareId}`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions }),
    });
  },
  revokeShare(shareId: string) {
    return request<{ revoked: boolean }>(`/api/shares/${shareId}`, {
      method: 'DELETE',
    });
  },

  // Hearings
  getHearings(params: { filter?: string; month?: string; date?: string; caseId?: string } = {}) {
    const q = new URLSearchParams();
    if (params.filter) q.set('filter', params.filter);
    if (params.month) q.set('month', params.month);
    if (params.date) q.set('date', params.date);
    if (params.caseId) q.set('caseId', params.caseId);
    const qs = q.toString();
    return request<{ hearings: Hearing[] }>(`/api/hearings${qs ? `?${qs}` : ''}`);
  },
  createHearing(payload: Partial<Hearing>) {
    return request<{ hearing: Hearing }>('/api/hearings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateHearing(id: string, payload: Partial<Hearing>) {
    return request<{ hearing: Hearing }>(`/api/hearings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteHearing(id: string) {
    return request<{ deleted: boolean }>(`/api/hearings/${id}`, {
      method: 'DELETE',
    });
  },

  // Documents & Global Categories
  getCategories() {
    return request<{ categories: DocumentCategory[] }>('/api/documents/categories');
  },
  createCategory(name: string) {
    return request<{ category: DocumentCategory }>('/api/documents/categories', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  getDocuments(params: { caseId?: string; search?: string; category?: string } = {}) {
    const q = new URLSearchParams();
    if (params.caseId) q.set('caseId', params.caseId);
    if (params.search) q.set('search', params.search);
    if (params.category) q.set('category', params.category);
    const qs = q.toString();
    return request<{ documents: CaseDocument[] }>(`/api/documents${qs ? `?${qs}` : ''}`);
  },
  uploadDocument(payload: {
    file: File;
    caseId: string;
    categoryId: string;
    uploadSource?: string;
  }) {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('caseId', payload.caseId);
    formData.append('categoryId', payload.categoryId);
    formData.append('uploadSource', payload.uploadSource || 'desktop');
    return request<{ document: CaseDocument }>('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
  },
  deleteDocument(id: string) {
    return request<{ deleted: boolean }>(`/api/documents/${id}`, {
      method: 'DELETE',
    });
  },
  getDocumentDownloadUrl(id: string, inline = false) {
    const token = getToken() || '';
    return `/api/documents/${id}/download?token=${encodeURIComponent(token)}${inline ? '&inline=1' : ''}`;
  },

  getBackupDownloadUrl() {
    const token = getToken() || '';
    return `/api/dashboard/backup?token=${encodeURIComponent(token)}`;
  },
};
