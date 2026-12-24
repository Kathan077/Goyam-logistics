import React, { useState } from 'react';
import {
  Package,
  FileText,
  Building2,
  Ship,
  Truck,
  Boxes,
  Receipt,
  Hash,
  Check,
  Copy,
  CheckCircle2,
  Edit3,
  Printer,
  X,
  Clock,
  Phone,
  Fuel,
  Eye,
  MapPin,
  Calendar,
  AlertCircle
} from 'lucide-react';
import './booking.css';

// ── TRANSPORT ERP BOOKING DOSSIER & COMPLETE SLIP MODAL (ALL 55+ FIELDS) ──
export const BookingInspectModal = ({
  isOpen,
  booking,
  onClose,
  activeCompany,
  onEdit,
  onConfirm
}) => {
  if (!isOpen || !booking) return null;

  const [activeTab, setActiveTab] = useState('all');
  const [copiedField, setCopiedField] = useState(null);

  const handleCopyText = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const cutoff = booking.cutoff_datetime
    ? new Date(booking.cutoff_datetime).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      })
    : 'TBD';

  const entryDate = (booking.entry_date || booking.createdAt || booking.booking_date)
    ? new Date(booking.entry_date || booking.createdAt || booking.booking_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '—';

  const bookingDate = booking.booking_date
    ? new Date(booking.booking_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : entryDate;

  const loadingDate = booking.loading_date
    ? new Date(booking.loading_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '—';

  const sailingDate = booking.sailing_date
    ? new Date(booking.sailing_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '—';

  const netBal = Number(
    booking.balance_freight !== undefined && booking.balance_freight !== null && booking.balance_freight !== ''
      ? booking.balance_freight
      : (Number(booking.truck_freight || booking.freight_rate || 0) -
         Number(booking.driver_advance || 0) -
         Number(booking.diesel_amount || 0))
  );

  const totalSurcharges =
    Number(booking.detention_charge || 0) +
    Number(booking.extra_charge || 0) +
    Number(booking.loading_charge || 0) +
    Number(booking.handling_charge || 0) +
    Number(booking.washing_charge || 0) +
    Number(booking.weighment_charge || 0) +
    Number(booking.repair_charge || 0) +
    Number(booking.kb_amount || 0);

  const containerLines = Array.isArray(booking.container_lines) && booking.container_lines.length > 0
    ? booking.container_lines
    : [{
        container_size: booking.truck_size || booking.container_size || '20 ft',
        container_type: booking.container_type || 'Dry',
        quantity: booking.containers_total || 1,
        assigned: booking.container_no ? 1 : 0
      }];

  const hasLrs = Array.isArray(booking.lrs) && booking.lrs.length > 0;
  const tabs = [
    { id: 'all', label: 'All Details', icon: Eye },
    ...(hasLrs ? [{ id: 'lrs', label: `Dispatched LRs (${booking.lrs.length})`, icon: FileText }] : []),
    { id: 'parties', label: 'Parties & Billing', icon: Building2 },
    { id: 'shipping', label: 'Shipping & Customs', icon: Ship },
    { id: 'fleet', label: 'Route & Driver', icon: Truck },
    { id: 'cargo', label: 'Container & Cargo', icon: Boxes },
    { id: 'financials', label: 'Freight & Fuel', icon: Receipt },
    { id: 'slips', label: '10 Slips & Levies', icon: Hash }
  ];

  return (
    <div className="dossier-modal-overlay" onClick={onClose}>
      <div className="dossier-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* ── 1. MODAL HERO HEADER ── */}
        <div className="dossier-modal-header">
          <div className="header-left-cluster">
            <div className="dossier-header-badge-icon">
              <Package size={22} />
            </div>
            <div>
              <div className="dossier-header-title-row">
                <h2 className="dossier-title">
                  Transport Booking Dossier
                </h2>
                <div
                  className="dossier-code-pill font-mono"
                  onClick={() => handleCopyText(booking.booking_no, 'booking_no')}
                  title="Click to copy booking number"
                >
                  <span className="hash-sym">#</span>
                  <span>{booking.booking_no}</span>
                  {copiedField === 'booking_no' ? (
                    <Check size={12} color="#16A34A" />
                  ) : (
                    <Copy size={12} className="copy-icon" />
                  )}
                </div>
                <span className={`dossier-status-pill status-${(booking.status || 'Draft').toLowerCase().replace(/\s+/g, '-')}`}>
                  <span className="dot" />
                  <span>{booking.status || 'Draft'}</span>
                </span>
              </div>
              <p className="dossier-subtitle">
                Operating Carrier: <strong>{activeCompany?.name || 'All Operating Carriers'}</strong>
                {booking.financial_year ? ` • FY ${booking.financial_year}` : ''}
                {booking.entry_no ? ` • Entry: ${booking.entry_no}` : ''}
                {booking.job_no ? ` • Job: ${booking.job_no}` : ''}
                {booking.book_type ? ` • Type: ${booking.book_type}` : ''}
                {booking.operation_type ? ` • ${booking.operation_type} (${booking.operation_type === 'Import' ? 'BE' : 'SB'})` : ''}
                {booking.lr_no ? ` • LR: ${booking.lr_no}` : ''}
              </p>
            </div>
          </div>

          <div className="header-actions-cluster">
            {booking.status === 'Draft' && onConfirm && (
              <button
                type="button"
                className="btn-dossier-confirm"
                onClick={() => {
                  onConfirm(booking._id);
                  onClose();
                }}
                title="Confirm this booking and lock core fields"
              >
                <CheckCircle2 size={14} />
                <span>Confirm Booking</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                className="btn-dossier-edit"
                onClick={() => onEdit(booking)}
                title="Edit this booking"
              >
                <Edit3 size={14} />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              className="btn-dossier-print"
              onClick={() => window.print()}
              title="Print complete booking docket"
            >
              <Printer size={14} />
              <span>Print Slip</span>
            </button>
            <button
              type="button"
              className="btn-dossier-close"
              onClick={onClose}
              title="Close details (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── 2. EXECUTIVE 4-METRIC QUICK GLANCE STRIP ── */}
        <div className="dossier-quick-glance-strip">
          <div className="glance-metric-card glance-freight">
            <div className="metric-top">
              <span className="metric-lbl">Total Freight & Net Bal</span>
              <Receipt size={14} className="metric-icon" />
            </div>
            <div className="metric-val font-mono">
              ₹{Number(booking.truck_freight || booking.freight_rate || 0).toLocaleString('en-IN')}
            </div>
            <div className="metric-sub font-mono">
              Adv: ₹{Number(booking.driver_advance || 0).toLocaleString('en-IN')} • HSD: ₹{Number(booking.diesel_amount || 0).toLocaleString('en-IN')}
            </div>
            <div className={`metric-balance-pill ${netBal < 0 ? 'is-neg' : 'is-pos'}`}>
              Bal: ₹{netBal.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="glance-metric-card glance-route">
            <div className="metric-top">
              <span className="metric-lbl">Route & Final Delivery</span>
              <Truck size={14} className="metric-icon" />
            </div>
            <div className="metric-val truncate-text" title={`${booking.pickup_location || booking.from_location || 'Origin'} → ${booking.destination || booking.to_location || 'Destination'}`}>
              {booking.pickup_location || booking.from_location || 'Origin'} → {booking.destination || booking.to_location || 'Destination'}
            </div>
            <div className="metric-sub truncate-text" title={booking.loading_location ? `Via: ${booking.loading_location}` : 'Direct Route'}>
              {booking.loading_location ? `Via: ${booking.loading_location}` : 'Direct Route'}
            </div>
            <div className="metric-badge-row">
              {booking.vehicle_number && (
                <span className="hsrp-plate-mini font-mono">{booking.vehicle_number}</span>
              )}
              <span className="truck-tag">{booking.truck_size || '20 ft'}</span>
            </div>
          </div>

          <div className="glance-metric-card glance-container">
            <div className="metric-top">
              <span className="metric-lbl">Container & Commodity</span>
              <Boxes size={14} className="metric-icon" />
            </div>
            <div className="metric-val font-mono" title={booking.container_no || 'Pending Assignment'}>
              {booking.container_no ? `Cont: ${booking.container_no}` : 'Container Pending'}
            </div>
            <div className="metric-sub truncate-text" title={booking.commodity || booking.particulars || 'General Cargo'}>
              {booking.commodity || booking.particulars || 'General Cargo'}
            </div>
            <div className="metric-sub font-mono">
              {booking.actual_weight ? `${booking.actual_weight}T Gross` : ''}
              {booking.chargeable_weight ? ` • ${booking.chargeable_weight}T Chg` : ''}
              {booking.seal_no ? ` • Seal: ${booking.seal_no}` : ''}
            </div>
          </div>

          <div className="glance-metric-card glance-shipping">
            <div className="metric-top">
              <span className="metric-lbl">Shipping Carrier & Cutoff</span>
              <Ship size={14} className="metric-icon" />
            </div>
            <div className="metric-val truncate-text" title={booking.shipping_line?.name || booking.shipping_line_name || 'Line Carrier'}>
              {booking.shipping_line?.name || booking.shipping_line_name || 'Line Carrier'}
            </div>
            <div className="metric-sub font-mono">
              REF: {booking.shipping_line_booking_ref_no || '—'} {booking.be_invoice_no ? `• BE: ${booking.be_invoice_no}` : ''}
            </div>
            <div className="metric-cutoff-pill font-mono">
              <Clock size={11} />
              <span>Cutoff: {cutoff}</span>
            </div>
          </div>
        </div>

        {/* ── 3. INTERACTIVE SEGMENTED TAB SELECTOR ── */}
        <div className="dossier-tabs-nav">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`dossier-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveTab(t.id)}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── 4. DOSSIER CONTENT BODY ── */}
        <div className="dossier-modal-body">
          {/* SECTION 0: DISPATCHED LORRY RECEIPTS (MULTI-LR TRIPS) */}
          {hasLrs && (activeTab === 'all' || activeTab === 'lrs') && (
            <div className="dossier-card">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <FileText size={16} className="section-icon icon-orange" />
                  <span className="section-title">
                    Dispatched Lorry Receipts ({booking.lrs.length} {booking.lrs.length === 1 ? 'LR' : 'LRs'} Linked)
                  </span>
                </div>
                <span className="section-badge badge-orange font-mono">
                  {booking.lrs.length} Trips Dispatched
                </span>
              </div>
              <div className="accordion-lrs-table-wrap">
                <table className="accordion-lrs-table">
                  <thead>
                    <tr>
                      <th>LR No</th>
                      <th>Loading Date</th>
                      <th>Truck No</th>
                      <th>Driver</th>
                      <th>Container No</th>
                      <th>Size / Type</th>
                      <th>Freight</th>
                      <th>Adv / Fuel</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {booking.lrs.map((lr, idx) => (
                      <tr key={lr._id || idx}>
                        <td className="font-mono font-bold text-orange">#{lr.lr_no}</td>
                        <td>{lr.lr_date ? new Date(lr.lr_date).toLocaleDateString('en-GB') : '—'}</td>
                        <td className="font-mono font-bold">{lr.vehicle_number || '—'}</td>
                        <td>{lr.driver_name || '—'} {lr.driver_mobile ? `(${lr.driver_mobile})` : ''}</td>
                        <td className="font-mono">{lr.containers?.[0]?.container_no || '—'}</td>
                        <td>{lr.containers?.[0]?.container_size || '20 ft'} {lr.containers?.[0]?.container_type || 'Dry'}</td>
                        <td className="font-mono font-bold">₹{(lr.truck_freight || lr.freight_amount || 0).toLocaleString('en-IN')}</td>
                        <td className="font-mono">Adv: ₹{(lr.driver_advance || 0).toLocaleString('en-IN')} • HSD: ₹{(lr.diesel_amount || 0).toLocaleString('en-IN')}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span className={`lr-status-pill status-${(lr.status || 'Created').toLowerCase()}`}>
                              {lr.status || 'Created'}
                            </span>
                            {lr.kyc_incomplete && (
                              <span
                                style={{
                                  background: '#FEE2E2',
                                  border: '1px solid #FCA5A5',
                                  color: '#B91C1C',
                                  fontSize: '0.64rem',
                                  fontWeight: 850,
                                  padding: '1px 6px',
                                  borderRadius: '6px',
                                }}
                                title={(lr.kyc_missing_items || []).join(', ')}
                              >
                                ⚠ KYC Pending
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 1: PARTIES & BILLING */}
          {(activeTab === 'all' || activeTab === 'parties') && (
            <div className="dossier-card">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Building2 size={16} className="section-icon icon-blue" />
                  <span className="section-title">Parties, Accounts & Document Particulars</span>
                </div>
                <span className="section-badge">Client & Financials</span>
              </div>
              <div className="dossier-grid-4">
                <div className="dossier-field">
                  <span className="field-lbl">Customer Account</span>
                  <span className="field-val font-bold">{booking.customer?.name || booking.customer_name || booking.consignor || '—'}</span>
                  {booking.customer?.code && <span className="field-sub font-mono">Code: {booking.customer.code}</span>}
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Consignor (Dispatch)</span>
                  <span className="field-val">{booking.consignor || '—'}</span>
                  {(booking.consignor_address || booking.consignor_gstin) && (
                    <span className="field-sub">
                      {[booking.consignor_address, booking.consignor_gstin ? `GST: ${booking.consignor_gstin}` : ''].filter(Boolean).join(' • ')}
                    </span>
                  )}
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Consignee (Delivery)</span>
                  <span className="field-val">{booking.consignee || '—'}</span>
                  {(booking.consignee_address || booking.consignee_gstin) && (
                    <span className="field-sub">
                      {[booking.consignee_address, booking.consignee_gstin ? `GST: ${booking.consignee_gstin}` : ''].filter(Boolean).join(' • ')}
                    </span>
                  )}
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Billing Party</span>
                  <span className="field-val font-bold" style={{ color: '#2563EB' }}>
                    {booking.billing_party_name || booking.customer?.name || booking.customer_name || 'Direct Billing'}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Company Account</span>
                  <span className="field-val font-mono">{booking.company_account || 'Main Operating A/c'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Entry Date</span>
                  <span className="field-val font-mono">{entryDate}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Liner Booking Date</span>
                  <span className="field-val font-mono">{bookingDate}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Loading Date</span>
                  <span className="field-val font-mono">{loadingDate}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Sailing Date</span>
                  <span className="field-val font-mono">{sailingDate}</span>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: SHIPPING LINE, CUSTOMS & PORTS */}
          {(activeTab === 'all' || activeTab === 'shipping') && (
            <div className="dossier-card">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Ship size={16} className="section-icon icon-cyan" />
                  <span className="section-title">Shipping Line, Customs & Port Schedule</span>
                </div>
                <span className="section-badge">Marine Logistics</span>
              </div>
              <div className="dossier-grid-4">
                <div className="dossier-field">
                  <span className="field-lbl">Shipping Line Carrier</span>
                  <span className="field-val font-bold" style={{ color: '#0284C7' }}>
                    {booking.shipping_line?.name || booking.shipping_line_name || 'Line Carrier'}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Shipping Line Booking Ref</span>
                  <div className="field-val-row font-mono">
                    <span className="field-val font-bold">{booking.shipping_line_booking_ref_no || '—'}</span>
                    {booking.shipping_line_booking_ref_no && (
                      <button
                        type="button"
                        className="btn-copy-chip"
                        onClick={() => handleCopyText(booking.shipping_line_booking_ref_no, 'shipping_ref')}
                      >
                        {copiedField === 'shipping_ref' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                      </button>
                    )}
                  </div>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Loading Port (POL)</span>
                  <span className="field-val">{booking.port || '—'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Port of Discharge (POD)</span>
                  <span className="field-val">{booking.pod || '—'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">
                    {booking.operation_type === 'Import' ? 'BE (Bill of Entry) Number' : 'SB (Shipping Bill) Number'}
                  </span>
                  <span className="field-val font-mono font-bold" style={{ color: '#475569' }}>
                    {booking.commercial_doc_no || booking.be_invoice_no || '—'}
                    {booking.commercial_doc_date ? ` (${new Date(booking.commercial_doc_date).toLocaleDateString('en-IN')})` : ''}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Booking Validation Date</span>
                  {booking.booking_validation_date ? (() => {
                    const vd = new Date(booking.booking_validation_date);
                    const eod = new Date(vd);
                    eod.setHours(23, 59, 59, 999);
                    const isExpired = eod.getTime() < Date.now();
                    return (
                      <span
                        className="field-val font-mono font-bold"
                        style={{ color: isExpired ? '#DC2626' : '#059669' }}
                      >
                        {vd.toLocaleDateString('en-IN')} ({isExpired ? 'EXPIRED' : 'VALID'})
                      </span>
                    );
                  })() : (
                    <span className="field-val">—</span>
                  )}
                </div>
                <div className="dossier-field span-2">
                  <span className="field-lbl">Cutoff Datetime</span>
                  <div className="cutoff-highlight-tag font-mono">
                    <Clock size={13} />
                    <span>{cutoff}</span>
                  </div>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Container Cargo Status</span>
                  <span className="cont-status-badge">
                    {booking.container_status || 'Loaded'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: ROUTE, FLEET & DRIVER */}
          {(activeTab === 'all' || activeTab === 'fleet') && (
            <div className="dossier-card">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Truck size={16} className="section-icon icon-orange" />
                  <span className="section-title">Route Logistics, Fleet & Driver Dispatch</span>
                </div>
                <span className="section-badge">Road Transport</span>
              </div>
              <div className="dossier-grid-4">
                {booking.operation_type === 'Import' ? (
                  <>
                    <div className="dossier-field">
                      <span className="field-lbl">1. Loaded Pickup (Port/ICD)</span>
                      <span className="field-val font-bold">
                        {booking.loaded_pickup_location || booking.drop_locations?.[0]?.location || booking.pickup_location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">2. Loaded Drop (Factory)</span>
                      <span className="field-val font-bold">
                        {booking.loaded_container_drop_location || booking.drop_locations?.[booking.drop_locations?.length - 1]?.location || booking.loading_location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">3. Unload Location</span>
                      <span className="field-val font-bold">
                        {booking.empty_start_location || booking.pickup_locations?.[0]?.location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">4. Empty Return / Yard Drop</span>
                      <span className="field-val font-bold">
                        {booking.empty_container_pickup_location || booking.pickup_locations?.[1]?.location || booking.destination || '—'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="dossier-field">
                      <span className="field-lbl">1. Empty Start Location</span>
                      <span className="field-val font-bold">
                        {booking.empty_start_location || booking.pickup_locations?.[0]?.location || booking.from_location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">2. Empty Container Pickup</span>
                      <span className="field-val font-bold">
                        {booking.empty_container_pickup_location || booking.pickup_locations?.[1]?.location || booking.pickup_location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">3. Loaded Pickup (Factory)</span>
                      <span className="field-val font-bold">
                        {booking.loaded_pickup_location || booking.drop_locations?.[0]?.location || booking.loading_location || '—'}
                      </span>
                    </div>
                    <div className="dossier-field">
                      <span className="field-lbl">4. Loaded Container Drop</span>
                      <span className="field-val font-bold">
                        {booking.loaded_container_drop_location || booking.drop_locations?.[booking.drop_locations?.length - 1]?.location || booking.destination || '—'}
                      </span>
                    </div>
                  </>
                )}
                <div className="dossier-field">
                  <span className="field-lbl">Transporter Carrier</span>
                  <span className="field-val">{booking.transporter_name || 'In-House Fleet'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Vehicle Number (HSRP)</span>
                  <div className="hsrp-plate-large font-mono font-bold">
                    <span className="ind-strip">IND</span>
                    <span className="reg-text">{booking.vehicle_number || '—'}</span>
                  </div>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Truck Size & Config</span>
                  <span className="field-val">{booking.truck_size || '20 ft'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Driver Name</span>
                  <span className="field-val font-bold">{booking.driver_name || '—'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Driver Mobile & DL</span>
                  <div className="driver-contact-box font-mono">
                    {booking.driver_mobile ? (
                      <a href={`tel:${booking.driver_mobile}`} className="driver-phone-link">
                        <Phone size={12} />
                        <span>{booking.driver_mobile}</span>
                      </a>
                    ) : (
                      <span>No phone recorded</span>
                    )}
                    {booking.driver_license && (
                      <span className="dl-sub font-mono">DL: {booking.driver_license}</span>
                    )}
                  </div>
                </div>
              </div>
              {(booking.route_plan?.total_distance_km > 0 || booking.total_distance_km > 0 || booking.toll_expense > 0) && (
                <div style={{ marginTop: '12px', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 14px', fontSize: '0.76rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <strong style={{ color: '#1E40AF', textTransform: 'uppercase', fontSize: '0.69rem' }}>
                      Route Planner Summary ({booking.route_plan?.provider === 'GOOGLE_MAPS' ? 'Google Maps Live' : 'Route & Toll Estimate'})
                    </strong>
                    <span className="font-mono" style={{ fontWeight: 800, color: '#0F172A' }}>
                      {booking.route_plan?.total_distance_km || booking.total_distance_km || 0} KM
                      {booking.route_plan?.total_duration_text ? ` • ${booking.route_plan.total_duration_text}` : ''}
                      {' • '}
                      Est. Toll: ₹{(booking.route_plan?.estimated_toll_inr || booking.toll_expense || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {Array.isArray(booking.route_plan?.segments) && booking.route_plan.segments.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {booking.route_plan.segments.map((seg, i) => (
                        <span
                          key={i}
                          style={{
                            background: '#FFFFFF',
                            border: '1px solid #DBEAFE',
                            borderRadius: '6px',
                            padding: '3px 8px',
                            fontSize: '0.72rem',
                            color: '#1E293B',
                          }}
                        >
                          {seg.from} &rarr; {seg.to}: <strong className="font-mono">{seg.distance_km} km</strong>
                          {seg.estimated_toll_inr > 0 ? ` (Toll ₹${seg.estimated_toll_inr})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: CONTAINERS & CARGO MANIFEST */}
          {(activeTab === 'all' || activeTab === 'cargo') && (
            <div className="dossier-card">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Boxes size={16} className="section-icon icon-emerald" />
                  <span className="section-title">Containers, Equipment & Cargo Manifest</span>
                </div>
                <span className="section-badge">Cargo Details</span>
              </div>
              <div className="dossier-grid-4" style={{ marginBottom: '12px' }}>
                <div className="dossier-field">
                  <span className="field-lbl">Container Number &amp; Allocation</span>
                  <div className="field-val-row font-mono">
                    <span
                      className="field-val font-bold"
                      style={{ color: booking.container_no ? '#0284C7' : '#D97706', fontSize: '0.92rem' }}
                    >
                      {booking.container_no || '⏳ Pending Allocation'}
                    </span>
                    {booking.container_no && (
                      <button
                        type="button"
                        className="btn-copy-chip"
                        onClick={() => handleCopyText(booking.container_no, 'cont_no')}
                      >
                        {copiedField === 'cont_no' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                      </button>
                    )}
                  </div>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Shipping Line Seal Number</span>
                  <span className="field-val font-mono font-bold">{booking.shipping_line_seal_no || booking.seal_no || '—'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">E-Seal / Customs Seal Number</span>
                  <span className="field-val font-mono font-bold" style={{ color: booking.e_seal_no ? '#15803D' : undefined }}>
                    {booking.e_seal_no || '—'}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Container Size & Type</span>
                  <span className="field-val">
                    {booking.container_size || booking.truck_size || '20 ft'} ({booking.container_type || 'Dry'})
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Declared Cargo Value</span>
                  <span className="field-val font-mono">
                    {booking.declared_value ? `₹${Number(booking.declared_value).toLocaleString('en-IN')}` : '—'}
                  </span>
                </div>
                <div className="dossier-field span-2">
                  <span className="field-lbl">Commodity Description</span>
                  <span className="field-val font-bold">{booking.commodity || booking.particulars || 'General Cargo'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Container Category (EX / IMP)</span>
                  <span className="field-val font-mono font-bold">
                    {(booking.container_category || 'IMP') === 'EX' ? 'EX — Empty Container' : 'IMP — Loaded Container'}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Weights Breakdown (Payload &amp; Tare)</span>
                  <div className="weights-breakdown-box font-mono">
                    <span>Payload Cap: <strong>{booking.payload_capacity || 0} MT</strong></span>
                    <span>Tare Wt: <strong>{booking.tare_weight || 0} MT</strong></span>
                    <span>Gross: <strong>{booking.actual_weight || 0} MT</strong></span>
                  </div>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Pallet Count</span>
                  <span className="field-val font-mono font-bold">
                    {booking.pallets_count ? `${booking.pallets_count} Pallets` : '0 Pallets'}
                  </span>
                </div>
              </div>

              {/* Multi-Container Table (1 Row = 1 Physical Container) */}
              {containerLines.length > 0 && (
                <div className="dossier-container-table-wrap">
                  <div className="sub-table-header">Container &amp; Cargo Breakdown ({containerLines.length} Rows):</div>
                  <table className="dossier-mini-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Container No</th>
                        <th>Vehicle No</th>
                        <th>Size / Type</th>
                        <th>Max Gross</th>
                        <th>Cargo Wt</th>
                        <th>Location</th>
                        <th>Validity Date</th>
                        <th>Status / LR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {containerLines.map((line, idx) => {
                        const isAlloc = line.allocation_status === 'Allocated' || Boolean(line.allocated_lr) || (line.assigned >= (line.quantity || 1));
                        const vDate = line.container_validity_date ? new Date(line.container_validity_date).toLocaleDateString('en-IN') : '—';
                        return (
                          <tr key={line._id || idx}>
                            <td className="font-mono">{idx + 1}</td>
                            <td className="font-mono font-bold">
                              {line.container_size === 'Loose'
                                ? `LOOSE (${line.loose_length || 0}×${line.loose_width || 0}×${line.loose_height || 0} ${line.loose_dim_unit || 'ft'})`
                                : (line.container_no || (containerLines.length === 1 ? booking.container_no : '') || 'Pending')}
                            </td>
                            <td className="font-mono font-bold">{line.vehicle_number || '—'}</td>
                            <td><strong>{line.container_size || '20 ft'}</strong> ({line.container_type || 'Dry'})</td>
                            <td className="font-mono">{line.max_gross_weight ? `${line.max_gross_weight} MT` : '—'}</td>
                            <td className="font-mono font-bold">{line.cargo_weight ? `${line.cargo_weight} ${line.cargo_weight_unit || 'MT'}` : '—'}</td>
                            <td>{line.container_location || (containerLines.length === 1 ? booking.container_location : '') || '—'}</td>
                            <td className="font-mono">{vDate}</td>
                            <td>
                              <span
                                className="badge-assigned-ok"
                                style={{
                                  background: isAlloc ? '#DCFCE7' : '#FEF3C7',
                                  color: isAlloc ? '#15803D' : '#B45309',
                                }}
                              >
                                {isAlloc ? (line.allocated_lr_no ? `✓ LR #${line.allocated_lr_no}` : '✓ Allocated') : '⏳ Pending'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: FREIGHT, ADVANCES & DIESEL SETTLEMENT */}
          {(activeTab === 'all' || activeTab === 'financials') && (
            <div className="dossier-card card-financials-theme">
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Receipt size={16} className="section-icon icon-amber" />
                  <span className="section-title">Freight Accounting, Advances & Diesel Settlement</span>
                </div>
                <span className="section-badge badge-amber">Financial Voucher</span>
              </div>
              <div className="dossier-grid-4">
                <div className="dossier-field financial-highlight-field">
                  <span className="field-lbl">Agreed Truck Freight</span>
                  <span className="field-val font-mono font-bold" style={{ fontSize: '1.05rem', color: '#0F172A' }}>
                    ₹{Number(booking.truck_freight || booking.freight_rate || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="dossier-field financial-highlight-field">
                  <span className="field-lbl">Driver Cash Advance</span>
                  <span className="field-val font-mono font-bold" style={{ fontSize: '1.05rem', color: '#EA580C' }}>
                    - ₹{Number(booking.driver_advance || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="dossier-field financial-highlight-field">
                  <span className="field-lbl">Diesel Fuel Deducted</span>
                  <span className="field-val font-mono font-bold" style={{ fontSize: '1.05rem', color: '#EA580C' }}>
                    - ₹{Number(booking.diesel_amount || 0).toLocaleString('en-IN')}
                  </span>
                  <span className="field-sub font-mono">
                    {booking.diesel_ltr || 0} Ltr @ ₹{booking.diesel_rate || 92}/L
                  </span>
                </div>
                <div className="dossier-field financial-highlight-field net-balance-target">
                  <span className="field-lbl">Net Balance Freight</span>
                  <span
                    className="field-val font-mono font-bold"
                    style={{ fontSize: '1.15rem', color: netBal >= 0 ? '#16A34A' : '#DC2626' }}
                  >
                    ₹{netBal.toLocaleString('en-IN')}
                  </span>
                  <span className="field-sub">
                    {netBal >= 0 ? 'Payable to Fleet' : 'Excess Advance Outstanding'}
                  </span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Fuel Pump Depot</span>
                  <span className="field-val font-bold">{booking.fuel_pump || 'Standard Depot'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Diesel Slip Voucher #</span>
                  <span className="field-val font-mono">{booking.diesel_slip_no || booking.voucher_slips?.diesel_e_no || '—'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Diesel Litres Issued</span>
                  <span className="field-val font-mono">{booking.diesel_ltr ? `${booking.diesel_ltr} Litres` : '0 Litres'}</span>
                </div>
                <div className="dossier-field">
                  <span className="field-lbl">Diesel Rate / Litre</span>
                  <span className="field-val font-mono">₹{booking.diesel_rate || 92}</span>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 6: 10 AUDIT VOUCHER SLIPS & 8 SURCHARGES */}
          {(activeTab === 'all' || activeTab === 'slips') && (
            <div className="dossier-split-cards">
              {/* Card A: 10 Voucher Slips */}
              <div className="dossier-card">
                <div className="dossier-card-header">
                  <div className="card-header-left">
                    <Hash size={16} className="section-icon icon-slate" />
                    <span className="section-title">10 Transport Audit Voucher Slips</span>
                  </div>
                  <span className="section-badge">ERP Slips</span>
                </div>
                <div className="slips-dossier-grid">
                  <div className="slip-dossier-box">
                    <span className="lbl">G Adv Entry</span>
                    <span className="val font-mono">{booking.voucher_slips?.g_adv_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">G Hand Entry</span>
                    <span className="val font-mono">{booking.voucher_slips?.g_hand_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">Weigh Slip</span>
                    <span className="val font-mono">{booking.voucher_slips?.weigh_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">KB Entry</span>
                    <span className="val font-mono">{booking.voucher_slips?.kb_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">R Adv Vch</span>
                    <span className="val font-mono">{booking.voucher_slips?.r_adv_v_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">L/U Entry</span>
                    <span className="val font-mono">{booking.voucher_slips?.lu_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">Washing Slip</span>
                    <span className="val font-mono">{booking.voucher_slips?.washing_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">Repair Slip</span>
                    <span className="val font-mono">{booking.voucher_slips?.rep_e_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">Diesel Slip</span>
                    <span className="val font-mono">{booking.voucher_slips?.diesel_e_no || booking.diesel_slip_no || '—'}</span>
                  </div>
                  <div className="slip-dossier-box">
                    <span className="lbl">Hand Journal</span>
                    <span className="val font-mono">{booking.voucher_slips?.hand_j_no || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Card B: 8 Surcharges & Extra Levies */}
              <div className="dossier-card">
                <div className="dossier-card-header">
                  <div className="card-header-left">
                    <Fuel size={16} className="section-icon icon-orange" />
                    <span className="section-title">8 Operational Surcharges (Total: ₹{totalSurcharges})</span>
                  </div>
                  <span className="section-badge badge-orange">Extra Levies</span>
                </div>
                <div className="surcharges-dossier-grid">
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Detention</span>
                    <span className="val font-mono">₹{booking.detention_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Extra Chg</span>
                    <span className="val font-mono">₹{booking.extra_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Loading Chg</span>
                    <span className="val font-mono">₹{booking.loading_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Handling Chg</span>
                    <span className="val font-mono">₹{booking.handling_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Washing Chg</span>
                    <span className="val font-mono">₹{booking.washing_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Weighment</span>
                    <span className="val font-mono">₹{booking.weighment_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">Repair Chg</span>
                    <span className="val font-mono">₹{booking.repair_charge || 0}</span>
                  </div>
                  <div className="surcharge-dossier-box">
                    <span className="lbl">KB Amount</span>
                    <span className="val font-mono">₹{booking.kb_amount || 0}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Operational Notes / Remarks */}
          {booking.remarks && (
            <div className="dossier-card dossier-remarks-card">
              <span className="remarks-lbl">Operational Remarks / Instructions:</span>
              <p className="remarks-val">{booking.remarks}</p>
            </div>
          )}

          {/* Amendment Audit History */}
          {Array.isArray(booking.amendment_history) && booking.amendment_history.length > 0 && (
            <div className="dossier-card" style={{ marginTop: '10px' }}>
              <div className="dossier-card-header">
                <div className="card-header-left">
                  <Clock size={15} className="section-icon icon-slate" />
                  <span className="section-title">Amendment History ({booking.amendment_history.length})</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '4px 0' }}>
                {[...booking.amendment_history].reverse().map((am, aIdx) => (
                  <div
                    key={aIdx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '6px 10px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: '7px',
                      fontSize: '0.74rem',
                    }}
                  >
                    <div>
                      <strong style={{ color: '#0F172A' }}>{am.edited_by_name || 'User'}</strong>{' '}
                      <span style={{ color: '#475569' }}>— {am.summary}</span>
                    </div>
                    <span className="font-mono" style={{ color: '#64748B', fontSize: '0.68rem', whiteSpace: 'nowrap' }}>
                      {am.edited_at ? new Date(am.edited_at).toLocaleString('en-IN') : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── 5. DOSSIER FOOTER ── */}
        <div className="dossier-modal-footer">
          <div className="footer-left-info font-mono">
            Booking ID: {booking._id} • Created: {bookingDate}
          </div>
          <div className="footer-right-buttons">
            <button
              type="button"
              className="btn-footer-close"
              onClick={onClose}
            >
              Close
            </button>
            <button
              type="button"
              className="btn-footer-print"
              onClick={() => window.print()}
            >
              <Printer size={14} />
              <span>Print Slip</span>
            </button>
            {onEdit && (
              <button
                type="button"
                className="btn-footer-edit"
                onClick={() => onEdit(booking)}
              >
                <Edit3 size={14} />
                <span>Edit Booking</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const TransportSlipModal = BookingInspectModal;
export default BookingInspectModal;
