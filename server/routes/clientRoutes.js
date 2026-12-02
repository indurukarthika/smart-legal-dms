import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const clients = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM cases cs WHERE cs.client_id = c.id AND cs.advocate_id = c.advocate_id) AS case_count
      FROM clients c
      WHERE c.advocate_id = ?
      ORDER BY c.created_at DESC
    `)
    .all(req.advocate.id);
  res.json({ clients });
});

router.post('/', (req, res) => {
  const { name, email, phone, address, organization, notes } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Client name is required.' });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO clients (id, advocate_id, name, email, phone, address, organization, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.advocate.id,
    name.trim(),
    (email || '').trim(),
    (phone || '').trim(),
    (address || '').trim(),
    (organization || '').trim(),
    (notes || '').trim(),
    now
  );

  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  res.status(201).json({ client });
});

router.patch('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM clients WHERE id = ? AND advocate_id = ?')
    .get(req.params.id, req.advocate.id);
  if (!existing) {
    return res.status(404).json({ error: 'Client not found.' });
  }

  const { name, email, phone, address, organization, notes } = req.body || {};
  db.prepare(`
    UPDATE clients
    SET name = ?, email = ?, phone = ?, address = ?, organization = ?, notes = ?
    WHERE id = ? AND advocate_id = ?
  `).run(
    typeof name === 'string' && name.trim() ? name.trim() : existing.name,
    typeof email === 'string' ? email.trim() : existing.email,
    typeof phone === 'string' ? phone.trim() : existing.phone,
    typeof address === 'string' ? address.trim() : existing.address,
    typeof organization === 'string' ? organization.trim() : existing.organization,
    typeof notes === 'string' ? notes.trim() : existing.notes,
    req.params.id,
    req.advocate.id
  );

  const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  res.json({ client: updated });
});

router.delete('/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM clients WHERE id = ? AND advocate_id = ?')
    .run(req.params.id, req.advocate.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Client not found.' });
  }
  res.json({ deleted: true });
});

export default router;
