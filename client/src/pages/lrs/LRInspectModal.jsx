import React from 'react';
import {
  X,
  Printer,
  FileText,
  Calendar,
  Truck,
  User,
  Boxes,
  MapPin,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  Receipt,
  Fuel,
  Building2,
  Package,
  ArrowRight,
  ShieldCheck,
  Copy,
  Check
} from 'lucide-react';

const LRInspectModal = ({ isOpen, lr, onClose, onDownloadPDF }) => {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen || !lr) return null;

  const handleCopy = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const primaryContainer = lr.containers?.[0] || {};
  const totalSurcharges =
    (parseFloat(lr.detention_charge) || 0) +
    (parseFloat(lr.extra_charge) || 0) +
    (parseFloat(lr.loading_charge) || 0) +
    (parseFloat(lr.handling_charge) || 0) +
    (parseFloat(lr.washing_charge) || 0) +
    (parseFloat(lr.weighment_charge) || 0) +
    (parseFloat(lr.repair_charge) || 0) +
    (parseFloat(lr.kb_amount) || 0);

  const netBal = Number(
    lr.balance_freight !== undefined && lr.balance_freight !== null
      ? lr.balance_freight
      : Number(lr.truck_freight || lr.freight_amount || 0) -
        Number(lr.driver_advance || 0) -
        Number(lr.diesel_amount || 0)
  );

  return (
    <div className="lr-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="lr-inspect-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#FFFFFF',
          borderRadius: '16px',
          width: '95%',
          maxWidth: '920px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
          border: '1.5px solid #CBD5E1',
          overflow: 'hidden',
          animation: 'fadeInScale 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Accent Strip */}
        <div style={{ height: '4px', background: 'linear-gradient(90deg, #EA580C, #F97316, #0284C7)' }} />

        {/* Modal Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1.5px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: '#FFF7ED',
                color: '#EA580C',
                border: '1.5px solid #FFEDD5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <FileText size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0F172A', fontFamily: 'monospace' }}>
                  LR #{lr.lr_no}
                </h3>
                <button
                  type="button"
                  onClick={() => handleCopy(lr.lr_no)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: '#EA580C',
                    padding: '2px'
                  }}
                  title="Copy LR Number"
                >
                  {copied ? <Check size={14} color="#16A34A" /> : <Copy size={14} />}
                </button>
                <span
                  className={`lr-status-badge status-${(lr.status || 'Created').toLowerCase().replace(/\s+/g, '-')}`}
                  style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                >
                  <span className="pulse-dot" />
                  <span>{lr.status || 'Created'}</span>
                </span>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748B' }}>
                Linked Booking:{' '}
                <strong style={{ color: '#0284C7', fontFamily: 'monospace' }}>{lr.booking_no || 'Direct LR'}</strong>
                {' • '}
                Type: <strong style={{ color: '#7E22CE' }}>{lr.lr_category || 'Standard'}</strong>
                {lr.lr_stage && lr.lr_stage !== 'Full Round Trip' && (
                  <>
                    {' • '}
                    Stage: <strong style={{ color: '#EA580C' }}>{lr.lr_stage}</strong>
                  </>
                )}
                {' • '}
                LR Date:{' '}
                <strong>
                  {lr.lr_date
                    ? new Date(lr.lr_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'Recent'}
                </strong>
                {lr.loading_date && (
                  <>
                    {' • '}
                    Loading:{' '}
                    <strong>
                      {new Date(lr.loading_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </strong>
                  </>
                )}
                {lr.financial_year && (
                  <>
                    {' • '}
                    FY: <strong>{lr.financial_year}</strong>
                  </>
                )}
                {lr.commercial_doc_type && (
                  <>
                    {' • '}
                    {lr.commercial_doc_type}:{' '}
                    <strong>{lr.commercial_doc_no || '—'}</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => window.print()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                background: '#F1F5F9',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#334155',
                cursor: 'pointer'
              }}
            >
              <Printer size={14} />
              <span>Print Dossier</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: 'none',
                background: '#F1F5F9',
                borderRadius: '8px',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748B'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body Scroll */}
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Section 1: Customer, Vehicle & Container Overview */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
            {/* Box A: Customer & Commercial */}
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#94A3B8', marginBottom: '6px' }}>
                Customer & Commercial
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                {lr.customer_name || lr.customer?.name || 'Customer Account'}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div><strong>From:</strong> {lr.consignor || 'Origin CFS'}</div>
                <div><strong>To:</strong> {lr.consignee || 'Consignee Plant'}</div>
                {lr.billing_party_name && <div><strong>Bill To:</strong> {lr.billing_party_name}</div>}
                {lr.company_account && <div><strong>Ledger:</strong> {lr.company_account}</div>}
              </div>
            </div>

            {/* Box B: Truck & Driver */}
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#94A3B8', marginBottom: '6px' }}>
                Truck & Driver Dispatch
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <div className="hsrp-plate font-mono" style={{ padding: '2px 8px' }}>
                  <span className="ind-strip">IND</span>
                  <span className="reg-text">{lr.vehicle_number || 'UNASSIGNED'}</span>
                </div>
                <span className="truck-class-badge">{lr.truck_size || primaryContainer.container_size || '20 ft'}</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div><strong>Driver:</strong> {lr.driver_name || 'Driver'} {lr.driver_mobile ? `(${lr.driver_mobile})` : ''}</div>
                <div><strong>License:</strong> {lr.driver_licence_number || 'DL-PENDING'}</div>
                <div><strong>Fleet:</strong> {lr.vehicle_type === 'Market' ? (lr.transporter_name || 'Market Transporter') : (lr.transporter_name || 'Goyam Own Fleet')}</div>
              </div>
            </div>

            {/* Box C: Container & Cargo */}
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#94A3B8', marginBottom: '6px' }}>
                Container & Customs
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    fontSize: '0.86rem',
                    color: primaryContainer.container_no ? '#166534' : '#B45309',
                    background: primaryContainer.container_no ? '#F0FDF4' : '#FEF3C7',
                    padding: '2px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${primaryContainer.container_no ? '#BBF7D0' : '#FDE68A'}`,
                  }}
                >
                  {primaryContainer.container_no || '⏳ Pending Allocation'}
                </span>
                <span className="iso-badge">
                  {(primaryContainer.container_category || lr.container_category || 'IMP') === 'EX' ? 'EX (Empty)' : 'IMP (Loaded)'}
                </span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div>
                  <strong>Specs:</strong> {primaryContainer.container_size || '20 ft'} {primaryContainer.container_type || 'Dry'}
                </div>
                <div>
                  <strong>Seals:</strong> SL Seal: <span className="font-mono">{lr.shipping_line_seal_no || primaryContainer.seal_no || '—'}</span>
                  {' • '}
                  E-Seal (Customs): <span className="font-mono" style={{ color: '#15803D', fontWeight: 700 }}>{lr.e_seal_no || primaryContainer.e_seal_no || '—'}</span>
                </div>
                <div>
                  <strong>Weights:</strong> Payload Cap: {primaryContainer.payload_capacity || lr.payload_capacity || 0} MT • Tare: {primaryContainer.tare_weight || lr.tare_weight || 0} MT • Cargo: {primaryContainer.cargo_weight || lr.actual_weight || 0} MT
                </div>
                {(lr.commercial_doc_no || lr.be_invoice_no) && (
                  <div>
                    <strong>{lr.operation_type === 'Import' ? 'BE (Bill of Entry):' : 'SB (Shipping Bill):'}</strong> {lr.commercial_doc_no || lr.be_invoice_no}
                    {lr.commercial_doc_date ? ` (${new Date(lr.commercial_doc_date).toLocaleDateString('en-IN')})` : ''}
                  </div>
                )}
                {(lr.particulars || lr.commodity) && <div><strong>Commodity:</strong> {lr.particulars || lr.commodity}</div>}
              </div>
            </div>
          </div>

          {/* Section 1B: 4-Stage Movement (Import: Loaded First -> Empty Return | Export: Empty First -> Loaded Drop) */}
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '0.76rem' }}>
            {lr.operation_type === 'Import' ? (
              <>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#EA580C', marginBottom: '4px' }}>
                    Loaded Drop (Stage 1 &amp; 2 — First in Import)
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600 }}>
                    1. Loaded Pickup (Port/ICD): <strong>{lr.loaded_pickup_location || lr.drop_locations?.[0]?.location || lr.from_location || '—'}</strong>
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600, marginTop: '2px' }}>
                    2. Loaded Drop (Factory): <strong>{lr.loaded_container_drop_location || lr.drop_locations?.[lr.drop_locations?.length - 1]?.location || '—'}</strong>
                  </div>
                  {Array.isArray(lr.drop_locations) && lr.drop_locations.slice(2).map((stop, idx) => (
                    <div key={idx} style={{ color: '#475569', fontWeight: 600, marginTop: '2px' }}>
                      + {stop.location}{stop.address ? ` — ${stop.address}` : ''}
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#0284C7', marginBottom: '4px' }}>
                    Empty Location / Return (Stage 3 &amp; 4)
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600 }}>
                    3. Empty Pickup (After Unload): <strong>{lr.empty_start_location || lr.pickup_locations?.[0]?.location || '—'}</strong>
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600, marginTop: '2px' }}>
                    4. Empty Yard Return: <strong>{lr.empty_container_pickup_location || lr.pickup_locations?.[1]?.location || lr.to_location || '—'}</strong>
                  </div>
                  {Array.isArray(lr.pickup_locations) && lr.pickup_locations.slice(2).map((stop, idx) => (
                    <div key={idx} style={{ color: '#475569', fontWeight: 600, marginTop: '2px' }}>
                      + {stop.location}{stop.address ? ` — ${stop.address}` : ''}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#0284C7', marginBottom: '4px' }}>
                    Empty Location (Stage 1 &amp; 2)
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600 }}>
                    1. Empty Start: <strong>{lr.empty_start_location || lr.pickup_locations?.[0]?.location || lr.from_location || '—'}</strong>
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600, marginTop: '2px' }}>
                    2. Empty Container Pickup: <strong>{lr.empty_container_pickup_location || lr.pickup_locations?.[1]?.location || '—'}</strong>
                  </div>
                  {Array.isArray(lr.pickup_locations) && lr.pickup_locations.slice(2).map((stop, idx) => (
                    <div key={idx} style={{ color: '#475569', fontWeight: 600, marginTop: '2px' }}>
                      {idx + 3}. {stop.location}{stop.address ? ` — ${stop.address}` : ''}
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#EA580C', marginBottom: '4px' }}>
                    Loaded Drop (Stage 3 &amp; 4)
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600 }}>
                    3. Loaded Pickup (Factory): <strong>{lr.loaded_pickup_location || lr.drop_locations?.[0]?.location || '—'}</strong>
                  </div>
                  <div style={{ color: '#0F172A', fontWeight: 600, marginTop: '2px' }}>
                    4. Loaded Container Drop: <strong>{lr.loaded_container_drop_location || lr.drop_locations?.[lr.drop_locations?.length - 1]?.location || lr.to_location || '—'}</strong>
                  </div>
                  {Array.isArray(lr.drop_locations) && lr.drop_locations.slice(2).map((stop, idx) => (
                    <div key={idx} style={{ color: '#475569', fontWeight: 600, marginTop: '2px' }}>
                      {idx + 5}. {stop.location}{stop.address ? ` — ${stop.address}` : ''}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Section 1C: Route Distance, Segments & Toll Estimate (if calculated) */}
          {(lr.route_plan?.total_distance_km > 0 || lr.total_distance_km > 0 || lr.toll_expense > 0) && (
            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 14px', fontSize: '0.76rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <strong style={{ color: '#1E40AF', textTransform: 'uppercase', fontSize: '0.69rem' }}>
                  Route Planner Summary ({lr.route_plan?.provider === 'GOOGLE_MAPS' ? 'Google Maps Live' : 'Route & Toll Estimate'})
                </strong>
                <span className="font-mono" style={{ fontWeight: 800, color: '#0F172A' }}>
                  {lr.route_plan?.total_distance_km || lr.total_distance_km || 0} KM
                  {lr.route_plan?.total_duration_text ? ` • ${lr.route_plan.total_duration_text}` : ''}
                  {' • '}
                  Est. Toll: ₹{(lr.route_plan?.estimated_toll_inr || lr.toll_expense || 0).toLocaleString('en-IN')}
                </span>
              </div>
              {Array.isArray(lr.route_plan?.segments) && lr.route_plan.segments.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {lr.route_plan.segments.map((seg, i) => (
                    <span
                      key={i}
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #DBEAFE',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '0.72rem',
                        color: '#1E293B'
                      }}
                    >
                      {seg.from} &rarr; {seg.to}: <strong className="font-mono">{seg.distance_km} km</strong>
                      {seg.estimated_toll_inr > 0 ? ` (Toll ₹${seg.estimated_toll_inr})` : ''}
                    </span>
                  ))}
                </div>
              )}
              {Array.isArray(lr.route_plan?.toll_plazas) && lr.route_plan.toll_plazas.length > 0 && (
                <div style={{ marginTop: '5px', color: '#475569', fontSize: '0.72rem' }}>
                  <strong>Toll Plazas ({lr.route_plan.toll_plaza_count || lr.route_plan.toll_plazas.length}):</strong> {lr.route_plan.toll_plazas.join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Section 2: 10 Audit Voucher Slips */}
          <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '12px', padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', borderBottom: '1.5px solid #F1F5F9', paddingBottom: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                <Receipt size={15} color="#EA580C" />
                <span>10 Official Audit Voucher Slips</span>
              </div>
              <span style={{ fontSize: '0.70rem', color: '#64748B', fontWeight: 600 }}>Recorded for Finance & Accounts Audit</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
              {[
                { label: 'G.ADV.E.NO', val: lr.voucher_slips?.g_adv_e_no },
                { label: 'G.HAND.E.NO', val: lr.voucher_slips?.g_hand_e_no },
                { label: 'WEIGH.NO', val: lr.voucher_slips?.weigh_no },
                { label: 'KB.E.NO', val: lr.voucher_slips?.kb_e_no },
                { label: 'R.ADV.V.NO', val: lr.voucher_slips?.r_adv_v_no },
                { label: 'L/U.E.NO', val: lr.voucher_slips?.l_u_e_no || lr.voucher_slips?.lu_e_no },
                { label: 'WASHING.E.NO', val: lr.voucher_slips?.washing_e_no },
                { label: 'REP.E.NO', val: lr.voucher_slips?.rep_e_no },
                { label: 'DIESEL.E.NO', val: lr.voucher_slips?.diesel_e_no || lr.diesel_slip_no },
                { label: 'HAND.J.NO', val: lr.voucher_slips?.hand_j_no }
              ].map((slip, sIdx) => (
                <div
                  key={sIdx}
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px'
                  }}
                >
                  <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', letterSpacing: '0.04em' }}>{slip.label}</span>
                  <span style={{ fontSize: '0.82rem', fontWeight: 800, color: slip.val ? '#0F172A' : '#94A3B8', fontFamily: 'monospace' }}>
                    {slip.val || '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Freight, Fuel & 8 Surcharges Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '14px' }}>
            {/* Left: Financial Ledger */}
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.84rem', color: '#0F172A', borderBottom: '1.5px solid #F1F5F9', paddingBottom: '6px' }}>
                <Fuel size={15} color="#EA580C" />
                <span>Freight & Fuel Settlement</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748B' }}>Truck Freight:</span>
                <strong style={{ color: '#0F172A', fontFamily: 'monospace' }}>₹{Number(lr.truck_freight || lr.freight_amount || 0).toLocaleString('en-IN')}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748B' }}>Driver Advance:</span>
                <strong style={{ color: '#EA580C', fontFamily: 'monospace' }}>- ₹{Number(lr.driver_advance || 0).toLocaleString('en-IN')}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748B' }}>Diesel Expense:</span>
                <strong style={{ color: '#EA580C', fontFamily: 'monospace' }}>- ₹{Number(lr.diesel_amount || 0).toLocaleString('en-IN')}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem', fontWeight: 900 }}>
                <span style={{ color: '#0F172A' }}>Net Trip Balance:</span>
                <span style={{ color: netBal >= 0 ? '#15803D' : '#DC2626', fontFamily: 'monospace' }}>
                  ₹{netBal.toLocaleString('en-IN')}
                </span>
              </div>

              <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: '8px', padding: '8px 10px', fontSize: '0.74rem', color: '#9A3412', marginTop: 'auto' }}>
                <div><strong>Pump:</strong> {lr.fuel_pump || 'Standard Depot'}</div>
                <div><strong>Diesel Slip:</strong> #{lr.diesel_slip_no || '—'}</div>
                <div><strong>Diesel:</strong> {lr.diesel_ltr || 0} Ltr @ ₹{lr.diesel_rate || 0}/L</div>
              </div>
            </div>

            {/* Right: 8 Operational Surcharges */}
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1.5px solid #F1F5F9', paddingBottom: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                  <span>8 Incidental Surcharges</span>
                  <span className="pill-num">₹{totalSurcharges.toLocaleString('en-IN')} Total</span>
                </div>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#B45309' }}>
                  (HAND)+(TOLL): ₹{(parseFloat(lr.handling_charge) || 0) + (parseFloat(lr.kb_amount) || 0)}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                {[
                  { label: 'Detention', val: lr.detention_charge },
                  { label: 'Extra Charge', val: lr.extra_charge },
                  { label: 'Loading/Unload', val: lr.loading_charge },
                  { label: 'Handling', val: lr.handling_charge },
                  { label: 'Washing', val: lr.washing_charge },
                  { label: 'Weighment', val: lr.weighment_charge },
                  { label: 'Repair', val: lr.repair_charge },
                  { label: 'KB / Toll', val: lr.kb_amount }
                ].map((s, sIdx) => (
                  <div
                    key={sIdx}
                    style={{
                      background: '#FFFBEB',
                      border: '1px solid #FEF3C7',
                      borderRadius: '8px',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px'
                    }}
                  >
                    <span style={{ fontSize: '0.64rem', fontWeight: 800, color: '#92400E' }}>{s.label}</span>
                    <span style={{ fontSize: '0.80rem', fontWeight: 900, color: '#B45309', fontFamily: 'monospace' }}>
                      ₹{parseFloat(s.val) || 0}
                    </span>
                  </div>
                ))}
              </div>

              {lr.remarks && (
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '8px 10px', fontSize: '0.74rem', color: '#475569', marginTop: '6px' }}>
                  <strong>Trip / En-route Remarks:</strong> {lr.remarks}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 24px',
            borderTop: '1.5px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#F8FAFC'
          }}
        >
          <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
            LR Dossier live synchronized with MongoDB database
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="btn-suite-btn"
              onClick={() => onDownloadPDF(lr, 'COMPANY')}
              style={{
                background: '#FFF7ED',
                border: '1px solid #FED7AA',
                color: '#EA580C',
                padding: '7px 14px',
                fontSize: '0.78rem',
                fontWeight: 700,
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Download size={13} />
              <span>Company Copy PDF</span>
            </button>

            <button
              type="button"
              className="btn-suite-btn"
              onClick={() => onDownloadPDF(lr, 'DRIVER')}
              style={{
                background: '#EFF6FF',
                border: '1px solid #BFDBFE',
                color: '#1D4ED8',
                padding: '7px 14px',
                fontSize: '0.78rem',
                fontWeight: 700,
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Download size={13} />
              <span>Driver Copy PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '7px 18px',
                background: '#0F172A',
                color: '#FFFFFF',
                borderRadius: '8px',
                border: 'none',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LRInspectModal;
