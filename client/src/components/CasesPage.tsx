import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Layers,
  X,
  UserPlus,
  FileText,
  Calendar as CalendarIcon,
  Share2,
} from 'lucide-react';
import { api } from '../api';
import type { AccountRole, CaseStats, CaseStatus, Client, LegalCase } from '../types';

interface CasesPageProps {
  cases: LegalCase[];
  stats: CaseStats;
  clients: Client[];
  userRole: AccountRole;
  onRefresh: () => Promise<void>;
  onOpenCase: (caseId: string) => void;
  openCreateDrawer: boolean;
  setOpenCreateDrawer: (open: boolean) => void;
}

const CASE_STATUSES: CaseStatus[] = ['Active', 'Needs Review', 'Pending', 'Closed'];
const CASE_TYPES = [
  'Civil',
  'Criminal',
  'Commercial',
  'Property',
  'Family',
  'Arbitration',
  'Constitutional',
  'Tax',
  'Corporate',
  'Labor',
  'Financial',
  'Other',
];

export const CasesPage: React.FC<CasesPageProps> = ({
  cases,
  stats,
  clients,
  userRole,
  onRefresh,
  onOpenCase,
  openCreateDrawer,
  setOpenCreateDrawer,
}) => {
  const [search, setSearch] = useState('');
  const [matterFilter, setMatterFilter] = useState<'All Matters' | CaseStatus>('All Matters');
  const [clientFilter, setClientFilter] = useState<string>('All Clients');
  const [statusDropdown, setStatusDropdown] = useState<string>('All Statuses');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [groupByStatus, setGroupByStatus] = useState(false);

  const [drawerTab, setDrawerTab] = useState<'essential' | 'details'>('essential');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [caseTitle, setCaseTitle] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [filingDate, setFilingDate] = useState(new Date().toISOString().slice(0, 10));
  const [court, setCourt] = useState('');
  const [judge, setJudge] = useState('');
  const [status, setStatus] = useState<CaseStatus>('Active');
  const [caseType, setCaseType] = useState('Civil');
  const [clientId, setClientId] = useState('');
  const [description, setDescription] = useState('');

  const [showInlineClient, setShowInlineClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');

  const resetNewCaseForm = () => {
    setDrawerTab('essential');
    setFormError('');
    setCaseTitle('');
    setCaseNumber('');
    setFilingDate(new Date().toISOString().slice(0, 10));
    setCourt('');
    setJudge('');
    setStatus('Active');
    setCaseType('Civil');
    setClientId('');
    setDescription('');
    setShowInlineClient(false);
    setNewClientName('');
    setNewClientPhone('');
    setNewClientEmail('');
  };

  const handleAddInlineClient = async () => {
    if (!newClientName.trim()) {
      setFormError('Please enter the new client name.');
      return;
    }
    try {
      const res = await api.createClient({
        name: newClientName.trim(),
        phone: newClientPhone.trim(),
        email: newClientEmail.trim(),
      });
      await onRefresh();
      setClientId(res.client.id);
      setShowInlineClient(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientEmail('');
      setFormError('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create client.');
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!court.trim()) {
      setFormError('Court is required.');
      return;
    }
    if (!caseTitle.trim()) {
      setFormError('Case Title is required (see Details tab).');
      setDrawerTab('details');
      return;
    }
    if (!caseNumber.trim()) {
      setFormError('Case Number is required (see Details tab).');
      setDrawerTab('details');
      return;
    }

    setSaving(true);
    try {
      await api.createCase({
        case_title: caseTitle.trim(),
        case_number: caseNumber.trim(),
        filing_date: filingDate,
        court: court.trim(),
        judge: judge.trim(),
        status,
        case_type: caseType,
        client_id: clientId || null,
        description: description.trim(),
      });
      await onRefresh();
      resetNewCaseForm();
      setOpenCreateDrawer(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create case.');
    } finally {
      setSaving(false);
    }
  };

  const filteredCases = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = cases.filter((c) => {
      if (matterFilter !== 'All Matters' && c.status !== matterFilter) return false;
      if (statusDropdown !== 'All Statuses' && c.status !== statusDropdown) return false;
      if (clientFilter !== 'All Clients' && c.client_id !== clientFilter) return false;
      if (term) {
        const hay = `${c.case_title} ${c.case_number} ${c.court}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sortOrder === 'title') return a.case_title.localeCompare(b.case_title);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [cases, matterFilter, statusDropdown, clientFilter, search, sortOrder]);

  const groupedCases = useMemo(() => {
    const groups: Record<CaseStatus, LegalCase[]> = {
      Active: [],
      'Needs Review': [],
      Pending: [],
      Closed: [],
    };
    for (const c of filteredCases) {
      groups[c.status]?.push(c);
    }
    return groups;
  }, [filteredCases]);

  const renderAssignClientBlock = () => (
    <div className="form-group">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <label className="form-label" style={{ marginBottom: 0 }}>
          Assign Client
        </label>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '2px 6px', color: 'var(--navy)' }}
          onClick={() => setShowInlineClient((v) => !v)}
        >
          <UserPlus size={13} /> {showInlineClient ? 'Cancel New Client' : '+ Add New Client'}
        </button>
      </div>

      <select
        className="form-control"
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
      >
        <option value="">-- Select Existing Client (Optional) --</option>
        {clients.map((cl) => (
          <option key={cl.id} value={cl.id}>
            {cl.name} {cl.organization ? `(${cl.organization})` : ''}
          </option>
        ))}
      </select>

      {showInlineClient && (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 10,
            background: '#f5f8ff',
            border: '1px solid #c9daf8',
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8, color: 'var(--navy)' }}>
            Quick Add Client
          </div>
          <div className="form-group" style={{ marginBottom: 8 }}>
            <input
              type="text"
              className="form-control"
              placeholder="Client full name *"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
            <input
              type="text"
              className="form-control"
              placeholder="Phone"
              value={newClientPhone}
              onChange={(e) => setNewClientPhone(e.target.value)}
            />
            <input
              type="email"
              className="form-control"
              placeholder="Email"
              value={newClientEmail}
              onChange={(e) => setNewClientEmail(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleAddInlineClient}
          >
            Save & Select Client
          </button>
        </div>
      )}
    </div>
  );

  const renderCaseRow = (c: LegalCase) => (
    <tr key={c.id} onClick={() => onOpenCase(c.id)}>
      <td>
        <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{c.case_title}</div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
          {c.case_number} • {c.case_type}
        </div>
      </td>
      <td>
        <div>{c.court}</div>
        {c.judge && <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{c.judge}</div>}
      </td>
      <td>{c.client_name || <span style={{ color: 'var(--ink-muted)' }}>Unassigned</span>}</td>
      <td>
        <span className={`status-badge status-${c.status.toLowerCase().replace(/\s+/g, '-')}`}>
          {c.status}
        </span>
      </td>
      <td>
        {c.next_hearing_date ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
            <CalendarIcon size={13} color="var(--navy)" /> {c.next_hearing_date}
          </span>
        ) : (
          <span style={{ color: 'var(--ink-muted)', fontSize: 12.5 }}>None scheduled</span>
        )}
      </td>
      <td>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="tag-pill">
            <FileText size={12} /> {c.document_count ?? 0}
          </span>
          {userRole === 'Junior' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCase(c.id);
              }}
              title="Open Case to Share Access"
            >
              <Share2 size={12} /> {c.share_count ? `Shared (${c.share_count})` : 'Share Access'}
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Cases</h1>
          <p className="page-subtitle">
            Create, search, filter, manage lifecycle statuses, and review closed cases
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            resetNewCaseForm();
            setOpenCreateDrawer(true);
          }}
        >
          <Plus size={16} /> New Case
        </button>
      </div>

      {/* Case Status Statistics */}
      <div className="stats-row-4" style={{ marginBottom: 18 }}>
        {(
          [
            { key: 'Active', color: 'var(--active-fg)' },
            { key: 'Needs Review', color: 'var(--review-fg)' },
            { key: 'Pending', color: 'var(--pending-fg)' },
            { key: 'Closed', color: 'var(--closed-fg)' },
          ] as const
        ).map((item) => (
          <div
            key={item.key}
            className={`stat-tile ${matterFilter === item.key ? 'selected' : ''}`}
            onClick={() =>
              setMatterFilter((prev) => (prev === item.key ? 'All Matters' : item.key))
            }
          >
            <div className="stat-value" style={{ color: item.color }}>
              {stats[item.key]}
            </div>
            <div className="stat-label">{item.key}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search by Case title, Case number, or Court..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="form-control"
              style={{ width: 175 }}
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
            >
              <option value="All Clients">All Clients</option>
              {clients.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.name}
                </option>
              ))}
            </select>

            <select
              className="form-control"
              style={{ width: 150 }}
              value={statusDropdown}
              onChange={(e) => setStatusDropdown(e.target.value)}
            >
              <option value="All Statuses">All Statuses</option>
              {CASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              className="form-control"
              style={{ width: 150 }}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'title')}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="title">Title (A–Z)</option>
            </select>

            <button
              type="button"
              className={`btn btn-sm ${groupByStatus ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setGroupByStatus((v) => !v)}
            >
              <Layers size={14} /> Group by Status
            </button>
          </div>

          <div className="filter-pills" style={{ marginBottom: 16 }}>
            {(['All Matters', 'Active', 'Needs Review', 'Pending', 'Closed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`filter-pill ${matterFilter === tab ? 'active' : ''}`}
                onClick={() => setMatterFilter(tab)}
              >
                {tab === 'Closed' ? 'Closed Cases' : tab}
              </button>
            ))}
          </div>

          {!groupByStatus ? (
            <div className="cases-table-wrap">
              <table className="cases-table">
                <thead>
                  <tr>
                    <th>Case Title & Number</th>
                    <th>Court & Judge</th>
                    <th>Client</th>
                    <th>Status</th>
                    <th>Next Hearing</th>
                    <th>Docs & Sharing</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map(renderCaseRow)}
                  {filteredCases.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 28 }}>
                        No legal cases match your search or filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="list-stack" style={{ gap: 18 }}>
              {CASE_STATUSES.map((st) => {
                const group = groupedCases[st];
                if (group.length === 0) return null;
                return (
                  <div key={st} style={{ border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '10px 16px',
                        background: '#f8fafc',
                        borderBottom: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span className={`status-badge status-${st.toLowerCase().replace(/\s+/g, '-')}`}>
                        {st === 'Closed' ? 'Closed Cases' : st}
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-muted)' }}>
                        {group.length} case(s)
                      </span>
                    </div>
                    <div className="cases-table-wrap">
                      <table className="cases-table">
                        <tbody>{group.map(renderCaseRow)}</tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* New Case Side Panel (Essential + Details tabs) */}
      {openCreateDrawer && (
        <div className="overlay-backdrop" onClick={() => setOpenCreateDrawer(false)}>
          <div className="side-panel" onClick={(e) => e.stopPropagation()}>
            <div className="side-panel-header">
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: 'var(--navy)' }}>New Case</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Complete Essential and Details tabs to register a legal case
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setOpenCreateDrawer(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleCreateCase}
              style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
            >
              <div className="side-panel-body">
                <div className="tabs-bar">
                  <button
                    type="button"
                    className={`tab-btn ${drawerTab === 'essential' ? 'active' : ''}`}
                    onClick={() => setDrawerTab('essential')}
                  >
                    1. Essential
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${drawerTab === 'details' ? 'active' : ''}`}
                    onClick={() => setDrawerTab('details')}
                  >
                    2. Details
                  </button>
                </div>

                {formError && <div className="error-banner">{formError}</div>}

                {drawerTab === 'essential' ? (
                  <div>
                    <div className="form-group">
                      <label className="form-label">
                        Court <span className="req-star">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g., High Court of Bombay"
                        value={court}
                        onChange={(e) => setCourt(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Judge</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g., Hon. Justice R. K. Kulkarni"
                        value={judge}
                        onChange={(e) => setJudge(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Status</label>
                        <select
                          className="form-control"
                          value={status}
                          onChange={(e) => setStatus(e.target.value as CaseStatus)}
                        >
                          {CASE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Case Type</label>
                        <select
                          className="form-control"
                          value={caseType}
                          onChange={(e) => setCaseType(e.target.value)}
                        >
                          {CASE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {renderAssignClientBlock()}

                    <div className="form-group">
                      <label className="form-label">Description</label>
                      <textarea
                        className="form-control"
                        placeholder="Brief description of the case, facts, or background..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>

                    <div
                      style={{
                        background: '#f5f7fc',
                        borderRadius: 9,
                        padding: '10px 12px',
                        fontSize: 12.5,
                        color: 'var(--navy)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>Next: Fill Case Title & Case Number in Details tab</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setDrawerTab('details')}
                      >
                        Go to Details →
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="form-group">
                      <label className="form-label">
                        Case Title <span className="req-star">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g., Sharma vs. Apex Developers"
                        value={caseTitle}
                        onChange={(e) => setCaseTitle(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">
                          Case Number <span className="req-star">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g., WP/2048/2026"
                          value={caseNumber}
                          onChange={(e) => setCaseNumber(e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Filing Date</label>
                        <input
                          type="date"
                          className="form-control"
                          value={filingDate}
                          onChange={(e) => setFilingDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        Court <span className="req-star">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g., High Court of Bombay"
                        value={court}
                        onChange={(e) => setCourt(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Judge</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Judge name"
                        value={judge}
                        onChange={(e) => setJudge(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Status</label>
                        <select
                          className="form-control"
                          value={status}
                          onChange={(e) => setStatus(e.target.value as CaseStatus)}
                        >
                          {CASE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Case Type</label>
                        <select
                          className="form-control"
                          value={caseType}
                          onChange={(e) => setCaseType(e.target.value)}
                        >
                          {CASE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {renderAssignClientBlock()}
                  </div>
                )}
              </div>

              <div className="side-panel-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setOpenCreateDrawer(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creating Case...' : 'Create Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
