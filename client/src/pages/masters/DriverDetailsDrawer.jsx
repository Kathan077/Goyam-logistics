import React, { useState } from 'react';
import {
  X,
  User,
  Phone,
  ShieldCheck,
  Truck,
  CreditCard,
  Edit2,
  Copy,
  Check,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  FileText,
  ExternalLink,
  Building2,
  Download,
  Printer,
  Clock,
  Loader2
} from 'lucide-react';
import driverService from '../../services/driver.service';
import { resolveUploadedFileUrl, getDocExpiryStatus, triggerBlobPdfDownload } from '../../utils/customerDocUtils';
import './drivers.css';

export const DriverDetailsDrawer = ({
  isOpen,
  onClose,
  driver,
  onEdit,
  onInspectVehicle,
}) => {
  const [copiedField, setCopiedField] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!isOpen || !driver) return null;

  const handleDownloadDossier = async (mode = 'download') => {
    if (!driver?._id) return;
    try {
      setDownloadingPdf(true);
      const blob = await driverService.downloadDossierPdf(driver._id);
      if (mode === 'print') {
        const blobUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        const win = window.open(blobUrl, '_blank');
        if (win) {
          win.addEventListener('load', () => {
            try {
              win.print();
            } catch {
              // ignore browser print timing guard
            }
          });
        }
      } else {
        const safeName = String(driver.name || 'DRIVER').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
        triggerBlobPdfDownload(blob, `Driver_Dossier_${safeName}.pdf`);
      }
    } catch (err) {
      console.error('Driver dossier PDF export error:', err);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // DL Expiry calculation
  const getExpiryInfo = () => {
    if (!driver.licence_expiry) {
      return { status: 'unknown', text: 'No Expiry Set', days: null };
    }
    const expiryDate = new Date(driver.licence_expiry);
    const now = new Date();
    const diffTime = expiryDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { status: 'expired', text: `Expired ${Math.abs(diffDays)}d ago`, days: diffDays };
    }
    if (diffDays <= 30) {
      return { status: 'expiring', text: `Expiring in ${diffDays} days!`, days: diffDays };
    }
    return { status: 'valid', text: `Valid (${diffDays} days left)`, days: diffDays };
  };

  const expiryInfo = getExpiryInfo();

  return (
    <div className="driver-drawer-overlay" onClick={onClose}>
      <div className="driver-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Drawer Header */}
        <div className="driver-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.1)',
                color: '#F97316',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <User size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{driver.name}</h3>
                {driver.driver_id && (
                  <span
                    className="font-mono"
                    onClick={() => handleCopy(driver.driver_id, 'drv_id')}
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 850,
                      padding: '2px 7px',
                      borderRadius: '6px',
                      background: '#FFF7ED',
                      color: '#EA580C',
                      border: '1px solid #FED7AA',
                      cursor: 'pointer',
                    }}
                    title="Click to copy Driver ID"
                  >
                    {driver.driver_id} {copiedField === 'drv_id' ? '✓' : ''}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                {driver.carrier_type === 'MARKET_ATTACHED' ? 'Market / Attached Pilot' : 'Own Goyam Fleet Pilot'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn-close-modal"
              onClick={() => handleDownloadDossier('download')}
              disabled={downloadingPdf}
              title="Download Full Driver KYC & History Dossier PDF"
              style={{ width: 'auto', padding: '0 10px', gap: '5px', fontSize: '0.72rem', fontWeight: 800, color: '#EA580C', borderColor: '#FED7AA', background: '#FFF7ED' }}
            >
              {downloadingPdf ? <Loader2 size={14} className="spin-icon" /> : <Download size={14} />}
              <span>PDF</span>
            </button>
            <button
              type="button"
              className="btn-close-modal"
              onClick={() => handleDownloadDossier('print')}
              disabled={downloadingPdf}
              title="Open Printable Driver Dossier PDF"
              style={{ width: 'auto', padding: '0 9px', gap: '4px', fontSize: '0.72rem', fontWeight: 800 }}
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            {onEdit && (
              <button
                type="button"
                className="btn-close-modal"
                onClick={() => {
                  onClose();
                  onEdit(driver);
                }}
                title="Edit Driver"
              >
                <Edit2 size={16} />
              </button>
            )}
            <button type="button" className="btn-close-modal" onClick={onClose} title="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="driver-drawer-body">
          {/* Quick Pilot Identity Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              boxShadow: '0 1px 3px rgba(15,23,42,0.03)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
                  color: '#F97316',
                  fontSize: '0.85rem',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {driver.name ? driver.name.slice(0, 2).toUpperCase() : 'DR'}
              </div>
              <div>
                <a
                  href={`tel:${driver.mobile}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: '#0284C7',
                    fontWeight: 750,
                    textDecoration: 'none',
                    fontSize: '0.88rem',
                  }}
                  className="font-mono"
                >
                  <Phone size={13} />
                  <span>{driver.mobile}</span>
                </a>
                {Array.isArray(driver.mobile_numbers) &&
                  driver.mobile_numbers
                    .filter((m) => m?.number && m.number !== driver.mobile)
                    .map((m, mIdx) => (
                      <a
                        key={`drw-mob-${mIdx}`}
                        href={`tel:${m.number}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          color: '#334155',
                          fontWeight: 700,
                          textDecoration: 'none',
                          fontSize: '0.76rem',
                          marginTop: '2px',
                        }}
                        className="font-mono"
                      >
                        <Phone size={11} color="#64748B" />
                        <span>
                          {m.number}
                          {m.label ? ` (${m.label})` : ''}
                        </span>
                      </a>
                    ))}
                <span style={{ fontSize: '0.70rem', color: '#64748B' }}>
                  Emergency: {driver.emergency_contact || 'None'}
                </span>
              </div>
            </div>

            <span
              className={`driver-status-badge ${(driver.status || 'AVAILABLE').toLowerCase().replace(/\s+/g, '-')}`}
            >
              <span className="status-dot-pulse" />
              <span>{driver.status || 'AVAILABLE'}</span>
            </span>
          </div>

          {/* 1. Driving Licence & Regulatory Card */}
          <div className="drawer-section-card">
            <div className="drawer-section-title">
              <ShieldCheck size={14} color="#EA580C" />
              <span>Driving Licence &amp; Regulatory</span>
            </div>

            {driver.driver_id && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Driver Unique ID:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="drawer-val font-mono" style={{ color: '#C2410C', fontWeight: 850 }}>
                    {driver.driver_id}
                  </span>
                  <button
                    type="button"
                    className="btn-copy-dl"
                    onClick={() => handleCopy(driver.driver_id, 'drv_id')}
                    title="Copy Driver ID"
                  >
                    {copiedField === 'drv_id' ? <Check size={12} color="#16A34A" /> : <Copy size={12} />}
                  </button>
                </div>
              </div>
            )}

            <div className="drawer-info-row">
              <span className="drawer-lbl">Licence Number:</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="drawer-val font-mono">{driver.licence_number}</span>
                <button
                  type="button"
                  className="btn-copy-dl"
                  onClick={() => handleCopy(driver.licence_number, 'dl')}
                  title="Copy DL Number"
                >
                  {copiedField === 'dl' ? <Check size={12} color="#16A34A" /> : <Copy size={12} />}
                </button>
              </div>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">Licence Expiry:</span>
              <span className={`driver-expiry-pill ${expiryInfo.status}`}>
                {expiryInfo.status === 'expired' && <AlertTriangle size={11} />}
                {expiryInfo.status === 'valid' && <CheckCircle2 size={11} />}
                <span>{expiryInfo.text}</span>
              </span>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">Licence Category:</span>
              <span className="drawer-val">{driver.licence_type || 'HMV (Heavy Commercial)'}</span>
            </div>

            {driver.rto_issue_authority && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">RTO Authority:</span>
                <span className="drawer-val">{driver.rto_issue_authority}</span>
              </div>
            )}

            <div className="drawer-info-row">
              <span className="drawer-lbl">Joining Date:</span>
              <span className="drawer-val font-mono" style={{ color: '#0369A1' }}>
                {driver.joining_date
                  ? new Date(driver.joining_date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Not Recorded'}
              </span>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">Leaving Date:</span>
              <span
                className="drawer-val font-mono"
                style={{ color: driver.leaving_date ? '#DC2626' : '#16A34A' }}
              >
                {driver.leaving_date
                  ? new Date(driver.leaving_date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Active / Currently Employed'}
              </span>
            </div>

            {driver.blood_group && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Blood Group:</span>
                <span className="driver-blood-badge font-mono">{driver.blood_group}</span>
              </div>
            )}

            {driver.aadhaar_number && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Aadhaar Card:</span>
                <span className="drawer-val font-mono font-bold">
                  {driver.aadhaar_number}
                </span>
              </div>
            )}

            {driver.pan_number && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">PAN Card:</span>
                <span className="drawer-val font-mono font-bold">{driver.pan_number}</span>
              </div>
            )}
          </div>

          {/* 2. Fleet Assignment */}
          <div className="drawer-section-card">
            <div className="drawer-section-title">
              <Truck size={14} color="#0284C7" />
              <span>Fleet &amp; Vehicle Duty</span>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">Assigned Vehicle:</span>
              {driver.assigned_vehicle || driver.assigned_vehicle_id ? (
                <button
                  type="button"
                  className="driver-linked-vehicle-chip font-mono"
                  onClick={() =>
                    onInspectVehicle &&
                    onInspectVehicle(driver.assigned_vehicle_id || driver.assigned_vehicle)
                  }
                  title="Inspect linked truck & company details"
                >
                  <Truck size={12} />
                  <span>
                    {driver.assigned_vehicle_id?.vehicle_number || driver.assigned_vehicle}
                  </span>
                </button>
              ) : (
                <span className="driver-truck-pill font-mono">No Truck Assigned</span>
              )}
            </div>

            {(driver.owner_company?.name || driver.owner_company_name) && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Operating Company:</span>
                <span className="drawer-val" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#1D4ED8' }}>
                  <Building2 size={12} />
                  <span>{driver.owner_company?.name || driver.owner_company_name}</span>
                </span>
              </div>
            )}

            <div className="drawer-info-row">
              <span className="drawer-lbl">Fleet Category:</span>
              <span className={`driver-carrier-tag ${driver.carrier_type === 'MARKET_ATTACHED' ? 'market' : 'own'}`}>
                {driver.carrier_type === 'MARKET_ATTACHED' ? 'Market Attached' : 'Own Goyam Fleet'}
              </span>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">Driving Experience:</span>
              <span className="drawer-val">{driver.experience_years ? `${driver.experience_years} Years` : 'Fresh Pilot'}</span>
            </div>

            {driver.address && (
              <div className="drawer-info-row" style={{ alignItems: 'flex-start' }}>
                <span className="drawer-lbl">Address:</span>
                <span className="drawer-val" style={{ maxWidth: '65%', textAlign: 'right' }}>
                  {driver.address}
                </span>
              </div>
            )}
          </div>

          {/* 3. Bank & Advance Remittance Card(s) */}
          <div className="drawer-section-card">
            <div className="drawer-section-title">
              <CreditCard size={14} color="#16A34A" />
              <span>
                Bank Accounts &amp; Advance Remittance (
                {Array.isArray(driver.bank_accounts) && driver.bank_accounts.length > 0
                  ? driver.bank_accounts.length
                  : driver.bank_name || driver.bank_account_no || driver.upi_id
                  ? 1
                  : 0}
                )
              </span>
            </div>

            {(() => {
              const bankList =
                Array.isArray(driver.bank_accounts) && driver.bank_accounts.length > 0
                  ? driver.bank_accounts
                  : driver.bank_name || driver.bank_account_no || driver.upi_id
                  ? [
                      {
                        bank_name: driver.bank_name,
                        account_holder_name: driver.name,
                        bank_account_no: driver.bank_account_no,
                        bank_ifsc: driver.bank_ifsc,
                        upi_id: driver.upi_id,
                        is_primary: true,
                      },
                    ]
                  : [];

              if (bankList.length === 0) {
                return (
                  <span style={{ fontSize: '0.72rem', color: '#94A3B8', fontStyle: 'italic' }}>
                    No Bank / UPI Account Configured
                  </span>
                );
              }

              return bankList.map((acc, idx) => (
                <div
                  key={acc._id || idx}
                  style={{
                    background: acc.is_primary ? '#F0FDF4' : '#FFFFFF',
                    border: `1px solid ${acc.is_primary ? '#BBF7D0' : '#E2E8F0'}`,
                    borderRadius: '8px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0F172A' }}>
                      {acc.bank_name || `Account #${idx + 1}`}
                      {acc.account_holder_name && acc.account_holder_name !== driver.name
                        ? ` (${acc.account_holder_name})`
                        : ''}
                    </span>
                    <span
                      style={{
                        fontSize: '0.58rem',
                        fontWeight: 850,
                        padding: '1px 6px',
                        borderRadius: '99px',
                        background: acc.is_primary ? '#DCFCE7' : '#F1F5F9',
                        color: acc.is_primary ? '#166534' : '#64748B',
                      }}
                    >
                      {acc.is_primary ? 'PRIMARY' : `ACCOUNT ${idx + 1}`}
                    </span>
                  </div>

                  {acc.bank_account_no && (
                    <div className="drawer-info-row">
                      <span className="drawer-lbl">A/c No:</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span className="drawer-val font-mono">{acc.bank_account_no}</span>
                        <button
                          type="button"
                          className="btn-copy-dl"
                          onClick={() => handleCopy(acc.bank_account_no, `ac-${idx}`)}
                          title="Copy Account Number"
                        >
                          {copiedField === `ac-${idx}` ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {acc.bank_ifsc && (
                    <div className="drawer-info-row">
                      <span className="drawer-lbl">IFSC:</span>
                      <span className="drawer-val font-mono font-bold">{acc.bank_ifsc}</span>
                    </div>
                  )}

                  {acc.upi_id && (
                    <div className="drawer-info-row">
                      <span className="drawer-lbl">UPI ID:</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span className="drawer-val font-mono font-bold" style={{ color: '#16A34A' }}>
                          {acc.upi_id}
                        </span>
                        <button
                          type="button"
                          className="btn-copy-dl"
                          onClick={() => handleCopy(acc.upi_id, `upi-${idx}`)}
                          title="Copy UPI ID"
                        >
                          {copiedField === `upi-${idx}` ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {acc.remarks && (
                    <span style={{ fontSize: '0.68rem', color: '#64748B', fontStyle: 'italic' }}>
                      Note: {acc.remarks}
                    </span>
                  )}
                </div>
              ));
            })()}

            {driver.remarks && (
              <div className="drawer-info-row" style={{ alignItems: 'flex-start', marginTop: '4px' }}>
                <span className="drawer-lbl">Notes:</span>
                <span className="drawer-val" style={{ fontStyle: 'italic', maxWidth: '65%' }}>
                  {driver.remarks}
                </span>
              </div>
            )}
          </div>

          {/* 4. Vehicle Assignment Timeline */}
          <div className="drawer-section-card">
            <div className="drawer-section-title">
              <Clock size={14} color="#2563EB" />
              <span>
                Truck Assignment History ({Array.isArray(driver.vehicle_history) ? driver.vehicle_history.length : 0})
              </span>
            </div>

            {Array.isArray(driver.vehicle_history) && driver.vehicle_history.length > 0 ? (
              [...driver.vehicle_history].reverse().map((vh, idx) => {
                const fromDt = vh.from_date ? new Date(vh.from_date) : null;
                const endDt = vh.to_date ? new Date(vh.to_date) : new Date();
                const days = fromDt ? Math.max(1, Math.ceil((endDt - fromDt) / (1000 * 60 * 60 * 24))) : null;
                return (
                  <div
                    key={vh._id || idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      background: vh.is_current ? '#FFF7ED' : '#FFFFFF',
                      border: `1px solid ${vh.is_current ? '#FED7AA' : '#E2E8F0'}`,
                      borderRadius: '8px',
                      padding: '8px 10px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="font-mono font-bold" style={{ fontSize: '0.8rem', color: '#0F172A' }}>
                          {vh.vehicle_number || '—'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.6rem',
                            fontWeight: 850,
                            padding: '1px 6px',
                            borderRadius: '99px',
                            background: vh.is_current ? '#DCFCE7' : '#E2E8F0',
                            color: vh.is_current ? '#166534' : '#475569',
                          }}
                        >
                          {vh.is_current ? 'CURRENT' : 'PAST'}
                        </span>
                      </div>
                      <div className="font-mono" style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '2px' }}>
                        {fromDt ? fromDt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        {' → '}
                        {vh.is_current
                          ? 'Present'
                          : vh.to_date
                          ? new Date(vh.to_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                          : '—'}
                        {days ? ` (${days}d)` : ''}
                      </div>
                    </div>

                    {vh.vehicle && onInspectVehicle && (
                      <button
                        type="button"
                        className="driver-linked-vehicle-chip font-mono"
                        onClick={() => onInspectVehicle({ _id: vh.vehicle, vehicle_number: vh.vehicle_number })}
                      >
                        <Truck size={11} />
                        <span>View</span>
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <div style={{ fontSize: '0.74rem', color: '#64748B', fontStyle: 'italic' }}>
                {driver.assigned_vehicle
                  ? `Currently assigned to ${driver.assigned_vehicle}${
                      driver.vehicle_assigned_from
                        ? ` since ${new Date(driver.vehicle_assigned_from).toLocaleDateString('en-IN')}`
                        : ''
                    }.`
                  : 'No truck assignment history recorded yet.'}
              </div>
            )}
          </div>

          {/* 5. Uploaded Core KYC, Year-Wise & Extra Files */}
          {Array.isArray(driver.documents) && driver.documents.length > 0 && (
            <div className="drawer-section-card">
              <div className="drawer-section-title">
                <FileText size={14} color="#EA580C" />
                <span>Uploaded KYC &amp; Compliance Documents ({driver.documents.length})</span>
              </div>

              {driver.documents.map((ydoc, idx) => {
                const isLife = Boolean(ydoc.is_lifetime || ydoc.doc_scope === 'COMMON');
                const st = isLife ? { label: 'Lifetime', tone: 'green' } : getDocExpiryStatus(ydoc.expiry_date);
                return (
                  <div
                    key={ydoc.doc_id || ydoc._id || idx}
                    style={{
                      background: isLife ? '#F0FDF4' : '#FFFFFF',
                      border: `1px solid ${isLife ? '#BBF7D0' : '#E2E8F0'}`,
                      borderRadius: '8px',
                      padding: '8px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            background: isLife ? '#DCFCE7' : '#EFF6FF',
                            color: isLife ? '#166534' : '#1D4ED8',
                            padding: '1px 5px',
                            borderRadius: '4px',
                          }}
                        >
                          {isLife
                            ? 'CORE KYC'
                            : ydoc.doc_year && ydoc.doc_year !== 'DRIVER'
                            ? `FY ${ydoc.doc_year}`
                            : 'DRIVER KYC'}
                        </span>
                        {ydoc.is_extra && (
                          <span style={{ fontSize: '0.6rem', fontWeight: 800, background: '#DBEAFE', color: '#1E40AF', padding: '1px 5px', borderRadius: '4px' }}>
                            EXTRA
                          </span>
                        )}
                        <span style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0F172A' }}>
                          {ydoc.doc_label || ydoc.doc_type}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '2px' }}>
                        {isLife
                          ? ydoc.issue_date
                            ? `Issued: ${new Date(ydoc.issue_date).toISOString().slice(0, 10)} (Permanent)`
                            : 'Permanent / Start Date Only'
                          : ydoc.expiry_date
                          ? `Valid Until: ${new Date(ydoc.expiry_date).toISOString().slice(0, 10)}`
                          : 'No expiry set'}
                        {ydoc.remarks ? ` • ${ydoc.remarks}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {st.label && (
                        <span className={`ydocs-expiry-pill tone-${st.tone}`}>{st.label}</span>
                      )}
                      {ydoc.file_url && (
                        <a
                          href={resolveUploadedFileUrl(ydoc.file_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '3px 7px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            background: '#F8FAFC',
                            color: '#2563EB',
                            fontSize: '0.7rem',
                            fontWeight: 750,
                            textDecoration: 'none',
                          }}
                        >
                          <span>View</span>
                          <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DriverDetailsDrawer;
