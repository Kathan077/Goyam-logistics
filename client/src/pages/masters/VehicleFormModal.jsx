import React, { useState, useEffect } from 'react';
import {
  X,
  Truck,
  ShieldCheck,
  Calendar,
  AlertCircle,
  CheckCircle2,
  FileText,
  Building2
} from 'lucide-react';
import vehicleService from '../../services/vehicle.service';

export const VehicleFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  vehicleToEdit = null,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const initialFormState = {
    vehicle_number: '',
    truck_size: '40 ft',
    type: 'Own',
    transporter_name: '',
    insurance_expiry: '',
    fitness_expiry: '',
    permit_expiry: '',
    puc_expiry: '',
    isActive: true,
  };

  const [formData, setFormData] = useState(initialFormState);

  // Populate data when editing
  useEffect(() => {
    if (vehicleToEdit) {
      setFormData({
        vehicle_number: vehicleToEdit.vehicle_number || '',
        truck_size: vehicleToEdit.truck_size || '40 ft',
        type: vehicleToEdit.type || vehicleToEdit.ownership_type || 'Own',
        transporter_name: vehicleToEdit.transporter_name || '',
        insurance_expiry: vehicleToEdit.insurance_expiry
          ? new Date(vehicleToEdit.insurance_expiry).toISOString().slice(0, 10)
          : '',
        fitness_expiry: vehicleToEdit.fitness_expiry
          ? new Date(vehicleToEdit.fitness_expiry).toISOString().slice(0, 10)
          : '',
        permit_expiry: vehicleToEdit.permit_expiry
          ? new Date(vehicleToEdit.permit_expiry).toISOString().slice(0, 10)
          : '',
        puc_expiry: vehicleToEdit.puc_expiry
          ? new Date(vehicleToEdit.puc_expiry).toISOString().slice(0, 10)
          : '',
        isActive: vehicleToEdit.isActive !== false,
      });
    } else {
      setFormData(initialFormState);
    }
    setError(null);
  }, [vehicleToEdit, isOpen]);

  // Keyboard shortcut listener (F2 to save, Esc to close)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit(e);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, formData]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    // Validation
    const cleanNumber = formData.vehicle_number.trim().toUpperCase();
    if (!cleanNumber || cleanNumber.length < 4) {
      setError('Please enter a valid vehicle registration number (min 4 characters).');
      return;
    }

    if (formData.type === 'Market' && !formData.transporter_name.trim()) {
      setError('Transporter / Vendor name is required for Market vehicles.');
      return;
    }

    try {
      setLoading(true);

      const payload = {
        vehicle_number: cleanNumber,
        truck_size: formData.truck_size,
        type: formData.type,
        transporter_name: formData.type === 'Market' ? formData.transporter_name.trim() : '',
        insurance_expiry: formData.insurance_expiry || null,
        fitness_expiry: formData.fitness_expiry || null,
        permit_expiry: formData.permit_expiry || null,
        puc_expiry: formData.puc_expiry || null,
        isActive: formData.isActive,
      };

      if (vehicleToEdit?._id) {
        await vehicleService.updateVehicle(vehicleToEdit._id, payload);
      } else {
        await vehicleService.createVehicle(payload);
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error('Save vehicle error:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to save vehicle.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vehicle-modal-overlay" onClick={onClose}>
      <div className="vehicle-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="vehicle-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: '#FFF7ED',
                color: '#EA580C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Truck size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0F172A' }}>
                {vehicleToEdit ? 'Edit Vehicle Profile' : 'Register New Vehicle'}
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                {vehicleToEdit ? `Updating specs for ${vehicleToEdit.vehicle_number}` : 'Add Own Fleet or Market truck to roster'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#F1F5F9',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748B',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit}>
          <div className="vehicle-modal-body">
            {error && (
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  color: '#991B1B',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* Vehicle Number & Truck Size */}
            <div className="vehicle-grid-2">
              <div className="vehicle-form-group">
                <label className="vehicle-form-label">
                  Vehicle Registration No *
                </label>
                <input
                  type="text"
                  name="vehicle_number"
                  value={formData.vehicle_number}
                  onChange={handleChange}
                  placeholder="e.g. MH04AB9999"
                  className="vehicle-form-input font-mono"
                  style={{ textTransform: 'uppercase', fontWeight: 700 }}
                  required
                />
              </div>

              <div className="vehicle-form-group">
                <label className="vehicle-form-label">Truck Physical Size *</label>
                <select
                  name="truck_size"
                  value={formData.truck_size}
                  onChange={handleChange}
                  className="vehicle-form-input"
                >
                  <option value="40 ft">40 ft (Holds 1x40ft or 2x20ft)</option>
                  <option value="20 ft">20 ft (Holds 1x20ft)</option>
                </select>
              </div>
            </div>

            {/* Ownership Type & Transporter */}
            <div className="vehicle-grid-2">
              <div className="vehicle-form-group">
                <label className="vehicle-form-label">Ownership Type *</label>
                <select
                  name="type"
                  value={formData.type}
                  onChange={handleChange}
                  className="vehicle-form-input"
                >
                  <option value="Own">Own Goyam Fleet</option>
                  <option value="Market">Market / Hired Truck</option>
                </select>
              </div>

              {formData.type === 'Market' && (
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label">Transporter / Vendor Name *</label>
                  <input
                    type="text"
                    name="transporter_name"
                    value={formData.transporter_name}
                    onChange={handleChange}
                    placeholder="e.g. Balaji Roadlines"
                    className="vehicle-form-input"
                    required={formData.type === 'Market'}
                  />
                </div>
              )}
            </div>

            {/* RTO Document Expirations Section */}
            <div
              style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={18} color="#EA580C" />
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0F172A' }}>
                  RTO Compliance Expiration Dates
                </span>
              </div>

              <div className="vehicle-grid-2">
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ fontSize: '0.72rem' }}>
                    Insurance Expiry
                  </label>
                  <input
                    type="date"
                    name="insurance_expiry"
                    value={formData.insurance_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input"
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ fontSize: '0.72rem' }}>
                    Fitness Expiry
                  </label>
                  <input
                    type="date"
                    name="fitness_expiry"
                    value={formData.fitness_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input"
                  />
                </div>
              </div>

              <div className="vehicle-grid-2">
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ fontSize: '0.72rem' }}>
                    National / State Permit Expiry
                  </label>
                  <input
                    type="date"
                    name="permit_expiry"
                    value={formData.permit_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input"
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ fontSize: '0.72rem' }}>
                    PUC (Pollution) Expiry
                  </label>
                  <input
                    type="date"
                    name="puc_expiry"
                    value={formData.puc_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input"
                  />
                </div>
              </div>
            </div>

            {/* Active Status Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
              <input
                type="checkbox"
                id="vehicle-is-active"
                name="isActive"
                checked={formData.isActive}
                onChange={handleChange}
                style={{ width: '18px', height: '18px', accentColor: '#EA580C', cursor: 'pointer' }}
              />
              <label
                htmlFor="vehicle-is-active"
                style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1E293B', cursor: 'pointer' }}
              >
                Active Status (Eligible for trip dispatch & LR assignment)
              </label>
            </div>
          </div>

          {/* Footer */}
          <div className="vehicle-modal-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#475569',
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '9px 22px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                color: '#FFFFFF',
                fontSize: '0.84rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(234, 88, 12, 0.25)',
              }}
            >
              {loading ? (
                <span>Saving...</span>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  <span>{vehicleToEdit ? 'Save Changes' : 'Register Vehicle'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VehicleFormModal;

