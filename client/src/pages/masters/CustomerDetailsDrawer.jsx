import React, { useEffect, useState } from 'react';
import {
  X,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  Boxes,
  Copy,
  Check,
  Calendar,
  Truck,
  ExternalLink,
  Edit2,
  CreditCard,
  FileSpreadsheet,
  Download,
  ShieldCheck
} from 'lucide-react';
import customerService from '../../services/customer.service';
import {
  CUSTOMER_DOC_SLOTS,
  getDocExpiryStatus,
  resolveUploadedFileUrl,
  triggerBlobPdfDownload,
} from '../../utils/customerDocUtils';

export const CustomerDetailsDrawer = ({
  isOpen,
  onClose,
  customerId,
  onEdit
}) => {
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copiedGst, setCopiedGst] = useState(false);
  const [copiedPan, setCopiedPan] = useState(false);
  const [downloadingKyc, setDownloadingKyc] = useState(false);

  useEffect(() => {
    if (isOpen && customerId) {
      loadCustomerDetails();
    } else {
      setCustomer(null);
    }
  }, [isOpen, customerId]);

  const loadCustomerDetails = async () => {
    try {
      setLoading(true);
      const res = await customerService.getCustomerById(customerId);
      setCustomer(res?.data || res);
    } catch (err) {
      console.error('Failed to load customer details:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyGst = () => {
    if (customer?.gstin) {
      navigator.clipboard.writeText(customer.gstin);
      setCopiedGst(true);
      setTimeout(() => setCopiedGst(false), 2000);
    }
  };

  const handleCopyPan = () => {
    if (customer?.pan_no) {
      navigator.clipboard.writeText(customer.pan_no);
      setCopiedPan(true);
      setTimeout(() => setCopiedPan(false), 2000);
    }
  };

  const handleDownloadKycPdf = async () => {
    if (!customer?._id) return;
    try {
      setDownloadingKyc(true);
      const blob = await customerService.downloadKycPdf(customer._id);
      const safeTag = String(customer.code || customer.name || 'CUSTOMER')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 30);
      triggerBlobPdfDownload(blob, `KYC_FORM_${safeTag}.pdf`);
    } catch (err) {
      console.error('KYC PDF download failed:', err);
    } finally {
      setDownloadingKyc(false);
    }
  };

  if (!isOpen) return null;

  const initials = customer?.name
    ? customer.name
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'CU';

  const totalBillsAmount = (customer?.opening_balance_bills || []).reduce(
    (sum, b) => sum + (Number(b.amount) || 0),
    0
  );

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="drawer-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
      >
        {/* Header */}
        <div className="drawer-header">
          <div className="drawer-brand-identity">
            <div className="drawer-avatar-compact">{initials}</div>
            <div className="drawer-title-meta">
              <div className="drawer-title-row">
                <h3 className="drawer-title-heading">{customer?.name || 'Loading...'}</h3>
                {customer?.code && <span className="drawer-code-tag">{customer.code}</span>}
              </div>
              <div className="drawer-subtitle-status">
                <span className={`drawer-live-dot ${customer?.isActive ? 'active' : 'inactive'}`} />
                <span className="drawer-live-label">
                  {customer?.isActive ? 'Active Trading Account' : 'Inactive / Suspended'}
                </span>
              </div>
            </div>
          </div>
          <div className="drawer-header-actions">
            {customer && (
              <button
                type="button"
                className="btn-kyc-download-pill"
                onClick={handleDownloadKycPdf}
                disabled={downloadingKyc}
                title="Download Pre-Filled Customer KYC Form PDF"
              >
                <Download size={12} strokeWidth={2.4} />
                <span>{downloadingKyc ? 'Downloading...' : 'KYC PDF'}</span>
              </button>
            )}
            {onEdit && customer && (
              <button
                type="button"
                className="drawer-edit-btn"
                onClick={() => {
                  onClose();
                  onEdit(customer);
                }}
                title="Edit Customer Profile"
              >
                <Edit2 size={12} strokeWidth={2.4} />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              className="drawer-close-btn"
              onClick={onClose}
              aria-label="Close drawer"
            >
              <X size={15} strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="drawer-body-scroll">
          {loading ? (
            <div className="drawer-skeleton-container">
              <div className="skeleton-row-box" style={{ height: '70px' }} />
              <div className="skeleton-row-box" style={{ height: '90px' }} />
              <div className="skeleton-row-box" style={{ height: '110px' }} />
            </div>
          ) : customer ? (
            <>
              {/* Primary Contact Coordinates */}
              <div className="drawer-section-card">
                <div className="drawer-section-title">
                  <User size={13} color="#EA580C" strokeWidth={2.4} />
                  <span>Primary Contact Details</span>
                </div>
                <div className="drawer-contact-triplet">
                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">Contact Person</span>
                    <span className="drawer-info-val text-truncate" title={customer.contact_person || 'Not Assigned'}>
                      {customer.contact_person || 'Not Assigned'}
                    </span>
                  </div>
                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">Contact No. / Phone</span>
                    {customer.contact_no || customer.phone ? (
                      <a href={`tel:${customer.contact_no || customer.phone}`} className="drawer-tel-link font-mono">
                        <Phone size={11} strokeWidth={2.4} />
                        <span>{customer.contact_no || customer.phone}</span>
                      </a>
                    ) : (
                      <span className="drawer-info-val-muted">—</span>
                    )}
                  </div>
                  <div className="drawer-info-cell span-full">
                    <span className="drawer-info-label">Corporate Email</span>
                    {customer.email ? (
                      <a href={`mailto:${customer.email}`} className="drawer-mail-link text-truncate" title={customer.email}>
                        <Mail size={11} strokeWidth={2.4} />
                        <span>{customer.email}</span>
                      </a>
                    ) : (
                      <span className="drawer-info-val-muted">—</span>
                    )}
                  </div>
                  <div className="drawer-info-cell span-full">
                    <span className="drawer-info-label">Referred By / Customer Reference</span>
                    {customer.ref_company_name || customer.referred_by?.name || customer.referred_by_name ? (
                      <div className="drawer-hub-badge" style={{ display: 'inline-flex', width: 'fit-content', flexWrap: 'wrap', gap: '4px' }}>
                        <User size={11} color="#EA580C" strokeWidth={2.4} />
                        <span>
                          {customer.ref_company_name || customer.referred_by?.name || customer.referred_by_name}
                          {customer.referred_by?.code ? ` (${customer.referred_by.code})` : ''}
                          {customer.ref_type ? ` • ${customer.ref_type}` : ''}
                          {customer.ref_person_name ? ` • ${customer.ref_person_name}` : ''}
                          {customer.ref_person_designation ? ` (${customer.ref_person_designation})` : ''}
                        </span>
                      </div>
                    ) : (
                      <span className="drawer-info-val-muted">Direct Account (No Reference)</span>
                    )}
                  </div>
                </div>

                {Array.isArray(customer.contact_persons) && customer.contact_persons.some((p) => p.name || p.mobile || p.email) && (
                  <div style={{ marginTop: '10px', borderTop: '1px dashed #E2E8F0', paddingTop: '8px' }}>
                    <span className="drawer-info-label" style={{ display: 'block', marginBottom: '6px' }}>
                      Company Key Contacts (Director / Sales / Accountant / Custom)
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {customer.contact_persons
                        .filter((p) => p.name || p.mobile || p.email)
                        .map((p, idx) => (
                          <div
                            key={`drawer-cp-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '8px',
                              padding: '5px 8px',
                              borderRadius: '7px',
                              background: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              fontSize: '0.76rem',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                              <span
                                style={{
                                  background: '#FFF7ED',
                                  color: '#C2410C',
                                  border: '1px solid #FED7AA',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  fontWeight: 700,
                                  fontSize: '0.68rem',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {p.designation || p.slot_label || `Person ${idx + 1}`}
                              </span>
                              <span className="font-bold text-truncate">{p.name || '—'}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                              {p.mobile && (
                                <a href={`tel:${p.mobile}`} className="drawer-tel-link font-mono">
                                  {p.mobile}
                                </a>
                              )}
                              {p.email && (
                                <a href={`mailto:${p.email}`} className="drawer-mail-link">
                                  {p.email}
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {customer.remarks && (
                  <div className="drawer-remarks-box mt-2">
                    <span className="drawer-info-label">Remarks / Terms</span>
                    <p className="drawer-remarks-text">{customer.remarks}</p>
                  </div>
                )}
              </div>

              {/* Tax & Legal Compliance */}
              <div className="drawer-section-card">
                <div className="drawer-section-title">
                  <CreditCard size={13} color="#EA580C" strokeWidth={2.4} />
                  <span>Tax & Compliance Details</span>
                </div>
                <div className="drawer-tax-grid">
                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">GSTIN Compliance</span>
                    {customer.gstin ? (
                      <div className="drawer-gstin-capsule">
                        <span className="drawer-gstin-code">{customer.gstin}</span>
                        <button
                          type="button"
                          className="drawer-copy-btn"
                          onClick={handleCopyGst}
                          title="Copy 15-Digit GSTIN"
                        >
                          {copiedGst ? <Check size={12} color="#059669" strokeWidth={2.6} /> : <Copy size={12} strokeWidth={2.2} />}
                        </button>
                      </div>
                    ) : (
                      <span className="drawer-exempt-tag">Exempt / Unregistered</span>
                    )}
                  </div>

                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">PAN Card Number</span>
                    {customer.pan_no ? (
                      <div className="drawer-gstin-capsule">
                        <span className="drawer-gstin-code">{customer.pan_no}</span>
                        <button
                          type="button"
                          className="drawer-copy-btn"
                          onClick={handleCopyPan}
                          title="Copy PAN"
                        >
                          {copiedPan ? <Check size={12} color="#059669" strokeWidth={2.6} /> : <Copy size={12} strokeWidth={2.2} />}
                        </button>
                      </div>
                    ) : (
                      <span className="drawer-info-val-muted">—</span>
                    )}
                  </div>

                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">State & State Code</span>
                    <div className="drawer-hub-badge">
                      <MapPin size={11} color="#EA580C" strokeWidth={2.4} />
                      <span>{customer.state || 'N/A'} {customer.state_code ? `(${customer.state_code})` : ''}</span>
                    </div>
                  </div>

                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">TDS Rate</span>
                    <span className="font-bold text-dark">{customer.tds || 'Standard'}</span>
                  </div>
                </div>

                <div className="drawer-address-row mt-2">
                  <span className="drawer-info-label">Full Registered Address</span>
                  <p className="drawer-address-text">{customer.address || 'Address not registered'}</p>
                </div>
              </div>

              {/* Financial Balances & Brief Opening Bills */}
              <div className="drawer-section-card">
                <div className="drawer-section-title">
                  <FileSpreadsheet size={13} color="#EA580C" strokeWidth={2.4} />
                  <span>Financial Balances</span>
                </div>
                <div className="drawer-tax-grid">
                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">Op. Bal. [Cr]</span>
                    <span className="font-mono font-bold text-green">
                      ₹{(Number(customer.opening_balance_cr) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="drawer-info-cell">
                    <span className="drawer-info-label">Op. Bal. [Db]</span>
                    <span className="font-mono font-bold text-dark">
                      ₹{(Number(customer.opening_balance_db) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {customer.opening_balance_bills && customer.opening_balance_bills.length > 0 && (
                  <div className="drawer-bills-table-box mt-3">
                    <span className="drawer-info-label mb-1 d-block">Balance Brief Information</span>
                    <table className="bills-sub-table">
                      <thead>
                        <tr>
                          <th>Sr.</th>
                          <th>Bill No.</th>
                          <th>Date</th>
                          <th className="text-right">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customer.opening_balance_bills.map((b, idx) => (
                          <tr key={idx}>
                            <td className="font-mono text-center">{b.sr_no || idx + 1}</td>
                            <td className="font-mono font-bold">{b.against_bill}</td>
                            <td className="font-mono">
                              {b.bill_date ? new Date(b.bill_date).toLocaleDateString('en-IN') : '—'}
                            </td>
                            <td className="text-right font-mono font-bold">
                              ₹{(Number(b.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={3} className="text-right font-bold">Total:</td>
                          <td className="text-right font-mono font-bold text-orange">
                            ₹{totalBillsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Statutory Compliance Documents (GST, PAN, TDS, KYC) */}
              <div className="drawer-section-card">
                <div className="drawer-section-title drawer-bookings-title-bar">
                  <div className="drawer-title-left">
                    <ShieldCheck size={13} color="#EA580C" strokeWidth={2.4} />
                    <span>Compliance Docs &amp; KYC Checklist</span>
                  </div>
                  <button
                    type="button"
                    className="btn-kyc-download-pill"
                    onClick={handleDownloadKycPdf}
                    disabled={downloadingKyc}
                  >
                    <Download size={11} />
                    <span>Download KYC Form</span>
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
                  {CUSTOMER_DOC_SLOTS.map((slot) => {
                    const docRec = (customer.documents || []).find(
                      (d) => String(d.doc_type || '').toUpperCase() === slot.doc_type
                    );
                    const expiryBadge = getDocExpiryStatus(docRec?.expiry_date);
                    return (
                      <div
                        key={`drawer-doc-${slot.doc_type}`}
                        style={{
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          borderRadius: '8px',
                          padding: '7px 9px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                          <span style={{ fontSize: '0.73rem', fontWeight: 800, color: '#0F172A' }}>{slot.doc_label}</span>
                          <span className={`cust-doc-badge ${docRec?.file_url ? 'uploaded' : 'pending'}`}>
                            {docRec?.file_url ? 'Uploaded' : 'Pending'}
                          </span>
                        </div>

                        {docRec?.file_url && (
                          <a
                            href={resolveUploadedFileUrl(docRec.file_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: '0.69rem', fontWeight: 700, color: '#2563EB', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <ExternalLink size={10} />
                            <span className="text-truncate">{docRec.file_name || 'View Document'}</span>
                          </a>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '0.67rem', color: '#475569' }}>
                          <span>
                            Issue:{' '}
                            <strong className="font-mono">
                              {docRec?.issue_date ? new Date(docRec.issue_date).toLocaleDateString('en-IN') : '—'}
                            </strong>
                          </span>
                          <span>
                            Exp:{' '}
                            <strong className="font-mono">
                              {docRec?.expiry_date ? new Date(docRec.expiry_date).toLocaleDateString('en-IN') : '—'}
                            </strong>
                          </span>
                        </div>
                        {expiryBadge.label && (
                          <span className={`cust-doc-badge tone-${expiryBadge.tone}`} style={{ width: 'fit-content' }}>
                            {expiryBadge.label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Associated Live Freight Movements */}
              <div className="drawer-section-card">
                <div className="drawer-section-title drawer-bookings-title-bar">
                  <div className="drawer-title-left">
                    <Boxes size={13} color="#EA580C" strokeWidth={2.4} />
                    <span>Associated Movements</span>
                  </div>
                  <span className="drawer-booking-count-pill">
                    {customer.bookingCount || 0} Bookings
                  </span>
                </div>

                {customer.recentBookings && customer.recentBookings.length > 0 ? (
                  <div className="drawer-booking-list">
                    {customer.recentBookings.map((b) => (
                      <div key={b._id} className="drawer-booking-item">
                        <div className="drawer-booking-left">
                          <span className="drawer-booking-num font-mono">{b.booking_no || b.booking_number}</span>
                          <span className="drawer-booking-meta">
                            {new Date(b.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        </div>
                        <span className={`drawer-booking-status-tag ${(b.status || 'draft').toLowerCase()}`}>
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="drawer-empty-bookings">
                    <Boxes size={15} color="#94A3B8" strokeWidth={2} />
                    <span>No freight bookings associated with this customer yet</span>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default CustomerDetailsDrawer;
