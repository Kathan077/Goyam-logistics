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
  FileSpreadsheet
} from 'lucide-react';
import customerService from '../../services/customer.service';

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
                    {customer.referred_by?.name || customer.referred_by_name ? (
                      <div className="drawer-hub-badge" style={{ display: 'inline-flex', width: 'fit-content' }}>
                        <User size={11} color="#EA580C" strokeWidth={2.4} />
                        <span>
                          {customer.referred_by?.name || customer.referred_by_name}
                          {customer.referred_by?.code ? ` (${customer.referred_by.code})` : ''}
                        </span>
                      </div>
                    ) : (
                      <span className="drawer-info-val-muted">Direct Account (No Reference)</span>
                    )}
                  </div>
                </div>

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
