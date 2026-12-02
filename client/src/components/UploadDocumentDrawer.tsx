import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Upload,
  Camera,
  FolderOpen,
  Plus,
  CheckCircle2,
  FileCheck2,
  RotateCw,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileText,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { api } from '../api';
import type { DocumentCategory, LegalCase } from '../types';
import { buildMultiPagePdfFile, type ScannedPage } from '../utils/pdfBuilder';

interface UploadDocumentDrawerProps {
  open: boolean;
  onClose: () => void;
  cases: LegalCase[];
  initialCaseId?: string;
  categories: DocumentCategory[];
  onCategoryCreated: (category: DocumentCategory) => void;
  onUploaded: () => Promise<void>;
}

type UploadMode = 'file' | 'single-photo' | 'multi-pdf';

const SESSION_SCAN_KEY = 'vakilis_active_scan_pages_v1';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read file.'));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const UploadDocumentDrawer: React.FC<UploadDocumentDrawerProps> = ({
  open,
  onClose,
  cases,
  initialCaseId = '',
  categories,
  onCategoryCreated,
  onUploaded,
}) => {
  const [mode, setMode] = useState<UploadMode>('file');
  const [selectedCaseId, setSelectedCaseId] = useState(initialCaseId || cases[0]?.id || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState(categories[0]?.id || '');
  const [file, setFile] = useState<File | null>(null);
  const [uploadSource, setUploadSource] = useState<string>('desktop');
  const [dragging, setDragging] = useState(false);

  // Option A: Single Photo state
  const [singlePhotoFile, setSinglePhotoFile] = useState<File | null>(null);
  const [singlePhotoPreviewUrl, setSinglePhotoPreviewUrl] = useState<string>('');
  const [singlePhotoConfirmed, setSinglePhotoConfirmed] = useState(false);

  // Option B: Multiple Photos -> Generate PDF state (persisted in sessionStorage)
  const [scanPages, setScanPages] = useState<ScannedPage[]>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_SCAN_KEY);
      return saved ? (JSON.parse(saved) as ScannedPage[]) : [];
    } catch {
      return [];
    }
  });
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string>('');
  const [generatedPdfFile, setGeneratedPdfFile] = useState<File | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [retakeTargetId, setRetakeTargetId] = useState<string | null>(null);
  const [multiStep, setMultiStep] = useState<'capture' | 'review-pdf' | 'ready'>('capture');

  // + New Category state
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const singleCameraRef = useRef<HTMLInputElement>(null);
  const multiCameraRef = useRef<HTMLInputElement>(null);
  const retakeCameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_SCAN_KEY, JSON.stringify(scanPages));
    } catch {
      // ignore storage quota overflow
    }
  }, [scanPages]);

  useEffect(() => {
    if (open) {
      setSelectedCaseId(initialCaseId || cases[0]?.id || '');
      if (!selectedCategoryId && categories[0]?.id) {
        setSelectedCategoryId(categories[0].id);
      }
      setError('');
      if (scanPages.length > 0 && mode === 'multi-pdf') {
        setMultiStep(generatedPdfFile ? 'review-pdf' : 'capture');
      }
    }
  }, [open, initialCaseId, cases, categories]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const fileToUpload = useMemo(() => {
    if (mode === 'file') return file;
    if (mode === 'single-photo') return singlePhotoConfirmed ? singlePhotoFile : null;
    if (mode === 'multi-pdf') return multiStep === 'ready' ? generatedPdfFile : null;
    return null;
  }, [mode, file, singlePhotoConfirmed, singlePhotoFile, multiStep, generatedPdfFile]);

  const convertedPreview = useMemo(() => {
    if (!fileToUpload || !activeCategory) return '';
    const dotIdx = fileToUpload.name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? fileToUpload.name.slice(dotIdx).toLowerCase() : '';
    return `${activeCategory.file_prefix}${ext}`;
  }, [fileToUpload, activeCategory]);

  if (!open) return null;

  const handleDesktopFilePicked = (picked: File | undefined) => {
    if (!picked) return;
    setFile(picked);
    setUploadSource('desktop');
    setError('');
  };

  // Option A: Single Photo
  const handleSinglePhotoPicked = async (picked: File | undefined) => {
    if (!picked) return;
    setError('');
    const dataUrl = await readFileAsDataUrl(picked);
    setSinglePhotoFile(picked);
    setSinglePhotoPreviewUrl(dataUrl);
    setSinglePhotoConfirmed(false);
    setUploadSource('mobile-camera');
  };

  // Option B: Multiple Photos -> Add page
  const handleMultiPhotoPicked = async (picked: File | undefined) => {
    if (!picked) return;
    setError('');
    const dataUrl = await readFileAsDataUrl(picked);
    const nextPage: ScannedPage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl,
      name: picked.name || `page_${scanPages.length + 1}.jpg`,
      rotation: 0,
    };
    setScanPages((prev) => [...prev, nextPage]);
    setGeneratedPdfFile(null);
    setPdfPreviewUrl('');
    setMultiStep('capture');
    setUploadSource('mobile-pdf');
  };

  const handleRetakePagePicked = async (picked: File | undefined) => {
    if (!picked || !retakeTargetId) return;
    const dataUrl = await readFileAsDataUrl(picked);
    const updated = scanPages.map((p) =>
      p.id === retakeTargetId ? { ...p, dataUrl, rotation: 0, name: picked.name || p.name } : p
    );
    setScanPages(updated);
    setRetakeTargetId(null);
    if (multiStep === 'review-pdf') {
      await generatePdfFromPages(updated);
    }
  };

  const generatePdfFromPages = async (pagesList: ScannedPage[]) => {
    if (pagesList.length === 0) {
      setError('Capture at least one page before generating a PDF.');
      return;
    }
    setGeneratingPdf(true);
    setError('');
    try {
      const pdfFile = await buildMultiPagePdfFile(
        pagesList,
        `mobile_scan_${new Date().toISOString().slice(0, 10)}.pdf`
      );
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
      const url = URL.createObjectURL(pdfFile);
      setGeneratedPdfFile(pdfFile);
      setPdfPreviewUrl(url);
      setMultiStep('review-pdf');
      setUploadSource('mobile-pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const movePage = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scanPages.length) return;
    const copy = [...scanPages];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setScanPages(copy);
    if (multiStep === 'review-pdf') {
      await generatePdfFromPages(copy);
    }
  };

  const rotatePage = async (id: string) => {
    const copy = scanPages.map((p) =>
      p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p
    );
    setScanPages(copy);
    if (multiStep === 'review-pdf') {
      await generatePdfFromPages(copy);
    }
  };

  const deletePage = async (id: string) => {
    const copy = scanPages.filter((p) => p.id !== id);
    setScanPages(copy);
    if (copy.length === 0) {
      setGeneratedPdfFile(null);
      setPdfPreviewUrl('');
      setMultiStep('capture');
    } else if (multiStep === 'review-pdf') {
      await generatePdfFromPages(copy);
    }
  };

  const handleCreateCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setError('Enter a custom category name.');
      return;
    }
    setCreatingCat(true);
    setError('');
    try {
      const res = await api.createCategory(trimmed);
      onCategoryCreated(res.category);
      setSelectedCategoryId(res.category.id);
      setNewCatName('');
      setShowNewCat(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCaseId) {
      setError('Please select a case.');
      return;
    }
    if (!selectedCategoryId) {
      setError('Please choose a document category.');
      return;
    }
    if (!fileToUpload) {
      setError('Please complete file selection or document scan confirmation first.');
      return;
    }

    setUploading(true);
    try {
      await api.uploadDocument({
        file: fileToUpload,
        caseId: selectedCaseId,
        categoryId: selectedCategoryId,
        uploadSource,
      });
      setFile(null);
      setSinglePhotoFile(null);
      setSinglePhotoPreviewUrl('');
      setSinglePhotoConfirmed(false);
      setScanPages([]);
      sessionStorage.removeItem(SESSION_SCAN_KEY);
      setGeneratedPdfFile(null);
      setPdfPreviewUrl('');
      setMultiStep('capture');
      await onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const showCaseAndCategoryStep =
    mode === 'file' ||
    (mode === 'single-photo' && singlePhotoConfirmed) ||
    (mode === 'multi-pdf' && multiStep === 'ready');

  return (
    <div className="overlay-backdrop" onClick={onClose}>
      <div className="side-panel" onClick={(e) => e.stopPropagation()}>
        <div className="side-panel-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 18, color: 'var(--navy)' }}>Upload Document</h3>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              Desktop Upload • Mobile Single Photo • Multi-Page PDF Scanner
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        >
          <div className="side-panel-body">
            {error && <div className="error-banner">{error}</div>}

            {/* Upload Method Switcher */}
            <div className="tabs-bar" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`tab-btn ${mode === 'file' ? 'active' : ''}`}
                onClick={() => {
                  setMode('file');
                  setError('');
                }}
              >
                <FolderOpen size={14} style={{ verticalAlign: 'middle' }} /> File Upload
              </button>
              <button
                type="button"
                className={`tab-btn ${mode === 'single-photo' ? 'active' : ''}`}
                onClick={() => {
                  setMode('single-photo');
                  setError('');
                }}
              >
                <Camera size={14} style={{ verticalAlign: 'middle' }} /> Single Photo
              </button>
              <button
                type="button"
                className={`tab-btn ${mode === 'multi-pdf' ? 'active' : ''}`}
                onClick={() => {
                  setMode('multi-pdf');
                  setError('');
                }}
              >
                <Layers size={14} style={{ verticalAlign: 'middle' }} /> Multi-Page PDF
                {scanPages.length > 0 ? ` (${scanPages.length})` : ''}
              </button>
            </div>

            {/* Saved scan session notice */}
            {scanPages.length > 0 && mode !== 'multi-pdf' && (
              <div
                style={{
                  background: '#fff8eb',
                  border: '1px solid #f4d695',
                  borderRadius: 9,
                  padding: '9px 12px',
                  fontSize: 12.5,
                  marginBottom: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>
                  You have <strong>{scanPages.length}</strong> unsaved scanned page(s).
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setMode('multi-pdf')}
                >
                  Resume Scan
                </button>
              </div>
            )}

            {/* DESKTOP / FILE UPLOAD */}
            {mode === 'file' && (
              <div className="form-group">
                <label className="form-label">
                  Document Upload Area <span className="req-star">*</span>
                </label>
                <div
                  className={`dropzone ${dragging ? 'dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleDesktopFilePicked(e.dataTransfer.files?.[0]);
                  }}
                >
                  <Upload size={26} color="var(--navy)" />
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 8 }}>
                    {file ? file.name : 'Drag & drop file here, or browse'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                    Supports DOCX, XLSX, PDF, JPG, PNG, WEBP, ZIP, TXT (max 25 MB)
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <FolderOpen size={14} /> Browse Files
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.zip,.txt"
                    style={{ display: 'none' }}
                    onChange={(e) => handleDesktopFilePicked(e.target.files?.[0])}
                  />
                </div>
              </div>
            )}

            {/* OPTION A: SINGLE PHOTO */}
            {mode === 'single-photo' && (
              <div className="form-group">
                <input
                  ref={singleCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={(e) => handleSinglePhotoPicked(e.target.files?.[0])}
                />

                {!singlePhotoPreviewUrl ? (
                  <div className="dropzone">
                    <Camera size={28} color="var(--navy)" />
                    <div style={{ fontWeight: 700, fontSize: 14.5, marginTop: 8 }}>
                      Option A: Single Photo Upload
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                      Capture one document photo and upload directly as an image (no forced PDF conversion).
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ marginTop: 14 }}
                      onClick={() => singleCameraRef.current?.click()}
                    >
                      <Camera size={16} /> Open Camera / Capture Photo
                    </button>
                  </div>
                ) : (
                  <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                      Captured Image Preview {singlePhotoConfirmed ? '✓ Confirmed' : ''}
                    </div>
                    <img
                      src={singlePhotoPreviewUrl}
                      alt="Captured document"
                      style={{
                        width: '100%',
                        maxHeight: 260,
                        objectFit: 'contain',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: '#f8fafc',
                      }}
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setSinglePhotoConfirmed(false);
                          singleCameraRef.current?.click();
                        }}
                      >
                        <RefreshCw size={14} /> Retake
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setSinglePhotoConfirmed(true)}
                      >
                        <CheckCircle2 size={14} /> Use Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* OPTION B: MULTIPLE PHOTOS -> GENERATE PDF */}
            {mode === 'multi-pdf' && (
              <div className="form-group">
                <input
                  ref={multiCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleMultiPhotoPicked(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={retakeCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleRetakePagePicked(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {scanPages.length === 0 ? (
                  <div className="dropzone">
                    <Layers size={28} color="var(--navy)" />
                    <div style={{ fontWeight: 700, fontSize: 14.5, marginTop: 8 }}>
                      Option B: Multiple Photos – Generate PDF
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                      Capture multiple pages in sequence and combine them into one multi-page PDF.
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ marginTop: 14 }}
                      onClick={() => multiCameraRef.current?.click()}
                    >
                      <Camera size={16} /> Capture Page 1
                    </button>
                  </div>
                ) : (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 10,
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        Scanned Pages ({scanPages.length})
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => multiCameraRef.current?.click()}
                        >
                          <Plus size={14} /> Add Another Page
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={generatingPdf}
                          onClick={() => generatePdfFromPages(scanPages)}
                        >
                          <FileText size={14} />{' '}
                          {generatingPdf ? 'Building PDF...' : 'Finish & Generate PDF'}
                        </button>
                      </div>
                    </div>

                    {/* Page thumbnails with Reorder, Rotate, Retake, Delete */}
                    <div className="list-stack" style={{ marginBottom: 12 }}>
                      {scanPages.map((pg, idx) => (
                        <div key={pg.id} className="row-item" style={{ alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <img
                              src={pg.dataUrl}
                              alt={`Page ${idx + 1}`}
                              style={{
                                width: 46,
                                height: 60,
                                objectFit: 'cover',
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                transform: `rotate(${pg.rotation}deg)`,
                              }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 13 }}>Page {idx + 1}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                Rotation: {pg.rotation}°
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              disabled={idx === 0}
                              onClick={() => movePage(idx, -1)}
                              title="Move up"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              disabled={idx === scanPages.length - 1}
                              onClick={() => movePage(idx, 1)}
                              title="Move down"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              onClick={() => rotatePage(pg.id)}
                              title="Rotate 90°"
                            >
                              <RotateCw size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              onClick={() => {
                                setRetakeTargetId(pg.id);
                                retakeCameraRef.current?.click();
                              }}
                              title="Retake page"
                            >
                              <RefreshCw size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30, color: 'var(--danger-fg)' }}
                              onClick={() => deletePage(pg.id)}
                              title="Delete page"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Generated PDF Preview before uploading */}
                    {generatedPdfFile && pdfPreviewUrl && (
                      <div className="card" style={{ padding: 12, marginTop: 10 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 8,
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            Generated PDF Preview ({(generatedPdfFile.size / 1024).toFixed(1)} KB)
                          </div>
                          {multiStep === 'review-pdf' ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setMultiStep('ready')}
                            >
                              <CheckCircle2 size={14} /> Confirm PDF & Select Case
                            </button>
                          ) : (
                            <span className="status-badge status-active">Confirmed</span>
                          )}
                        </div>
                        <iframe
                          src={pdfPreviewUrl}
                          title="Generated PDF Preview"
                          style={{
                            width: '100%',
                            height: 220,
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Case & Category Selection (shown once file/photo/PDF is ready) */}
            {showCaseAndCategoryStep && (
              <>
                <div className="form-group">
                  <label className="form-label">
                    Case <span className="req-star">*</span>
                  </label>
                  <select
                    className="form-control"
                    value={selectedCaseId}
                    onChange={(e) => setSelectedCaseId(e.target.value)}
                  >
                    <option value="">-- Select Case --</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.case_title} ({c.case_number})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 6,
                    }}
                  >
                    <label className="form-label" style={{ marginBottom: 0 }}>
                      Document Category <span className="req-star">*</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 8px', color: 'var(--navy)' }}
                      onClick={() => setShowNewCat((v) => !v)}
                    >
                      <Plus size={13} /> + New Category
                    </button>
                  </div>

                  <select
                    className="form-control"
                    value={selectedCategoryId}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setShowNewCat(true);
                      } else {
                        setSelectedCategoryId(e.target.value);
                      }
                    }}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} {!cat.is_default ? '(Custom - All Cases)' : ''}
                      </option>
                    ))}
                    <option value="__new__">+ New Category...</option>
                  </select>

                  {showNewCat && (
                    <div
                      style={{
                        marginTop: 10,
                        padding: 12,
                        borderRadius: 10,
                        background: '#f5f8ff',
                        border: '1px solid #c9daf8',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: 'var(--navy)',
                          marginBottom: 6,
                        }}
                      >
                        Create Global Custom Category (Available in ALL your cases)
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g., Property Registration"
                          value={newCatName}
                          onChange={(e) => setNewCatName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={creatingCat}
                          onClick={handleCreateCategory}
                        >
                          {creatingCat ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {fileToUpload && activeCategory && (
                  <div className="conversion-preview">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontWeight: 700,
                        color: '#137345',
                      }}
                    >
                      <FileCheck2 size={16} /> Automatic Filename Conversion Preview
                    </div>
                    <div style={{ marginTop: 6, fontSize: 12.5 }}>
                      <div>
                        Original Filename: <code>{fileToUpload.name}</code>
                      </div>
                      <div style={{ marginTop: 3 }}>
                        Converted Filename: <strong><code>{convertedPreview}</code></strong> (Category:{' '}
                        {activeCategory.name})
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="side-panel-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={uploading || !fileToUpload}
            >
              <CheckCircle2 size={15} /> {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
