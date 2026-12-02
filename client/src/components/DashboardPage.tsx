import React, { useState } from 'react';
import {
  Briefcase,
  Calendar as CalendarIcon,
  FilePlus2,
  UserPlus,
  Bell,
  Clock,
  CheckSquare,
  FileText,
  BarChart3,
  Plus,
  Trash2,
  Check,
  ArrowRight,
  Gavel,
  Smartphone,
  Laptop,
  UserCheck,
  Share2,
  ShieldCheck,
  Download,
} from 'lucide-react';
import { api } from '../api';
import type { Advocate, DashboardOverview, LegalCase } from '../types';

export type NavTab =
  | 'dashboard'
  | 'cases'
  | 'calendar'
  | 'clients'
  | 'junior-work'
  | 'documents'
  | 'shared-cases';

interface DashboardPageProps {
  advocate: Advocate;
  overview: DashboardOverview | null;
  cases: LegalCase[];
  onRefresh: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onOpenCase: (caseId: string) => void;
  onQuickAddCase: () => void;
  onQuickAddClient: () => void;
  onQuickUploadDoc: () => void;
  onQuickScheduleHearing: () => void;
  onVerifyEmail: () => Promise<void>;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  advocate,
  overview,
  cases,
  onRefresh,
  onNavigate,
  onOpenCase,
  onQuickAddCase,
  onQuickAddClient,
  onQuickUploadDoc,
  onQuickScheduleHearing,
  onVerifyEmail,
}) => {
  const [remTitle, setRemTitle] = useState('');
  const [remType, setRemType] = useState<'Important Date' | 'Follow-up'>('Important Date');
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));

  const [todoTitle, setTodoTitle] = useState('');
  const [todoPriority, setTodoPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');

  if (!overview) {
    return (
      <div className="card">
        <div className="card-body">Loading workspace dashboard...</div>
      </div>
    );
  }

  const { caseStats, upcomingHearings, recentDocuments, reminders, todos, notifications, monthlyReport } =
    overview;

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const isAdvocate = advocate.role === 'Advocate';

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    await api.createReminder({
      title: remTitle.trim(),
      reminder_type: remType,
      due_date: remDate,
    });
    setRemTitle('');
    await onRefresh();
  };

  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!todoTitle.trim()) return;
    await api.createTodo({
      title: todoTitle.trim(),
      priority: todoPriority,
    });
    setTodoTitle('');
    await onRefresh();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {isAdvocate ? 'Advocate Dashboard' : 'Junior Advocate Dashboard'}
          </h1>
          <p className="page-subtitle">
            {isAdvocate
              ? 'Centralized view of your cases, Junior Work, calendar, documents, and monthly reports'
              : 'Manage your assigned cases, clients, mobile scans, hearings, and advocate case sharing'}
          </p>
        </div>

        <a
          href={api.getBackupDownloadUrl()}
          className="btn btn-secondary btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <Download size={14} /> Secure Backup (.json)
        </a>
      </div>

      {/* Email Verification Banner if unverified */}
      {advocate.email_verified === 0 && (
        <div
          style={{
            background: '#fff8eb',
            border: '1px solid #f4d695',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: 13.5 }}>
            <ShieldCheck size={16} style={{ verticalAlign: 'middle', color: '#a15c07' }} />{' '}
            Your Gmail (<strong>{advocate.email}</strong>) is pending verification. Confirm your
            account email to unlock full security audit status.
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onVerifyEmail}>
            Verify Email Now
          </button>
        </div>
      )}

      {/* Quick Actions */}
      <div className="quick-actions-grid">
        <button type="button" className="quick-action-btn" onClick={onQuickAddCase}>
          <div className="quick-action-icon">
            <Briefcase size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Add Case</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Register new legal matter</div>
          </div>
        </button>

        <button type="button" className="quick-action-btn" onClick={onQuickAddClient}>
          <div className="quick-action-icon">
            <UserPlus size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Add Client</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Create client record</div>
          </div>
        </button>

        <button type="button" className="quick-action-btn" onClick={onQuickUploadDoc}>
          <div className="quick-action-icon">
            <FilePlus2 size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Upload Document</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Desktop & mobile PDF scan</div>
          </div>
        </button>

        {isAdvocate ? (
          <button
            type="button"
            className="quick-action-btn"
            onClick={onQuickScheduleHearing}
          >
            <div className="quick-action-icon">
              <Gavel size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Schedule Hearing</div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Hearings & appointments
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            className="quick-action-btn"
            onClick={() => onNavigate('shared-cases')}
          >
            <div className="quick-action-icon">
              <Share2 size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Shared Cases</div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {monthlyReport.sharedCasesCount || 0} active advocate share(s)
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Role-specific Highlight Strip */}
      {isAdvocate && (
        <div
          className="card"
          style={{
            marginBottom: 20,
            background: 'linear-gradient(90deg, #f3f6fc 0%, #ffffff 100%)',
          }}
        >
          <div
            className="card-body"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              padding: '14px 20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <UserCheck size={20} color="var(--navy)" />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--navy)' }}>
                  Junior Work ({monthlyReport.juniorWorkCount || 0} Shared Case(s))
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Review cases, hearings, documents, and audit logs shared by your juniors
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onQuickScheduleHearing}
              >
                <Gavel size={14} /> Schedule Hearing
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('junior-work')}
              >
                Open Junior Work <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="dashboard-grid">
        {/* Left Primary Column */}
        <div className="dashboard-col">
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <Briefcase size={17} color="var(--navy)" /> My Cases Overview
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('cases')}
              >
                View All Cases <ArrowRight size={14} />
              </button>
            </div>
            <div className="card-body">
              <div className="stats-row-4" style={{ marginBottom: 16 }}>
                <div className="stat-tile" onClick={() => onNavigate('cases')}>
                  <div className="stat-value" style={{ color: 'var(--active-fg)' }}>
                    {caseStats.Active}
                  </div>
                  <div className="stat-label">Active Cases</div>
                </div>
                <div className="stat-tile" onClick={() => onNavigate('cases')}>
                  <div className="stat-value" style={{ color: 'var(--pending-fg)' }}>
                    {caseStats.Pending}
                  </div>
                  <div className="stat-label">Pending Cases</div>
                </div>
                <div className="stat-tile" onClick={() => onNavigate('cases')}>
                  <div className="stat-value" style={{ color: 'var(--review-fg)' }}>
                    {caseStats['Needs Review']}
                  </div>
                  <div className="stat-label">Needs Review</div>
                </div>
                <div className="stat-tile" onClick={() => onNavigate('cases')}>
                  <div className="stat-value" style={{ color: 'var(--closed-fg)' }}>
                    {caseStats.Closed}
                  </div>
                  <div className="stat-label">Closed Cases</div>
                </div>
              </div>

              <div className="list-stack">
                {cases.slice(0, 4).map((c) => (
                  <div
                    key={c.id}
                    className="row-item clickable"
                    onClick={() => onOpenCase(c.id)}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{c.case_title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {c.case_number} • {c.court}
                      </div>
                    </div>
                    <span
                      className={`status-badge status-${c.status.toLowerCase().replace(/\s+/g, '-')}`}
                    >
                      {c.status}
                    </span>
                  </div>
                ))}
                {cases.length === 0 && (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    No cases registered yet. Click "Add Case" above to create your first matter.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <CalendarIcon size={17} color="var(--navy)" /> Calendar & Scheduled Activities
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('calendar')}
              >
                Open Calendar <ArrowRight size={14} />
              </button>
            </div>
            <div className="card-body">
              <div className="list-stack">
                {upcomingHearings.map((h) => (
                  <div
                    key={h.id}
                    className="row-item clickable"
                    onClick={() => (h.case_id ? onOpenCase(h.case_id) : onNavigate('calendar'))}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="tag-pill">{h.activity_type}</span>
                        <span style={{ fontWeight: 700, fontSize: 13.5 }}>{h.title}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                        {h.case_title ? `${h.case_title} (${h.case_number})` : 'Chamber Activity'}
                        {h.court ? ` • ${h.court}` : ''}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--navy)' }}>
                        {h.hearing_date}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{h.hearing_time}</div>
                    </div>
                  </div>
                ))}
                {upcomingHearings.length === 0 && (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    No upcoming hearings, meetings, or appointments scheduled.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <FileText size={17} color="var(--navy)" /> My Documents (Recent Activity)
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onNavigate('documents')}
                >
                  All Documents
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onQuickUploadDoc}>
                  <Plus size={14} /> Upload
                </button>
              </div>
            </div>
            <div className="card-body">
              <div className="list-stack">
                {recentDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="row-item clickable"
                    onClick={() => onOpenCase(doc.case_id)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{doc.converted_filename}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        Original: {doc.original_filename} • {doc.case_title}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span className="tag-pill">{doc.category_name}</span>
                      <span className="tag-pill" title={`Uploaded via ${doc.upload_source}`}>
                        {doc.upload_source.startsWith('mobile') ? (
                          <Smartphone size={11} />
                        ) : (
                          <Laptop size={11} />
                        )}
                      </span>
                    </div>
                  </div>
                ))}
                {recentDocuments.length === 0 && (
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    No documents uploaded yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Secondary Column */}
        <div className="dashboard-col">
          {isAdvocate && (
            <div id="section-reports" className="card">
              <div className="card-header">
                <div className="card-title">
                  <BarChart3 size={17} color="var(--navy)" /> Monthly Reports ({monthlyReport.month})
                </div>
              </div>
              <div className="card-body">
                <div className="report-grid">
                  <div className="report-metric">
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Cases Added</div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>
                      {monthlyReport.casesAddedThisMonth}
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, monthlyReport.casesAddedThisMonth * 20)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="report-metric">
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Hearings Scheduled</div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>
                      {monthlyReport.hearingsThisMonth}
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, monthlyReport.hearingsThisMonth * 15)}%`,
                          background: 'var(--gold)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="report-metric">
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Documents Filed</div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>
                      {monthlyReport.documentsUploadedThisMonth}
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, monthlyReport.documentsUploadedThisMonth * 15)}%`,
                          background: '#137345',
                        }}
                      />
                    </div>
                  </div>
                  <div className="report-metric">
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Tasks Completed</div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>
                      {monthlyReport.tasksCompleted}/{monthlyReport.tasksTotal}
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${
                            monthlyReport.tasksTotal
                              ? Math.round(
                                  (monthlyReport.tasksCompleted / monthlyReport.tasksTotal) * 100
                                )
                              : 0
                          }%`,
                          background: '#1d4ed8',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div id="section-reminders" className="card">
            <div className="card-header">
              <div className="card-title">
                <Clock size={17} color="var(--navy)" /> Reminders & Follow-ups
              </div>
            </div>
            <div className="card-body">
              <form
                onSubmit={handleAddReminder}
                style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, marginBottom: 12 }}
              >
                <input
                  type="text"
                  className="form-control"
                  placeholder="Add important date or follow-up..."
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  <Plus size={14} /> Add
                </button>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                  <select
                    className="form-control"
                    value={remType}
                    onChange={(e) =>
                      setRemType(e.target.value as 'Important Date' | 'Follow-up')
                    }
                  >
                    <option value="Important Date">Important Date</option>
                    <option value="Follow-up">Follow-up</option>
                  </select>
                  <input
                    type="date"
                    className="form-control"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                  />
                </div>
              </form>

              <div className="list-stack">
                {reminders.map((r) => (
                  <div key={r.id} className="row-item">
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: r.is_completed ? '#137345' : '#fff',
                          color: r.is_completed ? '#fff' : 'var(--ink)',
                        }}
                        onClick={async () => {
                          await api.toggleReminder(r.id, !r.is_completed);
                          await onRefresh();
                        }}
                      >
                        {r.is_completed ? <Check size={13} /> : null}
                      </button>
                      <div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            textDecoration: r.is_completed ? 'line-through' : 'none',
                            color: r.is_completed ? 'var(--ink-muted)' : 'var(--ink)',
                          }}
                        >
                          {r.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {r.reminder_type} • {r.due_date}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteReminder(r.id);
                        await onRefresh();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div id="section-todos" className="card">
            <div className="card-header">
              <div className="card-title">
                <CheckSquare size={17} color="var(--navy)" /> To-do List
              </div>
            </div>
            <div className="card-body">
              <form
                onSubmit={handleAddTodo}
                style={{ display: 'flex', gap: 8, marginBottom: 12 }}
              >
                <input
                  type="text"
                  className="form-control"
                  placeholder="New task..."
                  value={todoTitle}
                  onChange={(e) => setTodoTitle(e.target.value)}
                />
                <select
                  className="form-control"
                  style={{ width: 105 }}
                  value={todoPriority}
                  onChange={(e) => setTodoPriority(e.target.value as 'High' | 'Medium' | 'Low')}
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm">
                  Add
                </button>
              </form>

              <div className="list-stack">
                {todos.map((t) => (
                  <div key={t.id} className="row-item">
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: t.is_completed ? 'var(--navy)' : '#fff',
                          color: t.is_completed ? '#fff' : 'var(--ink)',
                        }}
                        onClick={async () => {
                          await api.toggleTodo(t.id, !t.is_completed);
                          await onRefresh();
                        }}
                      >
                        {t.is_completed ? <Check size={13} /> : null}
                      </button>
                      <div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            textDecoration: t.is_completed ? 'line-through' : 'none',
                            color: t.is_completed ? 'var(--ink-muted)' : 'var(--ink)',
                          }}
                        >
                          {t.title}
                        </div>
                        <span className="tag-pill" style={{ marginTop: 3 }}>
                          {t.priority} Priority
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteTodo(t.id);
                        await onRefresh();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div id="section-notifications" className="card">
            <div className="card-header">
              <div className="card-title">
                <Bell size={17} color="var(--navy)" /> Notifications
                {unreadCount > 0 && <span className="tag-pill">{unreadCount} new</span>}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    await api.markAllNotificationsRead();
                    await onRefresh();
                  }}
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="card-body">
              <div className="list-stack">
                {notifications.slice(0, 6).map((n) => (
                  <div
                    key={n.id}
                    className="row-item"
                    style={{
                      background: n.is_read ? 'var(--surface-alt)' : '#eff5ff',
                      borderColor: n.is_read ? 'var(--border)' : '#c7dafc',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {n.message}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
