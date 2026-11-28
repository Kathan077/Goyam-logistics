import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Boxes,
  Truck,
  Ship,
  FileText,
  User,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Phone,
  MessageSquare,
  Copy,
  Check,
  Printer,
  PackageCheck,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  ShieldCheck,
  Scale
} from 'lucide-react';

export const ContainerDetailModal = ({
  isOpen,
  container,
  onClose,
  onGateOut,
  onPrintPass
}) => {
  const navigate = useNavigate();
  const [copiedText, setCopiedText] = useState('');
  const [alertTarget, setAlertTarget] = useState('Customer');

  if (!isOpen || !container) return null;

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedText(label);
    setTimeout(() => setCopiedText(''), 2000);
  };

  const daysElapsed = container.days_elapsed || 0;
  const retentionDays = container.retention_days || 30;
  const daysRemaining = container.days_remaining !== undefined ? container.days_remaining : Math.max(0, retentionDays - daysElapsed);
  const percentUsed = container.percent_used || Math.min(100, Math.round((daysElapsed / retentionDays) * 100));
  const riskStatus = container.risk_status || (daysElapsed >= 25 ? 'critical' : daysElapsed >= 16 ? 'warning' : 'safe');

  const size =
    container.lr?.containers?.[0]?.container_size ||
    container.lr?.truck_size ||
    container.lr?.container_lines?.[0]?.container_size ||
    '20 ft';
  const type =
    container.lr?.containers?.[0]?.container_type ||
    container.lr?.container_lines?.[0]?.container_type ||
    'Dry Cargo';
  const contCategory =
    container.lr?.containers?.[0]?.container_category ||
    container.lr?.container_category ||
    container.booking?.container_category ||
    'IMP';
  const payloadCap =
    container.lr?.containers?.[0]?.payload_capacity ||
    container.lr?.payload_capacity ||
    container.booking?.payload_capacity ||
    0;
  const tareWt =
    container.lr?.containers?.[0]?.tare_weight ||
    container.lr?.tare_weight ||
    container.booking?.tare_weight ||
    0;

  const inDateStr = container.effective_date
    ? new Date(container.effective_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : 'Recent';

  // Calculate daily demurrage exposure (industry benchmark ~ ₹2,500/day after 30 free days)
  const isDetentionExceeded = daysElapsed > retentionDays;
  const overdueDays = isDetentionExceeded ? daysElapsed - retentionDays : 0;
  const estimatedDemurrage = overdueDays * 2500;

  // WhatsApp Alert Generator
  const clientName = container.booking?.customer?.name || container.booking?.consignor || 'Client';
  const lineName = container.booking?.shipping_line?.name || 'Shipping Line';
  const driverPhone = container.lr?.driver_mobile ? container.lr.driver_mobile.replace(/[^0-9]/g, '') : '';

  const waMessage = `*GOYAM LOGISTICS - CONTAINER RETENTION NOTICE*
---------------------------------------
*Container No:* ${container.container_no} (${size} ${type})
*Shipping Line:* ${lineName}
*LR No:* ${container.lr_no} | *Booking No:* ${container.booking_no}
*Days in Yard/Transit:* ${daysElapsed} of ${retentionDays} Free Days
*Free Days Remaining:* ${daysRemaining} days left
*Status:* ${riskStatus === 'critical' ? '🔴 DETENTION CRITICAL RISK' : riskStatus === 'warning' ? '🟡 APPROACHING DEADLINE' : '🟢 WITHIN FREE WINDOW'}

Kindly prioritize cargo clearance or empty return to avoid line demurrage penalties.
For assistance, contact Goyam Fleet Operations.`;

  const handleSendWhatsApp = () => {
    const encoded = encodeURIComponent(waMessage);
    const targetPhone = alertTarget === 'Driver' && driverPhone ? driverPhone : '';
    const url = targetPhone ? `https://wa.me/${targetPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
  };

  return (
    <div className="cr-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="cr-modal-box cr-detail-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '940px', width: '95%' }}
      >
        {/* Top Gradient Stripe */}
        <div
          className={`cr-detail-top-stripe stripe-${riskStatus}`}
        />

        {/* Modal Header */}
        <div className="cr-detail-header">
          <div className="cr-detail-title-group">
            <div className={`cr-detail-icon-wrap icon-${riskStatus}`}>
              <Boxes size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 className="cr-detail-cont-no font-mono">{container.container_no}</h2>
                <button
                  type="button"
                  className="cr-btn-copy-chip"
                  onClick={() => handleCopy(container.container_no, 'cont_no')}
                  title="Copy Container Number"
                >
                  {copiedText === 'cont_no' ? <Check size={13} color="#059669" /> : <Copy size={13} />}
                  <span>{copiedText === 'cont_no' ? 'Copied' : 'Copy'}</span>
                </button>

                <span className={`cr-status-pill pill-${riskStatus}`}>
                  <span className="cr-pulse-dot" />
                  <span>
                    {riskStatus === 'critical'
                      ? 'Detention Risk (>25d)'
                      : riskStatus === 'warning'
                      ? 'Caution (16-25d)'
                      : 'Safe Zone (<15d)'}
                  </span>
                </span>
              </div>
              <p className="cr-detail-sub font-mono">
                ISO 6346 Standard Equipment &bull; {size.toUpperCase()} {type.toUpperCase()} &bull; In-Date: {inDateStr}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cr-detail-close-btn"
            onClick={onClose}
            title="Close Drawer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="cr-detail-body">
          {/* 4 Mini Stat Badges */}
          <div className="cr-detail-kpi-row">
            <div className="cr-mini-kpi">
              <span className="cr-mini-label">YARD RETENTION</span>
              <span className="cr-mini-val font-mono">
                Day {daysElapsed} <small style={{ fontSize: '0.75rem', color: '#64748B' }}>/ {retentionDays}</small>
              </span>
              <span className="cr-mini-sub">{daysElapsed} days since in-gate</span>
            </div>

            <div className="cr-mini-kpi">
              <span className="cr-mini-label">FREE DAYS LEFT</span>
              <span
                className="cr-mini-val font-mono"
                style={{
                  color:
                    daysRemaining <= 5
                      ? '#DC2626'
                      : daysRemaining <= 14
                      ? '#D97706'
                      : '#059669'
                }}
              >
                {daysRemaining > 0 ? `${daysRemaining} Days` : 'EXPIRED!'}
              </span>
              <span className="cr-mini-sub">Standard 30d free window</span>
            </div>

            <div className="cr-mini-kpi">
              <span className="cr-mini-label">DEMURRAGE EXPOSURE</span>
              <span
                className="cr-mini-val font-mono"
                style={{ color: estimatedDemurrage > 0 ? '#DC2626' : '#059669' }}
              >
                {estimatedDemurrage > 0 ? `₹${estimatedDemurrage.toLocaleString()}` : '₹0.00'}
              </span>
              <span className="cr-mini-sub">
                {estimatedDemurrage > 0 ? `${overdueDays}d overdue (@₹2.5k/d)` : 'Protected in free time'}
              </span>
            </div>

            <div className="cr-mini-kpi">
              <span className="cr-mini-label">EQUIPMENT SPECS</span>
              <span className="cr-mini-val">{size}</span>
              <span className="cr-mini-sub">{type} payload container</span>
            </div>
          </div>

          {/* 30-Day Retention Gauge & Progress Tracker */}
          <div className="cr-gauge-card">
            <div className="cr-gauge-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="#059669" />
                <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0F172A' }}>
                  30-Day Line Retention Countdown Status
                </span>
              </div>
              <span className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                {percentUsed}% Time Consumed
              </span>
            </div>

            <div className="cr-gauge-track">
              <div
                className={`cr-gauge-bar fill-${riskStatus}`}
                style={{ width: `${percentUsed}%` }}
              />
              <div className="cr-gauge-marker marker-safe" title="Safe Limit (15 Days)">
                <span>15d</span>
              </div>
              <div className="cr-gauge-marker marker-warn" title="Caution Cutoff (25 Days)">
                <span>25d</span>
              </div>
              <div className="cr-gauge-marker marker-end" title="Line Demurrage Starts (30 Days)">
                <span>30d</span>
              </div>
            </div>

            <div className="cr-gauge-footer">
              <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                {riskStatus === 'critical'
                  ? '⚠️ Line demurrage charges imminent. Immediate gate out required.'
                  : riskStatus === 'warning'
                  ? '⚡ Approaching standard shipping line free days threshold (Day 16-25).'
                  : '✅ Operating smoothly within standard free storage window.'}
              </span>
              <span className="font-mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155' }}>
                Gate In: {inDateStr}
              </span>
            </div>
          </div>

          {/* Operational Lifecycle Timeline */}
          <div className="cr-timeline-card">
            <h4 className="cr-section-title">
              <Calendar size={14} />
              <span>Container Operational Lifecycle Timeline</span>
            </h4>
            <div className="cr-timeline-grid">
              <div className="cr-time-step step-done">
                <div className="cr-time-dot">1</div>
                <div className="cr-time-info">
                  <div className="cr-time-name">Booking</div>
                  <div className="cr-time-ref font-mono">{container.booking_no}</div>
                  <div className="cr-time-sub">Confirmed with {container.booking?.shipping_line?.name || 'Line'}</div>
                </div>
              </div>

              <div className="cr-time-step step-done">
                <div className="cr-time-dot">2</div>
                <div className="cr-time-info">
                  <div className="cr-time-name">LR Dispatched</div>
                  <div className="cr-time-ref font-mono">{container.lr_no}</div>
                  <div className="cr-time-sub">In-Gated on {inDateStr}</div>
                </div>
              </div>

              <div className={`cr-time-step step-active step-${riskStatus}`}>
                <div className="cr-time-dot">3</div>
                <div className="cr-time-info">
                  <div className="cr-time-name">Yard Retention Active</div>
                  <div className="cr-time-ref font-mono">Day {daysElapsed} of 30</div>
                  <div className="cr-time-sub">{daysRemaining} free days left</div>
                </div>
              </div>

              <div className="cr-time-step step-pending">
                <div className="cr-time-dot">4</div>
                <div className="cr-time-info">
                  <div className="cr-time-name">Gate Out / Return</div>
                  <div className="cr-time-ref">Pending Clearance</div>
                  <div className="cr-time-sub">Empty line yard return</div>
                </div>
              </div>
            </div>
          </div>

          {/* Two-Column Grid: Commercial Details & Fleet Dispatch */}
          <div className="cr-info-split-grid">
            {/* Left: Voyage & Commercial Trip */}
            <div className="cr-info-panel">
              <div className="cr-panel-head">
                <Ship size={15} color="#059669" />
                <span>Voyage &amp; Commercial Details</span>
              </div>
              <div className="cr-panel-rows">
                <div className="cr-panel-row">
                  <span className="cr-p-label">Shipping Line:</span>
                  <span className="cr-p-val">
                    <strong>{container.booking?.shipping_line?.name || 'CMA CGM Logistics'}</strong>
                    {container.booking?.shipping_line?.code && (
                      <span className="font-mono" style={{ color: '#64748B', marginLeft: '4px' }}>
                        ({container.booking.shipping_line.code})
                      </span>
                    )}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Consignor / Client:</span>
                  <span className="cr-p-val">
                    {container.booking?.customer?.name || container.booking?.consignor || 'Jindal Steel & Power Ltd'}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Destination / Port:</span>
                  <span className="cr-p-val">
                    {container.booking?.port || container.booking?.pod || 'Mundra Port / Nhava Sheva'}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Commodity / Cargo:</span>
                  <span className="cr-p-val">
                    {container.booking?.commodity || 'Containerized General Cargo'}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Category &amp; Weights:</span>
                  <span className="cr-p-val font-mono">
                    <span
                      style={{
                        padding: '1px 7px',
                        borderRadius: '5px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: contCategory === 'EX' ? '#F1F5F9' : '#EFF6FF',
                        color: contCategory === 'EX' ? '#334155' : '#1D4ED8',
                        marginRight: '8px'
                      }}
                    >
                      {contCategory === 'EX' ? 'EX (Empty)' : 'IMP (Loaded)'}
                    </span>
                    Payload: {payloadCap} MT &bull; Tare: {tareWt} MT
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Booking:</span>
                  <span className="cr-p-val font-mono">
                    <button
                      type="button"
                      className="cr-link-chip"
                      onClick={() => navigate('/bookings')}
                    >
                      <FileText size={11} />
                      <span>{container.booking_no}</span>
                    </button>
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Linked LR (Bilty):</span>
                  <span className="cr-p-val font-mono">
                    <button
                      type="button"
                      className="cr-link-chip chip-lr"
                      onClick={() => navigate(`/lrs?search=${container.lr_no}`)}
                    >
                      <Truck size={11} />
                      <span>{container.lr_no}</span>
                    </button>
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Fleet & Driver Dispatch Hub */}
            <div className="cr-info-panel">
              <div className="cr-panel-head">
                <Truck size={15} color="#0284C7" />
                <span>Fleet &amp; Driver Dispatch Center</span>
              </div>
              <div className="cr-panel-rows">
                <div className="cr-panel-row">
                  <span className="cr-p-label">Vehicle Plate:</span>
                  <span className="cr-p-val">
                    {container.lr?.vehicle_number ? (
                      <div className="cr-hsrp-plate font-mono" style={{ margin: 0 }}>
                        <span className="cr-hsrp-blue-band">IND</span>
                        <span>{container.lr.vehicle_number}</span>
                      </div>
                    ) : (
                      <span style={{ color: '#94A3B8' }}>Unassigned Vehicle</span>
                    )}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Assigned Driver:</span>
                  <span className="cr-p-val">
                    {container.lr?.driver_name || 'Rajinder Pal'}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Driver Contact:</span>
                  <span className="cr-p-val font-mono">
                    {container.lr?.driver_mobile || '+91 9819001122'}
                  </span>
                </div>

                <div className="cr-panel-row">
                  <span className="cr-p-label">Transporter:</span>
                  <span className="cr-p-val">
                    {container.lr?.transporter_name || 'Goyam Dedicated Fleet Logistics'}
                  </span>
                </div>

                {/* Direct Driver Contact Action Buttons */}
                <div style={{ marginTop: '14px', display: 'flex', gap: '8px' }}>
                  {container.lr?.driver_mobile && (
                    <a
                      href={`tel:${container.lr.driver_mobile}`}
                      className="cr-btn-contact-call"
                      title="Call Driver Directly"
                    >
                      <Phone size={13} />
                      <span>Call Driver</span>
                    </a>
                  )}
                  {driverPhone && (
                    <a
                      href={`https://wa.me/${driverPhone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cr-btn-contact-wa"
                      title="Chat with Driver on WhatsApp"
                    >
                      <MessageSquare size={13} />
                      <span>Driver WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Quick WhatsApp Retention Notice Generator */}
          <div className="cr-wa-alert-box">
            <div className="cr-wa-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={16} color="#16A34A" />
                <span style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F172A' }}>
                  One-Click WhatsApp Retention Alert
                </span>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                {['Customer', 'Driver', 'Transporter'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`cr-alert-target-btn ${alertTarget === t ? 'active' : ''}`}
                    onClick={() => setAlertTarget(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <p style={{ margin: '6px 0 10px', fontSize: '0.78rem', color: '#64748B' }}>
              Broadcast automated retention warning with live countdown to {alertTarget} to prevent demurrage penalties.
            </p>

            <button
              type="button"
              className="cr-btn-send-wa"
              onClick={handleSendWhatsApp}
            >
              <MessageSquare size={15} />
              <span>Send WhatsApp Notice to {alertTarget}</span>
            </button>
          </div>
        </div>

        {/* Modal Bottom Actions Footer */}
        <div className="cr-detail-footer">
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="cr-btn-print-slip"
              onClick={() => {
                onPrintPass(container);
              }}
            >
              <Printer size={14} />
              <span>Print EIR Gate Pass</span>
            </button>
            <button
              type="button"
              className="cr-btn-view-lr"
              onClick={() => navigate(`/lrs?search=${container.lr_no}`)}
            >
              <ExternalLink size={14} />
              <span>Inspect Full LR Trip</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="cr-modal-cancel" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="cr-modal-submit-release"
              onClick={() => {
                onGateOut(container);
              }}
            >
              <PackageCheck size={15} />
              <span>Gate Out &amp; Release</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContainerDetailModal;
