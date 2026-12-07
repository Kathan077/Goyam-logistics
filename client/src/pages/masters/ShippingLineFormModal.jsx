import React, { useState, useEffect } from 'react';
import { X, Ship, AlertCircle, CheckCircle2 } from 'lucide-react';
import { shippingLineService } from '../../services/master.service';
import '../opsModules.css';

export const ShippingLineFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  isNested = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setFormData({
      name: '',
      code: '',
      contact_person: '',
      phone: '',
      email: '',
      address: '',
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const cleanName = formData.name.trim();
    if (cleanName.length < 2) {
      setError('Shipping Line name must be at least 2 characters.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await shippingLineService.createShippingLine({
        name: cleanName,
        code: formData.code.trim().toUpperCase(),
        contact_person: formData.contact_person.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim().toLowerCase(),
        address: formData.address.trim(),
      });
      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to save Shipping Line.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="ops-modal-overlay"
      style={isNested ? { zIndex: 1450 } : undefined}
      onClick={onClose}
    >
      <div
        className="ops-modal-card"
        style={{ maxWidth: '520px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              className="ops-modal-icon"
              style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1.5px solid #BFDBFE' }}
            >
              <Ship size={19} />
            </div>
            <div>
              <h2 className="ops-modal-title">Add Shipping Line</h2>
              <p className="ops-modal-subtitle">
                Saves directly to Shipping Line Master for Booking &amp; LR selection
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {error && (
              <div className="ops-error-banner">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
              <div className="ops-field">
                <label className="ops-label">Shipping Line Name <span style={{ color: '#DC2626' }}>*</span></label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Maersk Line / MSC / CMA CGM"
                  required
                  autoFocus
                />
              </div>
              <div className="ops-field">
                <label className="ops-label">SCAC / Code</label>
                <input
                  type="text"
                  className="ops-input font-mono text-uppercase"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. MAEU"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="ops-field">
                <label className="ops-label">Contact Person</label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.contact_person}
                  onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                  placeholder="Desk / Ops coordinator"
                />
              </div>
              <div className="ops-field">
                <label className="ops-label">Phone / Desk No</label>
                <input
                  type="text"
                  className="ops-input font-mono"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
            </div>

            <div className="ops-field">
              <label className="ops-label">Email</label>
              <input
                type="email"
                className="ops-input"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="ops@shippingline.com"
              />
            </div>

            <div className="ops-field">
              <label className="ops-label">Office Address</label>
              <input
                type="text"
                className="ops-input"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Optional port/branch office address"
              />
            </div>
          </div>

          <div className="ops-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '12px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
            <button type="button" className="btn-pro-cancel" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn-pro-save" disabled={loading}>
              <CheckCircle2 size={15} />
              <span>{loading ? 'Saving...' : 'Save Shipping Line'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ShippingLineFormModal;

