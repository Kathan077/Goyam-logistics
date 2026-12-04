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
  Building2
} from 'lucide-react';
import { resolveUploadedFileUrl, getDocExpiryStatus } from '../../utils/customerDocUtils';

export const DriverDetailsDrawer = ({
  isOpen,
  onClose,
  driver,
  onEdit,
  onInspectVehicle,
}) => {
  const [copiedField, setCopiedField] = useState(null);

  if (!isOpen || !driver) return null;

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
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{driver.name}</h3>
              <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                {driver.carrier_type === 'MARKET_ATTACHED' ? 'Market / Attached Pilot' : 'Own Goyam Fleet Pilot'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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

            {driver.blood_group && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Blood Group:</span>
                <span className="driver-blood-badge font-mono">{driver.blood_group}</span>
              </div>
            )}

            {driver.aadhaar_number && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Aadhaar Card:</span>
                <span className="drawer-val font-mono">
                  XXXX-XXXX-{driver.aadhaar_number.slice(-4)}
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

          {/* 3. Bank & Advance Remittance Card */}
          <div className="drawer-section-card">
            <div className="drawer-section-title">
              <CreditCard size={14} color="#16A34A" />
              <span>Bank &amp; Diesel Advance Remittance</span>
            </div>

            <div className="drawer-info-row">
              <span className="drawer-lbl">UPI ID (Fast Pay):</span>
              {driver.upi_id ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span className="drawer-val font-mono font-bold" style={{ color: '#16A34A' }}>
                    {driver.upi_id}
                  </span>
                  <button
                    type="button"
                    className="btn-copy-dl"
                    onClick={() => handleCopy(driver.upi_id, 'upi')}
                    title="Copy UPI ID"
                  >
                    {copiedField === 'upi' ? <Check size={12} color="#16A34A" /> : <Copy size={12} />}
                  </button>
                </div>
              ) : (
                <span style={{ fontSize: '0.72rem', color: '#94A3B8', fontStyle: 'italic' }}>
                  Not Configured
                </span>
              )}
            </div>

            {driver.bank_name && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Bank Name:</span>
                <span className="drawer-val">{driver.bank_name}</span>
              </div>
            )}

            {driver.bank_account_no && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">Account Number:</span>
                <span className="drawer-val font-mono">
                  {driver.bank_account_no}
                </span>
              </div>
            )}

            {driver.bank_ifsc && (
              <div className="drawer-info-row">
                <span className="drawer-lbl">IFSC Code:</span>
                <span className="drawer-val font-mono font-bold">{driver.bank_ifsc}</span>
              </div>
            )}

            {driver.remarks && (
              <div className="drawer-info-row" style={{ alignItems: 'flex-start' }}>
                <span className="drawer-lbl">Notes:</span>
                <span className="drawer-val" style={{ fontStyle: 'italic', maxWidth: '65%' }}>
                  {driver.remarks}
                </span>
              </div>
            )}
          </div>

          {/* 4. Year-Wise Uploaded KYC & Compliance Files */}
          {Array.isArray(driver.documents) && driver.documents.length > 0 && (
            <div className="drawer-section-card">
              <div className="drawer-section-title">
                <FileText size={14} color="#EA580C" />
                <span>Year-Wise Uploaded Documents ({driver.documents.length})</span>
              </div>

              {driver.documents.map((ydoc, idx) => {
                const st = getDocExpiryStatus(ydoc.expiry_date);
                return (
                  <div
                    key={ydoc.doc_id || ydoc._id || idx}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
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
                        {ydoc.doc_year && (
                          <span
                            className="font-mono"
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              background: '#EFF6FF',
                              color: '#1D4ED8',
                              padding: '1px 5px',
                              borderRadius: '4px',
                            }}
                          >
                            FY {ydoc.doc_year}
                          </span>
                        )}
                        <span style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0F172A' }}>
                          {ydoc.doc_label || ydoc.doc_type}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '2px' }}>
                        {ydoc.expiry_date
                          ? `Valid Until: ${new Date(ydoc.expiry_date).toISOString().slice(0, 10)}`
                          : 'No expiry set'}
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
