import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Upload,
  Sparkles,
  CalendarPlus,
  Link2,
  FileText,
  Download,
  Eye,
  Trash2,
  Plus,
  Smartphone,
  Laptop,
  Building2,
  Share2,
  CheckCircle2,
  RotateCcw,
  History,
  Lock,
  Globe,
  Search,
  UserCheck,
} from 'lucide-react';
import { api } from '../api';
import { DEFAULT_SHARE_PERMISSIONS_UI } from '../utils/permissions';
import { PERMISSION_LABELS } from './JuniorWorkPage';
import type {
  AccountRole,
  CaseActivityLog,
  CaseAiSummary,
  CaseDocument,
  CaseNote,
  CaseShare,
  CaseStatus,
  Client,
  Hearing,
  LegalCase,
  SharePermissions,
} from '../types';

interface CaseDetailsPageProps {
  caseId: string;
  userRole: AccountRole;
  clients: Client[];
  onBack: () => void;
  onOpenUpload: (caseId: string) => void;
  onOpenAddHearing: (caseId: string) => void;
  onOpenEditCase: (caseRecord: LegalCase) => void;
  onPreviewDocument: (doc: CaseDocument) => void;
  onCaseDataChanged: () => Promise<void>;
  refreshKey: number;
}

export const CaseDetailsPage: React.FC<CaseDetailsPageProps> = ({
  caseId,
  userRole,
  clients,
  onBack,
  onOpenUpload,
  onOpenAddHearing,
  onOpenEditCase,
  onPreviewDocument,
  onCaseDataChanged,
  refreshKey,
}) => {
  const [tab, setTab] = useState<'overview' | 'hearings' | 'documents' | 'notes' | 'history'>(
    'overview'
  );
  const [loading, setLoading] = useState(true);
  const [caseRecord, setCaseRecord] = useState<LegalCase | null>(null);
  const [hearings, setHearings] = useState<Hearing[]>([]);
  const [documents, setDocuments] = useState<CaseDocument[]>([]);
  const [notes, setNotes] = useState<CaseNote[]>([]);
  const [activityLogs, setActivityLogs] = useState<CaseActivityLog[]>([]);
  const [shares, setShares] = useState<CaseShare[]>([]);
  const [permissions, setPermissions] = useState<SharePermissions>({
    view_case: true,
    download_documents: true,
    add_notes: true,
    upload_documents: true,
    edit_case: true,
    add_hearings: true,
    manage_status: true,
    mark_closed: true,
  });

  const [linkClientId, setLinkClientId] = useState('');
  const [linkingClient, setLinkingClient] = useState(false);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteVisibility, setNoteVisibility] = useState<'shared' | 'private'>('shared');

  const [docSearch, setDocSearch] = useState('');
  const [docCategoryFilter, setDocCategoryFilter] = useState('All');

  // Lifecycle modals
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeConfirmed, setCloseConfirmed] = useState(false);
  const [closureDate, setClosureDate] = useState(new Date().toISOString().slice(0, 10));
  const [closureRemarks, setClosureRemarks] = useState('');

  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenDate, setReopenDate] = useState(new Date().toISOString().slice(0, 10));
  const [reopenStatus, setReopenStatus] = useState<Exclude<CaseStatus, 'Closed'>>('Active');
  const [reopenRemarks, setReopenRemarks] = useState('');

  // Hearing Outcome / Remarks Update Modal
  const [editingHearing, setEditingHearing] = useState<Hearing | null>(null);
  const [hRemarks, setHRemarks] = useState('');
  const [hOutcome, setHOutcome] = useState('');
  const [postHearingStatus, setPostHearingStatus] = useState<string>('');

  // Junior Share Access Modal
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [sharePerms, setSharePerms] = useState<SharePermissions>(DEFAULT_SHARE_PERMISSIONS_UI);
  const [shareMsg, setShareMsg] = useState('');
  const [shareErr, setShareErr] = useState('');
  const [sharing, setSharing] = useState(false);

  const [aiSummary, setAiSummary] = useState<CaseAiSummary | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const [actionError, setActionError] = useState('');

  const loadDetails = async () => {
    setLoading(true);
    setActionError('');
    try {
      const data = await api.getCaseDetails(caseId);
      setCaseRecord(data.case);
      setHearings(data.hearings);
      setDocuments(data.documents);
      setNotes(data.notes);
      setActivityLogs(data.activityLogs || []);
      setShares(data.shares || []);
      if (data.permissions) setPermissions(data.permissions);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load case.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [caseId, refreshKey]);

  const handleLinkClient = async () => {
    if (!linkClientId || !caseRecord) return;
    setLinkingClient(true);
    try {
      await api.updateCase(caseRecord.id, { client_id: linkClientId });
      await loadDetails();
      await onCaseDataChanged();
      setLinkClientId('');
    } finally {
      setLinkingClient(false);
    }
  };

  const handleStatusChange = async (nextStatus: Exclude<CaseStatus, 'Closed'>) => {
    if (!caseRecord) return;
    setActionError('');
    try {
      await api.updateCaseStatus(caseRecord.id, nextStatus);
      await loadDetails();
      await onCaseDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseRecord || !closeConfirmed) return;
    setActionError('');
    try {
      await api.closeCase(caseRecord.id, {
        confirmed: true,
        closure_date: closureDate,
        closure_remarks: closureRemarks,
      });
      setCloseModalOpen(false);
      setCloseConfirmed(false);
      setClosureRemarks('');
      await loadDetails();
      await onCaseDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not close case.');
    }
  };

  const handleReopenCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseRecord) return;
    setActionError('');
    try {
      await api.reopenCase(caseRecord.id, {
        reopened_date: reopenDate,
        status: reopenStatus,
        remarks: reopenRemarks,
      });
      setReopenModalOpen(false);
      setReopenRemarks('');
      await loadDetails();
      await onCaseDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not reopen case.');
    }
  };

  const handleSaveHearingUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHearing || !caseRecord) return;
    try {
      await api.updateHearing(editingHearing.id, {
        remarks: hRemarks,
        outcome: hOutcome,
        status: 'Completed',
      });
      if (postHearingStatus === 'Closed' && permissions.mark_closed) {
        setEditingHearing(null);
        await loadDetails();
        await onCaseDataChanged();
        setCloseConfirmed(false);
        setClosureDate(new Date().toISOString().slice(0, 10));
        setCloseModalOpen(true);
        return;
      }
      if (postHearingStatus && postHearingStatus !== caseRecord.status && postHearingStatus !== 'Closed') {
        await api.updateCaseStatus(
          caseRecord.id,
          postHearingStatus as Exclude<CaseStatus, 'Closed'>,
          `Updated after hearing: ${editingHearing.title}`
        );
      }
      setEditingHearing(null);
      await loadDetails();
      await onCaseDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update hearing.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim() || !caseRecord) return;
    await api.createCaseNote(caseRecord.id, {
      title: noteTitle.trim(),
      content: noteContent.trim(),
      visibility: noteVisibility,
    });
    setNoteTitle('');
    setNoteContent('');
    await loadDetails();
  };

  const handleShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseRecord) return;
    setShareErr('');
    setShareMsg('');
    setSharing(true);
    try {
      await api.shareCaseWithAdvocate({
        caseId: caseRecord.id,
        advocateEmail: shareEmail,
        permissions: sharePerms,
      });
      setShareMsg(`Case shared with ${shareEmail.trim().toLowerCase()}.`);
      setShareEmail('');
      await loadDetails();
      await onCaseDataChanged();
    } catch (err) {
      setShareErr(err instanceof Error ? err.message : 'Failed to share case.');
    } finally {
      setSharing(false);
    }
  };

  const handleOpenAi = async () => {
    if (!caseRecord) return;
    setAiOpen(true);
    setAiLoading(true);
    try {
      const res = await api.getCaseAiSummary(caseRecord.id);
      setAiSummary(res.summary);
    } finally {
      setAiLoading(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const upcomingHearings = useMemo(
    () => hearings.filter((h) => h.hearing_date >= today),
    [hearings, today]
  );
  const previousHearings = useMemo(
    () => hearings.filter((h) => h.hearing_date < today),
    [hearings, today]
  );

  if (loading && !caseRecord) {
    return (
      <div className="card">
        <div className="card-body">Loading case details...</div>
      </div>
    );
  }

  if (!caseRecord) {
    return (
      <div className="card">
        <div className="card-body">
          <p>{actionError || 'Case not found or access revoked.'}</p>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    );
  }

  const docCategoriesInCase = ['All', ...new Set(documents.map((d) => d.category_name))];
  const visibleDocuments = documents.filter((d) => {
    if (docCategoryFilter !== 'All' && d.category_name !== docCategoryFilter) return false;
    if (docSearch.trim()) {
      const term = docSearch.trim().toLowerCase();
      return `${d.converted_filename} ${d.original_filename} ${d.category_name}`
        .toLowerCase()
        .includes(term);
    }
    return true;
  });

  const canShare = userRole === 'Junior' && caseRecord.is_owner;

  return (
    <div>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={onBack}
        style={{ marginBottom: 12 }}
      >
        <ArrowLeft size={15} /> Back
      </button>

      {actionError && <div className="error-banner">{actionError}</div>}

      {/* Case Header */}
      <div className="case-hero-card">
        <div className="case-hero-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span
                className={`status-badge status-${caseRecord.status
                  .toLowerCase()
                  .replace(/\s+/g, '-')}`}
              >
                {caseRecord.status}
              </span>
              <span className="tag-pill">{caseRecord.case_type}</span>
              <span className="tag-pill">{caseRecord.case_number}</span>
              {!caseRecord.is_owner && caseRecord.owner_name && (
                <span className="tag-pill" style={{ background: '#e7f0ff', color: '#17428a' }}>
                  <UserCheck size={12} /> Shared by Junior: {caseRecord.owner_name} (
                  {caseRecord.owner_email})
                </span>
              )}
            </div>

            <h1 style={{ margin: '0 0 6px', fontSize: 22, color: 'var(--navy)' }}>
              {caseRecord.case_title}
            </h1>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                fontSize: 13,
                color: 'var(--ink-muted)',
              }}
            >
              <span>
                <Building2 size={14} style={{ verticalAlign: 'middle' }} /> {caseRecord.court}
              </span>
              {caseRecord.next_hearing_date && (
                <span style={{ color: 'var(--navy)', fontWeight: 600 }}>
                  Next Hearing: {caseRecord.next_hearing_date}
                </span>
              )}
              <span>Created: {new Date(caseRecord.created_at).toLocaleDateString()}</span>
            </div>

            {caseRecord.status === 'Closed' && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 12px',
                  background: '#eef1f6',
                  borderRadius: 8,
                  fontSize: 12.5,
                }}
              >
                <strong>Closed on:</strong> {caseRecord.closed_at || 'Recorded'}{' '}
                {caseRecord.closure_remarks ? `• Remarks: ${caseRecord.closure_remarks}` : ''}
              </div>
            )}
          </div>

          {/* Case Header Actions */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {canShare && (
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => {
                  setShareErr('');
                  setShareMsg('');
                  setShareModalOpen(true);
                }}
              >
                <Share2 size={14} /> Share Access
              </button>
            )}
            {permissions.edit_case && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenEditCase(caseRecord)}
              >
                <Edit3 size={14} /> Edit
              </button>
            )}
            {permissions.upload_documents && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenUpload(caseRecord.id)}
              >
                <Upload size={14} /> Upload
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleOpenAi}>
              <Sparkles size={14} /> Case AI
            </button>
            {permissions.add_hearings && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenAddHearing(caseRecord.id)}
              >
                <CalendarPlus size={14} /> Add Hearing
              </button>
            )}
          </div>
        </div>

        {/* Lifecycle Controls Bar */}
        {(permissions.manage_status || permissions.mark_closed) && (
          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-muted)' }}>
                Case Lifecycle Status:
              </span>
              <select
                className="form-control"
                style={{ width: 190, padding: '6px 10px' }}
                value={caseRecord.status}
                onChange={(e) => {
                  const next = e.target.value as CaseStatus;
                  if (next === caseRecord.status) return;
                  if (next === 'Closed') {
                    setCloseConfirmed(false);
                    setClosureDate(new Date().toISOString().slice(0, 10));
                    setCloseModalOpen(true);
                    return;
                  }
                  if (caseRecord.status === 'Closed') {
                    setReopenStatus(next);
                    setReopenDate(new Date().toISOString().slice(0, 10));
                    setReopenModalOpen(true);
                    return;
                  }
                  handleStatusChange(next);
                }}
              >
                <option value="Active" disabled={!permissions.manage_status}>
                  Active
                </option>
                <option value="Needs Review" disabled={!permissions.manage_status}>
                  Needs Review
                </option>
                <option value="Pending" disabled={!permissions.manage_status}>
                  Pending
                </option>
                <option value="Closed" disabled={!permissions.mark_closed}>
                  Closed{!permissions.mark_closed ? ' (No permission)' : ''}
                </option>
              </select>
              {caseRecord.status === 'Closed' && (
                <span className="status-badge status-closed">Closed (History Preserved)</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {caseRecord.status !== 'Closed' && permissions.mark_closed && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    setCloseConfirmed(false);
                    setClosureDate(new Date().toISOString().slice(0, 10));
                    setCloseModalOpen(true);
                  }}
                >
                  <CheckCircle2 size={14} /> Mark as Closed
                </button>
              )}
              {caseRecord.status === 'Closed' && permissions.manage_status && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setReopenDate(new Date().toISOString().slice(0, 10));
                    setReopenModalOpen(true);
                  }}
                >
                  <RotateCcw size={14} /> Reopen Case
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 5 Tabs: Overview, Hearings, Documents, Notes, Activity History */}
      <div className="tabs-bar" style={{ overflowX: 'auto' }}>
        <button
          type="button"
          className={`tab-btn ${tab === 'overview' ? 'active' : ''}`}
          onClick={() => setTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'hearings' ? 'active' : ''}`}
          onClick={() => setTab('hearings')}
        >
          Hearings ({hearings.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'documents' ? 'active' : ''}`}
          onClick={() => setTab('documents')}
        >
          Documents ({documents.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'notes' ? 'active' : ''}`}
          onClick={() => setTab('notes')}
        >
          Notes ({notes.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          <History size={13} style={{ verticalAlign: 'middle' }} /> Activity History (
          {activityLogs.length})
        </button>
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="case-meta-grid">
          <div className="card">
            <div className="card-header">
              <div className="card-title">Case Information</div>
            </div>
            <div className="card-body">
              <div className="info-grid">
                <div className="info-cell">
                  <label>Case Number</label>
                  <div>{caseRecord.case_number}</div>
                </div>
                <div className="info-cell">
                  <label>Case Type</label>
                  <div>{caseRecord.case_type}</div>
                </div>
                <div className="info-cell">
                  <label>Court</label>
                  <div>{caseRecord.court}</div>
                </div>
                <div className="info-cell">
                  <label>Judge</label>
                  <div>{caseRecord.judge || 'Not specified'}</div>
                </div>
                <div className="info-cell">
                  <label>Filing Date</label>
                  <div>{caseRecord.filing_date || 'Not specified'}</div>
                </div>
                <div className="info-cell">
                  <label>Status</label>
                  <div>{caseRecord.status}</div>
                </div>
                {caseRecord.reopened_at && (
                  <div className="info-cell" style={{ gridColumn: '1 / -1' }}>
                    <label>Reopened On</label>
                    <div>
                      {caseRecord.reopened_at}{' '}
                      {caseRecord.reopen_remarks ? `— ${caseRecord.reopen_remarks}` : ''}
                    </div>
                  </div>
                )}
              </div>

              {caseRecord.description && (
                <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <div
                    style={{
                      fontSize: 11.5,
                      textTransform: 'uppercase',
                      color: 'var(--ink-muted)',
                      marginBottom: 6,
                    }}
                  >
                    Case Description & Facts
                  </div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>{caseRecord.description}</div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">Client Information</div>
            </div>
            <div className="card-body">
              {caseRecord.client_id && caseRecord.client_name ? (
                <div className="info-grid">
                  <div className="info-cell">
                    <label>Client Name</label>
                    <div>{caseRecord.client_name}</div>
                  </div>
                  <div className="info-cell">
                    <label>Organization</label>
                    <div>{caseRecord.client_organization || 'Individual'}</div>
                  </div>
                  <div className="info-cell">
                    <label>Phone</label>
                    <div>{caseRecord.client_phone || '—'}</div>
                  </div>
                  <div className="info-cell">
                    <label>Email</label>
                    <div>{caseRecord.client_email || '—'}</div>
                  </div>
                  <div className="info-cell" style={{ gridColumn: '1 / -1' }}>
                    <label>Address</label>
                    <div>{caseRecord.client_address || '—'}</div>
                  </div>
                </div>
              ) : caseRecord.is_owner ? (
                <div>
                  <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    No client is linked to this case yet. Link an existing client below:
                  </p>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select
                      className="form-control"
                      value={linkClientId}
                      onChange={(e) => setLinkClientId(e.target.value)}
                    >
                      <option value="">Select a client...</option>
                      {clients.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.name} {cl.organization ? `(${cl.organization})` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!linkClientId || linkingClient}
                      onClick={handleLinkClient}
                    >
                      <Link2 size={14} /> Link Client
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  No client linked by the junior owner.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HEARINGS */}
      {tab === 'hearings' && (
        <div className="list-stack" style={{ gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <div className="card-title">Upcoming Hearings ({upcomingHearings.length})</div>
              {permissions.add_hearings && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenAddHearing(caseRecord.id)}
                >
                  <Plus size={14} /> Add Hearing
                </button>
              )}
            </div>
            <div className="card-body">
              <div className="list-stack">
                {upcomingHearings.map((h) => (
                  <div key={h.id} className="row-item">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="tag-pill">{h.activity_type}</span>
                        <span style={{ fontWeight: 700 }}>{h.title}</span>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                        {h.hearing_date} at {h.hearing_time || '10:30'} •{' '}
                        {[h.court, h.courtroom].filter(Boolean).join(' • ')}
                      </div>
                      {h.purpose && <div style={{ fontSize: 12.5, marginTop: 4 }}>{h.purpose}</div>}
                      {(h.outcome || h.remarks) && (
                        <div style={{ fontSize: 12, color: 'var(--navy)', marginTop: 4 }}>
                          {h.outcome ? `Outcome: ${h.outcome}` : ''}{' '}
                          {h.remarks ? `• Remarks: ${h.remarks}` : ''}
                        </div>
                      )}
                    </div>
                    {permissions.add_hearings && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingHearing(h);
                            setHRemarks(h.remarks || '');
                            setHOutcome(h.outcome || '');
                            setPostHearingStatus('');
                          }}
                        >
                          Record Outcome
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            await api.deleteHearing(h.id);
                            await loadDetails();
                            await onCaseDataChanged();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {upcomingHearings.length === 0 && (
                  <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    No upcoming hearings scheduled.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">Previous Hearings ({previousHearings.length})</div>
            </div>
            <div className="card-body">
              <div className="list-stack">
                {previousHearings.map((h) => (
                  <div key={h.id} className="row-item">
                    <div>
                      <div style={{ fontWeight: 700 }}>{h.title}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {h.hearing_date} at {h.hearing_time || '10:30'} • {h.purpose}
                      </div>
                      {(h.outcome || h.remarks) && (
                        <div style={{ fontSize: 12.5, color: 'var(--navy)', marginTop: 4 }}>
                          {h.outcome ? `Outcome: ${h.outcome}` : ''}{' '}
                          {h.remarks ? `• Remarks: ${h.remarks}` : ''}
                        </div>
                      )}
                    </div>
                    {permissions.add_hearings && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingHearing(h);
                          setHRemarks(h.remarks || '');
                          setHOutcome(h.outcome || '');
                          setPostHearingStatus('');
                        }}
                      >
                        Update Remarks
                      </button>
                    )}
                  </div>
                ))}
                {previousHearings.length === 0 && (
                  <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    No previous hearings on record.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DOCUMENTS */}
      {tab === 'documents' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div className="card-title">
              <FileText size={17} /> Case Documents
            </div>
            {permissions.upload_documents && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenUpload(caseRecord.id)}
              >
                <Upload size={14} /> Upload Document
              </button>
            )}
          </div>
          <div className="card-body">
            <div className="toolbar-bar">
              <div className="search-box">
                <Search size={16} />
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search documents in this case..."
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="filter-pills" style={{ marginBottom: 14 }}>
              {docCategoriesInCase.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-pill ${docCategoryFilter === cat ? 'active' : ''}`}
                  onClick={() => setDocCategoryFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="list-stack">
              {visibleDocuments.map((doc) => (
                <div key={doc.id} className="row-item">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                        {doc.converted_filename}
                      </span>
                      <span className="tag-pill">{doc.category_name}</span>
                      <span className="tag-pill">
                        {doc.upload_source.startsWith('mobile') ? (
                          <>
                            <Smartphone size={11} /> {doc.upload_source}
                          </>
                        ) : (
                          <>
                            <Laptop size={11} /> desktop
                          </>
                        )}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                      Original: <strong>{doc.original_filename}</strong> •{' '}
                      {(doc.file_size / 1024).toFixed(1)} KB •{' '}
                      {new Date(doc.uploaded_at).toLocaleString()}
                      {doc.uploaded_by_name ? ` • By ${doc.uploaded_by_name}` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onPreviewDocument(doc)}
                    >
                      <Eye size={14} /> Preview
                    </button>
                    {permissions.download_documents && (
                      <a
                        className="btn btn-secondary btn-sm"
                        href={api.getDocumentDownloadUrl(doc.id, false)}
                        download={doc.converted_filename}
                        style={{ textDecoration: 'none' }}
                      >
                        <Download size={14} /> Download
                      </a>
                    )}
                    {caseRecord.is_owner && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await api.deleteDocument(doc.id);
                          await loadDetails();
                          await onCaseDataChanged();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {visibleDocuments.length === 0 && (
                <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  No documents found in this case.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NOTES */}
      {tab === 'notes' && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">Case Notes</div>
          </div>
          <div className="card-body">
            {permissions.add_notes ? (
              <form onSubmit={handleAddNote} style={{ marginBottom: 18 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 190px', gap: 8, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Note heading (optional)"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                  <select
                    className="form-control"
                    value={noteVisibility}
                    onChange={(e) => setNoteVisibility(e.target.value as 'shared' | 'private')}
                  >
                    <option value="shared">Shared Note (Authorized users)</option>
                    <option value="private">Private Note (Only me)</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <textarea
                    className="form-control"
                    placeholder="Write case strategy notes or private reminders..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Plus size={14} /> Save Note
                </button>
              </form>
            ) : (
              <div style={{ marginBottom: 14, fontSize: 13, color: 'var(--ink-muted)' }}>
                You have read-only access for notes on this shared case.
              </div>
            )}

            <div className="list-stack">
              {notes.map((n) => (
                <div key={n.id} className="row-item">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      {n.title && <span style={{ fontWeight: 700 }}>{n.title}</span>}
                      <span className="tag-pill">
                        {n.visibility === 'private' ? (
                          <>
                            <Lock size={11} /> Private
                          </>
                        ) : (
                          <>
                            <Globe size={11} /> Shared
                          </>
                        )}
                      </span>
                    </div>
                    <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{n.content}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 6 }}>
                      {n.author_name ? `${n.author_name} • ` : ''}
                      {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      await api.deleteCaseNote(caseRecord.id, n.id);
                      await loadDetails();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {notes.length === 0 && (
                <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  No notes recorded for this case yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVITY HISTORY (AUDIT LOG) */}
      {tab === 'history' && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <History size={17} /> Case Activity History (Audit Log)
            </div>
          </div>
          <div className="card-body">
            <div className="list-stack">
              {activityLogs.map((log) => (
                <div key={log.id} className="row-item">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tag-pill">{log.action}</span>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{log.actor_name}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        ({log.actor_role})
                      </span>
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{log.details}</div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', flexShrink: 0 }}>
                    {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
              {activityLogs.length === 0 && (
                <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  No activity logged yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mark as Closed Confirmation Modal */}
      {closeModalOpen && (
        <div className="modal-backdrop" onClick={() => setCloseModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">Confirm Case Closure</div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setCloseModalOpen(false)}
              >
                Cancel
              </button>
            </div>
            <form onSubmit={handleConfirmClose} className="card-body">
              <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
                Closing this case moves it to <strong>Closed Cases</strong> while preserving all
                documents, hearings, notes, and audit history. You can reopen it anytime.
              </p>
              <div className="form-group">
                <label className="form-label">Closure Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={closureDate}
                  onChange={(e) => setClosureDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Closure Remarks</label>
                <textarea
                  className="form-control"
                  placeholder="e.g., Final judgment pronounced / Matter settled by consent terms..."
                  value={closureRemarks}
                  onChange={(e) => setClosureRemarks(e.target.value)}
                  required
                />
              </div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                <input
                  type="checkbox"
                  checked={closeConfirmed}
                  onChange={(e) => setCloseConfirmed(e.target.checked)}
                />
                I confirm that this case is resolved and ready to be marked as Closed.
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCloseModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={!closeConfirmed}
                >
                  Confirm & Mark Closed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Case Modal */}
      {reopenModalOpen && (
        <div className="modal-backdrop" onClick={() => setReopenModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">Reopen Closed Case</div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReopenModalOpen(false)}
              >
                Cancel
              </button>
            </div>
            <form onSubmit={handleReopenCase} className="card-body">
              <div className="form-group">
                <label className="form-label">Reopening Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={reopenDate}
                  onChange={(e) => setReopenDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">New Status</label>
                <select
                  className="form-control"
                  value={reopenStatus}
                  onChange={(e) =>
                    setReopenStatus(e.target.value as Exclude<CaseStatus, 'Closed'>)
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Needs Review">Needs Review</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Reason for Reopening</label>
                <textarea
                  className="form-control"
                  value={reopenRemarks}
                  onChange={(e) => setReopenRemarks(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReopenModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Reopen Case
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hearing Remarks / Outcome Modal */}
      {editingHearing && (
        <div className="modal-backdrop" onClick={() => setEditingHearing(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">Hearing Outcome & Remarks</div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingHearing(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveHearingUpdate} className="card-body">
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                {editingHearing.title} ({editingHearing.hearing_date})
              </div>
              <div className="form-group">
                <label className="form-label">Hearing Outcome</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g., Adjourned for reply / Stay granted"
                  value={hOutcome}
                  onChange={(e) => setHOutcome(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Hearing Remarks</label>
                <textarea
                  className="form-control"
                  value={hRemarks}
                  onChange={(e) => setHRemarks(e.target.value)}
                />
              </div>
              {permissions.manage_status && caseRecord.status !== 'Closed' && (
                <div className="form-group">
                  <label className="form-label">
                    Update Case Status After Hearing (Optional — never auto-closes)
                  </label>
                  <select
                    className="form-control"
                    value={postHearingStatus}
                    onChange={(e) => setPostHearingStatus(e.target.value)}
                  >
                    <option value="">Keep current status ({caseRecord.status})</option>
                    <option value="Active">Active</option>
                    <option value="Needs Review">Needs Review</option>
                    <option value="Pending">Pending</option>
                    {permissions.mark_closed && (
                      <option value="Closed">Closed (Confirm Closure...)</option>
                    )}
                  </select>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingHearing(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Hearing Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Junior Share Access Modal */}
      {shareModalOpen && (
        <div className="modal-backdrop" onClick={() => setShareModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">
                <Share2 size={17} /> Share Access with Registered Advocate
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShareModalOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="card-body" style={{ overflowY: 'auto' }}>
              {shareErr && <div className="error-banner">{shareErr}</div>}
              {shareMsg && (
                <div
                  style={{
                    background: '#edf7f1',
                    color: '#137345',
                    padding: '9px 12px',
                    borderRadius: 9,
                    fontSize: 13,
                    marginBottom: 12,
                    fontWeight: 600,
                  }}
                >
                  {shareMsg}
                </div>
              )}

              <form onSubmit={handleShareSubmit}>
                <div className="form-group">
                  <label className="form-label">
                    Registered Advocate Gmail Address <span className="req-star">*</span>
                  </label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="advocate1@gmail.com"
                    value={shareEmail}
                    onChange={(e) => setShareEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Advocate Permissions</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {PERMISSION_LABELS.map((perm) => (
                      <label
                        key={perm.key}
                        className="row-item"
                        style={{ padding: '8px 10px', cursor: 'pointer', alignItems: 'center' }}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 600 }}>{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={perm.key === 'view_case' ? true : sharePerms[perm.key]}
                          disabled={perm.key === 'view_case'}
                          onChange={(e) =>
                            setSharePerms((prev) => ({ ...prev, [perm.key]: e.target.checked }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" disabled={sharing}>
                  {sharing ? 'Sharing...' : 'Grant Share Access'}
                </button>
              </form>

              {shares.length > 0 && (
                <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                    Advocates With Access ({shares.filter((s) => s.status === 'active').length})
                  </div>
                  <div className="list-stack">
                    {shares.map((s) => (
                      <div key={s.id} className="row-item">
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {s.advocate_name} ({s.advocate_email})
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                            Status: {s.status} • Shared: {new Date(s.shared_at).toLocaleString()}
                          </div>
                        </div>
                        {s.status === 'active' && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              await api.revokeShare(s.id);
                              await loadDetails();
                              await onCaseDataChanged();
                            }}
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Case AI Modal */}
      {aiOpen && (
        <div className="modal-backdrop" onClick={() => setAiOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">
                <Sparkles size={17} color="var(--gold)" /> Case AI Workspace Summary
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAiOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="card-body" style={{ overflowY: 'auto' }}>
              {aiLoading || !aiSummary ? (
                <div>Analyzing case records...</div>
              ) : (
                <div className="list-stack">
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    Synthesized strictly from your stored case metadata, hearings, documents, and notes:
                  </div>
                  {aiSummary.highlights.map((item, idx) => (
                    <div key={idx} className="row-item">
                      <div style={{ fontSize: 13.5 }}>{item}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
