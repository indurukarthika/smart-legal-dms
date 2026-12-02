import React, { useMemo, useState } from 'react';
import { Search, Upload, Eye, Download, FileText, Smartphone, Laptop } from 'lucide-react';
import { api } from '../api';
import type { CaseDocument, DocumentCategory } from '../types';

export const DocumentsPage: React.FC<{
  documents: CaseDocument[];
  categories: DocumentCategory[];
  onOpenUpload: () => void;
  onPreviewDocument: (doc: CaseDocument) => void;
  onOpenCase: (caseId: string) => void;
}> = ({ documents, categories, onOpenUpload, onPreviewDocument, onOpenCase }) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'All' && d.category_name !== categoryFilter) return false;
      if (term) {
        const hay = `${d.converted_filename} ${d.original_filename} ${d.case_title || ''} ${d.case_number || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [documents, search, categoryFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Documents</h1>
          <p className="page-subtitle">
            All categorized legal documents across your desktop uploads and mobile scans
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
          <Upload size={16} /> Upload / Scan Document
        </button>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search by converted filename, original filename, or case..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="form-control"
              style={{ width: 200 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="list-stack">
            {filtered.map((doc) => (
              <div key={doc.id} className="row-item">
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <FileText size={15} color="var(--navy)" />
                    <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                      {doc.converted_filename}
                    </span>
                    <span className="tag-pill">{doc.category_name}</span>
                    <span className="tag-pill">
                      {doc.upload_source.startsWith('mobile') ? (
                        <>
                          <Smartphone size={11} /> {doc.upload_source}
                        </>
                      ) : (
                        <>
                          <Laptop size={11} /> desktop
                        </>
                      )}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                    Original: <strong>{doc.original_filename}</strong> • Case:{' '}
                    <span
                      style={{ color: 'var(--pending-fg)', cursor: 'pointer', fontWeight: 600 }}
                      onClick={() => onOpenCase(doc.case_id)}
                    >
                      {doc.case_title} ({doc.case_number})
                    </span>{' '}
                    • {(doc.file_size / 1024).toFixed(1)} KB
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onPreviewDocument(doc)}
                  >
                    <Eye size={14} /> View
                  </button>
                  <a
                    className="btn btn-secondary btn-sm"
                    href={api.getDocumentDownloadUrl(doc.id, false)}
                    download={doc.converted_filename}
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} />
                  </a>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                No documents match your filter.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
