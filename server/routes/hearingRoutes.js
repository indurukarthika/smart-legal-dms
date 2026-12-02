import express from 'express';
import crypto from 'node:crypto';
import { db, logCaseActivity, resolveCaseAccess } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

function getWeekBounds(todayStr) {
  const today = new Date(`${todayStr}T00:00:00`);
  const day = today.getDay();
  const start = new Date(today);
  start.setDate(today.getDate() - day);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

router.get('/', (req, res) => {
  const { filter = 'all', month = '', date = '', caseId = '' } = req.query;
  const today = new Date().toISOString().slice(0, 10);

  let query = `
    SELECT h.*,
      c.case_title,
      c.case_number,
      c.court AS case_court,
      CASE WHEN h.advocate_id = ? THEN 1 ELSE 0 END AS is_owner
    FROM hearings h
    LEFT JOIN cases c ON c.id = h.case_id
    WHERE (
      h.advocate_id = ?
      OR EXISTS (
        SELECT 1 FROM case_shares cs
        WHERE cs.case_id = h.case_id
          AND cs.advocate_id = ?
          AND cs.status = 'active'
      )
    )
  `;
  const params = [req.advocate.id, req.advocate.id, req.advocate.id];

  if (caseId) {
    query += ' AND h.case_id = ?';
    params.push(caseId);
  }

  if (date) {
    query += ' AND h.hearing_date = ?';
    params.push(date);
  } else if (month) {
    query += ' AND h.hearing_date LIKE ?';
    params.push(`${month}-%`);
  }

  if (filter === 'today') {
    query += ' AND h.hearing_date = ?';
    params.push(today);
  } else if (filter === 'this_week') {
    const { start, end } = getWeekBounds(today);
    query += ' AND h.hearing_date >= ? AND h.hearing_date <= ?';
    params.push(start, end);
  } else if (filter === 'upcoming') {
    query += ' AND h.hearing_date >= ?';
    params.push(today);
  }

  query += ' ORDER BY h.hearing_date ASC, h.hearing_time ASC';

  const hearings = db.prepare(query).all(...params);
  res.json({ hearings });
});

router.post('/', (req, res) => {
  const {
    case_id = null,
    title,
    activity_type = 'Hearing',
    hearing_date,
    hearing_time = '10:30',
    court = '',
    courtroom = '',
    purpose = '',
    notes = '',
    remarks = '',
    outcome = '',
  } = req.body || {};

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Hearing title is required.' });
  }
  if (!hearing_date || !/^\d{4}-\d{2}-\d{2}$/.test(hearing_date)) {
    return res.status(400).json({ error: 'Valid hearing date (YYYY-MM-DD) is required.' });
  }

  let resolvedCaseId = null;
  let resolvedCourt = (court || '').trim();
  let ownerId = req.advocate.id;

  if (case_id) {
    const access = resolveCaseAccess(case_id, req.advocate);
    if (!access) {
      return res.status(404).json({ error: 'Linked case was not found or access denied.' });
    }
    if (!access.permissions.add_hearings) {
      return res.status(403).json({ error: 'You do not have permission to add hearings to this case.' });
    }
    resolvedCaseId = access.caseRecord.id;
    ownerId = access.caseRecord.advocate_id;
    if (!resolvedCourt) resolvedCourt = access.caseRecord.court;
  }

  const validTypes = ['Hearing', 'Meeting', 'Appointment'];
  const resolvedType = validTypes.includes(activity_type) ? activity_type : 'Hearing';

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO hearings (
      id, advocate_id, case_id, title, activity_type, hearing_date,
      hearing_time, court, courtroom, purpose, notes, remarks, outcome, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?)
  `).run(
    id,
    ownerId,
    resolvedCaseId,
    title.trim(),
    resolvedType,
    hearing_date,
    hearing_time || '10:30',
    resolvedCourt,
    (courtroom || '').trim(),
    (purpose || '').trim(),
    (notes || '').trim(),
    (remarks || '').trim(),
    (outcome || '').trim(),
    now
  );

  if (resolvedCaseId) {
    logCaseActivity({
      caseId: resolvedCaseId,
      actor: req.advocate,
      action: `${resolvedType} Scheduled`,
      details: `Scheduled "${title.trim()}" for ${hearing_date} at ${hearing_time || '10:30'}`,
    });
  }

  db.prepare(`
    INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
    VALUES (?, ?, ?, ?, 'hearing', ?, 0, ?)
  `).run(
    crypto.randomUUID(),
    req.advocate.id,
    `${resolvedType} Scheduled`,
    `${title.trim()} scheduled for ${hearing_date} at ${hearing_time || '10:30'}.`,
    resolvedCaseId,
    now
  );

  const created = db
    .prepare(`
      SELECT h.*, c.case_title, c.case_number, c.court AS case_court
      FROM hearings h
      LEFT JOIN cases c ON c.id = h.case_id
      WHERE h.id = ?
    `)
    .get(id);

  res.status(201).json({ hearing: created });
});

router.patch('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM hearings WHERE id = ?')
    .get(req.params.id);

  if (!existing) {
    return res.status(404).json({ error: 'Hearing not found.' });
  }

  if (existing.case_id) {
    const access = resolveCaseAccess(existing.case_id, req.advocate);
    if (!access || !access.permissions.add_hearings) {
      return res.status(403).json({ error: 'You do not have permission to update this hearing.' });
    }
  } else if (existing.advocate_id !== req.advocate.id) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const {
    title,
    activity_type,
    hearing_date,
    hearing_time,
    court,
    courtroom,
    purpose,
    notes,
    remarks,
    outcome,
    status,
  } = req.body || {};

  db.prepare(`
    UPDATE hearings
    SET title = ?, activity_type = ?, hearing_date = ?, hearing_time = ?,
        court = ?, courtroom = ?, purpose = ?, notes = ?, remarks = ?, outcome = ?, status = ?
    WHERE id = ?
  `).run(
    typeof title === 'string' && title.trim() ? title.trim() : existing.title,
    typeof activity_type === 'string' && activity_type.trim() ? activity_type.trim() : existing.activity_type,
    typeof hearing_date === 'string' && hearing_date.trim() ? hearing_date.trim() : existing.hearing_date,
    typeof hearing_time === 'string' ? hearing_time.trim() : existing.hearing_time,
    typeof court === 'string' ? court.trim() : existing.court,
    typeof courtroom === 'string' ? courtroom.trim() : existing.courtroom,
    typeof purpose === 'string' ? purpose.trim() : existing.purpose,
    typeof notes === 'string' ? notes.trim() : existing.notes,
    typeof remarks === 'string' ? remarks.trim() : existing.remarks,
    typeof outcome === 'string' ? outcome.trim() : existing.outcome,
    typeof status === 'string' && status.trim() ? status.trim() : existing.status,
    req.params.id
  );

  if (existing.case_id) {
    logCaseActivity({
      caseId: existing.case_id,
      actor: req.advocate,
      action: 'Hearing Updated',
      details: `Updated hearing "${existing.title}"${
        outcome ? ` — Outcome: ${outcome}` : ''
      }${remarks ? ` — Remarks: ${remarks}` : ''}`,
    });
  }

  const updated = db
    .prepare(`
      SELECT h.*, c.case_title, c.case_number, c.court AS case_court
      FROM hearings h LEFT JOIN cases c ON c.id = h.case_id
      WHERE h.id = ?
    `)
    .get(req.params.id);

  res.json({ hearing: updated });
});

router.delete('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM hearings WHERE id = ?')
    .get(req.params.id);

  if (!existing) {
    return res.status(404).json({ error: 'Hearing not found.' });
  }

  if (existing.case_id) {
    const access = resolveCaseAccess(existing.case_id, req.advocate);
    if (!access || (!access.isOwner && !access.permissions.add_hearings)) {
      return res.status(403).json({ error: 'You do not have permission to delete this hearing.' });
    }
  } else if (existing.advocate_id !== req.advocate.id) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  db.prepare('DELETE FROM hearings WHERE id = ?').run(req.params.id);

  if (existing.case_id) {
    logCaseActivity({
      caseId: existing.case_id,
      actor: req.advocate,
      action: 'Hearing Removed',
      details: `Removed hearing "${existing.title}" (${existing.hearing_date})`,
    });
  }

  res.json({ deleted: true });
});

export default router;
