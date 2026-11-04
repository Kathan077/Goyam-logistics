import React, { useState } from 'react';
import {
  X,
  Clock,
  Truck,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  Calendar,
  Send
} from 'lucide-react';
import lrService from '../../services/lr.service';

const STATUS_TRANSITIONS = {
  Created: [
    { value: 'Loaded', label: 'Loaded', desc: 'Container(s) secured on truck chassis' },
    { value: 'In Transit', label: 'In Transit (Dispatched)', desc: 'Truck has departed the yard/dock' },
    { value: 'Cancelled', label: 'Cancel Trip', desc: 'Cancel this lorry receipt with reason' }
  ],
  Loaded: [
    { value: 'In Transit', label: 'In Transit (Dispatched)', desc: 'Truck has departed the yard/dock' },
    { value: 'Cancelled', label: 'Cancel Trip', desc: 'Cancel this lorry receipt with reason' }
  ],
  'In Transit': [
    { value: 'Delivered', label: 'Delivered at Destination', desc: 'Truck arrived and cargo handed over' },
    { value: 'Cancelled', label: 'Cancel Trip', desc: 'Emergency cancellation with reason' }
  ],
  Delivered: [
    { value: 'Closed', label: 'Close LR (POD Uploaded)', desc: 'Finalize trip settlement and close document' }
  ],
  Closed: [],
  Cancelled: []
};

export const LRStatusModal = ({ isOpen, lr, onClose, onSuccess, onOpenPOD }) => {
  if (!isOpen || !lr) return null;

  const currentStatus = lr.status || 'Created';
  const allowedNext = STATUS_TRANSITIONS[currentStatus] || [];

  const [selectedStatus, setSelectedStatus] = useState(allowedNext[0]?.value || '');
  const [departureDate, setDepartureDate] = useState(
    lr.departure_date ? new Date(lr.departure_date).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16)
  );
  const [deliveryDate, setDeliveryDate] = useState(
    lr.delivery_date ? new Date(lr.delivery_date).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16)
  );
  const [cancellationReason, setCancellationReason] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStatus) return;

    if (selectedStatus === 'Closed' && !lr.pod_url && !lr.pod_document_url) {
      // Prompt to upload POD first per SRS Section 1.4 & 4.6
      if (onOpenPOD) {
        onClose();
        onOpenPOD(lr);
        return;
      }
    }

    try {
      setLoading(true);
      setError(null);

      const payload = {
        status: selectedStatus,
        notes: notes.trim() || undefined,
        remarks: notes.trim() || undefined,
      };

      if (selectedStatus === 'In Transit') {
        if (!departureDate) {
          throw new Error('Departure date and time is required before setting status to In Transit.');
        }
        const depTime = new Date(departureDate);
        const lrTime = new Date(lr.lr_date || lr.createdAt);
        if (depTime < lrTime) {
          throw new Error('Departure date cannot be earlier than the LR creation date.');
        }
        payload.departure_date = depTime.toISOString();
      }

      if (selectedStatus === 'Delivered') {
        payload.delivery_date = new Date(deliveryDate).toISOString();
      }

      if (selectedStatus === 'Cancelled') {
        if (!cancellationReason.trim() || cancellationReason.trim().length < 5) {
          throw new Error('Cancellation reason must be at least 5 characters long.');
        }
        payload.cancellation_reason = cancellationReason.trim();
      }

      await lrService.updateStatus(lr._id, payload);
      onSuccess?.();
      onClose();
    } catch (err) {
      console.error('Error updating LR status:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to update trip status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lr-modal-overlay" onClick={onClose}>
      <div className="lr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
        <div className="lr-modal-header">
          <div className="header-icon-box orange">
            <Clock size={20} />
          </div>
          <div>
            <h3 className="lr-modal-title">Update LR Trip Lifecycle Status</h3>
            <p className="lr-modal-sub">
              LR: <strong>#{lr.lr_no}</strong> • Truck: <strong>{lr.vehicle_number || 'UNASSIGNED'}</strong>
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

          <div className="current-status-strip">
            <span className="lbl">Current Trip Status:</span>
            <span className={`status-pill status-${currentStatus.toLowerCase().replace(/\s+/g, '-')}`}>
              {currentStatus}
            </span>
          </div>

          {allowedNext.length === 0 ? (
            <div className="status-no-transitions">
              <CheckCircle2 size={32} color="#16A34A" />
              <h4>Trip Lifecycle Completed</h4>
              <p>This Lorry Receipt is in terminal <strong>{currentStatus}</strong> status and cannot be transitioned further.</p>
            </div>
          ) : (
            <>
              <div className="form-field-group">
                <label className="field-lbl">Select Next Status *</label>
                <div className="status-options-grid">
                  {allowedNext.map((opt) => (
                    <label
                      key={opt.value}
                      className={`status-option-card ${selectedStatus === opt.value ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="nextStatus"
                        value={opt.value}
                        checked={selectedStatus === opt.value}
                        onChange={() => setSelectedStatus(opt.value)}
                      />
                      <div className="opt-meta">
                        <span className="opt-title font-bold">{opt.label}</span>
                        <span className="opt-desc">{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {selectedStatus === 'In Transit' && (
                <div className="form-field-group highlight-box">
                  <label className="field-lbl">
                    <Calendar size={13} />
                    <span>Actual Departure Date & Time *</span>
                  </label>
                  <input
                    type="datetime-local"
                    className="lr-input font-mono"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    required
                  />
                  <span className="field-hint">
                    Trip departure triggers the 30-day container retention countdown.
                  </span>
                </div>
              )}

              {selectedStatus === 'Delivered' && (
                <div className="form-field-group highlight-box">
                  <label className="field-lbl">
                    <CheckCircle2 size={13} />
                    <span>Delivery Date & Time *</span>
                  </label>
                  <input
                    type="datetime-local"
                    className="lr-input font-mono"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    required
                  />
                </div>
              )}

              {selectedStatus === 'Cancelled' && (
                <div className="form-field-group highlight-box error-border">
                  <label className="field-lbl text-red">Reason for Trip Cancellation *</label>
                  <textarea
                    className="lr-textarea"
                    rows={2}
                    placeholder="Provide detailed explanation for cancellation..."
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                    required
                  />
                  <span className="field-hint text-red">
                    Containers assigned to this LR will be automatically returned to pending booking balance.
                  </span>
                </div>
              )}

              {selectedStatus === 'Closed' && !lr.pod_document_url && (
                <div className="pod-alert-notice">
                  <FileCheck size={16} />
                  <span>Closing this LR requires Proof of Delivery (POD). Clicking submit will open the POD upload dialog.</span>
                </div>
              )}

              <div className="form-field-group">
                <label className="field-lbl">Operational Notes / Remarks (Optional)</label>
                <input
                  type="text"
                  className="lr-input"
                  placeholder="e.g., Driver dispatched with fuel slip"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="lr-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            {allowedNext.length > 0 && (
              <button type="submit" className="btn-modal-submit" disabled={loading}>
                <Send size={14} />
                <span>{loading ? 'Updating...' : selectedStatus === 'Closed' && !lr.pod_document_url ? 'Proceed to Upload POD' : 'Update Status'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default LRStatusModal;
