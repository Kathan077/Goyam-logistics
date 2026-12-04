import React, { useState, useEffect } from 'react';
import {
  X,
  ClipboardList,
  Building2,
  User,
  Phone,
  MapPin,
  Boxes,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Ship
} from 'lucide-react';
import inquiryService from '../../services/inquiry.service';
import bookingService from '../../services/booking.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import { getCurrentFinancialYear, getFinancialYearOptions } from '../../utils/financialYear';
import '../opsModules.css';

export const InquiryFormModal = ({
  isOpen,
  onClose,
  editingInquiry = null,
  onSaved
}) => {
  const { activeCompany } = useAuth();
  const isEditMode = Boolean(editingInquiry?._id);
  const defaultFY = getCurrentFinancialYear();

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [formData, setFormData] = useState({
    inquiry_date: new Date().toISOString().split('T')[0],
    financial_year: defaultFY,
    inquiry_source: 'CHA',
    source_name: '',
    source_contact: '',
    customer: '',
    customer_name: '',
    operation_type: 'Export',
    container_size: '20 ft',
    container_type: 'Dry',
    container_category: 'IMP',
    container_quantity: 1,
    pickup_location: '',
    drop_location: '',
    commodity: '',
    rate_quoted: '',
    status: 'Open',
    remarks: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    bookingService.getMasterDropdowns({ company: activeCompany?._id })
      .then((res) => setCustomers(res?.customers || []))
      .catch(() => {});
  }, [isOpen, activeCompany?._id]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingInquiry) {
      setFormData({
        inquiry_date: editingInquiry.inquiry_date
          ? new Date(editingInquiry.inquiry_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        financial_year: editingInquiry.financial_year || defaultFY,
        inquiry_source: editingInquiry.inquiry_source || 'CHA',
        source_name: editingInquiry.source_name || '',
        source_contact: editingInquiry.source_contact || '',
        customer: editingInquiry.customer?._id || editingInquiry.customer || '',
        customer_name: editingInquiry.customer_name || editingInquiry.customer?.name || '',
        operation_type: editingInquiry.operation_type || 'Export',
        container_size: editingInquiry.container_size || '20 ft',
        container_type: editingInquiry.container_type || 'Dry',
        container_category: editingInquiry.container_category || 'IMP',
        container_quantity: editingInquiry.container_quantity || 1,
        pickup_location: editingInquiry.pickup_location || '',
        drop_location: editingInquiry.drop_location || '',
        commodity: editingInquiry.commodity || '',
        rate_quoted: editingInquiry.rate_quoted ? String(editingInquiry.rate_quoted) : '',
        status: editingInquiry.status || 'Open',
        remarks: editingInquiry.remarks || '',
      });
    } else {
      setFormData({
        inquiry_date: new Date().toISOString().split('T')[0],
        financial_year: defaultFY,
        inquiry_source: 'CHA',
        source_name: '',
        source_contact: '',
        customer: '',
        customer_name: '',
        operation_type: 'Export',
        container_size: '20 ft',
        container_type: 'Dry',
        container_category: 'IMP',
        container_quantity: 1,
        pickup_location: '',
        drop_location: '',
        commodity: '',
        rate_quoted: '',
        status: 'Open',
        remarks: '',
      });
    }
  }, [isOpen, editingInquiry, defaultFY]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.inquiry_source) {
      setError('Please select Inquiry Source (CHA or Forwarder).');
      return;
    }
    if (!formData.customer && !formData.customer_name.trim()) {
      setError('Please select a Customer or enter Customer / Shipper Name.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        ...formData,
        company: activeCompany?._id,
        customer: formData.customer || null,
        customer_name: formData.customer_name.trim(),
        container_quantity: parseInt(formData.container_quantity, 10) || 1,
        rate_quoted: parseFloat(formData.rate_quoted) || 0,
      };

      const res = isEditMode
        ? await inquiryService.updateInquiry(editingInquiry._id, payload)
        : await inquiryService.createInquiry(payload);

      if (onSaved) onSaved(res?.data || res);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save inquiry.');
    } finally {
      setLoading(false);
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
            <div className="ops-modal-icon" style={{ background: '#EFF6FF', color: '#0C3866', border: '1.5px solid #BFDBFE' }}>
              <ClipboardList size={20} />
            </div>
            <div>
              <h2 className="ops-modal-title">
                {isEditMode ? `Edit Inquiry #${editingInquiry.inquiry_no}` : 'New Trade Inquiry'}
              </h2>
              <p className="ops-modal-subtitle">
                Capture client lead, route, and Inquiry Source (CHA or Forwarder)
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ops-modal-body">
          {error && (
            <div className="ops-error-banner">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Inquiry Source Highlight Section (Document 2.1) */}
          <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD5E1', borderRadius: '12px', padding: '14px' }}>
            <label className="ops-label" style={{ marginBottom: '8px', display: 'block', fontSize: '0.82rem', fontWeight: 800, color: '#0F172A' }}>
              Inquiry Source (Document 2.1) <span className="req">*</span>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              {[
                {
                  val: 'CHA',
                  title: 'CHA (Custom House Agent)',
                  sub: 'Inquiry received directly from Customs Broker / CHA',
                  accent: '#0284C7',
                  bg: '#E0F2FE'
                },
                {
                  val: 'Forwarder',
                  title: 'Forwarder / Freight Agent',
                  sub: 'Inquiry received via Freight Forwarder / Liner Agent',
                  accent: '#7C3AED',
                  bg: '#F3E8FF'
                }
              ].map((src) => {
                const active = formData.inquiry_source === src.val;
                return (
                  <button
                    key={src.val}
                    type="button"
                    onClick={() => setFormData({ ...formData, inquiry_source: src.val })}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `2px solid ${active ? src.accent : '#E2E8F0'}`,
                      background: active ? src.bg : '#FFFFFF',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.88rem', color: active ? src.accent : '#0F172A' }}>
                        {src.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '2px' }}>{src.sub}</div>
                    </div>
                    {active && <CheckCircle2 size={18} color={src.accent} />}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-field-group">
                <label className="ops-label">{formData.inquiry_source} Firm / Contact Name</label>
                <input
                  type="text"
                  className="ops-input font-bold"
                  value={formData.source_name}
                  onChange={(e) => setFormData({ ...formData, source_name: e.target.value })}
                  placeholder={formData.inquiry_source === 'CHA' ? 'e.g. Desai Customs Agency' : 'e.g. Global Maritime Forwarders'}
                />
              </div>
              <div className="form-field-group">
                <label className="ops-label">{formData.inquiry_source} Phone / Email</label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.source_contact}
                  onChange={(e) => setFormData({ ...formData, source_contact: e.target.value })}
                  placeholder="98250XXXXX / ops@agent.com"
                />
              </div>
            </div>
          </div>

          {/* Client & Operation Details */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Customer Master (Optional)</label>
              <SelectWithOther
                className="ops-select font-bold"
                value={formData.customer}
                isEntitySelect
                otherLabel="Other (Type Client Manually)..."
                inputPlaceholder="Type customer name..."
                onChange={(e) => {
                  const id = e.target.value;
                  const matched = customers.find((c) => c._id === id);
                  if (matched) {
                    setFormData({
                      ...formData,
                      customer: id,
                      customer_name: matched.name,
                    });
                  } else {
                    setFormData({
                      ...formData,
                      customer: '',
                      customer_name: id,
                    });
                  }
                }}
              >
                <option value="">-- Prospect / New Customer --</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.code ? `(${c.code})` : ''}
                  </option>
                ))}
              </SelectWithOther>
            </div>

            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Customer / Client Name <span className="req">*</span></label>
              <input
                type="text"
                className="ops-input font-bold"
                value={formData.customer_name}
                onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                placeholder="Client Company Name"
                required
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">Inquiry Date</label>
              <input
                type="date"
                className="ops-input"
                value={formData.inquiry_date}
                onChange={(e) => setFormData({ ...formData, inquiry_date: e.target.value })}
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">Financial Year</label>
              <SelectWithOther
                className="ops-select font-mono font-bold"
                value={formData.financial_year}
                onChange={(e) => setFormData({ ...formData, financial_year: e.target.value })}
                inputPlaceholder="e.g. 28-29"
              >
                {getFinancialYearOptions(formData.financial_year).map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </SelectWithOther>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Operation (Import/Export)</label>
              <select
                className="ops-select font-bold"
                value={formData.operation_type}
                onChange={(e) => setFormData({ ...formData, operation_type: e.target.value })}
              >
                <option value="Export">Export</option>
                <option value="Import">Import</option>
              </select>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Status</label>
              <select
                className="ops-select font-bold"
                value={formData.status}
                disabled={editingInquiry?.status === 'Converted'}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="Open">Open</option>
                <option value="Quoted">Quoted</option>
                <option value="Closed">Closed</option>
                {editingInquiry?.status === 'Converted' && <option value="Converted">Converted</option>}
              </select>
            </div>
          </div>

          {/* Route, Container & Quote */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Pickup Location</label>
              <input
                type="text"
                className="ops-input"
                value={formData.pickup_location}
                onChange={(e) => setFormData({ ...formData, pickup_location: e.target.value })}
                placeholder="e.g. Sanand Industrial GIDC / Mundra CFS"
              />
            </div>

            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Drop / Delivery Location</label>
              <input
                type="text"
                className="ops-input"
                value={formData.drop_location}
                onChange={(e) => setFormData({ ...formData, drop_location: e.target.value })}
                placeholder="e.g. Mundra CT2 / Ahmedabad ICD"
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">Container Size</label>
              <SelectWithOther
                className="ops-select"
                value={formData.container_size}
                onChange={(e) => setFormData({ ...formData, container_size: e.target.value })}
                inputPlaceholder="e.g. 22 ft / Loose"
              >
                <option value="20 ft">20 ft</option>
                <option value="40 ft">40 ft</option>
                <option value="40 ft HC">40 ft HC</option>
              </SelectWithOther>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Container Type &amp; Cat</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <SelectWithOther
                  className="ops-select"
                  value={formData.container_type}
                  onChange={(e) => setFormData({ ...formData, container_type: e.target.value })}
                  inputPlaceholder="e.g. Flat Rack / Bulk"
                >
                  <option value="Dry">Dry</option>
                  <option value="Reefer">Reefer</option>
                  <option value="Open Top">Open Top</option>
                  <option value="Tank">Tank</option>
                </SelectWithOther>
                <select
                  className="ops-select font-mono"
                  value={formData.container_category}
                  onChange={(e) => setFormData({ ...formData, container_category: e.target.value })}
                >
                  <option value="IMP">IMP</option>
                  <option value="EX">EX</option>
                </select>
              </div>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Quantity</label>
              <input
                type="number"
                min="1"
                className="ops-input font-mono font-bold"
                value={formData.container_quantity}
                onChange={(e) => setFormData({ ...formData, container_quantity: e.target.value })}
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">Quoted Rate (₹)</label>
              <input
                type="number"
                min="0"
                className="ops-input font-mono font-bold"
                value={formData.rate_quoted}
                onChange={(e) => setFormData({ ...formData, rate_quoted: e.target.value })}
                placeholder="e.g. 28500"
              />
            </div>

            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Commodity / Cargo</label>
              <input
                type="text"
                className="ops-input"
                value={formData.commodity}
                onChange={(e) => setFormData({ ...formData, commodity: e.target.value })}
                placeholder="e.g. Ceramic Tiles / Engineering Goods"
              />
            </div>

            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Remarks / Follow-up Notes</label>
              <input
                type="text"
                className="ops-input"
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                placeholder="Validity or special instructions..."
              />
            </div>
          </div>

          </div>
          <div className="ops-modal-footer">
            <button type="button" className="ops-btn-secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="ops-btn-primary" disabled={loading}>
              {loading ? 'Saving...' : isEditMode ? 'Update Inquiry' : 'Save Inquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InquiryFormModal;

