import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  FileText
} from 'lucide-react';
import driverService from '../../services/driver.service';

export const DriverFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  driverToEdit = null,
}) => {
  const [activeTab, setActiveTab] = useState('personal'); // 'personal' | 'licence' | 'fleet' | 'bank'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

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

  const [formData, setFormData] = useState(initialFormState);

  // Populate data when editing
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
    setActiveTab('personal');
  }, [driverToEdit, isOpen]);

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

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError(null);

    // Validation
    if (!formData.name.trim()) {
      setError('Driver full name is required.');
      setActiveTab('personal');
      return;
    }
    if (!formData.mobile.trim() || formData.mobile.trim().length < 10) {
      setError('Valid 10-digit driver mobile number is required.');
      setActiveTab('personal');
      return;
    }
    if (!formData.licence_number.trim()) {
      setError('Driver licence number is required.');
      setActiveTab('licence');
      return;
    }
    if (!formData.licence_expiry) {
      setError('Licence expiry date is required.');
      setActiveTab('licence');
      return;
    }

    try {
      setLoading(true);
      let res;
      if (driverToEdit?._id) {
        res = await driverService.updateDriver(driverToEdit._id, formData);
      } else {
        res = await driverService.createDriver(formData);
      }

      const saved = res?.data || res;
      if (onSuccess) {
        onSuccess(saved);
      }
      onClose();
    } catch (err) {
      console.error('Failed to save driver:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to save driver record.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="driver-modal-overlay" onClick={onClose}>
      <div className="driver-modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="driver-modal-header">
          <div className="driver-modal-header-left">
            <div className="driver-modal-header-icon">
              <User size={20} />
            </div>
            <div>
              <h3 className="driver-modal-title">
                {driverToEdit ? `Edit Driver — ${driverToEdit.name}` : 'Register New Driver'}
              </h3>
              <p className="driver-modal-subtitle">
                Commercial Fleet Pilot Profile • Driving Licence &amp; Advance Remittance
              </p>
            </div>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose} title="Close (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="driver-modal-tabs">
          <button
            type="button"
            className={`driver-tab-btn ${activeTab === 'personal' ? 'active' : ''}`}
            onClick={() => setActiveTab('personal')}
          >
            <User size={14} />
            <span>1. Personal &amp; Contacts</span>
          </button>
          <button
            type="button"
            className={`driver-tab-btn ${activeTab === 'licence' ? 'active' : ''}`}
            onClick={() => setActiveTab('licence')}
          >
            <ShieldCheck size={14} />
            <span>2. Licence &amp; Compliance</span>
          </button>
          <button
            type="button"
            className={`driver-tab-btn ${activeTab === 'fleet' ? 'active' : ''}`}
            onClick={() => setActiveTab('fleet')}
          >
            <Truck size={14} />
            <span>3. Fleet &amp; Duty</span>
          </button>
          <button
            type="button"
            className={`driver-tab-btn ${activeTab === 'bank' ? 'active' : ''}`}
            onClick={() => setActiveTab('bank')}
          >
            <CreditCard size={14} />
            <span>4. Bank &amp; Advances</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="driver-modal-body">
            {error && (
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  fontSize: '0.80rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '16px',
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* TAB 1: PERSONAL & CONTACTS */}
            {activeTab === 'personal' && (
              <div className="driver-form-grid-2">
                <div className="driver-field-group">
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
                    <span>Mobile Number (Primary) <span className="req">*</span></span>
                  </label>
                  <input
                    type="tel"
                    className="driver-input font-mono"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="10-digit mobile number"
                    required
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Emergency Contact / Alt Phone</span>
                  </label>
                  <input
                    type="tel"
                    className="driver-input font-mono"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    placeholder="Family or alternate contact"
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
                    <option value="">-- Choose Blood Group --</option>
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

                <div className="driver-field-group full-width">
                  <label className="driver-field-label">
                    <span>Permanent / Residential Address</span>
                  </label>
                  <textarea
                    rows={2}
                    className="driver-textarea"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Transport Nagar, Kalamboli, Navi Mumbai, Maharashtra"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: LICENCE & COMPLIANCE */}
            {activeTab === 'licence' && (
              <div className="driver-form-grid-2">
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Driving Licence Number <span className="req">*</span></span>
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
                    <span>Licence Expiry Date <span className="req">*</span></span>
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
                    <span>Licence Category / Badge</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.licence_type}
                    onChange={(e) => setFormData({ ...formData, licence_type: e.target.value })}
                  >
                    <option value="HMV">HMV (Heavy Commercial Vehicle)</option>
                    <option value="TRANS">TRANS (Transport Goods)</option>
                    <option value="TRAILER">TRAILER (Multi-Axle Articulated)</option>
                    <option value="HAZMAT">HAZMAT (Hazardous Cargo)</option>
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
                    placeholder="e.g. MH-14 Pimpri-Chinchwad / GJ-01"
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
                    placeholder="12-digit Aadhaar number"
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
            )}

            {/* TAB 3: FLEET & DUTY */}
            {activeTab === 'fleet' && (
              <div className="driver-form-grid-2">
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Carrier / Fleet Affiliation</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.carrier_type}
                    onChange={(e) => setFormData({ ...formData, carrier_type: e.target.value })}
                  >
                    <option value="OWN_FLEET">Own Goyam Fleet (Company Driver)</option>
                    <option value="MARKET_ATTACHED">Market / Attached Driver</option>
                  </select>
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Assigned Vehicle Number</span>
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
                    <span>Years of Driving Experience</span>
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
                    <option value="AVAILABLE">AVAILABLE (Ready for Dispatch)</option>
                    <option value="ON_TRIP">ON_TRIP (Currently Dispatched)</option>
                    <option value="ON_LEAVE">ON_LEAVE (Temporary Leave)</option>
                    <option value="INACTIVE">INACTIVE (Not in Active Service)</option>
                  </select>
                </div>
              </div>
            )}

            {/* TAB 4: BANK & ADVANCES */}
            {activeTab === 'bank' && (
              <div className="driver-form-grid-2">
                <div className="driver-field-group full-width">
                  <label className="driver-field-label">
                    <span>UPI ID / PhonePe / GPay (For Diesel &amp; Trip Advances)</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono"
                    value={formData.upi_id}
                    onChange={(e) => setFormData({ ...formData, upi_id: e.target.value.trim() })}
                    placeholder="e.g. 9876543210@paytm / driver@okaxis"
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
                    placeholder="State Bank of India / HDFC"
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Bank Account Number</span>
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

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Notes / Internal Remarks</span>
                  </label>
                  <input
                    type="text"
                    className="driver-input"
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    placeholder="Special endorsements or notes"
                  />
                </div>
              </div>
            )}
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
