import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import {
  db,
  getUploadDir,
  buildFilePrefix,
  seedDefaultCategoriesForAdvocate,
  resolveCaseAccess,
  logCaseActivity,
} from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

const UPLOAD_DIR = getUploadDir();

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.zip',
  '.txt',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new Error(
          `Unsupported file format "${ext}". Allowed: PDF, DOCX, XLSX, JPG, PNG, WEBP, ZIP, TXT.`
        )
      );
    }
    cb(null, true);
  },
});

function resolveExtension(originalFilename, mimeType) {
  const ext = path.extname(originalFilename || '').toLowerCase();
  if (ext) return ext;
  const mimeMap = {
    'application/pdf': '.pdf',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'text/plain': '.txt',
    'application/zip': '.zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  };
  return mimeMap[mimeType] || '';
}

function buildConvertedFilename(prefix, ext, caseId) {
  const baseName = `${prefix}${ext}`;
  const existing = db
    .prepare(
      'SELECT converted_filename FROM documents WHERE case_id = ? AND converted_filename LIKE ?'
    )
    .all(caseId, `${prefix}%${ext}`);

  const taken = new Set(existing.map((r) => r.converted_filename.toLowerCase()));
  if (!taken.has(baseName.toLowerCase())) {
    return baseName;
  }
  let counter = 2;
  while (taken.has(`${prefix}_${counter}${ext}`.toLowerCase())) {
    counter += 1;
  }
  return `${prefix}_${counter}${ext}`;
}

// Global categories for the user's account (shared across ALL cases)
router.get('/categories', (req, res) => {
  let categories = db
    .prepare(
      'SELECT * FROM document_categories WHERE advocate_id = ? ORDER BY is_default DESC, name COLLATE NOCASE ASC'
    )
    .all(req.advocate.id);

  if (categories.length === 0) {
    seedDefaultCategoriesForAdvocate(req.advocate.id);
    categories = db
      .prepare(
        'SELECT * FROM document_categories WHERE advocate_id = ? ORDER BY is_default DESC, name COLLATE NOCASE ASC'
      )
      .all(req.advocate.id);
  }

  res.json({ categories });
});

router.post('/categories', (req, res) => {
  const { name } = req.body || {};
  const trimmed = (name || '').trim();
  if (!trimmed) {
    return res.status(400).json({ error: 'Category name is required.' });
  }
  if (trimmed.length > 60) {
    return res.status(400).json({ error: 'Category name must be 60 characters or fewer.' });
  }

  const normalized = trimmed.toLowerCase();
  const duplicate = db
    .prepare(
      'SELECT * FROM document_categories WHERE advocate_id = ? AND normalized_name = ?'
    )
    .get(req.advocate.id, normalized);

  if (duplicate) {
    return res.status(409).json({
      error: `Category "${duplicate.name}" already exists for your account.`,
      category: duplicate,
    });
  }

  const id = crypto.randomUUID();
  const filePrefix = buildFilePrefix(trimmed);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO document_categories
      (id, advocate_id, name, normalized_name, file_prefix, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(id, req.advocate.id, trimmed, normalized, filePrefix, now);

  const category = db
    .prepare('SELECT * FROM document_categories WHERE id = ?')
    .get(id);

  res.status(201).json({ category });
});

// My Documents list (user's own cases + explicitly shared cases)
router.get('/', (req, res) => {
  const { caseId = '', search = '', category = '', limit = '100' } = req.query;

  let query = `
    SELECT d.*, c.case_title, c.case_number, c.advocate_id AS case_owner_id
    FROM documents d
    JOIN cases c ON c.id = d.case_id
    WHERE (
      c.advocate_id = ?
      OR EXISTS (
        SELECT 1 FROM case_shares cs
        WHERE cs.case_id = c.id AND cs.advocate_id = ? AND cs.status = 'active'
      )
    )
  `;
  const params = [req.advocate.id, req.advocate.id];

  if (caseId) {
    query += ' AND d.case_id = ?';
    params.push(caseId);
  }
  if (category && category !== 'All') {
    query += ' AND d.category_name = ?';
    params.push(category);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (d.converted_filename LIKE ? OR d.original_filename LIKE ? OR c.case_title LIKE ?)';
    params.push(term, term, term);
  }

  query += ' ORDER BY d.uploaded_at DESC LIMIT ?';
  params.push(Math.min(200, Math.max(1, Number(limit) || 100)));

  const documents = db.prepare(query).all(...params);
  res.json({ documents });
});

router.post('/upload', (req, res) => {
  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'File upload validation failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    const { caseId, categoryId, uploadSource = 'desktop' } = req.body || {};

    const cleanupFile = () => {
      try {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
      } catch {
        // ignore cleanup error
      }
    };

    if (!caseId) {
      cleanupFile();
      return res.status(400).json({ error: 'Please select a case for this document.' });
    }
    if (!categoryId) {
      cleanupFile();
      return res.status(400).json({ error: 'Please choose a document category before uploading.' });
    }

    const access = resolveCaseAccess(caseId, req.advocate);
    if (!access) {
      cleanupFile();
      return res.status(404).json({ error: 'Case not found or access denied.' });
    }
    if (!access.permissions.upload_documents) {
      cleanupFile();
      return res.status(403).json({
        error: 'You do not have permission to upload documents to this case.',
      });
    }

    const category = db
      .prepare('SELECT * FROM document_categories WHERE id = ? AND advocate_id = ?')
      .get(categoryId, req.advocate.id);

    if (!category) {
      cleanupFile();
      return res.status(404).json({ error: 'Document category not found.' });
    }

    const originalFilename = req.file.originalname || 'document';
    const ext = resolveExtension(originalFilename, req.file.mimetype);
    const convertedFilename = buildConvertedFilename(
      category.file_prefix,
      ext,
      access.caseRecord.id
    );

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const safeSource = [
      'desktop',
      'mobile-camera',
      'mobile-pdf',
      'mobile-gallery',
      'mobile-file',
      'mobile',
    ].includes(uploadSource)
      ? uploadSource
      : 'desktop';

    db.prepare(`
      INSERT INTO documents (
        id, advocate_id, case_id, category_id, category_name, original_filename,
        converted_filename, stored_filename, mime_type, file_size, upload_source,
        uploaded_by_id, uploaded_by_name, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      access.caseRecord.advocate_id,
      access.caseRecord.id,
      category.id,
      category.name,
      originalFilename,
      convertedFilename,
      req.file.filename,
      req.file.mimetype || 'application/octet-stream',
      req.file.size,
      safeSource,
      req.advocate.id,
      req.advocate.name,
      now
    );

    logCaseActivity({
      caseId: access.caseRecord.id,
      actor: req.advocate,
      action: 'Document Uploaded',
      details: `Uploaded ${convertedFilename} (${category.name}, original: ${originalFilename}) via ${safeSource}`,
    });

    db.prepare(`
      INSERT INTO notifications (id, advocate_id, title, message, kind, related_case_id, is_read, created_at)
      VALUES (?, ?, ?, ?, 'document', ?, 0, ?)
    `).run(
      crypto.randomUUID(),
      access.caseRecord.advocate_id,
      'Document Uploaded',
      `${convertedFilename} (${category.name}) uploaded to ${access.caseRecord.case_title} by ${req.advocate.name}.`,
      access.caseRecord.id,
      now
    );

    const doc = db
      .prepare(`
        SELECT d.*, c.case_title, c.case_number
        FROM documents d
        LEFT JOIN cases c ON c.id = d.case_id
        WHERE d.id = ?
      `)
      .get(id);

    res.status(201).json({ document: doc });
  });
});

router.get('/:id/download', (req, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const access = resolveCaseAccess(doc.case_id, req.advocate);
  if (!access) {
    return res.status(403).json({ error: 'You do not have access to this document.' });
  }

  const inline = req.query.inline === '1';
  if (!inline && !access.permissions.download_documents) {
    return res.status(403).json({
      error: 'You do not have permission to download documents from this shared case.',
    });
  }

  const filePath = path.join(UPLOAD_DIR, doc.stored_filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Stored document file is missing on disk.' });
  }

  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename="${doc.converted_filename.replace(/"/g, '')}"`
  );
  res.sendFile(filePath);
});

router.delete('/:id', (req, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const access = resolveCaseAccess(doc.case_id, req.advocate);
  if (!access || (!access.isOwner && doc.uploaded_by_id !== req.advocate.id)) {
    return res.status(403).json({ error: 'Only the case owner or uploader can delete this document.' });
  }

  db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.id);

  const filePath = path.join(UPLOAD_DIR, doc.stored_filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  logCaseActivity({
    caseId: doc.case_id,
    actor: req.advocate,
    action: 'Document Deleted',
    details: `Deleted ${doc.converted_filename} (${doc.category_name})`,
  });

  res.json({ deleted: true });
});

export default router;
