import React, { useState, useMemo } from 'react';
import { ShieldCheck, Plus, Upload, ExternalLink, Trash2 } from 'lucide-react';
import SelectWithOther from './SelectWithOther';
import { getDocExpiryStatus, resolveUploadedFileUrl } from '../../utils/customerDocUtils';
import { getCurrentFinancialYear } from '../../utils/financialYear';
import './yearDocs.css';

const YEAR_OPTIONS = ['2024-25', '2025-26', '2026-27', '2027-28', '2028-29'];

export const formatDocDateInput = (val) => {
  if (!val) return '';
  const dt = new Date(val);
  if (isNaN(dt.getTime())) return '';
  return dt.toISOString().split('T')[0];
};

export const buildDocRow = (docYear = '', docType = '', docLabel = '') => ({
  doc_id: `DOC-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
  doc_year: docYear || getCurrentFinancialYear(),
  doc_type: docType,
  doc_label: docLabel,
  file_url: '',
  file_name: '',
  mime_type: '',
  issue_date: '',
  expiry_date: '',
  remarks: '',
});

/**
 * Reusable Year-Wise Compliance Documents Panel
 * Supports PDF, Images & Office Documents with adjacent Issue Date & Validation / Expiry Date.
 */
export const YearWiseDocumentsPanel = ({
  title = 'Year-Wise Documents & Validation Dates',
  documents = [],
  onChangeDocuments,
  docTypeOptions = [],
  pendingFiles = {},
  onFileSelect,
  onRemoveDoc,
  uploadingDocId = '',
}) => {
  const defaultFY = useMemo(() => getCurrentFinancialYear(), []);
  const [selectedYearFilter, setSelectedYearFilter] = useState('ALL');

  const availableYears = useMemo(() => {
    const set = new Set([...YEAR_OPTIONS, defaultFY]);
    (documents || []).forEach((d) => {
      if (d?.doc_year) set.add(d.doc_year);
    });
    return Array.from(set).sort();
  }, [documents, defaultFY]);

  const filteredDocs = useMemo(() => {
    const list = Array.isArray(documents) ? documents : [];
    if (selectedYearFilter === 'ALL') return list;
    return list.filter((d) => (d.doc_year || defaultFY) === selectedYearFilter);
  }, [documents, selectedYearFilter, defaultFY]);

  const handleFieldChange = (docId, field, value) => {
    if (!onChangeDocuments) return;
    onChangeDocuments(
      (documents || []).map((doc) => {
        if (doc.doc_id !== docId) return doc;
        if (field === 'doc_type') {
          const matchedOpt = docTypeOptions.find((o) => o.value === value);
          return {
            ...doc,
            doc_type: String(value || '').toUpperCase(),
            doc_label: matchedOpt ? matchedOpt.label : value,
          };
        }
        return { ...doc, [field]: value };
      })
    );
  };

  const handleAddRow = () => {
    if (!onChangeDocuments) return;
    const targetYear = selectedYearFilter === 'ALL' ? defaultFY : selectedYearFilter;
    const firstOpt = docTypeOptions[0] || { value: 'OTHER', label: 'Other Document' };
    onChangeDocuments([...(documents || []), buildDocRow(targetYear, firstOpt.value, firstOpt.label)]);
  };

  return (
    <div className="ydocs-panel">
      <div className="ydocs-header">
        <div className="ydocs-title-group">
          <ShieldCheck size={17} color="#EA580C" />
          <span className="ydocs-title">{title}</span>
        </div>

        <div className="ydocs-controls">
          <select
            className="ydocs-year-select font-mono"
            value={selectedYearFilter}
            onChange={(e) => setSelectedYearFilter(e.target.value)}
            title="Filter documents by Financial Year"
          >
            <option value="ALL">All Years ({(documents || []).length})</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                FY {yr}
              </option>
            ))}
          </select>

          <button type="button" className="ydocs-add-btn" onClick={handleAddRow}>
            <Plus size={13} />
            <span>Add Doc {selectedYearFilter !== 'ALL' ? `(${selectedYearFilter})` : ''}</span>
          </button>
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <div className="ydocs-empty-box">
          No documents added{selectedYearFilter !== 'ALL' ? ` for FY ${selectedYearFilter}` : ''}. Click{' '}
          <strong>+ Add Doc</strong> to upload PDF/Images with Validation &amp; Expiry Date.
        </div>
      ) : (
        <div className="ydocs-rows-list">
          <div className="ydocs-col-head">
            <span>Year</span>
            <span>Document Type</span>
            <span>Upload File (PDF / Img)</span>
            <span>Doc / Issue Date</span>
            <span>Validation / Expiry Date</span>
            <span />
          </div>

          {filteredDocs.map((doc) => {
            const queuedFile = pendingFiles?.[doc.doc_id];
            const hasFile = Boolean(doc.file_url || queuedFile);
            const isUploading = uploadingDocId === doc.doc_id;
            const expiryBadge = getDocExpiryStatus(doc.expiry_date);

            return (
              <div key={doc.doc_id} className="ydocs-row-card">
                {/* 1. Year */}
                <SelectWithOther
                  className="ydocs-input font-mono"
                  value={doc.doc_year || defaultFY}
                  onChange={(e) => handleFieldChange(doc.doc_id, 'doc_year', e.target.value)}
                  otherLabel="Other Year..."
                  inputPlaceholder="e.g. 2029-30"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </SelectWithOther>

                {/* 2. Document Type / Label */}
                <SelectWithOther
                  className="ydocs-input"
                  value={doc.doc_type || ''}
                  onChange={(e) => handleFieldChange(doc.doc_id, 'doc_type', e.target.value)}
                  otherLabel="Other (Type Doc Name)..."
                  inputPlaceholder="Custom doc name..."
                >
                  {docTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SelectWithOther>

                {/* 3. File Upload + View */}
                <div className="ydocs-file-box">
                  <label className="ydocs-upload-trigger">
                    <Upload size={12} />
                    <span>{isUploading ? 'Saving...' : hasFile ? 'Replace' : 'Upload'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
                      style={{ display: 'none' }}
                      disabled={isUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file && onFileSelect) {
                          onFileSelect(doc, file);
                        }
                      }}
                    />
                  </label>

                  {queuedFile ? (
                    <span className="text-truncate" style={{ fontSize: '0.68rem', color: '#047857', fontWeight: 700 }} title={queuedFile.name}>
                      {queuedFile.name}
                    </span>
                  ) : doc.file_url ? (
                    <a
                      href={resolveUploadedFileUrl(doc.file_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ydocs-file-link"
                      title={doc.file_name || 'Open file'}
                    >
                      <span className="text-truncate">{doc.file_name || 'View'}</span>
                      <ExternalLink size={10} style={{ flexShrink: 0 }} />
                    </a>
                  ) : (
                    <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>PDF / Img</span>
                  )}
                </div>

                {/* 4. Issue / Doc Date */}
                <input
                  type="date"
                  className="ydocs-input font-mono"
                  value={formatDocDateInput(doc.issue_date)}
                  onChange={(e) => handleFieldChange(doc.doc_id, 'issue_date', e.target.value)}
                  title="Document Issue Date"
                />

                {/* 5. Validation / Expiry Date (right beside Document!) */}
                <div className="ydocs-expiry-cell">
                  <input
                    type="date"
                    className="ydocs-input font-mono"
                    value={formatDocDateInput(doc.expiry_date)}
                    onChange={(e) => handleFieldChange(doc.doc_id, 'expiry_date', e.target.value)}
                    title="Validation / Expiry Date"
                  />
                  {expiryBadge.label && (
                    <span className={`ydocs-expiry-pill tone-${expiryBadge.tone}`}>{expiryBadge.label}</span>
                  )}
                </div>

                {/* 6. Remove row */}
                <button
                  type="button"
                  className="ydocs-del-btn"
                  onClick={() => onRemoveDoc && onRemoveDoc(doc)}
                  title="Remove document row"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default YearWiseDocumentsPanel;

