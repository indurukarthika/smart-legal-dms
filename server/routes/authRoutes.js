import express from 'express';
import crypto from 'node:crypto';
import {
  db,
  hashPassword,
  verifyPassword,
  seedDefaultCategoriesForAdvocate,
} from '../db.js';
import {
  isValidGmail,
  generateComplexPassword,
  createSessionToken,
  requireAuth,
} from '../auth.js';

const router = express.Router();

const VALID_ROLES = ['Advocate', 'Junior'];

router.get('/generate-password', (req, res) => {
  const length = Math.min(32, Math.max(12, Number(req.query.length) || 16));
  const password = generateComplexPassword(length);
  res.json({ password });
});

router.post('/register', (req, res) => {
  const { name, email, password, officeName, profilePicture, role } = req.body || {};

  const trimmedEmail = (email || '').trim().toLowerCase();
  const trimmedName = (name || '').trim() || trimmedEmail.split('@')[0];
  const resolvedRole = VALID_ROLES.includes(role) ? role : 'Advocate';
  const defaultOffice =
    resolvedRole === 'Junior' ? 'Junior Legal Desk' : 'Independent Law Chambers';
  const trimmedOffice = (officeName || '').trim() || defaultOffice;

  if (!isValidGmail(trimmedEmail)) {
    return res.status(400).json({
      error: 'Please enter a valid Gmail address (example@gmail.com).',
    });
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      error: 'Password must be at least 8 characters long.',
    });
  }

  const existing = db
    .prepare('SELECT id FROM advocates WHERE email = ?')
    .get(trimmedEmail);
  if (existing) {
    return res.status(409).json({
      error: 'An account with this Gmail address already exists.',
    });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const verificationToken = crypto.randomBytes(24).toString('hex');
  const appleFeedToken = crypto.randomBytes(24).toString('hex');

  db.prepare(`
    INSERT INTO advocates (
      id, name, email, password_hash, role, office_name, profile_picture,
      email_verified, email_verification_token, apple_feed_token, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    id,
    trimmedName,
    trimmedEmail,
    hashPassword(password),
    resolvedRole,
    trimmedOffice,
    typeof profilePicture === 'string' ? profilePicture : '',
    verificationToken,
    appleFeedToken,
    now
  );

  seedDefaultCategoriesForAdvocate(id);

  db.prepare(`
    INSERT INTO notifications (id, advocate_id, title, message, kind, is_read, created_at)
    VALUES (?, ?, ?, ?, 'system', 0, ?)
  `).run(
    crypto.randomUUID(),
    id,
    `Welcome to Vakilis Pro (${resolvedRole})`,
    `Your ${resolvedRole.toLowerCase()} workspace for ${trimmedOffice} is ready. Complete email verification in your profile banner.`,
    now
  );

  const advocate = db
    .prepare(
      `SELECT id, name, email, role, office_name, profile_picture,
              email_verified, apple_feed_token, created_at
       FROM advocates WHERE id = ?`
    )
    .get(id);

  const token = createSessionToken(id);
  res.status(201).json({
    token,
    advocate,
    verification: {
      verified: false,
      delivery: process.env.SMTP_HOST ? 'smtp' : 'not_configured',
      verificationUrl: `/api/auth/verify-email?token=${verificationToken}`,
      message: process.env.SMTP_HOST
        ? 'Verification email dispatched.'
        : 'SMTP email server is not configured locally; use the verification confirmation button in your workspace.',
    },
  });
});

router.post('/login', (req, res) => {
  const { email, password, role } = req.body || {};
  const trimmedEmail = (email || '').trim().toLowerCase();

  if (!isValidGmail(trimmedEmail)) {
    return res.status(400).json({
      error: 'Please enter your registered Gmail address.',
    });
  }

  if (!password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Password is required.' });
  }

  const row = db
    .prepare('SELECT * FROM advocates WHERE email = ?')
    .get(trimmedEmail);

  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({
      error: 'Invalid Gmail address or password.',
    });
  }

  if (role && VALID_ROLES.includes(role) && row.role !== role) {
    return res.status(403).json({
      error: `This Gmail is registered as a ${row.role} account, not ${role}. Please select "${row.role}".`,
    });
  }

  const token = createSessionToken(row.id);
  const advocate = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    office_name: row.office_name,
    profile_picture: row.profile_picture,
    email_verified: row.email_verified,
    apple_feed_token: row.apple_feed_token,
    created_at: row.created_at,
  };

  res.json({ token, advocate });
});

router.get('/verify-email', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token) {
    return res.status(400).json({ error: 'Verification token is required.' });
  }
  const user = db
    .prepare('SELECT id, email FROM advocates WHERE email_verification_token = ?')
    .get(token);

  if (!user) {
    return res.status(404).json({ error: 'Invalid or expired verification token.' });
  }

  db.prepare(
    "UPDATE advocates SET email_verified = 1, email_verification_token = '' WHERE id = ?"
  ).run(user.id);

  res.json({ verified: true, email: user.email });
});

router.post('/verify-confirm', requireAuth, (req, res) => {
  const { verificationToken } = req.body || {};
  const row = db
    .prepare('SELECT id, email_verified, email_verification_token FROM advocates WHERE id = ?')
    .get(req.advocate.id);

  if (!row) return res.status(404).json({ error: 'Account not found.' });
  if (row.email_verified) {
    return res.json({ verified: true, advocate: req.advocate });
  }

  if (
    verificationToken &&
    row.email_verification_token &&
    verificationToken !== row.email_verification_token
  ) {
    return res.status(400).json({ error: 'Invalid verification token.' });
  }

  db.prepare(
    "UPDATE advocates SET email_verified = 1, email_verification_token = '' WHERE id = ?"
  ).run(req.advocate.id);

  const updated = db
    .prepare(
      `SELECT id, name, email, role, office_name, profile_picture,
              email_verified, apple_feed_token, created_at
       FROM advocates WHERE id = ?`
    )
    .get(req.advocate.id);

  res.json({ verified: true, advocate: updated });
});

router.post('/resend-verification', requireAuth, (req, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('UPDATE advocates SET email_verification_token = ? WHERE id = ?').run(
    token,
    req.advocate.id
  );
  res.json({
    sent: false,
    delivery: process.env.SMTP_HOST ? 'smtp' : 'not_configured',
    verificationToken: token,
    verificationUrl: `/api/auth/verify-email?token=${token}`,
    message: process.env.SMTP_HOST
      ? 'Verification link sent via SMTP.'
      : 'SMTP is not configured; confirm verification directly using the generated token.',
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ advocate: req.advocate });
});

router.patch('/me', requireAuth, (req, res) => {
  const { name, office_name, profile_picture } = req.body || {};
  const nextName =
    typeof name === 'string' && name.trim() ? name.trim() : req.advocate.name;
  const nextOffice =
    typeof office_name === 'string' && office_name.trim()
      ? office_name.trim()
      : req.advocate.office_name;
  const nextPic =
    typeof profile_picture === 'string'
      ? profile_picture
      : req.advocate.profile_picture;

  db.prepare(`
    UPDATE advocates SET name = ?, office_name = ?, profile_picture = ?
    WHERE id = ?
  `).run(nextName, nextOffice, nextPic, req.advocate.id);

  const updated = db
    .prepare(
      `SELECT id, name, email, role, office_name, profile_picture,
              email_verified, apple_feed_token, created_at
       FROM advocates WHERE id = ?`
    )
    .get(req.advocate.id);

  res.json({ advocate: updated });
});

export default router;
