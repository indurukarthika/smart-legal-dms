import express from 'express';
import crypto from 'node:crypto';
import { db, logCaseActivity, resolveCaseAccess } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

const VALID_STATUSES = ['Active', 'Needs Review', 'Pending', 'Closed'];

router.get('/', (req, res) => {
  const { search = '', status = '', clientId = '', sort = 'newest' } = req.query;
  const advocateId = req.advocate.id;
  const today = new Date().toISOString().slice(0, 10);

  let query = `
    SELECT c.*,
      cl.name AS client_name,
      cl.email AS client_email,
      cl.phone AS client_phone,
      cl.organization AS client_organization,
      (SELECT COUNT(*) FROM documents d WHERE d.case_id = c.id) AS document_count,
      (SELECT COUNT(*) FROM hearings h WHERE h.case_id = c.id) AS hearing_count,
      (SELECT COUNT(*) FROM case_shares cs WHERE cs.case_id = c.id AND cs.status = 'active') AS share_count,
      (SELECT h.hearing_date FROM hearings h WHERE h.case_id = c.id AND h.hearing_date >= ? ORDER BY h.hearing_date ASC, h.hearing_time ASC LIMIT 1) AS next_hearing_date
    FROM cases c
    LEFT JOIN clients cl ON cl.id = c.client_id
    WHERE c.advocate_id = ?
  `;
  const params = [today, advocateId];

  if (status && status !== 'All' && status !== 'All Matters' && status !== 'All Statuses') {
    query += ' AND c.status = ?';
    params.push(status);
  }

  if (clientId && clientId !== 'All' && clientId !== 'All Clients') {
    query += ' AND c.client_id = ?';
    params.push(clientId);
  }

  if (search && typeof search === 'string' && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (c.case_title LIKE ? OR c.case_number LIKE ? OR c.court LIKE ?)';
    params.push(term, term, term);
  }

  if (sort === 'oldest') {
    query += ' ORDER BY c.created_at ASC';
  } else if (sort === 'title') {
    query += ' ORDER BY c.case_title COLLATE NOCASE ASC';
  } else {
    query += ' ORDER BY c.created_at DESC';
  }

  const cases = db.prepare(query).all(...params);

  const statsRows = db
    .prepare(`
      SELECT status, COUNT(*) AS count
      FROM cases
      WHERE advocate_id = ?
      GROUP BY status
    `)
    .all(advocateId);

  const stats = {
    total: 0,
    Active: 0,
    'Needs Review': 0,
    Pending: 0,
    Closed: 0,
  };

  for (const row of statsRows) {
    if (row.status in stats) {
      stats[row.status] = row.count;
    }
    stats.total += row.count;
  }

  res.json({ cases, stats });
});

router.post('/', (req, res) => {
  const {
    case_title,
    case_number,
    court,
    judge = '',
    status = 'Active',
    case_type = 'Civil',
    client_id = null,
    filing_date = '',
    description = '',
  } = req.body || {};

  if (!case_title || !case_title.trim()) {
    return res.status(400).json({ error: 'Case Title is required.' });
  }
  if (!case_number || !case_number.trim()) {
    return res.status(400).json({ error: 'Case Number is required.' });
  }
  if (!court || !court.trim()) {
    return res.status(400).json({ error: 'Court is required.' });
  }

  const normalizedStatus = VALID_STATUSES.includes(status) ? status : 'Active';

  let verifiedClientId = null;
  let clientName = '';
  if (client_id) {
    const client = db
      .prepare('SELECT id, name FROM clients WHERE id = ? AND advocate_id = ?')
      .get(client_id, req.advocate.id);
    if (!client) {
      return res.status(400).json({ error: 'Selected client was not found in your account.' });
    }
    verifiedClientId = client.id;
    clientName = client.name;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO cases (
      id, advocate_id, client_id, case_title, case_number, court, judge,
      status, case_type, filing_date, description, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.advocate.id,
    verifiedClientId,
    case_title.trim(),
    case_number.trim(),
    court.trim(),
    (judge || '').trim(),
    normalizedStatus,
    (case_type || 'Civil').trim(),
    (filing_date || '').trim(),
    (description || '').trim(),
    now,
    now
  );

  logCaseActivity({
    caseId: id,
    actor: req.advocate,
    action: 'Case Created',
    details: `Created case ${case_title.trim()} (${case_number.trim()}) with status ${normalizedStatus}${
      clientName ? ` • Linked client: ${clientName}` : ''
    }`,
  });

  db.prepare(`
    INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
    VALUES (?, ?, ?, ?, 'case', ?, 0, ?)
  `).run(
    crypto.randomUUID(),
    req.advocate.id,
    'New Case Registered',
    `${case_title.trim()} (${case_number.trim()}) added under ${court.trim()}.`,
    id,
    now
  );

  const created = db
    .prepare(`
      SELECT c.*, cl.name AS client_name, cl.email AS client_email, cl.phone AS client_phone
      FROM cases c
      LEFT JOIN clients cl ON cl.id = c.client_id
      WHERE c.id = ?
    `)
    .get(id);

  res.status(201).json({ case: created });
});

router.get('/:id', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextHearing = db
    .prepare(
      'SELECT hearing_date FROM hearings WHERE case_id = ? AND hearing_date >= ? ORDER BY hearing_date ASC, hearing_time ASC LIMIT 1'
    )
    .get(req.params.id, today);

  const caseRecord = {
    ...access.caseRecord,
    next_hearing_date: nextHearing?.hearing_date || null,
    is_owner: access.isOwner,
    permissions: access.permissions,
    shared_info: access.share
      ? {
          id: access.share.id,
          shared_at: access.share.shared_at,
          junior_email: access.share.junior_email,
        }
      : null,
  };

  const hearings = db
    .prepare('SELECT * FROM hearings WHERE case_id = ? ORDER BY hearing_date ASC, hearing_time ASC')
    .all(req.params.id);

  const documents = db
    .prepare('SELECT * FROM documents WHERE case_id = ? ORDER BY uploaded_at DESC')
    .all(req.params.id);

  // Private notes belonging to one user must NEVER become visible to another user
  const notes = db
    .prepare(
      `SELECT * FROM case_notes
       WHERE case_id = ?
         AND (visibility = 'shared' OR advocate_id = ?)
       ORDER BY updated_at DESC`
    )
    .all(req.params.id, req.advocate.id);

  const activityLogs = db
    .prepare('SELECT * FROM case_activity_logs WHERE case_id = ? ORDER BY created_at DESC')
    .all(req.params.id);

  const shares = access.isOwner
    ? db
        .prepare(`
          SELECT cs.*, a.name AS advocate_name
          FROM case_shares cs
          JOIN advocates a ON a.id = cs.advocate_id
          WHERE cs.case_id = ?
          ORDER BY cs.shared_at DESC
        `)
        .all(req.params.id)
    : [];

  res.json({
    case: caseRecord,
    hearings,
    documents,
    notes,
    activityLogs,
    shares,
    permissions: access.permissions,
  });
});

router.patch('/:id', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }

  const existing = access.caseRecord;
  const {
    case_title,
    case_number,
    court,
    judge,
    status,
    case_type,
    client_id,
    filing_date,
    description,
  } = req.body || {};

  const wantsInfoEdit =
    case_title !== undefined ||
    case_number !== undefined ||
    court !== undefined ||
    judge !== undefined ||
    case_type !== undefined ||
    client_id !== undefined ||
    filing_date !== undefined ||
    description !== undefined;

  if (wantsInfoEdit && !access.permissions.edit_case) {
    return res.status(403).json({ error: 'You do not have permission to edit case information.' });
  }

  if (status !== undefined && status !== existing.status) {
    if (status === 'Closed' && !access.permissions.mark_closed) {
      return res.status(403).json({ error: 'You do not have permission to mark this case as closed.' });
    }
    if (!access.permissions.manage_status) {
      return res.status(403).json({ error: 'You do not have permission to change case status.' });
    }
  }

  let nextClientId = existing.client_id;
  let linkedClientName = '';
  if (client_id !== undefined) {
    if (!access.isOwner) {
      return res.status(403).json({ error: 'Only the case owner can change the linked client.' });
    }
    if (client_id === null || client_id === '') {
      nextClientId = null;
    } else {
      const client = db
        .prepare('SELECT id, name FROM clients WHERE id = ? AND advocate_id = ?')
        .get(client_id, existing.advocate_id);
      if (!client) {
        return res.status(400).json({ error: 'Selected client not found.' });
      }
      nextClientId = client.id;
      linkedClientName = client.name;
    }
  }

  const nextStatus =
    typeof status === 'string' && VALID_STATUSES.includes(status)
      ? status
      : existing.status;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE cases
    SET case_title = ?, case_number = ?, court = ?, judge = ?, status = ?,
        case_type = ?, client_id = ?, filing_date = ?, description = ?, updated_at = ?
    WHERE id = ?
  `).run(
    typeof case_title === 'string' && case_title.trim() ? case_title.trim() : existing.case_title,
    typeof case_number === 'string' && case_number.trim() ? case_number.trim() : existing.case_number,
    typeof court === 'string' && court.trim() ? court.trim() : existing.court,
    typeof judge === 'string' ? judge.trim() : existing.judge,
    nextStatus,
    typeof case_type === 'string' && case_type.trim() ? case_type.trim() : existing.case_type,
    nextClientId,
    typeof filing_date === 'string' ? filing_date.trim() : existing.filing_date,
    typeof description === 'string' ? description.trim() : existing.description,
    now,
    req.params.id
  );

  if (nextStatus !== existing.status) {
    logCaseActivity({
      caseId: req.params.id,
      actor: req.advocate,
      action: 'Status Changed',
      details: `Changed status from ${existing.status} to ${nextStatus}`,
    });
  }
  if (linkedClientName) {
    logCaseActivity({
      caseId: req.params.id,
      actor: req.advocate,
      action: 'Client Linked',
      details: `Linked client ${linkedClientName}`,
    });
  } else if (wantsInfoEdit) {
    logCaseActivity({
      caseId: req.params.id,
      actor: req.advocate,
      action: 'Case Updated',
      details: `Updated case information for ${existing.case_title}`,
    });
  }

  const updated = db
    .prepare(`
      SELECT c.*, cl.name AS client_name, cl.email AS client_email, cl.phone AS client_phone,
        cl.address AS client_address, cl.organization AS client_organization
      FROM cases c
      LEFT JOIN clients cl ON cl.id = c.client_id
      WHERE c.id = ?
    `)
    .get(req.params.id);

  res.json({ case: updated });
});

// Explicit status change endpoint (e.g., post-hearing status update)
router.patch('/:id/status', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }
  if (!access.permissions.manage_status) {
    return res.status(403).json({ error: 'You do not have permission to manage case status.' });
  }

  const { status, remarks = '' } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid case status.' });
  }
  if (status === 'Closed') {
    return res.status(400).json({
      error: 'Please use the Mark as Closed confirmation action with closure date and remarks.',
    });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE cases SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    now,
    req.params.id
  );

  logCaseActivity({
    caseId: req.params.id,
    actor: req.advocate,
    action: 'Status Changed',
    details: `Status changed from ${access.caseRecord.status} to ${status}${
      remarks ? ` (${remarks.trim()})` : ''
    }`,
  });

  const updated = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id);
  res.json({ case: updated });
});

// Mark Case as Closed (requires explicit confirmation, closure_date, and closure_remarks)
router.post('/:id/close', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }
  if (!access.permissions.mark_closed) {
    return res.status(403).json({ error: 'You do not have permission to mark this case as closed.' });
  }

  const { confirmed, closure_date, closure_remarks = '' } = req.body || {};
  if (confirmed !== true) {
    return res.status(400).json({
      error: 'Explicit confirmation is required before closing a case.',
    });
  }

  const closedAt = (closure_date || '').trim() || new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE cases
    SET status = 'Closed', closed_at = ?, closure_remarks = ?, updated_at = ?
    WHERE id = ?
  `).run(closedAt, closure_remarks.trim(), now, req.params.id);

  logCaseActivity({
    caseId: req.params.id,
    actor: req.advocate,
    action: 'Case Closed',
    details: `Marked as Closed on ${closedAt}${
      closure_remarks.trim() ? ` — Remarks: ${closure_remarks.trim()}` : ''
    }`,
  });

  const updated = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id);
  res.json({ case: updated });
});

// Reopen Closed Case (preserves all previous history, documents, hearings, and notes)
router.post('/:id/reopen', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }
  if (!access.permissions.manage_status) {
    return res.status(403).json({ error: 'You do not have permission to reopen this case.' });
  }

  const { reopened_date, status = 'Active', remarks = '' } = req.body || {};
  const reopenStatus = ['Active', 'Needs Review', 'Pending'].includes(status) ? status : 'Active';
  const reopenedAt = (reopened_date || '').trim() || new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE cases
    SET status = ?, reopened_at = ?, reopen_remarks = ?, updated_at = ?
    WHERE id = ?
  `).run(reopenStatus, reopenedAt, remarks.trim(), now, req.params.id);

  logCaseActivity({
    caseId: req.params.id,
    actor: req.advocate,
    action: 'Case Reopened',
    details: `Reopened on ${reopenedAt} as ${reopenStatus}${
      remarks.trim() ? ` — ${remarks.trim()}` : ''
    }`,
  });

  const updated = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id);
  res.json({ case: updated });
});

router.delete('/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM cases WHERE id = ? AND advocate_id = ?')
    .run(req.params.id, req.advocate.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Case not found or only owner can delete.' });
  }
  res.json({ deleted: true });
});

// Case Notes (shared vs private)
router.post('/:id/notes', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }
  if (!access.permissions.add_notes) {
    return res.status(403).json({ error: 'You do not have permission to add notes to this case.' });
  }

  const { title = '', content, visibility = 'shared' } = req.body || {};
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Note content is required.' });
  }

  const safeVisibility = visibility === 'private' ? 'private' : 'shared';
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO case_notes (
      id, advocate_id, case_id, title, content, visibility, author_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.advocate.id,
    req.params.id,
    title.trim(),
    content.trim(),
    safeVisibility,
    req.advocate.name,
    now,
    now
  );

  if (safeVisibility === 'shared') {
    logCaseActivity({
      caseId: req.params.id,
      actor: req.advocate,
      action: 'Note Added',
      details: `Added shared note${title.trim() ? `: ${title.trim()}` : ''}`,
    });
  }

  const note = db.prepare('SELECT * FROM case_notes WHERE id = ?').get(id);
  res.status(201).json({ note });
});

router.delete('/:caseId/notes/:noteId', (req, res) => {
  const result = db
    .prepare('DELETE FROM case_notes WHERE id = ? AND case_id = ? AND advocate_id = ?')
    .run(req.params.noteId, req.params.caseId, req.advocate.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Note not found or only author can delete.' });
  }
  res.json({ deleted: true });
});

// Case AI Summary (strictly synthesized from stored records user is allowed to see)
router.post('/:id/ai-summary', (req, res) => {
  const access = resolveCaseAccess(req.params.id, req.advocate);
  if (!access) {
    return res.status(404).json({ error: 'Case not found or access denied.' });
  }
  const caseRecord = access.caseRecord;

  const hearings = db
    .prepare('SELECT * FROM hearings WHERE case_id = ? ORDER BY hearing_date ASC')
    .all(req.params.id);
  const documents = db
    .prepare('SELECT * FROM documents WHERE case_id = ? ORDER BY uploaded_at DESC')
    .all(req.params.id);
  const notes = db
    .prepare(
      "SELECT * FROM case_notes WHERE case_id = ? AND (visibility = 'shared' OR advocate_id = ?) ORDER BY updated_at DESC"
    )
    .all(req.params.id, req.advocate.id);

  const today = new Date().toISOString().slice(0, 10);
  const upcomingHearings = hearings.filter((h) => h.hearing_date >= today);
  const categoriesCovered = [...new Set(documents.map((d) => d.category_name))];

  res.json({
    summary: {
      caseTitle: caseRecord.case_title,
      caseNumber: caseRecord.case_number,
      status: caseRecord.status,
      clientLinked: Boolean(caseRecord.client_name),
      clientName: caseRecord.client_name || 'No client linked yet',
      totalHearings: hearings.length,
      upcomingHearings: upcomingHearings.length,
      nextHearing: upcomingHearings[0] || null,
      totalDocuments: documents.length,
      categoriesCovered,
      totalNotes: notes.length,
      highlights: [
        `Matter ${caseRecord.case_number} is currently marked as "${caseRecord.status}" before ${caseRecord.court}.`,
        upcomingHearings[0]
          ? `Next scheduled activity: "${upcomingHearings[0].title}" on ${upcomingHearings[0].hearing_date} at ${upcomingHearings[0].hearing_time || 'TBD'}.`
          : 'No upcoming hearing is currently scheduled on the calendar.',
        documents.length > 0
          ? `${documents.length} document(s) filed across categories: ${categoriesCovered.join(', ')}.`
          : 'No documents have been uploaded to this case yet.',
        !caseRecord.client_name
          ? 'Action item: Link a client record to complete the Overview tab.'
          : `Client linked: ${caseRecord.client_name}.`,
      ],
    },
  });
});

export default router;
