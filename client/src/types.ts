export type CaseStatus = 'Active' | 'Needs Review' | 'Pending' | 'Closed';
export type AccountRole = 'Advocate' | 'Junior';

export interface Advocate {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  office_name: string;
  profile_picture: string;
  email_verified: number;
  apple_feed_token?: string;
  created_at: string;
}

export interface SharePermissions {
  view_case: boolean;
  download_documents: boolean;
  add_notes: boolean;
  upload_documents: boolean;
  edit_case: boolean;
  add_hearings: boolean;
  manage_status: boolean;
  mark_closed: boolean;
}

export interface CaseShare {
  id: string;
  case_id: string;
  junior_id: string;
  advocate_id: string;
  junior_email: string;
  advocate_email: string;
  advocate_name?: string;
  advocate_office?: string;
  case_title?: string;
  case_number?: string;
  court?: string;
  case_status?: CaseStatus;
  status: 'active' | 'revoked';
  permissions: SharePermissions;
  shared_at: string;
  revoked_at?: string;
  updated_at: string;
}

export interface JuniorWorkItem extends LegalCase {
  share_id: string;
  shared_at: string;
  junior_id: string;
  junior_name: string;
  junior_email: string;
  last_document_upload?: string | null;
  permissions: SharePermissions;
}

export interface CaseActivityLog {
  id: string;
  case_id: string;
  actor_id: string;
  actor_name: string;
  actor_role: AccountRole;
  action: string;
  details: string;
  created_at: string;
}

export interface Client {
  id: string;
  advocate_id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  organization: string;
  notes: string;
  case_count?: number;
  associated_cases?: string | null;
  created_at: string;
}

export interface LegalCase {
  id: string;
  advocate_id: string;
  client_id: string | null;
  case_title: string;
  case_number: string;
  court: string;
  judge: string;
  status: CaseStatus;
  case_type: string;
  filing_date: string;
  description: string;
  closed_at?: string;
  closure_remarks?: string;
  reopened_at?: string;
  reopen_remarks?: string;
  created_at: string;
  updated_at: string;
  owner_name?: string;
  owner_email?: string;
  owner_role?: AccountRole;
  is_owner?: boolean;
  permissions?: SharePermissions;
  shared_info?: {
    id: string;
    shared_at: string;
    junior_email: string;
  } | null;
  client_name?: string | null;
  client_email?: string | null;
  client_phone?: string | null;
  client_address?: string | null;
  client_organization?: string | null;
  document_count?: number;
  hearing_count?: number;
  share_count?: number;
  next_hearing_date?: string | null;
}

export interface CaseStats {
  total: number;
  Active: number;
  'Needs Review': number;
  Pending: number;
  Closed: number;
}

export interface Hearing {
  id: string;
  advocate_id: string;
  case_id: string | null;
  title: string;
  activity_type: 'Hearing' | 'Meeting' | 'Appointment';
  hearing_date: string;
  hearing_time: string;
  court: string;
  courtroom: string;
  purpose: string;
  notes: string;
  remarks?: string;
  outcome?: string;
  status: string;
  google_event_id?: string;
  google_sync_status?: string;
  meeting_id?: string;
  created_at: string;
  case_title?: string | null;
  case_number?: string | null;
  case_court?: string | null;
}

export interface DocumentCategory {
  id: string;
  advocate_id: string;
  name: string;
  normalized_name: string;
  file_prefix: string;
  is_default: number;
  created_at: string;
}

export interface CaseDocument {
  id: string;
  advocate_id: string;
  case_id: string;
  category_id: string;
  category_name: string;
  original_filename: string;
  converted_filename: string;
  stored_filename: string;
  mime_type: string;
  file_size: number;
  upload_source: string;
  uploaded_by_id?: string;
  uploaded_by_name?: string;
  uploaded_at: string;
  case_title?: string | null;
  case_number?: string | null;
}

export interface CaseNote {
  id: string;
  advocate_id: string;
  case_id: string;
  title: string;
  content: string;
  visibility: 'shared' | 'private';
  author_name?: string;
  created_at: string;
  updated_at: string;
}

export interface Reminder {
  id: string;
  advocate_id: string;
  case_id: string | null;
  title: string;
  reminder_type: 'Important Date' | 'Follow-up';
  due_date: string;
  due_time: string;
  is_completed: number;
  created_at: string;
  case_title?: string | null;
  case_number?: string | null;
}

export interface TodoItem {
  id: string;
  advocate_id: string;
  case_id: string | null;
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  due_date: string;
  is_completed: number;
  created_at: string;
  case_title?: string | null;
  case_number?: string | null;
}

export interface NotificationItem {
  id: string;
  advocate_id: string;
  title: string;
  message: string;
  kind: string;
  related_case_id: string | null;
  is_read: number;
  created_at: string;
}

export interface MonthlyReport {
  month: string;
  casesActive: number;
  casesClosed: number;
  casesPending: number;
  casesNeedsReview: number;
  casesAddedThisMonth: number;
  hearingsThisMonth: number;
  documentsUploadedThisMonth: number;
  totalClients: number;
  tasksCompleted: number;
  tasksTotal: number;
  juniorWorkCount?: number;
  sharedCasesCount?: number;
}

export interface DashboardOverview {
  caseStats: CaseStats;
  upcomingHearings: Hearing[];
  recentDocuments: CaseDocument[];
  reminders: Reminder[];
  todos: TodoItem[];
  notifications: NotificationItem[];
  monthlyReport: MonthlyReport;
}

export interface CaseAiSummary {
  caseTitle: string;
  caseNumber: string;
  status: string;
  clientLinked: boolean;
  clientName: string;
  totalHearings: number;
  upcomingHearings: number;
  nextHearing: Hearing | null;
  totalDocuments: number;
  categoriesCovered: string[];
  totalNotes: number;
  highlights: string[];
}
