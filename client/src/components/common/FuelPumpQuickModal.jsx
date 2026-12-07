import React, { useState, useEffect } from 'react';
import { X, Fuel, CheckCircle2, AlertCircle } from 'lucide-react';
import { fuelPumpService, officeService } from '../../services/master.service';
import '../../pages/lrs/lr.css';

export const FuelPumpQuickModal = ({
  isOpen,
  onClose,
  onSuccess,
  pumpToEdit = null,
  isNested = false,
}) => {
  const [offices, setOffices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    office: '',
    office_name: '',
    entry_mode: 'DETAILED_LTR_RATE',
    allows_cash_bundling: false,
    default_diesel_rate: '',
    city: '',
    mobile: '',
    gstin: '',
    address: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    officeService.getOffices({ isActive: 'true' })
      .then((res) => setOffices(Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []))
      .catch(() => {});

    if (pumpToEdit) {
      setFormData({
        name: pumpToEdit.name || '',
        code: pumpToEdit.code || '',
        office: typeof pumpToEdit.office === 'object' ? pumpToEdit.office?._id || '' : pumpToEdit.office || '',
        office_name: pumpToEdit.office?.name || pumpToEdit.office_name || '',
        entry_mode: pumpToEdit.entry_mode || 'DETAILED_LTR_RATE',
        allows_cash_bundling: Boolean(pumpToEdit.allows_cash_bundling),
        default_diesel_rate: pumpToEdit.default_diesel_rate || '',
        city: pumpToEdit.city || '',
        mobile: pumpToEdit.mobile || '',
        gstin: pumpToEdit.gstin || '',
        address: pumpToEdit.address || '',
      });
    } else {
      setFormData({
        name: '',
        code: '',
        office: '',
        office_name: '',
        entry_mode: 'DETAILED_LTR_RATE',
        allows_cash_bundling: false,
        default_diesel_rate: '',
        city: '',
        mobile: '',
        gstin: '',
        address: '',
      });
    }
  }, [isOpen, pumpToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Fuel Pump / Station name is required.');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const payload = {
        ...formData,
        name: formData.name.trim(),
        code: formData.code.trim().toUpperCase(),
        office: formData.office || null,
        default_diesel_rate: parseFloat(formData.default_diesel_rate) || 0,
        allows_cash_bundling:
          formData.entry_mode === 'COMBINED_AMOUNT_ONLY' ? true : Boolean(formData.allows_cash_bundling),
      };
      const res = pumpToEdit?._id
        ? await fuelPumpService.updateFuelPump(pumpToEdit._id, payload)
        : await fuelPumpService.createFuelPump(payload);
      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save fuel pump.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`lr-modal-overlay ${isNested ? 'is-nested-modal' : ''}`}
      style={{ zIndex: isNested ? 10060 : 9999 }}
      onClick={onClose}
    >
      <div className="lr-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '560px' }}>
        <div className="lr-modal-header">
          <div className="header-icon-box" style={{ background: '#FEF3C7', color: '#D97706' }}>
            <Fuel size={18} />
          </div>
          <div>
            <h3 className="lr-modal-title">{pumpToEdit ? 'Edit Fuel Pump Master' : 'Register Fuel Pump'}</h3>
            <p className="lr-modal-sub">Map pump to Dispatch Office (Sanand/Khodiyar) &amp; Combined/Litre entry mode</p>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose}><X size={17} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="lr-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {error && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="console-grid-2">
              <div className="form-field-group">
                <label className="form-label">Fuel Pump Name <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input font-bold"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Munikrupa Petrol Pump"
                  required
                />
              </div>
              <div className="form-field-group">
                <label className="form-label">Short Code</label>
                <input
                  type="text"
                  className="form-input font-mono text-uppercase"
                  value={formData.code}
                  onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. MKP"
                />
              </div>
            </div>

            <div className="console-grid-2">
              <div className="form-field-group">
                <label className="form-label">Mapped Office (Zone)</label>
                <select
                  className="form-select font-bold"
                  value={formData.office}
                  onChange={e => {
                    const chosen = offices.find(o => o._id === e.target.value);
                    setFormData({ ...formData, office: e.target.value, office_name: chosen?.name || '' });
                  }}
                >
                  <option value="">-- Select Office (Sanand / Khodiyar) --</option>
                  {offices.map(o => (
                    <option key={o._id} value={o._id}>{o.name}{o.city ? ` (${o.city})` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="form-field-group">
                <label className="form-label">Billing / Entry Mode</label>
                <select
                  className="form-select font-bold"
                  value={formData.entry_mode}
                  onChange={e => setFormData({
                    ...formData,
                    entry_mode: e.target.value,
                    allows_cash_bundling: e.target.value === 'COMBINED_AMOUNT_ONLY' ? true : formData.allows_cash_bundling,
                  })}
                >
                  <option value="DETAILED_LTR_RATE">Litre × Rate (Standard Diesel)</option>
                  <option value="COMBINED_AMOUNT_ONLY">Combined Total ₹ (Munikrupa Mode — Diesel + Cash)</option>
                </select>
              </div>
            </div>

            <div className="console-grid-3">
              <div className="form-field-group">
                <label className="form-label">Default Rate (₹/L)</label>
                <input
                  type="number"
                  step="0.01"
                  className="form-input font-mono"
                  value={formData.default_diesel_rate}
                  onChange={e => setFormData({ ...formData, default_diesel_rate: e.target.value })}
                  placeholder="92.00"
                />
              </div>
              <div className="form-field-group">
                <label className="form-label">City</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.city}
                  onChange={e => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Sanand / Khodiyar"
                />
              </div>
              <div className="form-field-group">
                <label className="form-label">Contact Mobile</label>
                <input
                  type="text"
                  className="form-input font-mono"
                  value={formData.mobile}
                  onChange={e => setFormData({ ...formData, mobile: e.target.value })}
                  placeholder="98..."
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '8px 10px', fontSize: '0.75rem' }}>
              <input
                type="checkbox"
                id="chk-cash-bundle"
                checked={formData.allows_cash_bundling}
                onChange={e => setFormData({ ...formData, allows_cash_bundling: e.target.checked })}
              />
              <label htmlFor="chk-cash-bundle" style={{ cursor: 'pointer', fontWeight: 700, color: '#92400E', margin: 0 }}>
                Pump issues Driver Cash + Diesel together on 1 slip (enable later Diesel vs Cash breakup reconciliation)
              </label>
            </div>
          </div>

          <div className="lr-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-modal-submit" disabled={loading}>
              <CheckCircle2 size={15} />
              <span>{loading ? 'Saving...' : (pumpToEdit ? 'Update Pump' : 'Save Fuel Pump')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FuelPumpQuickModal;

