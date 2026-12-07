import React, { useState, useMemo } from 'react';
import { ShieldCheck, Plus, Upload, ExternalLink, Trash2, Infinity as InfinityIcon, BookmarkPlus } from 'lucide-react';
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

export const buildDocRow = (
  docYear = '',
  docType = '',
  docLabel = '',
  { doc_scope = 'YEAR_WISE', is_lifetime = false, is_extra = false, remarks = '' } = {}
) => ({
  doc_id: `DOC-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
  doc_year: doc_scope === 'COMMON' ? 'COMMON' : docYear || getCurrentFinancialYear(),
  doc_scope,
  doc_type: docType,
  doc_label: docLabel,
  file_url: '',
  file_name: '',
  mime_type: '',
  issue_date: '',
  expiry_date: '',
  is_lifetime: Boolean(is_lifetime),
  is_extra: Boolean(is_extra || doc_scope === 'EXTRA'),
  remarks,
});

/**
 * Reusable Compliance Documents Panel
 * Separates Permanent/Lifetime Common Docs (RC Book, Aadhaar, PAN, Bank Proof) from Year-Wise Renewable & + Extra Docs.
 */
export const YearWiseDocumentsPanel = ({
  title = 'Year-Wise Documents & Validation Dates',
  commonTitle = 'Common / Permanent Lifetime Documents (Fixed Across Years)',
  commonPresets = [],
  documents = [],
  onChangeDocuments,
  docTypeOptions = [],
  pendingFiles = {},
  onFileSelect,
  onRemoveDoc,
  uploadingDocId = '',
  showYearGrouping = true,
}) => {
  const defaultFY = useMemo(() => getCurrentFinancialYear(), []);
  const [selectedYearFilter, setSelectedYearFilter] = useState('ALL');

  const commonPresetTypes = useMemo(
    () => new Set((commonPresets || []).map((p) => String(p.doc_type || '').toUpperCase())),
    [commonPresets]
  );

  // Merge commonPresets with matching docs stored in `documents`
  const commonItems = useMemo(() => {
    const list = Array.isArray(documents) ? documents : [];
    return (commonPresets || []).map((preset) => {
      const typeKey = String(preset.doc_type || '').toUpperCase();
      const found = list.find(
        (d) =>
          String(d.doc_type || '').toUpperCase() === typeKey &&
          (d.doc_scope === 'COMMON' || commonPresetTypes.has(typeKey))
      );
      if (found) {
        return {
          ...found,
          doc_scope: 'COMMON',
          doc_year: 'COMMON',
          is_lifetime: found.is_lifetime !== undefined ? Boolean(found.is_lifetime) : Boolean(preset.is_lifetime ?? true),
          mandatory: Boolean(preset.mandatory),
        };
      }
      return {
        ...buildDocRow('COMMON', typeKey, preset.doc_label, {
          doc_scope: 'COMMON',
          is_lifetime: preset.is_lifetime !== undefined ? Boolean(preset.is_lifetime) : true,
        }),
        doc_id: `COMMON-${typeKey}`,
        mandatory: Boolean(preset.mandatory),
      };
    });
  }, [commonPresets, documents, commonPresetTypes]);

  const yearWiseDocs = useMemo(() => {
    const list = Array.isArray(documents) ? documents : [];
    return list.filter((d) => {
      if (d.doc_scope === 'COMMON') return false;
      if (commonPresetTypes.has(String(d.doc_type || '').toUpperCase()) && !d.is_extra) {
        return false;
      }
      return true;
    });
  }, [documents, commonPresetTypes]);

  const availableYears = useMemo(() => {
    const set = new Set([...YEAR_OPTIONS, defaultFY]);
    yearWiseDocs.forEach((d) => {
      if (d?.doc_year && d.doc_year !== 'COMMON') set.add(d.doc_year);
    });
    return Array.from(set).sort();
  }, [yearWiseDocs, defaultFY]);

  const filteredYearDocs = useMemo(() => {
    if (selectedYearFilter === 'ALL') return yearWiseDocs;
    return yearWiseDocs.filter((d) => (d.doc_year || defaultFY) === selectedYearFilter);
  }, [yearWiseDocs, selectedYearFilter, defaultFY]);

  const upsertCommonField = (presetItem, field, value) => {
    if (!onChangeDocuments) return;
    const list = Array.isArray(documents) ? documents : [];
    const typeKey = String(presetItem.doc_type || '').toUpperCase();
    const exists = list.some((d) => String(d.doc_type || '').toUpperCase() === typeKey);

    if (exists) {
      onChangeDocuments(
        list.map((d) => {
          if (String(d.doc_type || '').toUpperCase() !== typeKey) return d;
          const updated = {
            ...d,
            doc_scope: 'COMMON',
            doc_year: 'COMMON',
            [field]: value,
          };
          if (field === 'is_lifetime' && value === true) updated.expiry_date = '';
          return updated;
        })
      );
    } else {
      const nextRow = {
        ...buildDocRow('COMMON', typeKey, presetItem.doc_label, {
          doc_scope: 'COMMON',
          is_lifetime: presetItem.is_lifetime !== undefined ? presetItem.is_lifetime : true,
        }),
        doc_id: presetItem.doc_id || `COMMON-${typeKey}`,
        [field]: value,
      };
      if (nextRow.is_lifetime) nextRow.expiry_date = '';
      onChangeDocuments([...list, nextRow]);
    }
  };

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
        if (field === 'is_lifetime') {
          return {
            ...doc,
            is_lifetime: Boolean(value),
            expiry_date: value ? '' : doc.expiry_date,
          };
        }
        return { ...doc, [field]: value };
      })
    );
  };

  const handleAddYearRow = (isExtraDoc = false) => {
    if (!onChangeDocuments) return;
    const targetYear = showYearGrouping
      ? selectedYearFilter === 'ALL'
        ? defaultFY
        : selectedYearFilter
      : 'DRIVER';
    const defaultOpt = isExtraDoc
      ? { value: 'OTHER', label: 'Extra Document' }
      : docTypeOptions[0] || { value: 'OTHER', label: 'Other Document' };

    onChangeDocuments([
      ...(documents || []),
      buildDocRow(targetYear, defaultOpt.value, defaultOpt.label, {
        doc_scope: isExtraDoc ? 'EXTRA' : 'YEAR_WISE',
        is_extra: isExtraDoc,
        is_lifetime: false,
        remarks: isExtraDoc ? 'Extra document' : '',
      }),
    ]);
  };

  return (
    <div className="ydocs-panel">
      {/* SUBSECTION A: COMMON / PERMANENT LIFETIME DOCS (e.g. RC Book, Aadhaar, PAN, Bank) */}
      {commonItems.length > 0 && (
        <div className="ydocs-section-box ydocs-common-box">
          <div className="ydocs-header">
            <div className="ydocs-title-group">
              <InfinityIcon size={16} color="#15803D" />
              <div>
                <div className="ydocs-title">{commonTitle}</div>
                <div className="ydocs-subhint">
                  Permanent papers across all years — Start Date only (no annual renewal needed)
                </div>
              </div>
            </div>
          </div>

          <div className="ydocs-common-grid">
            {commonItems.map((item) => {
              const queuedFile = pendingFiles?.[item.doc_id];
              const hasFile = Boolean(item.file_url || queuedFile);
              const isUploading = uploadingDocId === item.doc_id;

              return (
                <div key={item.doc_type} className="ydocs-common-card">
                  <div className="ydocs-common-card-top">
                    <span className="ydocs-common-card-title">
                      {item.doc_label}
                      {item.mandatory && <span style={{ color: '#DC2626', marginLeft: '4px' }}>*</span>}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span className="ydocs-lifetime-badge">
                        {item.is_lifetime ? 'Lifetime' : 'Permanent'}
                      </span>
                      {hasFile && (
                        <button
                          type="button"
                          onClick={() => onRemoveDoc && onRemoveDoc(item)}
                          title={`Clear ${item.doc_label}`}
                          style={{
                            border: 'none',
                            background: 'none',
                            color: '#EF4444',
                            cursor: 'pointer',
                            padding: '1px',
                            display: 'inline-flex',
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Upload + Link */}
                  <div className="ydocs-file-box">
                    <label className="ydocs-upload-trigger">
                      <Upload size={12} />
                      <span>{isUploading ? 'Saving...' : hasFile ? 'Replace' : 'Upload PDF/Img'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                        style={{ display: 'none' }}
                        disabled={isUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file && onFileSelect) {
                            onFileSelect(item, file);
                          }
                        }}
                      />
                    </label>

                    {queuedFile ? (
                      <span
                        className="text-truncate"
                        style={{ fontSize: '0.68rem', color: '#047857', fontWeight: 700 }}
                        title={queuedFile.name}
                      >
                        {queuedFile.name}
                      </span>
                    ) : item.file_url ? (
                      <a
                        href={resolveUploadedFileUrl(item.file_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ydocs-file-link"
                        title={item.file_name || 'View file'}
                      >
                        <span className="text-truncate">{item.file_name || 'View File'}</span>
                        <ExternalLink size={10} style={{ flexShrink: 0 }} />
                      </a>
                    ) : (
                      <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Not uploaded</span>
                    )}
                  </div>

                  {/* Start Date Only (plus Optional Expiry ONLY if item explicitly toggles non-lifetime) */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', alignItems: 'end' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.62rem', fontWeight: 750, color: '#64748B', marginBottom: '2px' }}>
                        Start / Issue Date
                      </label>
                      <input
                        type="date"
                        className="ydocs-input font-mono"
                        value={formatDocDateInput(item.issue_date)}
                        onChange={(e) => upsertCommonField(item, 'issue_date', e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.62rem', fontWeight: 750, color: '#64748B', marginBottom: '2px' }}>
                        Note / Ref No.
                      </label>
                      <input
                        type="text"
                        className="ydocs-input"
                        placeholder="Optional remark..."
                        value={item.remarks || ''}
                        onChange={(e) => upsertCommonField(item, 'remarks', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBSECTION B: YEAR-WISE RENEWABLE & + EXTRA DOCUMENTS */}
      <div className="ydocs-section-box">
        <div className="ydocs-header">
          <div className="ydocs-title-group">
            <ShieldCheck size={17} color="#EA580C" />
            <div>
              <span className="ydocs-title">{title}</span>
            </div>
          </div>

          <div className="ydocs-controls">
            {showYearGrouping && (
              <select
                className="ydocs-year-select font-mono"
                value={selectedYearFilter}
                onChange={(e) => setSelectedYearFilter(e.target.value)}
                title="Filter documents by Financial Year"
              >
                <option value="ALL">All Years ({yearWiseDocs.length})</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    FY {yr}
                  </option>
                ))}
              </select>
            )}

            <button type="button" className="ydocs-add-btn" onClick={() => handleAddYearRow(false)}>
              <Plus size={13} />
              <span>{showYearGrouping ? 'Add Year Doc' : 'Add Driver Doc'}</span>
            </button>

            <button
              type="button"
              className="ydocs-add-extra-btn"
              onClick={() => handleAddYearRow(true)}
              title="Add an extra / optional document with custom remarks"
            >
              <BookmarkPlus size={13} />
              <span>+ Extra Doc</span>
            </button>
          </div>
        </div>

        {filteredYearDocs.length === 0 ? (
          <div className="ydocs-empty-box">
            {showYearGrouping
              ? `No year-wise or extra documents added${selectedYearFilter !== 'ALL' ? ` for FY ${selectedYearFilter}` : ''}. Click + Add Year Doc or + Extra Doc to attach files with Start & Validation/Expiry dates.`
              : 'No driver licence or extra documents added yet. Click + Add Driver Doc or + Extra Doc to upload files with Start & Expiry dates.'}
          </div>
        ) : (
          <div className="ydocs-rows-list">
            <div className={`ydocs-col-head ${showYearGrouping ? '' : 'no-year'}`}>
              {showYearGrouping && <span>Year</span>}
              <span>Document Type</span>
              <span>Upload File (PDF / Img)</span>
              <span>Starts From</span>
              <span>Valid Until / Expiry</span>
              <span />
            </div>

            {filteredYearDocs.map((doc) => {
              const queuedFile = pendingFiles?.[doc.doc_id];
              const hasFile = Boolean(doc.file_url || queuedFile);
              const isUploading = uploadingDocId === doc.doc_id;
              const expiryBadge = !doc.is_lifetime ? getDocExpiryStatus(doc.expiry_date) : { label: '', tone: '' };
              const isExtra = Boolean(doc.is_extra || doc.doc_scope === 'EXTRA');

              return (
                <div key={doc.doc_id} className={`ydocs-row-wrap ${isExtra ? 'is-extra' : ''}`}>
                  <div className={`ydocs-row-card ${showYearGrouping ? '' : 'no-year'}`}>
                    {/* 1. Year (Vehicle Year-Wise Mode Only) */}
                    {showYearGrouping && (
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
                        <option value="All Years">All Years</option>
                      </SelectWithOther>
                    )}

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

                    {/* 4. Start / Issue Date */}
                    <input
                      type="date"
                      className="ydocs-input font-mono"
                      value={formatDocDateInput(doc.issue_date)}
                      onChange={(e) => handleFieldChange(doc.doc_id, 'issue_date', e.target.value)}
                      title="Starts From / Issue Date"
                    />

                    {/* 5. Validation / Expiry Date (or Lifetime Start-Only Mode) */}
                    <div className="ydocs-expiry-cell">
                      {doc.is_lifetime ? (
                        <span className="ydocs-lifetime-badge" style={{ padding: '6px 8px', textAlign: 'center' }}>
                          Start Date Only (No Expiry)
                        </span>
                      ) : (
                        <>
                          <input
                            type="date"
                            className="ydocs-input font-mono"
                            value={formatDocDateInput(doc.expiry_date)}
                            onChange={(e) => handleFieldChange(doc.doc_id, 'expiry_date', e.target.value)}
                            title="Valid Until / Expiry Date"
                          />
                          {expiryBadge.label && (
                            <span className={`ydocs-expiry-pill tone-${expiryBadge.tone}`}>{expiryBadge.label}</span>
                          )}
                        </>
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

                  {/* Row footer: Extra badge, Start-Only toggle, & Remarks */}
                  <div className="ydocs-row-meta">
                    {isExtra && <span className="ydocs-extra-badge">Extra Doc</span>}
                    <label className="ydocs-lifetime-toggle">
                      <input
                        type="checkbox"
                        checked={Boolean(doc.is_lifetime)}
                        onChange={(e) => handleFieldChange(doc.doc_id, 'is_lifetime', e.target.checked)}
                      />
                      <span>Start Date Only (Lifetime / No Expiry)</span>
                    </label>
                    <input
                      type="text"
                      className="ydocs-input"
                      style={{ flex: 1, minWidth: '160px', height: '26px', fontSize: '0.7rem' }}
                      placeholder={isExtra ? 'Extra document remark / purpose...' : 'Remarks / policy no / note...'}
                      value={doc.remarks || ''}
                      onChange={(e) => handleFieldChange(doc.doc_id, 'remarks', e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default YearWiseDocumentsPanel;
