import React, { useMemo, useState } from 'react';
import {
  Search,
  UserCheck,
  Eye,
  FileText,
  Calendar as CalendarIcon,
  Shield,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { CaseShare, CaseStatus, JuniorWorkItem, SharePermissions } from '../types';

export const PERMISSION_LABELS: Array<{ key: keyof SharePermissions; label: string }> = [
  { key: 'view_case', label: 'View Case' },
  { key: 'download_documents', label: 'Download Documents' },
  { key: 'add_notes', label: 'Add Notes' },
  { key: 'upload_documents', label: 'Upload Documents' },
  { key: 'edit_case', label: 'Edit Case Info' },
  { key: 'add_hearings', label: 'Add Hearings' },
  { key: 'manage_status', label: 'Manage Status' },
  { key: 'mark_closed', label: 'Mark as Closed' },
];

export const JuniorWorkPage: React.FC<{
  items: JuniorWorkItem[];
  onOpenCase: (caseId: string) => void;
}> = ({ items, onOpenCase }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | CaseStatus>('All');

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (term) {
        const hay = `${item.case_title} ${item.case_number} ${item.junior_name} ${item.junior_email}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [items, search, statusFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Junior Work</h1>
          <p className="page-subtitle">
            Review and collaborate on cases explicitly shared with you by your juniors (separate from My Cases)
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search by Case title, Case number, or Junior name/email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-pills">
              {(['All', 'Active', 'Pending', 'Needs Review', 'Closed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`filter-pill ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="list-stack" style={{ gap: 12 }}>
            {filtered.map((item) => {
              const granted = PERMISSION_LABELS.filter((p) => item.permissions[p.key]).map(
                (p) => p.label
              );
              return (
                <div
                  key={item.share_id}
                  className="card"
                  style={{ padding: 16, background: 'var(--surface-alt)' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 14,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: 260, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span
                          className={`status-badge status-${item.status
                            .toLowerCase()
                            .replace(/\s+/g, '-')}`}
                        >
                          {item.status}
                        </span>
                        <span className="tag-pill">{item.case_number}</span>
                        <span className="tag-pill" style={{ background: '#e7f0ff', color: '#17428a' }}>
                          <UserCheck size={12} /> Shared by: {item.junior_name} ({item.junior_email})
                        </span>
                      </div>

                      <h3 style={{ margin: '8px 0 4px', fontSize: 16.5, color: 'var(--navy)' }}>
                        {item.case_title}
                      </h3>
                      <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                        Court: {item.court} • Client: {item.client_name || 'Unassigned'}
                        {item.client_phone ? ` (${item.client_phone})` : ''}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 14,
                          flexWrap: 'wrap',
                          marginTop: 8,
                          fontSize: 12.5,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <span>
                          <CalendarIcon size={13} style={{ verticalAlign: 'middle' }} /> Next Hearing:{' '}
                          <strong>{item.next_hearing_date || 'None scheduled'}</strong>
                        </span>
                        <span>
                          <FileText size={13} style={{ verticalAlign: 'middle' }} /> Documents:{' '}
                          <strong>{item.document_count ?? 0}</strong>
                          {item.last_document_upload
                            ? ` (Last: ${new Date(item.last_document_upload).toLocaleDateString()})`
                            : ''}
                        </span>
                      </div>

                      <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
                          Permissions:
                        </span>
                        {granted.map((g) => (
                          <span key={g} className="tag-pill" style={{ fontSize: 11 }}>
                            {g}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenCase(item.id)}
                    >
                      <Eye size={14} /> View Case Details
                    </button>
                  </div>
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div style={{ textAlign: 'center', padding: 32, color: 'var(--ink-muted)' }}>
                No junior-shared cases match your search or filters.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SharedCasesJuniorPage: React.FC<{
  shares: CaseShare[];
  onRefresh: () => Promise<void>;
  onOpenCase: (caseId: string) => void;
}> = ({ shares, onRefresh, onOpenCase }) => {
  const [editingShare, setEditingShare] = useState<CaseShare | null>(null);
  const [draftPerms, setDraftPerms] = useState<SharePermissions | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSavePerms = async () => {
    if (!editingShare || !draftPerms) return;
    setSaving(true);
    try {
      await api.updateSharePermissions(editingShare.id, draftPerms);
      setEditingShare(null);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Shared Cases</h1>
          <p className="page-subtitle">
            Track which cases you have shared, with which advocates, and manage or revoke their permissions
          </p>
        </div>
      </div>

      <div className="card">
        <div className="cases-table-wrap">
          <table className="cases-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Shared With (Advocate)</th>
                <th>Shared Date & Time</th>
                <th>Status</th>
                <th>Permissions</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shares.map((s) => {
                const granted = PERMISSION_LABELS.filter((p) => s.permissions[p.key]).map(
                  (p) => p.label
                );
                return (
                  <tr key={s.id}>
                    <td onClick={() => onOpenCase(s.case_id)}>
                      <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{s.case_title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {s.case_number} • {s.case_status}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.advocate_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {s.advocate_email}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      {new Date(s.shared_at).toLocaleString()}
                      {s.revoked_at && (
                        <div style={{ color: 'var(--danger-fg)' }}>
                          Revoked: {new Date(s.revoked_at).toLocaleDateString()}
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-badge ${
                          s.status === 'active' ? 'status-active' : 'status-closed'
                        }`}
                      >
                        {s.status === 'active' ? 'Active Share' : 'Revoked'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 260 }}>
                        {granted.map((g) => (
                          <span key={g} className="tag-pill" style={{ fontSize: 11 }}>
                            {g}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      {s.status === 'active' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingShare(s);
                              setDraftPerms({ ...s.permissions });
                            }}
                          >
                            <Shield size={13} /> Permissions
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              await api.revokeShare(s.id);
                              await onRefresh();
                            }}
                          >
                            <Trash2 size={13} /> Revoke
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Revoked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {shares.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                    You have not shared any cases yet. Open any case in My Cases and click "Share Access".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingShare && draftPerms && (
        <div className="modal-backdrop" onClick={() => setEditingShare(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div className="card-title">Edit Advocate Permissions</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingShare(null)}>
                Close
              </button>
            </div>
            <div className="card-body">
              <div style={{ fontSize: 13, marginBottom: 12 }}>
                Advocate: <strong>{editingShare.advocate_name}</strong> ({editingShare.advocate_email})
              </div>
              <div className="list-stack">
                {PERMISSION_LABELS.map((perm) => (
                  <label
                    key={perm.key}
                    className="row-item"
                    style={{ cursor: 'pointer', alignItems: 'center' }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{perm.label}</span>
                    <input
                      type="checkbox"
                      checked={perm.key === 'view_case' ? true : draftPerms[perm.key]}
                      disabled={perm.key === 'view_case'}
                      onChange={(e) =>
                        setDraftPerms((prev) =>
                          prev ? { ...prev, [perm.key]: e.target.checked } : prev
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingShare(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving}
                  onClick={handleSavePerms}
                >
                  {saving ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
