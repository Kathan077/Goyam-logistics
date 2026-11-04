import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  Truck,
  Image as ImageIcon,
  Check,
  Send
} from 'lucide-react';
import lrService from '../../services/lr.service';

export const PODUploadModal = ({ isOpen, lr, onClose, onSuccess }) => {
  if (!isOpen || !lr) return null;

  const [file, setFile] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select or drop a POD document file (Image or PDF).');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const formData = new FormData();
      formData.append('pod', file);
      if (remarks.trim()) {
        formData.append('remarks', remarks.trim());
      }

      await lrService.uploadPOD(lr._id, formData);
      onSuccess?.();
      onClose();
    } catch (err) {
      console.error('Error uploading POD:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to upload POD.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lr-modal-overlay" onClick={onClose}>
      <div className="lr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
        <div className="lr-modal-header">
          <div className="header-icon-box emerald">
            <UploadCloud size={20} />
          </div>
          <div>
            <h3 className="lr-modal-title">Upload Proof of Delivery (POD)</h3>
            <p className="lr-modal-sub">
              LR: <strong>#{lr.lr_no}</strong> • Container: <strong>{lr.containers?.[0]?.container_no || 'Assigned'}</strong>
            </p>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="lr-modal-body">
          {error && (
            <div className="lr-error-banner">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Quick trip summary strip */}
          <div className="pod-summary-strip font-mono">
            <div>
              <span className="lbl">Vehicle:</span>
              <strong>{lr.vehicle_number || 'UNASSIGNED'}</strong>
            </div>
            <div>
              <span className="lbl">Driver:</span>
              <strong>{lr.driver_name || 'Driver'}</strong>
            </div>
            <div>
              <span className="lbl">Status:</span>
              <strong style={{ color: '#059669' }}>{lr.status}</strong>
            </div>
          </div>

          {/* Drag & Drop File Upload Box */}
          <div
            className={`file-drop-zone ${dragActive ? 'drag-active' : ''} ${file ? 'has-file' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            {file ? (
              <div className="file-preview-card">
                <CheckCircle2 size={36} color="#16A34A" />
                <div className="file-info-text">
                  <span className="file-name font-bold">{file.name}</span>
                  <span className="file-size font-mono">{(file.size / 1024).toFixed(1)} KB</span>
                </div>
                <span className="change-file-hint">Click or drop to replace</span>
              </div>
            ) : (
              <div className="drop-prompt">
                <UploadCloud size={38} className="upload-icon" />
                <h4>Drop signed consignee POD receipt or photo here</h4>
                <p>Supports PNG, JPG, JPEG or PDF document up to 10MB</p>
                <button type="button" className="btn-browse-file">Browse File</button>
              </div>
            )}
          </div>

          <div className="form-field-group" style={{ marginTop: '16px' }}>
            <label className="field-lbl">Receiving Remarks / Notes (Optional)</label>
            <textarea
              className="lr-textarea"
              rows={2}
              placeholder="e.g., Cargo delivered intact, signed by store supervisor at destination..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <div className="lr-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn-modal-submit btn-submit-emerald" disabled={loading || !file}>
              <Check size={14} />
              <span>{loading ? 'Uploading & Closing Trip...' : 'Upload POD & Close LR'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PODUploadModal;
