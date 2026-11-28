import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import driverService from '../../services/driver.service';
import './drivers.css';

const initialFormState = {
  name: '',
  mobile: '',
  emergency_contact: '',
  blood_group: '',
  address: '',
  licence_number: '',
  licence_expiry: '',
  licence_type: 'HMV',
  rto_issue_authority: '',
  aadhaar_number: '',
  pan_number: '',
  carrier_type: 'OWN_FLEET',
  assigned_vehicle: '',
  experience_years: 0,
  status: 'AVAILABLE',
  bank_name: '',
  bank_account_no: '',
  bank_ifsc: '',
  upi_id: '',
  remarks: '',
  isActive: true,
};

export const DriverFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  driverToEdit = null,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState(initialFormState);

  useEffect(() => {
    if (driverToEdit) {
      setFormData({
        name: driverToEdit.name || '',
        mobile: driverToEdit.mobile || '',
        emergency_contact: driverToEdit.emergency_contact || '',
        blood_group: driverToEdit.blood_group || '',
        address: driverToEdit.address || '',
        licence_number: driverToEdit.licence_number || '',
        licence_expiry: driverToEdit.licence_expiry
          ? new Date(driverToEdit.licence_expiry).toISOString().slice(0, 10)
          : '',
        licence_type: driverToEdit.licence_type || 'HMV',
        rto_issue_authority: driverToEdit.rto_issue_authority || '',
        aadhaar_number: driverToEdit.aadhaar_number || '',
        pan_number: driverToEdit.pan_number || '',
        carrier_type: driverToEdit.carrier_type || 'OWN_FLEET',
        assigned_vehicle: driverToEdit.assigned_vehicle || '',
        experience_years: driverToEdit.experience_years || 0,
        status: driverToEdit.status || 'AVAILABLE',
        bank_name: driverToEdit.bank_name || '',
        bank_account_no: driverToEdit.bank_account_no || '',
        bank_ifsc: driverToEdit.bank_ifsc || '',
        upi_id: driverToEdit.upi_id || '',
        remarks: driverToEdit.remarks || '',
        isActive: driverToEdit.isActive !== false,
      });
    } else {
      setFormData(initialFormState);
    }
    setError(null);
  }, [driverToEdit, isOpen]);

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

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError('Driver full name is required.');
      return;
    }
    if (!formData.mobile.trim() || formData.mobile.trim().length < 10) {
      setError('Valid 10-digit driver mobile number is required.');
      return;
    }
    if (!formData.licence_number.trim()) {
      setError('Driver licence number is required.');
      return;
    }
    if (!formData.licence_expiry) {
      setError('Licence expiry date is required.');
      return;
    }

    try {
      setLoading(true);
      const res = driverToEdit?._id
        ? await driverService.updateDriver(driverToEdit._id, formData)
        : await driverService.createDriver(formData);

      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      console.error('Failed to save driver:', err);
      setError(err.response?.data?.message || err.message || 'Failed to save driver record.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="driver-modal-overlay" onClick={onClose}>
      <div className="driver-modal-content" onClick={(e) => e.stopPropagation()}>
        {/* White Header with Soft Radial Gradient */}
        <div className="driver-modal-header">
          <div className="driver-modal-header-left">
            <div className="driver-modal-header-icon">
              <User size={21} />
            </div>
            <div>
              <h3 className="driver-modal-title">
                {driverToEdit ? `Edit Driver — ${driverToEdit.name}` : 'Register New Driver'}
              </h3>
              <p className="driver-modal-subtitle">
                Commercial Fleet Pilot Profile • Personal, Licence, Duty &amp; Advance Remittance
              </p>
            </div>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose} title="Close (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* All Sections Visible Together in Single Scrollable Console */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="driver-modal-body">
            {error && (
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1.5px solid #FECACA',
                  color: '#DC2626',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  fontSize: '0.80rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* ── SECTION 01: PERSONAL & CONTACTS ── */}
            <div className="driver-section-card sec-orange">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill orange">
                    <User size={12} /> 01
                  </span>
                  <span>Personal Details &amp; Emergency Contact</span>
                </div>
                <span className="driver-section-hint">Basic pilot identity</span>
              </div>

              <div className="driver-form-grid-4">
                <div className="driver-field-group span-2">
                  <label className="driver-field-label">
                    <span>Driver Full Name <span className="req">*</span></span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Ramesh Kumar Yadav"
                    required
                    autoFocus
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Mobile (Primary) <span className="req">*</span></span>
                  </label>
                  <input
                    type="tel"
                    className="driver-input font-mono"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="10-digit mobile"
                    required
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Blood Group</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.blood_group}
                    onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
                  >
                    <option value="">-- Choose --</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Emergency Contact</span>
                  </label>
                  <input
                    type="tel"
                    className="driver-input font-mono"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    placeholder="Family / alt phone"
                  />
                </div>

                <div className="driver-field-group" style={{ gridColumn: 'span 3' }}>
                  <label className="driver-field-label">
                    <span>Permanent / Residential Address</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Transport Nagar, Kalamboli, Navi Mumbai, Maharashtra"
                  />
                </div>
              </div>
            </div>

            {/* ── SECTION 02: LICENCE & COMPLIANCE ── */}
            <div className="driver-section-card sec-blue">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill blue">
                    <ShieldCheck size={12} /> 02
                  </span>
                  <span>Licence, RTO &amp; KYC Compliance</span>
                </div>
                <span className="driver-section-hint">Mandatory verification docs</span>
              </div>

              <div className="driver-form-grid-3">
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Driving Licence No <span className="req">*</span></span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono font-bold"
                    value={formData.licence_number}
                    onChange={(e) => setFormData({ ...formData, licence_number: e.target.value.toUpperCase() })}
                    placeholder="e.g. MH1420110012345"
                    required
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Licence Expiry <span className="req">*</span></span>
                  </label>
                  <input
                    type="date"
                    className="driver-input font-mono"
                    value={formData.licence_expiry}
                    onChange={(e) => setFormData({ ...formData, licence_expiry: e.target.value })}
                    required
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Licence Category</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.licence_type}
                    onChange={(e) => setFormData({ ...formData, licence_type: e.target.value })}
                  >
                    <option value="HMV">HMV (Heavy Commercial)</option>
                    <option value="TRANS">TRANS (Transport Goods)</option>
                    <option value="TRAILER">TRAILER (Multi-Axle)</option>
                    <option value="HAZMAT">HAZMAT (Hazardous)</option>
                    <option value="LMV">LMV (Light Commercial)</option>
                  </select>
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>RTO Issuing Authority</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.rto_issue_authority}
                    onChange={(e) => setFormData({ ...formData, rto_issue_authority: e.target.value })}
                    placeholder="e.g. MH-14 Pimpri / GJ-01"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Aadhaar Card Number</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono"
                    value={formData.aadhaar_number}
                    onChange={(e) => setFormData({ ...formData, aadhaar_number: e.target.value.replace(/\D/g, '').slice(0, 12) })}
                    placeholder="12-digit Aadhaar"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>PAN Number</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono font-bold"
                    value={formData.pan_number}
                    onChange={(e) => setFormData({ ...formData, pan_number: e.target.value.toUpperCase().slice(0, 10) })}
                    placeholder="ABCDE1234F"
                  />
                </div>
              </div>
            </div>

            {/* ── SECTION 03: FLEET & DUTY ── */}
            <div className="driver-section-card sec-emerald">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill emerald">
                    <Truck size={12} /> 03
                  </span>
                  <span>Fleet Affiliation &amp; Duty Allocation</span>
                </div>
                <span className="driver-section-hint">Dispatch availability</span>
              </div>

              <div className="driver-form-grid-4">
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Fleet Affiliation</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.carrier_type}
                    onChange={(e) => setFormData({ ...formData, carrier_type: e.target.value })}
                  >
                    <option value="OWN_FLEET">Own Goyam Fleet</option>
                    <option value="MARKET_ATTACHED">Market / Attached</option>
                  </select>
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Assigned Vehicle #</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono font-bold"
                    value={formData.assigned_vehicle}
                    onChange={(e) => setFormData({ ...formData, assigned_vehicle: e.target.value.toUpperCase() })}
                    placeholder="e.g. GJ-01-AB-1234"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Experience (Yrs)</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    className="driver-input font-mono"
                    value={formData.experience_years}
                    onChange={(e) => setFormData({ ...formData, experience_years: parseInt(e.target.value, 10) || 0 })}
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Current Duty Status</span>
                  </label>
                  <select
                    className="driver-select font-bold"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="AVAILABLE">AVAILABLE (Ready)</option>
                    <option value="ON_TRIP">ON_TRIP (Dispatched)</option>
                    <option value="ON_LEAVE">ON_LEAVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ── SECTION 04: BANK & ADVANCES ── */}
            <div className="driver-section-card sec-purple">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill purple">
                    <CreditCard size={12} /> 04
                  </span>
                  <span>Bank Settlement, UPI &amp; Notes</span>
                </div>
                <span className="driver-section-hint">Diesel &amp; trip advance payouts</span>
              </div>

              <div className="driver-form-grid-4">
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>UPI ID (GPay/PhonePe)</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono"
                    value={formData.upi_id}
                    onChange={(e) => setFormData({ ...formData, upi_id: e.target.value.trim() })}
                    placeholder="9876543210@okaxis"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Bank Name</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    placeholder="SBI / HDFC Bank"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Bank Account No</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono"
                    value={formData.bank_account_no}
                    onChange={(e) => setFormData({ ...formData, bank_account_no: e.target.value })}
                    placeholder="Account Number"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>IFSC Code</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono font-bold"
                    value={formData.bank_ifsc}
                    onChange={(e) => setFormData({ ...formData, bank_ifsc: e.target.value.toUpperCase() })}
                    placeholder="SBIN0001234"
                  />
                </div>

                <div className="driver-field-group full-width">
                  <label className="driver-field-label">
                    <span>Notes / Internal Remarks</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    placeholder="Special endorsements, routes or advance settlement notes"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="driver-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="submit"
                className="btn-modal-save"
                disabled={loading}
                title="Save Driver (F2)"
              >
                <CheckCircle2 size={16} />
                <span>{loading ? 'Saving...' : driverToEdit ? 'Update Driver' : 'Register Driver'}</span>
                <kbd
                  style={{
                    background: 'rgba(255,255,255,0.25)',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    marginLeft: '4px',
                  }}
                >
                  F2
                </kbd>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DriverFormModal;
