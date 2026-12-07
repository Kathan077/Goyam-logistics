import React from 'react';
import { Upload, ExternalLink, Trash2, CheckCircle2, Loader2 } from 'lucide-react';
import { resolveUploadedFileUrl } from '../../utils/customerDocUtils';
import './yearDocs.css';

/**
 * Compact inline file upload / preview chip rendered directly beside input fields
 * (e.g. beside DL No, Aadhaar No, PAN No, Home Address, Bank A/c, Insurance Expiry).
 */
export const InlineDocUploadChip = ({
  uploadLabel = 'Upload PDF/Img',
  docRow = null,
  queuedFile = null,
  uploading = false,
  onSelectFile,
  onRemove,
  accept = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx',
}) => {
  const hasFile = Boolean(docRow?.file_url || queuedFile);

  return (
    <div className={`inline-doc-chip ${hasFile ? 'has-file' : ''}`}>
      <label className="inline-doc-upload-btn" title={hasFile ? 'Replace attached file' : uploadLabel}>
        {uploading ? (
          <Loader2 size={12} className="spin-icon" />
        ) : hasFile ? (
          <CheckCircle2 size={12} color="#16A34A" />
        ) : (
          <Upload size={12} />
        )}
        <span>{uploading ? 'Uploading...' : hasFile ? 'Replace' : uploadLabel}</span>
        <input
          type="file"
          accept={accept}
          style={{ display: 'none' }}
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file && onSelectFile) {
              onSelectFile(file);
            }
          }}
        />
      </label>

      {queuedFile ? (
        <span className="inline-doc-filename" title={queuedFile.name}>
          {queuedFile.name} (Queued)
        </span>
      ) : docRow?.file_url ? (
        <a
          href={resolveUploadedFileUrl(docRow.file_url)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-doc-link"
          title={docRow.file_name || 'Open uploaded document'}
        >
          <span className="inline-doc-filename">{docRow.file_name || 'View File'}</span>
          <ExternalLink size={10} style={{ flexShrink: 0 }} />
        </a>
      ) : (
        <span className="inline-doc-empty">PDF / Img</span>
      )}

      {hasFile && onRemove && (
        <button
          type="button"
          className="inline-doc-remove"
          onClick={onRemove}
          title="Remove attached document"
        >
          <Trash2 size={11} />
        </button>
      )}
    </div>
  );
};

export default InlineDocUploadChip;

