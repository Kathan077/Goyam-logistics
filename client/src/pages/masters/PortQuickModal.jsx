import React, { useState, useEffect } from 'react';
import { X, Anchor, AlertCircle, CheckCircle2 } from 'lucide-react';
import { locationService } from '../../services/master.service';
import '../opsModules.css';

export const PortQuickModal = ({
  isOpen,
  onClose,
  onSuccess,
  defaultTargetLabel = 'Port / Terminal',
  isNested = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    city: '',
    type: 'port',
    state: '',
    address: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setFormData({
      name: '',
      city: '',
      type: 'port',
      state: '',
      address: '',
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const cleanName = formData.name.trim();
    const inferredCity = formData.city.trim() || cleanName.replace(/\bport\b/i, '').trim() || cleanName;

    if (cleanName.length < 2) {
      setError('Port / Terminal name must be at least 2 characters.');
      return;
    }
    if (inferredCity.length < 2) {
      setError('City name must be at least 2 characters.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await locationService.createLocation({
        name: cleanName,
        city: inferredCity,
        type: formData.type || 'port',
        state: formData.state.trim(),
        address: formData.address.trim(),
      });
      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to save Port / Location.'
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
        style={{ maxWidth: '500px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              className="ops-modal-icon"
              style={{ background: '#ECFEFF', color: '#0E7490', border: '1.5px solid #A5F3FC' }}
            >
              <Anchor size={19} />
            </div>
            <div>
              <h2 className="ops-modal-title">Add {defaultTargetLabel}</h2>
              <p className="ops-modal-subtitle">
                Saves into Location Master for instant POL / POD selection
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

            <div className="ops-field">
              <label className="ops-label">Port / Terminal Name <span style={{ color: '#DC2626' }}>*</span></label>
              <input
                type="text"
                className="ops-input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Mundra Port / Hazira / Jebel Ali"
                required
                autoFocus
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="ops-field">
                <label className="ops-label">City <span style={{ color: '#DC2626' }}>*</span></label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  placeholder="e.g. Mundra / Dubai"
                />
              </div>
              <div className="ops-field">
                <label className="ops-label">Hub Type</label>
                <select
                  className="ops-select"
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <option value="port">Port Terminal</option>
                  <option value="ICD">ICD (Inland Container Depot)</option>
                  <option value="CFS">CFS (Container Freight Station)</option>
                  <option value="yard">Container Yard</option>
                </select>
              </div>
            </div>

            <div className="ops-field">
              <label className="ops-label">State / Country</label>
              <input
                type="text"
                className="ops-input"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                placeholder="e.g. Gujarat / UAE"
              />
            </div>

            <div className="ops-field">
              <label className="ops-label">Terminal / Gate Address</label>
              <input
                type="text"
                className="ops-input"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Optional terminal or gate details"
              />
            </div>
          </div>

          <div className="ops-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '12px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
            <button type="button" className="btn-pro-cancel" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn-pro-save" disabled={loading}>
              <CheckCircle2 size={15} />
              <span>{loading ? 'Saving...' : 'Save Port / Location'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PortQuickModal;

