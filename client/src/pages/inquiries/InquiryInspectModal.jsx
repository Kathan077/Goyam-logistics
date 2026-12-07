import React, { useState, useEffect } from 'react';
import {
  X,
  ClipboardList,
  ArrowRight,
  Package,
  Edit3,
  AlertCircle,
  CheckCircle2,
  Download,
} from 'lucide-react';
import inquiryService from '../../services/inquiry.service';
import bookingService from '../../services/booking.service';
import { useAuth } from '../../context/AuthContext';
import '../opsModules.css';

export const InquiryInspectModal = ({
  inquiry,
  onClose,
  onEdit,
  onConverted,
}) => {
  const { activeCompany } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [convertCustId, setConvertCustId] = useState('');
  const [convertLineId, setConvertLineId] = useState('');
  const [converting, setConverting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showConvertBox, setShowConvertBox] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!inquiry) return;
    setError(null);
    setShowConvertBox(false);
    setConvertCustId(inquiry.customer?._id || inquiry.customer || '');
    setConvertLineId('');

    bookingService
      .getMasterDropdowns({ company: activeCompany?._id })
      .then((res) => {
        setCustomers(res?.customers || []);
        setShippingLines(res?.shippingLines || []);
      })
      .catch(() => {});
  }, [inquiry, activeCompany?._id]);

  if (!inquiry) return null;

  const isCHA = inquiry.inquiry_source === 'CHA';
  const isOOG = inquiry.gauge_type === 'Out-of-Gauge';
  const qtCode = inquiry.quotation_no || inquiry.inquiry_no;

  const cLines =
    Array.isArray(inquiry.container_lines) && inquiry.container_lines.length > 0
      ? inquiry.container_lines
      : [
          {
            container_size: inquiry.container_size || '20 ft',
            container_type: inquiry.container_type || 'Dry',
            container_category: inquiry.container_category || 'IMP',
            quantity: inquiry.container_quantity || 1,
            is_loose: inquiry.is_loose,
            length: inquiry.cargo_length,
            width: inquiry.cargo_width,
            height: inquiry.cargo_height,
            dimension_unit: inquiry.dimension_unit || 'ft',
            weight_mt: inquiry.cargo_weight_mt || 0,
          },
        ];

  const chargeLines = Array.isArray(inquiry.charges) ? inquiry.charges : [];

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      const blob = await inquiryService.downloadQuotationPdf(inquiry._id);
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Quotation_${String(qtCode || 'QT').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err?.message || 'Failed to download Quotation PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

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
        style={{ maxWidth: '860px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              className="ops-modal-icon"
              style={{
                background: isCHA ? '#E0F2FE' : '#F3E8FF',
                color: isCHA ? '#0284C7' : '#7C3AED',
                border: `1.5px solid ${isCHA ? '#BAE6FD' : '#DDD6FE'}`,
              }}
            >
              <ClipboardList size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="ops-modal-title font-mono">{qtCode}</h2>
                <span className={`ops-status-pill ${isCHA ? 'is-blue' : 'is-purple'}`}>
                  Source: {inquiry.inquiry_source}
                </span>
                <span className={`ops-status-pill ${isOOG ? 'is-danger' : 'is-green'}`} style={isOOG ? { background: '#FEE2E2', color: '#B91C1C' } : undefined}>
                  {inquiry.gauge_type || 'In-Gauge'}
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

        <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {error && (
            <div className="ops-error-banner">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Party & Commercial Meta */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                Source, Entity &amp; Client
              </div>
              <div style={{ fontSize: '0.81rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Source:</strong> {inquiry.inquiry_source}{inquiry.source_entity_type ? ` (${inquiry.source_entity_type})` : ''}</div>
                <div><strong>Firm / Transporter:</strong> {inquiry.source_name || '—'}</div>
                <div><strong>Mobile / State:</strong> {[inquiry.source_mobile || inquiry.source_contact, inquiry.source_city, inquiry.source_state].filter(Boolean).join(' • ') || '—'}</div>
                <div><strong>Customer / Shipper:</strong> {inquiry.customer_name}{inquiry.customer_mobile ? ` (${inquiry.customer_mobile})` : ''}</div>
              </div>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                Quotation Summary
              </div>
              <div style={{ fontSize: '0.81rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Commodity:</strong> {inquiry.commodity || 'General Cargo'}</div>
                <div><strong>Total Quoted Rate:</strong> <span className="font-mono font-bold" style={{ color: '#059669' }}>₹{(Number(inquiry.total_charges) || Number(inquiry.rate_quoted) || 0).toLocaleString('en-IN')}</span></div>
                {inquiry.linked_booking_no && (
                  <div style={{ color: '#059669', fontWeight: 700 }}>
                    <strong>Linked Booking:</strong> {inquiry.linked_booking_no}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Stage Movement Corridor */}
          <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: '10px', padding: '12px', fontSize: '0.79rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#9A3412', textTransform: 'uppercase', marginBottom: '6px' }}>
              4-Stage Pickup &amp; Drop Corridor ({inquiry.operation_type})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              <div><strong>1. Empty Start:</strong><div>{inquiry.empty_start_location || '—'}</div></div>
              <div><strong>2. Empty Pickup:</strong><div>{inquiry.empty_container_pickup_location || '—'}</div></div>
              <div><strong>3. Loaded Pickup:</strong><div>{inquiry.loaded_pickup_location || inquiry.pickup_location || '—'}</div></div>
              <div><strong>4. Loaded Drop:</strong><div>{inquiry.loaded_container_drop_location || inquiry.drop_location || '—'}</div></div>
            </div>
          </div>

          {/* Container & Loose Requirements with Dimensions */}
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px', fontSize: '0.8rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
              Container / Loose Cargo &amp; Dimensions ({cLines.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {cLines.map((l, idx) => (
                <div key={`ins-c-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', background: '#FFFFFF', padding: '6px 10px', borderRadius: '7px', border: '1px solid #E2E8F0' }}>
                  <div className="font-mono font-bold">
                    #{idx + 1}: {l.quantity || 1} × {l.container_size === 'Other' && l.custom_size ? l.custom_size : l.container_size} ({l.container_type || 'Dry'}, {l.container_category || 'IMP'})
                  </div>
                  <div className="font-mono" style={{ color: '#B45309', fontWeight: 700 }}>
                    {(Number(l.length) || 0) > 0 || (Number(l.width) || 0) > 0 || (Number(l.height) || 0) > 0
                      ? `Dim: ${l.length || 0} × ${l.width || 0} × ${l.height || 0} ${l.dimension_unit || 'ft'}`
                      : 'Standard Gauge'}
                    {l.weight_mt ? ` • ${l.weight_mt} MT` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Itemized Charges */}
          {chargeLines.length > 0 && (
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '12px', fontSize: '0.8rem' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '6px' }}>
                Itemized Quotation Charges ({chargeLines.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {chargeLines.map((c, idx) => (
                  <div key={`ins-chg-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', background: '#FFFFFF', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                    <span>
                      <strong>{c.charge_type === 'Other' && c.custom_charge_label ? c.custom_charge_label : c.charge_type}</strong>
                      <span style={{ color: '#64748B', marginLeft: '6px', fontSize: '0.73rem' }}>({c.charge_basis || 'Per Trip'})</span>
                    </span>
                    <span className="font-mono font-bold" style={{ color: '#047857' }}>
                      ₹{(Number(c.amount) || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {inquiry.remarks && (
            <div style={{ fontSize: '0.79rem', color: '#475569', background: '#F8FAFC', padding: '8px 12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <strong>Remarks:</strong> {inquiry.remarks}
            </div>
          )}

          {showConvertBox && inquiry.status !== 'Converted' && (
            <div style={{ background: '#ECFDF5', border: '1.5px solid #6EE7B7', borderRadius: '10px', padding: '14px' }}>
              <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#065F46', marginBottom: '10px' }}>
                Convert Quotation {qtCode} to Confirmed Booking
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
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ops-btn-secondary"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
            >
              <Download size={14} /> {downloadingPdf ? 'Generating...' : 'Quotation PDF'}
            </button>
            <button
              type="button"
              className="ops-btn-secondary"
              onClick={() => {
                onClose();
                if (onEdit) onEdit(inquiry);
              }}
            >
              <Edit3 size={14} /> Edit Quotation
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
