import express from 'express';
import crypto from 'node:crypto';
import {
  db,
  DEFAULT_SHARE_PERMISSIONS,
  logCaseActivity,
  normalizePermissions,
} from '../db.js';
import { isValidGmail, requireAuth, requireRole } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/my-shared', requireRole('Junior'), (req, res) => {
  const shares = db
    .prepare(`
      SELECT cs.*,
        c.case_title,
        c.case_number,
        c.court,
        c.status AS case_status,
        a.name AS advocate_name,
        a.office_name AS advocate_office
      FROM case_shares cs
      JOIN cases c ON c.id = cs.case_id
      JOIN advocates a ON a.id = cs.advocate_id
      WHERE cs.junior_id = ?
      ORDER BY cs.shared_at DESC
    `)
    .all(req.advocate.id)
    .map((row) => ({
      ...row,
      permissions: normalizePermissions(JSON.parse(row.permissions_json || '{}')),
    }));

  res.json({ shares });
});

router.get('/junior-work', requireRole('Advocate'), (req, res) => {
  const { search = '', status = '' } = req.query;
  const today = new Date().toISOString().slice(0, 10);

  let query = `
    SELECT cs.id AS share_id,
      cs.shared_at,
      cs.permissions_json,
      cs.junior_id,
      j.name AS junior_name,
      j.email AS junior_email,
      c.*,
      cl.name AS client_name,
      cl.email AS client_email,
      cl.phone AS client_phone,
      cl.organization AS client_organization,
      (SELECT COUNT(*) FROM documents d WHERE d.case_id = c.id) AS document_count,
      (SELECT MAX(d.uploaded_at) FROM documents d WHERE d.case_id = c.id) AS last_document_upload,
      (SELECT h.hearing_date FROM hearings h WHERE h.case_id = c.id AND h.hearing_date >= ? ORDER BY h.hearing_date ASC, h.hearing_time ASC LIMIT 1) AS next_hearing_date
    FROM case_shares cs
    JOIN cases c ON c.id = cs.case_id
    JOIN advocates j ON j.id = cs.junior_id
    LEFT JOIN clients cl ON cl.id = c.client_id
    WHERE cs.advocate_id = ? AND cs.status = 'active'
  `;
  const params = [today, req.advocate.id];

  if (status && status !== 'All' && status !== 'All Matters') {
    query += ' AND c.status = ?';
    params.push(status);
  }

  if (search && typeof search === 'string' && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (c.case_title LIKE ? OR c.case_number LIKE ? OR j.name LIKE ? OR j.email LIKE ?)';
    params.push(term, term, term, term);
  }

  query += ' ORDER BY cs.shared_at DESC';

  const items = db
    .prepare(query)
    .all(...params)
    .map((row) => ({
      ...row,
      permissions: normalizePermissions(JSON.parse(row.permissions_json || '{}')),
    }));

  res.json({ items });
});

router.post('/', requireRole('Junior'), (req, res) => {
  const { caseId, advocateEmail, permissions } = req.body || {};

  if (!caseId) {
    return res.status(400).json({ error: 'Case ID is required.' });
  }
  const normalizedEmail = (advocateEmail || '').trim().toLowerCase();
  if (!isValidGmail(normalizedEmail)) {
    return res.status(400).json({
      error: 'Please enter a valid registered Advocate Gmail address.',
    });
  }

  const caseRecord = db
    .prepare('SELECT * FROM cases WHERE id = ? AND advocate_id = ?')
    .get(caseId, req.advocate.id);

  if (!caseRecord) {
    return res.status(404).json({
      error: 'Case not found or you are not the owner of this case.',
    });
  }

  const targetAdvocate = db
    .prepare('SELECT id, name, email, role, office_name FROM advocates WHERE email = ?')
    .get(normalizedEmail);

  if (!targetAdvocate) {
    return res.status(404).json({
      error: `No registered account found for ${normalizedEmail}. Ask the advocate to register first.`,
    });
  }

  if (targetAdvocate.role !== 'Advocate') {
    return res.status(400).json({
      error: `${normalizedEmail} is registered as a ${targetAdvocate.role} account, not an Advocate account.`,
    });
  }

  if (targetAdvocate.id === req.advocate.id) {
    return res.status(400).json({ error: 'You cannot share a case with yourself.' });
  }

  const resolvedPerms = normalizePermissions({
    ...DEFAULT_SHARE_PERMISSIONS,
    ...(permissions || {}),
    view_case: true,
  });

  const existing = db
    .prepare('SELECT * FROM case_shares WHERE case_id = ? AND advocate_id = ?')
    .get(caseId, targetAdvocate.id);

  const now = new Date().toISOString();

  if (existing && existing.status === 'active') {
    return res.status(409).json({
      error: `This case is already shared with ${normalizedEmail}. Edit their permissions instead.`,
    });
  }

  let shareId;
  if (existing && existing.status === 'revoked') {
    shareId = existing.id;
    db.prepare(`
      UPDATE case_shares
      SET status = 'active', permissions_json = ?, shared_at = ?, revoked_at = '', updated_at = ?
      WHERE id = ?
    `).run(JSON.stringify(resolvedPerms), now, now, shareId);
  } else {
    shareId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO case_shares (
        id, case_id, junior_id, advocate_id, junior_email, advocate_email,
        status, permissions_json, shared_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `).run(
      shareId,
      caseId,
      req.advocate.id,
      targetAdvocate.id,
      req.advocate.email,
      targetAdvocate.email,
      JSON.stringify(resolvedPerms),
      now,
      now
    );
  }

  logCaseActivity({
    caseId,
    actor: req.advocate,
    action: 'Access Shared',
    details: `Shared case with ${targetAdvocate.name} (${targetAdvocate.email})`,
  });

  db.prepare(`
    INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
    VALUES (?, ?, ?, ?, 'share', ?, 0, ?)
  `).run(
    crypto.randomUUID(),
    targetAdvocate.id,
    'New Junior Work Shared',
    `${req.advocate.name} shared "${caseRecord.case_title}" (${caseRecord.case_number}) with you.`,
    caseId,
    now
  );

  const share = db
    .prepare(`
      SELECT cs.*, a.name AS advocate_name, a.office_name AS advocate_office
      FROM case_shares cs
      JOIN advocates a ON a.id = cs.advocate_id
      WHERE cs.id = ?
    `)
    .get(shareId);

  res.status(201).json({
    share: {
      ...share,
      permissions: resolvedPerms,
    },
  });
});

router.patch('/:shareId', requireRole('Junior'), (req, res) => {
  const existing = db
    .prepare("SELECT * FROM case_shares WHERE id = ? AND junior_id = ? AND status = 'active'")
    .get(req.params.shareId, req.advocate.id);

  if (!existing) {
    return res.status(404).json({ error: 'Active share relationship not found.' });
  }

  const resolvedPerms = normalizePermissions({
    ...req.body?.permissions,
    view_case: true,
  });
  const now = new Date().toISOString();

  db.prepare('UPDATE case_shares SET permissions_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(resolvedPerms),
    now,
    existing.id
  );

  logCaseActivity({
    caseId: existing.case_id,
    actor: req.advocate,
    action: 'Permissions Updated',
    details: `Updated permissions for ${existing.advocate_email}`,
  });

  const updated = db
    .prepare(`
      SELECT cs.*, a.name AS advocate_name, a.office_name AS advocate_office
      FROM case_shares cs
      JOIN advocates a ON a.id = cs.advocate_id
      WHERE cs.id = ?
    `)
    .get(existing.id);

  res.json({
    share: {
      ...updated,
      permissions: resolvedPerms,
    },
  });
});

router.delete('/:shareId', requireRole('Junior'), (req, res) => {
  const existing = db
    .prepare("SELECT * FROM case_shares WHERE id = ? AND junior_id = ? AND status = 'active'")
    .get(req.params.shareId, req.advocate.id);

  if (!existing) {
    return res.status(404).json({ error: 'Active share relationship not found.' });
  }

  const now = new Date().toISOString();
  db.prepare(
    "UPDATE case_shares SET status = 'revoked', revoked_at = ?, updated_at = ? WHERE id = ?"
  ).run(now, now, existing.id);

  logCaseActivity({
    caseId: existing.case_id,
    actor: req.advocate,
    action: 'Access Revoked',
    details: `Revoked access for ${existing.advocate_email}`,
  });

  db.prepare(`
    INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
    VALUES (?, ?, ?, ?, 'share', NULL, 0, ?)
  `).run(
    crypto.randomUUID(),
    existing.advocate_id,
    'Case Access Revoked',
    `${req.advocate.name} revoked access to a shared case.`,
    now
  );

  res.json({ revoked: true });
});

export default router;
