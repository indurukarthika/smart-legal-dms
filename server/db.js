import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.LEGAL_DMS_DATA_DIR || path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DB_PATH = process.env.LEGAL_DMS_DB_PATH || path.join(DATA_DIR, 'legal_dms.sqlite');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export const DEFAULT_CATEGORIES = [
  { name: 'Contracts', filePrefix: 'Contract' },
  { name: 'Evidence', filePrefix: 'Evidence' },
  { name: 'Statements', filePrefix: 'Statement' },
  { name: 'Financial', filePrefix: 'Financial' },
  { name: 'Reports', filePrefix: 'Report' },
  { name: 'Court Orders', filePrefix: 'Court_Order' },
  { name: 'Medical', filePrefix: 'Medical' },
  { name: 'Communication', filePrefix: 'Communication' },
  { name: 'Other', filePrefix: 'Other' },
];

export const DEFAULT_SHARE_PERMISSIONS = {
  view_case: true,
  download_documents: true,
  add_notes: true,
  upload_documents: false,
  edit_case: false,
  add_hearings: false,
  manage_status: false,
  mark_closed: false,
};

export const FULL_OWNER_PERMISSIONS = {
  view_case: true,
  download_documents: true,
  add_notes: true,
  upload_documents: true,
  edit_case: true,
  add_hearings: true,
  manage_status: true,
  mark_closed: true,
};

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advocates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Advocate',
      office_name TEXT NOT NULL DEFAULT 'Independent Law Chambers',
      profile_picture TEXT DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verification_token TEXT DEFAULT '',
      apple_feed_token TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      organization TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      client_id TEXT,
      case_title TEXT NOT NULL,
      case_number TEXT NOT NULL,
      court TEXT NOT NULL,
      judge TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      case_type TEXT NOT NULL DEFAULT 'Civil',
      filing_date TEXT DEFAULT '',
      description TEXT DEFAULT '',
      closed_at TEXT DEFAULT '',
      closure_remarks TEXT DEFAULT '',
      reopened_at TEXT DEFAULT '',
      reopen_remarks TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS hearings (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      case_id TEXT,
      title TEXT NOT NULL,
      activity_type TEXT NOT NULL DEFAULT 'Hearing',
      hearing_date TEXT NOT NULL,
      hearing_time TEXT DEFAULT '10:30',
      court TEXT DEFAULT '',
      courtroom TEXT DEFAULT '',
      purpose TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      remarks TEXT DEFAULT '',
      outcome TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Scheduled',
      google_event_id TEXT DEFAULT '',
      google_sync_status TEXT DEFAULT '',
      meeting_id TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_categories (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      file_prefix TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(advocate_id, normalized_name),
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      converted_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      upload_source TEXT NOT NULL DEFAULT 'desktop',
      uploaded_by_id TEXT DEFAULT '',
      uploaded_by_name TEXT DEFAULT '',
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES document_categories(id)
    );

    CREATE TABLE IF NOT EXISTS case_notes (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'shared',
      author_name TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      case_id TEXT,
      title TEXT NOT NULL,
      reminder_type TEXT NOT NULL DEFAULT 'Important Date',
      due_date TEXT NOT NULL,
      due_time TEXT DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      case_id TEXT,
      title TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      due_date TEXT DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'alert',
      related_case_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS case_shares (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      junior_id TEXT NOT NULL,
      advocate_id TEXT NOT NULL,
      junior_email TEXT NOT NULL,
      advocate_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      permissions_json TEXT NOT NULL,
      shared_at TEXT NOT NULL,
      revoked_at TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(case_id, advocate_id),
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
      FOREIGN KEY (junior_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS case_activity_logs (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS google_integrations (
      user_id TEXT PRIMARY KEY,
      google_email TEXT DEFAULT '',
      client_id_enc TEXT DEFAULT '',
      client_secret_enc TEXT DEFAULT '',
      access_token_enc TEXT DEFAULT '',
      refresh_token_enc TEXT DEFAULT '',
      expires_at INTEGER DEFAULT 0,
      scope TEXT DEFAULT '',
      connected_at TEXT DEFAULT '',
      last_sync_at TEXT DEFAULT '',
      last_error TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES advocates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS client_meetings (
      id TEXT PRIMARY KEY,
      advocate_id TEXT NOT NULL,
      client_id TEXT,
      case_id TEXT,
      client_name TEXT NOT NULL,
      client_email TEXT DEFAULT '',
      client_phone TEXT DEFAULT '',
      title TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Scheduled',
      google_event_id TEXT DEFAULT '',
      meet_link TEXT DEFAULT '',
      sync_status TEXT NOT NULL DEFAULT 'not_connected',
      sync_error TEXT DEFAULT '',
      invitation_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (advocate_id) REFERENCES advocates(id) ON DELETE CASCADE,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE SET NULL
    );
  `);

  ensureColumn('advocates', 'role', "TEXT NOT NULL DEFAULT 'Advocate'");
  ensureColumn('advocates', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('advocates', 'email_verification_token', "TEXT DEFAULT ''");
  ensureColumn('advocates', 'apple_feed_token', "TEXT DEFAULT ''");

  ensureColumn('cases', 'closed_at', "TEXT DEFAULT ''");
  ensureColumn('cases', 'closure_remarks', "TEXT DEFAULT ''");
  ensureColumn('cases', 'reopened_at', "TEXT DEFAULT ''");
  ensureColumn('cases', 'reopen_remarks', "TEXT DEFAULT ''");

  ensureColumn('hearings', 'remarks', "TEXT DEFAULT ''");
  ensureColumn('hearings', 'outcome', "TEXT DEFAULT ''");
  ensureColumn('hearings', 'google_event_id', "TEXT DEFAULT ''");
  ensureColumn('hearings', 'google_sync_status', "TEXT DEFAULT ''");
  ensureColumn('hearings', 'meeting_id', "TEXT DEFAULT ''");

  ensureColumn('case_notes', 'visibility', "TEXT NOT NULL DEFAULT 'shared'");
  ensureColumn('case_notes', 'author_name', "TEXT DEFAULT ''");

  ensureColumn('documents', 'uploaded_by_id', "TEXT DEFAULT ''");
  ensureColumn('documents', 'uploaded_by_name', "TEXT DEFAULT ''");

  const usersWithoutToken = db
    .prepare("SELECT id FROM advocates WHERE apple_feed_token = '' OR apple_feed_token IS NULL")
    .all();
  for (const u of usersWithoutToken) {
    db.prepare('UPDATE advocates SET apple_feed_token = ? WHERE id = ?').run(
      crypto.randomBytes(24).toString('hex'),
      u.id
    );
  }
}

export function getUploadDir() {
  return UPLOAD_DIR;
}

export function buildFilePrefix(categoryName) {
  const known = DEFAULT_CATEGORIES.find(
    (c) => c.name.toLowerCase() === categoryName.trim().toLowerCase()
  );
  if (known) return known.filePrefix;

  const cleaned = categoryName
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('_');

  return cleaned || 'Document';
}

export function seedDefaultCategoriesForAdvocate(advocateId) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO document_categories
      (id, advocate_id, name, normalized_name, file_prefix, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  for (const cat of DEFAULT_CATEGORIES) {
    stmt.run(
      crypto.randomUUID(),
      advocateId,
      cat.name,
      cat.name.toLowerCase(),
      cat.filePrefix,
      now
    );
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function normalizePermissions(input = {}) {
  return {
    view_case: input.view_case !== false,
    download_documents: Boolean(input.download_documents),
    add_notes: Boolean(input.add_notes),
    upload_documents: Boolean(input.upload_documents),
    edit_case: Boolean(input.edit_case),
    add_hearings: Boolean(input.add_hearings),
    manage_status: Boolean(input.manage_status),
    mark_closed: Boolean(input.mark_closed),
  };
}

export function logCaseActivity({ caseId, actor, action, details }) {
  if (!caseId || !actor) return;
  db.prepare(`
    INSERT INTO case_activity_logs (id, case_id, actor_id, actor_name, actor_role, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    caseId,
    actor.id,
    actor.name,
    actor.role || 'Advocate',
    action,
    details,
    new Date().toISOString()
  );
}

export function resolveCaseAccess(caseId, user) {
  const caseRecord = db
    .prepare(`
      SELECT c.*,
        owner.name AS owner_name,
        owner.email AS owner_email,
        owner.role AS owner_role,
        cl.name AS client_name,
        cl.email AS client_email,
        cl.phone AS client_phone,
        cl.address AS client_address,
        cl.organization AS client_organization
      FROM cases c
      JOIN advocates owner ON owner.id = c.advocate_id
      LEFT JOIN clients cl ON cl.id = c.client_id
      WHERE c.id = ?
    `)
    .get(caseId);

  if (!caseRecord) return null;

  if (caseRecord.advocate_id === user.id) {
    return {
      caseRecord,
      isOwner: true,
      share: null,
      permissions: { ...FULL_OWNER_PERMISSIONS },
    };
  }

  if (user.role === 'Advocate') {
    const share = db
      .prepare(
        "SELECT * FROM case_shares WHERE case_id = ? AND advocate_id = ? AND status = 'active'"
      )
      .get(caseId, user.id);

    if (share) {
      let parsed = {};
      try {
        parsed = JSON.parse(share.permissions_json || '{}');
      } catch {
        parsed = {};
      }
      const permissions = normalizePermissions(parsed);
      if (!permissions.view_case) return null;
      return {
        caseRecord,
        isOwner: false,
        share,
        permissions,
      };
    }
  }

  return null;
}

export function seedDemoAdvocate() {
  const now = new Date();
  const iso = (d) => d.toISOString();
  const dayOffset = (offset) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  let advocateRow = db
    .prepare('SELECT id, email, name FROM advocates WHERE email = ?')
    .get('arjun.mehta@gmail.com');

  if (!advocateRow) {
    const advocateId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO advocates (
        id, name, email, password_hash, role, office_name, profile_picture,
        email_verified, apple_feed_token, created_at
      ) VALUES (?, ?, ?, ?, 'Advocate', ?, '', 1, ?, ?)
    `).run(
      advocateId,
      'Adv. Arjun Mehta',
      'arjun.mehta@gmail.com',
      hashPassword('Vakilis@2026!'),
      'Mehta & Associates Law Chambers',
      crypto.randomBytes(24).toString('hex'),
      iso(now)
    );

    seedDefaultCategoriesForAdvocate(advocateId);

    const client1 = crypto.randomUUID();
    const client2 = crypto.randomUUID();
    const client3 = crypto.randomUUID();

    const insertClient = db.prepare(`
      INSERT INTO clients (id, advocate_id, name, email, phone, address, organization, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertClient.run(
      client1,
      advocateId,
      'Rohan Deshmukh',
      'rohan.deshmukh@gmail.com',
      '+91 98201 44510',
      'Bandra West, Mumbai',
      'Deshmukh Infrastructure Pvt. Ltd.',
      'Primary commercial litigation client.',
      iso(now)
    );
    insertClient.run(
      client2,
      advocateId,
      'Priya Nair',
      'priya.nair@gmail.com',
      '+91 98112 77820',
      'Indiranagar, Bengaluru',
      'Individual',
      'Ancestral property partition dispute.',
      iso(now)
    );
    insertClient.run(
      client3,
      advocateId,
      'Vikramaditya Singh',
      '',
      '+91 98990 12345',
      'Connaught Place, New Delhi',
      'Apex MedTech Solutions',
      'Contractual IP & vendor settlement.',
      iso(now)
    );

    const case1 = crypto.randomUUID();
    const case2 = crypto.randomUUID();
    const case3 = crypto.randomUUID();
    const case4 = crypto.randomUUID();

    const insertCase = db.prepare(`
      INSERT INTO cases (
        id, advocate_id, client_id, case_title, case_number, court, judge,
        status, case_type, filing_date, description, closed_at, closure_remarks, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertCase.run(
      case1,
      advocateId,
      client1,
      'Deshmukh Infrastructure vs. Horizon Builders',
      'COM.S/412/2026',
      'High Court of Bombay',
      'Hon. Justice R. K. Kulkarni',
      'Active',
      'Commercial',
      dayOffset(-45),
      'Breach of EPC construction milestone contract and bank guarantee invocation injunction.',
      '',
      '',
      iso(new Date(now.getTime() - 45 * 86400000)),
      iso(now)
    );
    insertCase.run(
      case2,
      advocateId,
      client2,
      'Priya Nair vs. Suresh Nair & Ors.',
      'OS/1089/2026',
      'City Civil Court, Bengaluru',
      'Hon. Judge M. S. Hegde',
      'Needs Review',
      'Property',
      dayOffset(-22),
      'Partition and mesne profits suit concerning residential estate and registered gift deed.',
      '',
      '',
      iso(new Date(now.getTime() - 22 * 86400000)),
      iso(now)
    );
    insertCase.run(
      case3,
      advocateId,
      client3,
      'Apex MedTech vs. Nova Diagnostics',
      'ARB.P/219/2026',
      'Delhi High Court',
      'Hon. Justice A. S. Bhatia',
      'Pending',
      'Arbitration',
      dayOffset(-15),
      'Section 11 petition for appointment of sole arbitrator over licensing royalty dispute.',
      '',
      '',
      iso(new Date(now.getTime() - 15 * 86400000)),
      iso(now)
    );
    insertCase.run(
      case4,
      advocateId,
      client1,
      'State Bank Recovery Appeal - Deshmukh',
      'DRAT/88/2025',
      'Debt Recovery Appellate Tribunal',
      'Hon. Chairperson V. Rao',
      'Closed',
      'Financial',
      dayOffset(-140),
      'Consent settlement recorded and discharge certificate issued.',
      dayOffset(-10),
      'Matter settled via consent terms and final discharge order obtained.',
      iso(new Date(now.getTime() - 140 * 86400000)),
      iso(new Date(now.getTime() - 10 * 86400000))
    );

    const insertHearing = db.prepare(`
      INSERT INTO hearings (
        id, advocate_id, case_id, title, activity_type, hearing_date,
        hearing_time, court, courtroom, purpose, notes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertHearing.run(
      crypto.randomUUID(),
      advocateId,
      case1,
      'Interim Injunction Arguments',
      'Hearing',
      dayOffset(0),
      '10:30',
      'High Court of Bombay',
      'Courtroom 14',
      'Final arguments on Order XXXIX Rule 1 & 2 stay application',
      'Carry indexed compilation of EPC annexures.',
      'Scheduled',
      iso(now)
    );
    insertHearing.run(
      crypto.randomUUID(),
      advocateId,
      case2,
      'Client Evidence Briefing',
      'Meeting',
      dayOffset(2),
      '16:00',
      'Mehta & Associates Law Chambers',
      'Conference Room A',
      'Review original gift deed and witness affidavit',
      'Confirm certified copy from Sub-Registrar.',
      'Scheduled',
      iso(now)
    );
    insertHearing.run(
      crypto.randomUUID(),
      advocateId,
      case2,
      'Written Statement & Issues Framing',
      'Hearing',
      dayOffset(5),
      '11:15',
      'City Civil Court, Bengaluru',
      'Hall 3',
      'Filing of replication and framing of issues',
      '',
      'Scheduled',
      iso(now)
    );
    insertHearing.run(
      crypto.randomUUID(),
      advocateId,
      case3,
      'Arbitration Notice Reply Hearing',
      'Hearing',
      dayOffset(11),
      '14:30',
      'Delhi High Court',
      'Courtroom 28',
      'Notice acceptance and arbitrator panel proposal',
      '',
      'Scheduled',
      iso(now)
    );

    const catContracts = db
      .prepare('SELECT id, name FROM document_categories WHERE advocate_id = ? AND normalized_name = ?')
      .get(advocateId, 'contracts');
    const catOrders = db
      .prepare('SELECT id, name FROM document_categories WHERE advocate_id = ? AND normalized_name = ?')
      .get(advocateId, 'court orders');

    const sample1Stored = `${crypto.randomUUID()}.txt`;
    fs.writeFileSync(
      path.join(UPLOAD_DIR, sample1Stored),
      'EPC CONSTRUCTION CONTRACT SUMMARY\nCase: COM.S/412/2026\nClient: Deshmukh Infrastructure Pvt. Ltd.\nClause 14.2: Milestone Escrow and Bank Guarantee Release Terms.\n'
    );
    const sample2Stored = `${crypto.randomUUID()}.txt`;
    fs.writeFileSync(
      path.join(UPLOAD_DIR, sample2Stored),
      'INTERIM COURT ORDER RECORD\nHigh Court of Bombay - COM.S/412/2026\nAd-interim status quo granted until next date of hearing.\n'
    );

    const insertDoc = db.prepare(`
      INSERT INTO documents (
        id, advocate_id, case_id, category_id, category_name, original_filename,
        converted_filename, stored_filename, mime_type, file_size, upload_source,
        uploaded_by_id, uploaded_by_name, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertDoc.run(
      crypto.randomUUID(),
      advocateId,
      case1,
      catContracts.id,
      catContracts.name,
      'epc_agreement_scan01.txt',
      'Contract.txt',
      sample1Stored,
      'text/plain',
      172,
      'desktop',
      advocateId,
      'Adv. Arjun Mehta',
      iso(new Date(now.getTime() - 2 * 86400000))
    );
    insertDoc.run(
      crypto.randomUUID(),
      advocateId,
      case1,
      catOrders.id,
      catOrders.name,
      'bombay_hc_order_nov.txt',
      'Court_Order.txt',
      sample2Stored,
      'text/plain',
      132,
      'mobile',
      advocateId,
      'Adv. Arjun Mehta',
      iso(new Date(now.getTime() - 1 * 86400000))
    );

    db.prepare(`
      INSERT INTO case_notes (id, advocate_id, case_id, title, content, visibility, author_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'shared', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      advocateId,
      case1,
      'Injunction Precedents to Cite',
      'Cite Supreme Court rulings on irretrievable injustice and fraud exceptions for unconditional bank guarantees. Ensure notarized site engineer log is attached before 10:30 AM.',
      'Adv. Arjun Mehta',
      iso(now),
      iso(now)
    );

    const insertReminder = db.prepare(`
      INSERT INTO reminders (id, advocate_id, case_id, title, reminder_type, due_date, due_time, is_completed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertReminder.run(
      crypto.randomUUID(),
      advocateId,
      case1,
      'File rejoinder affidavit before Bombay HC registry',
      'Important Date',
      dayOffset(1),
      '15:00',
      0,
      iso(now)
    );
    insertReminder.run(
      crypto.randomUUID(),
      advocateId,
      case2,
      'Follow up with Priya Nair on certified gift deed copy',
      'Follow-up',
      dayOffset(2),
      '11:00',
      0,
      iso(now)
    );

    const insertTodo = db.prepare(`
      INSERT INTO todos (id, advocate_id, case_id, title, priority, due_date, is_completed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTodo.run(
      crypto.randomUUID(),
      advocateId,
      case1,
      'Prepare oral argument bullet sheet for Courtroom 14',
      'High',
      dayOffset(0),
      0,
      iso(now)
    );
    insertTodo.run(
      crypto.randomUUID(),
      advocateId,
      case3,
      'Verify arbitration clause stamp duty compliance',
      'Medium',
      dayOffset(4),
      0,
      iso(now)
    );
    insertTodo.run(
      crypto.randomUUID(),
      advocateId,
      case4,
      'Archive closed DRAT settlement order',
      'Low',
      dayOffset(-2),
      1,
      iso(now)
    );

    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotif.run(
      crypto.randomUUID(),
      advocateId,
      'Hearing Scheduled Today',
      'Interim Injunction Arguments for COM.S/412/2026 at 10:30 AM (Courtroom 14).',
      'hearing',
      case1,
      0,
      iso(now)
    );

    advocateRow = { id: advocateId, email: 'arjun.mehta@gmail.com', name: 'Adv. Arjun Mehta' };
  } else {
    db.prepare('UPDATE advocates SET email_verified = 1 WHERE id = ?').run(advocateRow.id);
  }

  const existingJunior = db
    .prepare('SELECT id FROM advocates WHERE email = ?')
    .get('rohan.junior@gmail.com');

  if (!existingJunior) {
    const juniorId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO advocates (
        id, name, email, password_hash, role, office_name, profile_picture,
        email_verified, apple_feed_token, created_at
      ) VALUES (?, ?, ?, ?, 'Junior', ?, '', 1, ?, ?)
    `).run(
      juniorId,
      'Rohan Kulkarni (Junior)',
      'rohan.junior@gmail.com',
      hashPassword('Junior@2026!'),
      'Mehta & Associates Junior Desk',
      crypto.randomBytes(24).toString('hex'),
      iso(now)
    );

    seedDefaultCategoriesForAdvocate(juniorId);

    const jClient = crypto.randomUUID();
    db.prepare(`
      INSERT INTO clients (id, advocate_id, name, email, phone, address, organization, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      jClient,
      juniorId,
      'Ananya Verma',
      'ananya.verma@gmail.com',
      '+91 98220 55411',
      'Shivajinagar, Pune',
      'Verma Textiles LLP',
      'Trademark infringement & civil injunction matter.',
      iso(now)
    );

    const jCase = crypto.randomUUID();
    db.prepare(`
      INSERT INTO cases (
        id, advocate_id, client_id, case_title, case_number, court, judge,
        status, case_type, filing_date, description, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      jCase,
      juniorId,
      jClient,
      'Verma Textiles vs. Regent Looms',
      'TM.S/77/2026',
      'District & Sessions Court, Pune',
      'Hon. Judge S. D. Patwardhan',
      'Active',
      'Commercial',
      dayOffset(-9),
      'Trade dress infringement suit with interim application for inventory inspection.',
      iso(new Date(now.getTime() - 9 * 86400000)),
      iso(now)
    );

    db.prepare(`
      INSERT INTO hearings (
        id, advocate_id, case_id, title, activity_type, hearing_date,
        hearing_time, court, courtroom, purpose, remarks, outcome, status, created_at
      ) VALUES (?, ?, ?, ?, 'Hearing', ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?)
    `).run(
      crypto.randomUUID(),
      juniorId,
      jCase,
      'Notice Return & Interim Inspection Application',
      dayOffset(3),
      '11:00',
      'District & Sessions Court, Pune',
      'Courtroom 6',
      'Verify service of summons and argue interim commissioner appointment.',
      'Defendant counsel requested 3 days for vakalatnama.',
      'Adjourned for arguments',
      iso(now)
    );

    const jCatEvidence = db
      .prepare('SELECT id, name FROM document_categories WHERE advocate_id = ? AND normalized_name = ?')
      .get(juniorId, 'evidence');
    const jSampleFile = `${crypto.randomUUID()}.txt`;
    fs.writeFileSync(
      path.join(UPLOAD_DIR, jSampleFile),
      'TRADEMARK COMPARISON EXHIBIT\nMatter: TM.S/77/2026\nPrepared by Junior Advocate Rohan Kulkarni.\n'
    );

    db.prepare(`
      INSERT INTO documents (
        id, advocate_id, case_id, category_id, category_name, original_filename,
        converted_filename, stored_filename, mime_type, file_size, upload_source,
        uploaded_by_id, uploaded_by_name, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'desktop', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      juniorId,
      jCase,
      jCatEvidence.id,
      jCatEvidence.name,
      'trademark_comparison_draft.txt',
      'Evidence.txt',
      jSampleFile,
      'text/plain',
      104,
      juniorId,
      'Rohan Kulkarni (Junior)',
      iso(now)
    );

    const perms = {
      view_case: true,
      download_documents: true,
      add_notes: true,
      upload_documents: true,
      edit_case: false,
      add_hearings: true,
      manage_status: true,
      mark_closed: false,
    };

    db.prepare(`
      INSERT INTO case_shares (
        id, case_id, junior_id, advocate_id, junior_email, advocate_email,
        status, permissions_json, shared_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      jCase,
      juniorId,
      advocateRow.id,
      'rohan.junior@gmail.com',
      'arjun.mehta@gmail.com',
      JSON.stringify(perms),
      iso(now),
      iso(now)
    );

    db.prepare(`
      INSERT INTO case_activity_logs (id, case_id, actor_id, actor_name, actor_role, action, details, created_at)
      VALUES (?, ?, ?, ?, 'Junior', 'Case Created', ?, ?)
    `).run(
      crypto.randomUUID(),
      jCase,
      juniorId,
      'Rohan Kulkarni (Junior)',
      'Created case Verma Textiles vs. Regent Looms (TM.S/77/2026)',
      iso(new Date(now.getTime() - 9 * 86400000))
    );

    db.prepare(`
      INSERT INTO case_activity_logs (id, case_id, actor_id, actor_name, actor_role, action, details, created_at)
      VALUES (?, ?, ?, ?, 'Junior', 'Access Shared', ?, ?)
    `).run(
      crypto.randomUUID(),
      jCase,
      juniorId,
      'Rohan Kulkarni (Junior)',
      'Shared case with arjun.mehta@gmail.com',
      iso(now)
    );
  }
}

initSchema();
seedDemoAdvocate();
