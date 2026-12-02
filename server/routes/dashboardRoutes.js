import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/overview', (req, res) => {
  const advocateId = req.advocate.id;
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const caseStatsRows = db
    .prepare('SELECT status, COUNT(*) AS count FROM cases WHERE advocate_id = ? GROUP BY status')
    .all(advocateId);

  const caseStats = {
    total: 0,
    Active: 0,
    'Needs Review': 0,
    Pending: 0,
    Closed: 0,
  };
  for (const r of caseStatsRows) {
    if (r.status in caseStats) caseStats[r.status] = r.count;
    caseStats.total += r.count;
  }

  const upcomingHearings = db
    .prepare(`
      SELECT h.*, c.case_title, c.case_number
      FROM hearings h
      LEFT JOIN cases c ON c.id = h.case_id
      WHERE (
        h.advocate_id = ?
        OR EXISTS (
          SELECT 1 FROM case_shares cs
          WHERE cs.case_id = h.case_id AND cs.advocate_id = ? AND cs.status = 'active'
        )
      ) AND h.hearing_date >= ?
      ORDER BY h.hearing_date ASC, h.hearing_time ASC
      LIMIT 6
    `)
    .all(advocateId, advocateId, today);

  const recentDocuments = db
    .prepare(`
      SELECT d.*, c.case_title, c.case_number
      FROM documents d
      JOIN cases c ON c.id = d.case_id
      WHERE c.advocate_id = ?
      ORDER BY d.uploaded_at DESC
      LIMIT 6
    `)
    .all(advocateId);

  const reminders = db
    .prepare(`
      SELECT r.*, c.case_title, c.case_number
      FROM reminders r
      LEFT JOIN cases c ON c.id = r.case_id
      WHERE r.advocate_id = ?
      ORDER BY r.is_completed ASC, r.due_date ASC
    `)
    .all(advocateId);

  const todos = db
    .prepare(`
      SELECT t.*, c.case_title, c.case_number
      FROM todos t
      LEFT JOIN cases c ON c.id = t.case_id
      WHERE t.advocate_id = ?
      ORDER BY t.is_completed ASC, t.created_at DESC
    `)
    .all(advocateId);

  const notifications = db
    .prepare(`
      SELECT * FROM notifications
      WHERE advocate_id = ?
      ORDER BY created_at DESC
      LIMIT 25
    `)
    .all(advocateId);

  const monthlyHearings = db
    .prepare('SELECT COUNT(*) AS count FROM hearings WHERE advocate_id = ? AND hearing_date LIKE ?')
    .get(advocateId, `${currentMonth}-%`).count;

  const monthlyDocuments = db
    .prepare('SELECT COUNT(*) AS count FROM documents WHERE advocate_id = ? AND uploaded_at LIKE ?')
    .get(advocateId, `${currentMonth}-%`).count;

  const monthlyCasesCreated = db
    .prepare('SELECT COUNT(*) AS count FROM cases WHERE advocate_id = ? AND created_at LIKE ?')
    .get(advocateId, `${currentMonth}-%`).count;

  const totalClients = db
    .prepare('SELECT COUNT(*) AS count FROM clients WHERE advocate_id = ?')
    .get(advocateId).count;

  const juniorWorkCount =
    req.advocate.role === 'Advocate'
      ? db
          .prepare(
            "SELECT COUNT(*) AS count FROM case_shares WHERE advocate_id = ? AND status = 'active'"
          )
          .get(advocateId).count
      : 0;

  const sharedCasesCount =
    req.advocate.role === 'Junior'
      ? db
          .prepare(
            "SELECT COUNT(*) AS count FROM case_shares WHERE junior_id = ? AND status = 'active'"
          )
          .get(advocateId).count
      : 0;

  const completedTodos = todos.filter((t) => t.is_completed).length;

  const monthlyReport = {
    month: currentMonth,
    casesActive: caseStats.Active,
    casesClosed: caseStats.Closed,
    casesPending: caseStats.Pending,
    casesNeedsReview: caseStats['Needs Review'],
    casesAddedThisMonth: monthlyCasesCreated,
    hearingsThisMonth: monthlyHearings,
    documentsUploadedThisMonth: monthlyDocuments,
    totalClients,
    tasksCompleted: completedTodos,
    tasksTotal: todos.length,
    juniorWorkCount,
    sharedCasesCount,
  };

  res.json({
    caseStats,
    upcomingHearings,
    recentDocuments,
    reminders,
    todos,
    notifications,
    monthlyReport,
  });
});

router.post('/reminders', (req, res) => {
  const { title, reminder_type = 'Important Date', due_date, due_time = '', case_id = null } = req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Reminder title is required.' });
  }
  if (!due_date) {
    return res.status(400).json({ error: 'Due date is required.' });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO reminders (id, advocate_id, case_id, title, reminder_type, due_date, due_time, is_completed, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    req.advocate.id,
    case_id || null,
    title.trim(),
    reminder_type === 'Follow-up' ? 'Follow-up' : 'Important Date',
    due_date,
    due_time,
    now
  );

  const reminder = db
    .prepare('SELECT r.*, c.case_title, c.case_number FROM reminders r LEFT JOIN cases c ON c.id = r.case_id WHERE r.id = ?')
    .get(id);
  res.status(201).json({ reminder });
});

router.patch('/reminders/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM reminders WHERE id = ? AND advocate_id = ?')
    .get(req.params.id, req.advocate.id);
  if (!existing) return res.status(404).json({ error: 'Reminder not found.' });

  const nextCompleted =
    req.body?.is_completed !== undefined
      ? req.body.is_completed
        ? 1
        : 0
      : existing.is_completed;

  db.prepare('UPDATE reminders SET is_completed = ? WHERE id = ? AND advocate_id = ?').run(
    nextCompleted,
    req.params.id,
    req.advocate.id
  );
  const reminder = db.prepare('SELECT * FROM reminders WHERE id = ?').get(req.params.id);
  res.json({ reminder });
});

router.delete('/reminders/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM reminders WHERE id = ? AND advocate_id = ?')
    .run(req.params.id, req.advocate.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Reminder not found.' });
  res.json({ deleted: true });
});

router.post('/todos', (req, res) => {
  const { title, priority = 'Medium', due_date = '', case_id = null } = req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required.' });
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO todos (id, advocate_id, case_id, title, priority, due_date, is_completed, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    req.advocate.id,
    case_id || null,
    title.trim(),
    ['High', 'Medium', 'Low'].includes(priority) ? priority : 'Medium',
    due_date,
    now
  );

  const todo = db
    .prepare('SELECT t.*, c.case_title, c.case_number FROM todos t LEFT JOIN cases c ON c.id = t.case_id WHERE t.id = ?')
    .get(id);
  res.status(201).json({ todo });
});

router.patch('/todos/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM todos WHERE id = ? AND advocate_id = ?')
    .get(req.params.id, req.advocate.id);
  if (!existing) return res.status(404).json({ error: 'Task not found.' });

  const nextCompleted =
    req.body?.is_completed !== undefined
      ? req.body.is_completed
        ? 1
        : 0
      : existing.is_completed;

  db.prepare('UPDATE todos SET is_completed = ? WHERE id = ? AND advocate_id = ?').run(
    nextCompleted,
    req.params.id,
    req.advocate.id
  );
  const todo = db.prepare('SELECT * FROM todos WHERE id = ?').get(req.params.id);
  res.json({ todo });
});

router.delete('/todos/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM todos WHERE id = ? AND advocate_id = ?')
    .run(req.params.id, req.advocate.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Task not found.' });
  res.json({ deleted: true });
});

router.patch('/notifications/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE advocate_id = ?').run(req.advocate.id);
  res.json({ ok: true });
});

router.patch('/notifications/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND advocate_id = ?').run(
    req.params.id,
    req.advocate.id
  );
  res.json({ ok: true });
});

router.get('/backup', (req, res) => {
  const userId = req.advocate.id;
  const payload = {
    exportedAt: new Date().toISOString(),
    account: req.advocate,
    clients: db.prepare('SELECT * FROM clients WHERE advocate_id = ?').all(userId),
    cases: db.prepare('SELECT * FROM cases WHERE advocate_id = ?').all(userId),
    hearings: db.prepare('SELECT * FROM hearings WHERE advocate_id = ?').all(userId),
    documentMetadata: db
      .prepare(
        'SELECT id, case_id, category_name, original_filename, converted_filename, mime_type, file_size, upload_source, uploaded_at FROM documents WHERE advocate_id = ?'
      )
      .all(userId),
    notes: db.prepare('SELECT * FROM case_notes WHERE advocate_id = ?').all(userId),
    reminders: db.prepare('SELECT * FROM reminders WHERE advocate_id = ?').all(userId),
    todos: db.prepare('SELECT * FROM todos WHERE advocate_id = ?').all(userId),
  };

  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="vakilis-backup-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(JSON.stringify(payload, null, 2));
});

export default router;
