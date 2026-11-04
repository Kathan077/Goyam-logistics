import React, { useEffect } from 'react';
import {
  X,
  AlertTriangle,
  Boxes,
  Truck,
  Plus,
  CheckCircle2,
  Clock,
  ArrowRight
} from 'lucide-react';

export const PendingContainersModal = ({ isOpen, booking, onClose, onDispatchNext }) => {
  useEffect(() => {
    if (!isOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [isOpen]);

  if (!isOpen || !booking) return null;

  const counters = booking.counters || { total: 0, assigned: 0, pending: 0 };
  const totalQty = counters.total || 1;
  const assignedQty = counters.assigned || 0;
  const pendingQty = counters.pending !== undefined ? counters.pending : Math.max(0, totalQty - assignedQty);
  const percentDone = Math.min(100, Math.round((assignedQty / totalQty) * 100));

  const containerLines = Array.isArray(booking.container_lines) && booking.container_lines.length > 0
    ? booking.container_lines
    : [{
        container_size: booking.truck_size || booking.container_size || '20 ft',
        container_type: booking.container_type || 'Dry',
        quantity: totalQty,
        assigned: assignedQty,
        pending: pendingQty
      }];

  return (
    <div className="lr-modal-overlay" onClick={onClose}>
      <div className="lr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
        <div className="lr-modal-header" style={{ background: '#FFFBEB', borderBottomColor: '#FDE68A' }}>
          <div className="header-icon-box" style={{ background: '#FEF3C7', color: '#D97706', border: '1px solid #FCD34D' }}>
            <AlertTriangle size={22} />
          </div>
          <div>
            <h3 className="lr-modal-title" style={{ color: '#92400E' }}>
              Pending Containers Dispatch Notice
            </h3>
            <p className="lr-modal-sub" style={{ color: '#B45309' }}>
              Booking: <strong>#{booking.booking_no}</strong> • Customer: <strong>{booking.customer?.name || booking.consignor || 'Customer'}</strong>
            </p>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="lr-modal-body">
          {/* Executive Summary Card */}
          <div className="pending-alert-banner">
            <div className="pending-badge-cluster">
              <span className="pending-count-num font-mono">{pendingQty}</span>
              <div className="pending-count-meta">
                <span className="pending-title">Containers Awaiting Dispatch</span>
                <span className="pending-desc">
                  {assignedQty} of {totalQty} containers assigned ({percentDone}% fulfilled)
                </span>
              </div>
            </div>

            {/* Visual Progress Track */}
            <div className="pending-progress-track">
              <div
                className="pending-progress-fill"
                style={{ width: `${percentDone}%` }}
              />
            </div>
          </div>

          {/* Per-Size Breakdown per Section 3.6 */}
          <div className="pending-lines-wrap">
            <span className="pending-section-label">Order Manifest Breakdown by Size:</span>
            <div className="pending-lines-grid">
              {containerLines.map((line, idx) => {
                const lineTotal = Number(line.quantity) || 1;
                const lineAssigned = Number(line.assigned_quantity ?? line.assigned) || 0;
                const linePending = Math.max(0, lineTotal - lineAssigned);

                return (
                  <div key={idx} className="pending-line-card">
                    <div className="line-card-header">
                      <span className="line-size-badge font-mono font-bold">
                        {line.container_size || '20 ft'} {line.container_type ? `(${line.container_type})` : ''}
                      </span>
                      <span className={`line-status-tag ${linePending === 0 ? 'is-complete' : 'is-pending'}`}>
                        {linePending === 0 ? 'Fulfilled' : `${linePending} Pending`}
                      </span>
                    </div>

                    <div className="line-metrics-row font-mono">
                      <div>
                        <span className="lbl">Total:</span> <strong>{lineTotal}</strong>
                      </div>
                      <div>
                        <span className="lbl">Assigned:</span> <strong style={{ color: '#0284C7' }}>{lineAssigned}</strong>
                      </div>
                      <div>
                        <span className="lbl">Pending:</span> <strong style={{ color: linePending > 0 ? '#EA580C' : '#16A34A' }}>{linePending}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Notice text per SRS Section 4.4 Rule 3 */}
          <p className="pending-rule-hint">
            <strong>Logistics Dispatch Rule:</strong> You have {pendingQty} containers pending against this booking order. Each 20 ft truck takes 1 container; each 40 ft truck can take up to two 20 ft containers or one 40 ft container.
          </p>

          <div className="lr-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose}>
              Dismiss
            </button>
            <button
              type="button"
              className="btn-modal-submit"
              onClick={() => {
                onClose();
                onDispatchNext?.(booking);
              }}
            >
              <Plus size={15} />
              <span>Dispatch Next Truck (Create LR)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PendingContainersModal;
