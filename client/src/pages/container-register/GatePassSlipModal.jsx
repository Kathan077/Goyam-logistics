import React, { useRef } from 'react';
import {
  X,
  Printer,
  Download,
  Building2,
  Truck,
  User,
  Boxes,
  Calendar,
  Clock,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

export const GatePassSlipModal = ({ isOpen, container, onClose }) => {
  const printRef = useRef(null);

  if (!isOpen || !container) return null;

  const handlePrint = () => {
    window.print();
  };

  const inDate = container.effective_date
    ? new Date(container.effective_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : 'Recent';

  const todayStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const nowTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });

  const size =
    container.lr?.truck_size ||
    container.lr?.container_lines?.[0]?.container_size ||
    '20 ft';
  const type =
    container.lr?.container_lines?.[0]?.container_type || 'Dry Cargo';

  return (
    <div className="cr-modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="cr-modal-box cr-gate-slip-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '780px', width: '95%' }}
      >
        {/* Modal Top Nav Bar (Hidden when printing) */}
        <div className="cr-modal-header no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Printer size={18} color="#059669" />
            <h3 className="cr-modal-title">Yard Gate Pass &amp; EIR Slip</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="cr-btn-refresh"
              onClick={handlePrint}
              style={{ background: '#059669', color: '#FFF', borderColor: '#059669' }}
            >
              <Printer size={14} />
              <span>Print Slip</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}
            >
              <X size={18} color="#64748B" />
            </button>
          </div>
        </div>

        {/* Printable Slip Paper */}
        <div className="cr-gate-slip-paper" ref={printRef}>
          {/* Slip Header */}
          <div className="slip-header">
            <div className="slip-brand">
              <div className="slip-logo-badge">GL</div>
              <div>
                <h2 className="slip-company-name">GOYAM LOGISTICS PRIVATE LIMITED</h2>
                <p className="slip-company-sub">
                  Container Depot &bull; Multimodal Inland Yard &bull; Fleet Operations
                </p>
              </div>
            </div>
            <div className="slip-meta">
              <div className="slip-doc-badge">EQUIPMENT INTERCHANGE RECEIPT (EIR)</div>
              <div className="slip-doc-no font-mono">
                PASS: GP-{new Date().getFullYear()}-{container.container_no?.slice(-6) || '000000'}
              </div>
              <div className="slip-date font-mono">
                Issued: {todayStr} &bull; {nowTime}
              </div>
            </div>
          </div>

          <div className="slip-divider" />

          {/* Key Identification Box */}
          <div className="slip-highlight-box">
            <div className="slip-hi-item">
              <span className="slip-label">CONTAINER NUMBER</span>
              <span className="slip-val font-mono slip-container-no">
                {container.container_no}
              </span>
            </div>
            <div className="slip-hi-item">
              <span className="slip-label">EQUIPMENT SPECS</span>
              <span className="slip-val">
                {size.toUpperCase()} &bull; {type.toUpperCase()}
              </span>
            </div>
            <div className="slip-hi-item">
              <span className="slip-label">SHIPPING LINE</span>
              <span className="slip-val">
                {container.booking?.shipping_line?.name || 'Line Carrier'}
              </span>
            </div>
            <div className="slip-hi-item">
              <span className="slip-label">MOVEMENT TYPE</span>
              <span className="slip-val" style={{ color: '#059669', fontWeight: 800 }}>
                YARD GATE-OUT / EMPTY RETURN
              </span>
            </div>
          </div>

          {/* 2-Column Details Table */}
          <div className="slip-grid">
            <div className="slip-card">
              <div className="slip-card-title">
                <Truck size={14} />
                <span>FLEET &amp; DRIVER ASSIGNMENT</span>
              </div>
              <table className="slip-detail-table">
                <tbody>
                  <tr>
                    <td>Vehicle Plate:</td>
                    <td className="font-mono">
                      <strong>{container.lr?.vehicle_number || 'IND MH04AB9999'}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Driver Name:</td>
                    <td>{container.lr?.driver_name || 'Rajinder Pal'}</td>
                  </tr>
                  <tr>
                    <td>Driver Mobile:</td>
                    <td className="font-mono">
                      {container.lr?.driver_mobile || '+91 9819001122'}
                    </td>
                  </tr>
                  <tr>
                    <td>Transporter:</td>
                    <td>{container.lr?.transporter_name || 'Goyam Dedicated Fleet'}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="slip-card">
              <div className="slip-card-title">
                <Boxes size={14} />
                <span>TRIP &amp; COMMERCIAL DATA</span>
              </div>
              <table className="slip-detail-table">
                <tbody>
                  <tr>
                    <td>Booking:</td>
                    <td className="font-mono">
                      <strong>{container.booking_no}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Lorry Receipt (LR):</td>
                    <td className="font-mono">
                      <strong>{container.lr_no}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Consignor/Client:</td>
                    <td>
                      {container.booking?.customer?.name ||
                        container.booking?.consignor ||
                        'Jindal Steel and Power Limited'}
                    </td>
                  </tr>
                  <tr>
                    <td>Yard In-Date:</td>
                    <td className="font-mono">
                      {inDate} ({container.days_elapsed || 0} days stored)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Physical Inspection Checklist */}
          <div className="slip-inspection">
            <div className="slip-inspect-title">EQUIPMENT PHYSICAL INSPECTION CHECKLIST (YARD SURVEY)</div>
            <div className="slip-checks-row">
              <div className="slip-check-box">[ ✔ ] Exterior Panels Sound</div>
              <div className="slip-check-box">[ ✔ ] Floor Board Dry &amp; Intact</div>
              <div className="slip-check-box">[ ✔ ] Door Gaskets &amp; Locks OK</div>
              <div className="slip-check-box">[ ✔ ] Security Seal Intact</div>
            </div>
          </div>

          {/* Signatures */}
          <div className="slip-signatures">
            <div className="slip-sig-block">
              <div className="slip-sig-line" />
              <span>DRIVER / CARRIER SIGNATURE</span>
            </div>
            <div className="slip-sig-block">
              <div className="slip-sig-line" />
              <span>YARD SURVEYOR / SUPERVISOR</span>
            </div>
            <div className="slip-sig-block">
              <div className="slip-seal-stamp">
                <CheckCircle2 size={16} color="#059669" />
                <span>SECURITY OUTWARD OK</span>
              </div>
              <span>SECURITY GATE STAMP</span>
            </div>
          </div>
        </div>

        {/* Modal Footer (Hidden when printing) */}
        <div className="cr-modal-footer no-print">
          <button type="button" className="cr-modal-cancel" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="cr-modal-submit-release"
            onClick={handlePrint}
            style={{ background: '#059669' }}
          >
            <Printer size={14} />
            <span>Print Official EIR Gate Pass</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default GatePassSlipModal;
