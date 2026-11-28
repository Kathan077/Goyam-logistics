import React, { useState, useEffect } from 'react';
import {
  X,
  ClipboardList,
  ArrowRight,
  Package,
  Edit3,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import inquiryService from '../../services/inquiry.service';
import bookingService from '../../services/booking.service';
import { useAuth } from '../../context/AuthContext';
import '../opsModules.css';

export const InquiryInspectModal = ({
  inquiry,
  onClose,
  onEdit,
  onConverted
}) => {
  const { activeCompany } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [convertCustId, setConvertCustId] = useState('');
  const [convertLineId, setConvertLineId] = useState('');
  const [converting, setConverting] = useState(false);
  const [showConvertBox, setShowConvertBox] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!inquiry) return;
    setError(null);
    setShowConvertBox(false);
    setConvertCustId(inquiry.customer?._id || inquiry.customer || '');
    setConvertLineId('');

    bookingService.getMasterDropdowns({ company: activeCompany?._id })
      .then((res) => {
        setCustomers(res?.customers || []);
        setShippingLines(res?.shippingLines || []);
      })
      .catch(() => {});
  }, [inquiry, activeCompany?._id]);

  if (!inquiry) return null;

  const isCHA = inquiry.inquiry_source === 'CHA';

  const handleConvert = async () => {
    setError(null);
    if (!convertCustId) {
      setError('Select a Customer Master record to create the Booking.');
      return;
    }
    if (!convertLineId) {
      setError('Select a Shipping Line to create the Booking.');
      return;
    }
    try {
      setConverting(true);
      const res = await inquiryService.convertToBooking(inquiry._id, {
        customer: convertCustId,
        shipping_line: convertLineId,
      });
      if (onConverted) onConverted(res?.data || res);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to convert inquiry to booking.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="ops-modal-overlay" onClick={onClose}>
      <div
        className="ops-modal-card"
        style={{ maxWidth: '760px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="ops-modal-icon" style={{ background: isCHA ? '#E0F2FE' : '#F3E8FF', color: isCHA ? '#0284C7' : '#7C3AED', border: `1.5px solid ${isCHA ? '#BAE6FD' : '#DDD6FE'}` }}>
              <ClipboardList size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="ops-modal-title font-mono">{inquiry.inquiry_no}</h2>
                <span className={`ops-status-pill ${isCHA ? 'is-blue' : 'is-purple'}`}>
                  Source: {inquiry.inquiry_source}
                </span>
                <span className="ops-status-pill">{inquiry.status}</span>
              </div>
              <p className="ops-modal-subtitle">
                Date: {inquiry.inquiry_date ? new Date(inquiry.inquiry_date).toLocaleDateString('en-IN') : 'Today'}
                {' • '}
                FY {inquiry.financial_year || 'Current'}
                {' • '}
                {inquiry.operation_type}
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="ops-modal-body">
          {error && (
            <div className="ops-error-banner">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                Inquiry Source &amp; Client
              </div>
              <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Inquiry Source:</strong> {inquiry.inquiry_source === 'CHA' ? 'CHA (Custom House Agent)' : 'Forwarder'}</div>
                <div><strong>Source Name:</strong> {inquiry.source_name || '—'}</div>
                <div><strong>Source Contact:</strong> {inquiry.source_contact || '—'}</div>
                <div><strong>Customer / Client:</strong> {inquiry.customer_name}</div>
              </div>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                Container &amp; Commercial Quote
              </div>
              <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Requirement:</strong> {inquiry.container_quantity || 1} × {inquiry.container_size} {inquiry.container_type} ({inquiry.container_category})</div>
                <div><strong>Commodity:</strong> {inquiry.commodity || 'General Cargo'}</div>
                <div><strong>Quoted Rate:</strong> <span className="font-mono font-bold">₹{(Number(inquiry.rate_quoted) || 0).toLocaleString('en-IN')}</span></div>
                {inquiry.linked_booking_no && (
                  <div style={{ color: '#059669', fontWeight: 700 }}>
                    <strong>Linked Booking:</strong> {inquiry.linked_booking_no}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: '10px', padding: '12px', fontSize: '0.82rem' }}>
            <strong>Route:</strong> {inquiry.pickup_location || 'Pickup TBD'} <ArrowRight size={13} style={{ display: 'inline', margin: '0 6px' }} /> {inquiry.drop_location || 'Drop TBD'}
            {inquiry.remarks && (
              <div style={{ marginTop: '6px', color: '#475569' }}>
                <strong>Remarks:</strong> {inquiry.remarks}
              </div>
            )}
          </div>

          {showConvertBox && inquiry.status !== 'Converted' && (
            <div style={{ background: '#ECFDF5', border: '1.5px solid #6EE7B7', borderRadius: '10px', padding: '14px' }}>
              <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#065F46', marginBottom: '10px' }}>
                Convert Inquiry to Confirmed Booking
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div className="form-field-group">
                  <label className="ops-label">Customer Master *</label>
                  <select className="ops-select" value={convertCustId} onChange={(e) => setConvertCustId(e.target.value)}>
                    <option value="">-- Select Customer --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field-group">
                  <label className="ops-label">Shipping Line *</label>
                  <select className="ops-select" value={convertLineId} onChange={(e) => setConvertLineId(e.target.value)}>
                    <option value="">-- Select Shipping Line --</option>
                    {shippingLines.map((s) => (
                      <option key={s._id} value={s._id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                className="ops-btn-primary"
                style={{ background: '#059669' }}
                disabled={converting}
                onClick={handleConvert}
              >
                <CheckCircle2 size={15} />
                <span>{converting ? 'Converting...' : 'Confirm & Create Booking'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="ops-modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="ops-btn-secondary" onClick={onClose}>
            Close
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="ops-btn-secondary"
              onClick={() => {
                onClose();
                if (onEdit) onEdit(inquiry);
              }}
            >
              <Edit3 size={14} /> Edit Inquiry
            </button>
            {inquiry.status !== 'Converted' && (
              <button
                type="button"
                className="ops-btn-primary"
                style={{ background: '#059669' }}
                onClick={() => setShowConvertBox((v) => !v)}
              >
                <Package size={14} /> {showConvertBox ? 'Hide Convert Form' : 'Convert to Booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InquiryInspectModal;

