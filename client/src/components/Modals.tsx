import React, { useState } from 'react';
import { X, Plus, Trash2, Users, Download } from 'lucide-react';
import { api } from '../api';
import type { Advocate, CaseDocument, CaseStatus, Client, LegalCase } from '../types';

/* 1. Schedule Hearing Modal */
export const ScheduleHearingModal: React.FC<{
  open: boolean;
  onClose: () => void;
  cases: LegalCase[];
  defaultCaseId?: string;
  defaultDate?: string;
  onSaved: () => Promise<void>;
}> = ({ open, onClose, cases, defaultCaseId = '', defaultDate, onSaved }) => {
  const [caseId, setCaseId] = useState(defaultCaseId);
  const [title, setTitle] = useState('');
  const [activityType, setActivityType] = useState<'Hearing' | 'Meeting' | 'Appointment'>('Hearing');
  const [hearingDate, setHearingDate] = useState(
    defaultDate || new Date().toISOString().slice(0, 10)
  );
  const [hearingTime, setHearingTime] = useState('10:30');
  const [court, setCourt] = useState('');
  const [courtroom, setCourtroom] = useState('');
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setCaseId(defaultCaseId);
      setHearingDate(defaultDate || new Date().toISOString().slice(0, 10));
      const matched = cases.find((c) => c.id === defaultCaseId);
      setCourt(matched?.court || '');
      setTitle('');
      setPurpose('');
      setCourtroom('');
      setError('');
    }
  }, [open, defaultCaseId, defaultDate, cases]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Hearing title is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.createHearing({
        case_id: caseId || null,
        title: title.trim(),
        activity_type: activityType,
        hearing_date: hearingDate,
        hearing_time: hearingTime,
        court: court.trim(),
        courtroom: courtroom.trim(),
        purpose: purpose.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div className="card-title">Schedule Hearing / Activity</div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="card-body" style={{ overflowY: 'auto' }}>
          {error && <div className="error-banner">{error}</div>}
          <div className="form-group">
            <label className="form-label">Activity Type</label>
            <select
              className="form-control"
              value={activityType}
              onChange={(e) =>
                setActivityType(e.target.value as 'Hearing' | 'Meeting' | 'Appointment')
              }
            >
              <option value="Hearing">Hearing</option>
              <option value="Meeting">Meeting</option>
              <option value="Appointment">Appointment</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">
              Title <span className="req-star">*</span>
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g., Interim Stay Arguments"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Linked Case (Optional)</label>
            <select
              className="form-control"
              value={caseId}
              onChange={(e) => {
                setCaseId(e.target.value);
                const c = cases.find((x) => x.id === e.target.value);
                if (c) setCourt(c.court);
              }}
            >
              <option value="">-- General / No Case Linked --</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_title} ({c.case_number})
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Date</label>
              <input
                type="date"
                className="form-control"
                value={hearingDate}
                onChange={(e) => setHearingDate(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Time</label>
              <input
                type="time"
                className="form-control"
                value={hearingTime}
                onChange={(e) => setHearingTime(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Court / Venue</label>
              <input
                type="text"
                className="form-control"
                value={court}
                onChange={(e) => setCourt(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Courtroom</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Hall 3"
                value={courtroom}
                onChange={(e) => setCourtroom(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Purpose / Agenda</label>
            <textarea
              className="form-control"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 2. Add Client Modal */
export const AddClientModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}> = ({ open, onClose, onSaved }) => {
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Client name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.createClient({ name, organization, phone, email, address, notes });
      setName('');
      setOrganization('');
      setPhone('');
      setEmail('');
      setAddress('');
      setNotes('');
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add client.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div className="card-title">Add New Client</div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="card-body" style={{ overflowY: 'auto' }}>
          {error && <div className="error-banner">{error}</div>}
          <div className="form-group">
            <label className="form-label">
              Client Name <span className="req-star">*</span>
            </label>
            <input
              type="text"
              className="form-control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Organization / Individual</label>
            <input
              type="text"
              className="form-control"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input
                type="text"
                className="form-control"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Address</label>
            <input
              type="text"
              className="form-control"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Notes</label>
            <textarea
              className="form-control"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 3. Clients Directory Page */
export const ClientsPage: React.FC<{
  clients: Client[];
  onOpenAddClient: () => void;
  onRefresh: () => Promise<void>;
}> = ({ clients, onOpenAddClient, onRefresh }) => {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">Manage clients linked across your advocate matters</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenAddClient}>
          <Plus size={16} /> Add Client
        </button>
      </div>

      <div className="card">
        <div className="cases-table-wrap">
          <table className="cases-table">
            <thead>
              <tr>
                <th>Client Name</th>
                <th>Organization</th>
                <th>Contact</th>
                <th>Address</th>
                <th>Cases</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((cl) => (
                <tr key={cl.id}>
                  <td style={{ fontWeight: 700, color: 'var(--navy)' }}>{cl.name}</td>
                  <td>{cl.organization || 'Individual'}</td>
                  <td>
                    <div>{cl.phone || '—'}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{cl.email}</div>
                  </td>
                  <td>{cl.address || '—'}</td>
                  <td>
                    <span className="tag-pill">
                      <Users size={12} /> {cl.case_count ?? 0}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteClient(cl.id);
                        await onRefresh();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {clients.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                    No clients added yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* 4. Edit Case Modal */
export const EditCaseModal: React.FC<{
  caseRecord: LegalCase | null;
  clients: Client[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}> = ({ caseRecord, clients, onClose, onSaved }) => {
  const [title, setTitle] = useState('');
  const [number, setNumber] = useState('');
  const [court, setCourt] = useState('');
  const [judge, setJudge] = useState('');
  const [status, setStatus] = useState<CaseStatus>('Active');
  const [caseType, setCaseType] = useState('Civil');
  const [clientId, setClientId] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (caseRecord) {
      setTitle(caseRecord.case_title);
      setNumber(caseRecord.case_number);
      setCourt(caseRecord.court);
      setJudge(caseRecord.judge);
      setStatus(caseRecord.status);
      setCaseType(caseRecord.case_type);
      setClientId(caseRecord.client_id || '');
      setDescription(caseRecord.description);
    }
  }, [caseRecord]);

  if (!caseRecord) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateCase(caseRecord.id, {
        case_title: title,
        case_number: number,
        court,
        judge,
        status,
        case_type: caseType,
        client_id: clientId || null,
        description,
      });
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div className="card-title">Edit Case Details</div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSave} className="card-body" style={{ overflowY: 'auto' }}>
          <div className="form-group">
            <label className="form-label">Case Title</label>
            <input
              type="text"
              className="form-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Case Number</label>
              <input
                type="text"
                className="form-control"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select
                className="form-control"
                value={status}
                onChange={(e) => setStatus(e.target.value as CaseStatus)}
              >
                <option value="Active">Active</option>
                <option value="Needs Review">Needs Review</option>
                <option value="Pending">Pending</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Court</label>
            <input
              type="text"
              className="form-control"
              value={court}
              onChange={(e) => setCourt(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Judge</label>
            <input
              type="text"
              className="form-control"
              value={judge}
              onChange={(e) => setJudge(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Client</label>
            <select
              className="form-control"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">-- No Client --</option>
              {clients.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-control"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 5. Edit Advocate Profile Modal */
export const EditProfileModal: React.FC<{
  open: boolean;
  advocate: Advocate;
  onClose: () => void;
  onUpdated: (advocate: Advocate) => void;
}> = ({ open, advocate, onClose, onUpdated }) => {
  const [name, setName] = useState(advocate.name);
  const [officeName, setOfficeName] = useState(advocate.office_name);
  const [profilePicture, setProfilePicture] = useState(advocate.profile_picture || '');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleFilePic = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProfilePicture(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({
        name,
        office_name: officeName,
        profile_picture: profilePicture,
      });
      onUpdated(res.advocate);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div className="card-title">Advocate Profile</div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSave} className="card-body">
          <div className="form-group">
            <label className="form-label">Advocate Name</label>
            <input
              type="text"
              className="form-control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Law Office Name</label>
            <input
              type="text"
              className="form-control"
              value={officeName}
              onChange={(e) => setOfficeName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Profile Picture</label>
            <input
              type="file"
              accept="image/*"
              className="form-control"
              onChange={(e) => handleFilePic(e.target.files?.[0])}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Update Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 6. Document Preview Modal */
export const DocumentPreviewModal: React.FC<{
  doc: CaseDocument | null;
  onClose: () => void;
}> = ({ doc, onClose }) => {
  if (!doc) return null;
  const url = api.getDocumentDownloadUrl(doc.id, true);
  const downloadUrl = api.getDocumentDownloadUrl(doc.id, false);
  const isImage = doc.mime_type.startsWith('image/');
  const isPdfOrText = doc.mime_type === 'application/pdf' || doc.mime_type.startsWith('text/');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 760 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-header">
          <div>
            <div className="card-title">{doc.converted_filename}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Category: {doc.category_name} • Original: {doc.original_filename}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              className="btn btn-primary btn-sm"
              href={downloadUrl}
              download={doc.converted_filename}
              style={{ textDecoration: 'none' }}
            >
              <Download size={14} /> Download
            </a>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="card-body" style={{ overflowY: 'auto', minHeight: 320 }}>
          {isImage ? (
            <img
              src={url}
              alt={doc.converted_filename}
              style={{ maxWidth: '100%', borderRadius: 8 }}
            />
          ) : isPdfOrText ? (
            <iframe
              src={url}
              title={doc.converted_filename}
              style={{ width: '100%', height: 420, border: '1px solid var(--border)', borderRadius: 8 }}
            />
          ) : (
            <div style={{ textAlign: 'center', padding: 36 }}>
              <p style={{ color: 'var(--ink-muted)' }}>
                Preview is not available for this file format ({doc.mime_type}). Use Download above to open locally.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
