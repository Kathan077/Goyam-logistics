import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
  X,
  User,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Plus,
  FileText,
  Building2
} from 'lucide-react';
import driverService from '../../services/driver.service';
import vehicleService from '../../services/vehicle.service';
import SelectWithOther from '../../components/common/SelectWithOther';
import YearWiseDocumentsPanel, { formatDocDateInput } from '../../components/common/YearWiseDocumentsPanel';
import './drivers.css';

const LazyVehicleFormModal = lazy(() => import('./VehicleFormModal'));

const DRIVER_DOC_OPTIONS = [
  { value: 'LICENCE', label: 'Driving Licence (DL)' },
  { value: 'AADHAAR', label: 'Aadhaar Card' },
  { value: 'PAN', label: 'PAN Card' },
  { value: 'POLICE_VERIFICATION', label: 'Police Verification Certificate' },
  { value: 'MEDICAL_FITNESS', label: 'Medical / Eye Fitness' },
  { value: 'BANK_PASSBOOK', label: 'Bank Passbook / Cheque' },
  { value: 'OTHER', label: 'Other Driver Doc' },
];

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
  owner_company: '',
  owner_company_name: '',
  assigned_vehicle_id: '',
  assigned_vehicle: '',
  experience_years: 0,
  status: 'AVAILABLE',
  bank_name: '',
  bank_account_no: '',
  bank_ifsc: '',
  upi_id: '',
  remarks: '',
  documents: [],
  isActive: true,
};

export const DriverFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  driverToEdit = null,
  isNested = false,
  allowQuickVehicle = true,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState(initialFormState);
  const [vehicles, setVehicles] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [manualVehicleMode, setManualVehicleMode] = useState(false);
  const [showQuickVehicleModal, setShowQuickVehicleModal] = useState(false);
  const [pendingFiles, setPendingFiles] = useState({});
  const [uploadingDocId, setUploadingDocId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadReferences = async () => {
      try {
        const [vehRes, compRes] = await Promise.all([
          vehicleService.getVehicles({ limit: 500 }).catch(() => ({ data: [] })),
          vehicleService.getCompanies().catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        const vList = Array.isArray(vehRes?.data?.vehicles)
          ? vehRes.data.vehicles
          : Array.isArray(vehRes?.data)
          ? vehRes.data
          : [];
        const cList = Array.isArray(compRes?.data)
          ? compRes.data
          : Array.isArray(compRes)
          ? compRes
          : [];
        setVehicles(vList);
        setCompanies(cList);
      } catch (err) {
        console.warn('Error loading vehicles/companies in driver modal:', err);
      }
    };

    loadReferences();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setPendingFiles({});
    setUploadingDocId('');

    if (driverToEdit) {
      const linkedVehicleId =
        typeof driverToEdit.assigned_vehicle_id === 'object'
          ? driverToEdit.assigned_vehicle_id?._id || ''
          : driverToEdit.assigned_vehicle_id || '';
      const linkedVehicleNum =
        (typeof driverToEdit.assigned_vehicle_id === 'object' &&
          driverToEdit.assigned_vehicle_id?.vehicle_number) ||
        driverToEdit.assigned_vehicle ||
        '';
      const compId =
        typeof driverToEdit.owner_company === 'object'
          ? driverToEdit.owner_company?._id || ''
          : driverToEdit.owner_company || '';

      setManualVehicleMode(Boolean(!linkedVehicleId && linkedVehicleNum));

      setFormData({
        name: driverToEdit.name || '',
        mobile: driverToEdit.mobile || '',
        emergency_contact: driverToEdit.emergency_contact || '',
        blood_group: driverToEdit.blood_group || '',
        address: driverToEdit.address || '',
        licence_number: driverToEdit.licence_number || '',
        licence_expiry: formatDocDateInput(driverToEdit.licence_expiry),
        licence_type: driverToEdit.licence_type || 'HMV',
        rto_issue_authority: driverToEdit.rto_issue_authority || '',
        aadhaar_number: driverToEdit.aadhaar_number || '',
        pan_number: driverToEdit.pan_number || '',
        carrier_type: driverToEdit.carrier_type || 'OWN_FLEET',
        owner_company: compId,
        owner_company_name:
          (typeof driverToEdit.owner_company === 'object' && driverToEdit.owner_company?.name) ||
          driverToEdit.owner_company_name ||
          '',
        assigned_vehicle_id: linkedVehicleId,
        assigned_vehicle: linkedVehicleNum,
        experience_years: driverToEdit.experience_years || 0,
        status: driverToEdit.status || 'AVAILABLE',
        bank_name: driverToEdit.bank_name || '',
        bank_account_no: driverToEdit.bank_account_no || '',
        bank_ifsc: driverToEdit.bank_ifsc || '',
        upi_id: driverToEdit.upi_id || '',
        remarks: driverToEdit.remarks || '',
        documents: Array.isArray(driverToEdit.documents)
          ? driverToEdit.documents.map((d, idx) => ({
              ...d,
              doc_id: d.doc_id || d._id || `DDOC-${idx}-${Date.now()}`,
              issue_date: formatDocDateInput(d.issue_date),
              expiry_date: formatDocDateInput(d.expiry_date),
            }))
          : [],
        isActive: driverToEdit.isActive !== false,
      });
    } else {
      setManualVehicleMode(false);
      setFormData(initialFormState);
    }
    setError(null);
  }, [driverToEdit, isOpen]);

  useEffect(() => {
    if (!isOpen || showQuickVehicleModal) return;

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
  }, [isOpen, showQuickVehicleModal, formData]);

  if (!isOpen) return null;

  const handleVehicleSelectChange = (e) => {
    const val = e.target.value;
    if (val === '__MANUAL__') {
      setManualVehicleMode(true);
      setFormData((prev) => ({
        ...prev,
        assigned_vehicle_id: '',
      }));
      return;
    }

    setManualVehicleMode(false);
    if (!val) {
      setFormData((prev) => ({
        ...prev,
        assigned_vehicle_id: '',
        assigned_vehicle: '',
      }));
      return;
    }

    const veh = vehicles.find((v) => v._id === val);
    setFormData((prev) => ({
      ...prev,
      assigned_vehicle_id: val,
      assigned_vehicle: veh?.vehicle_number || prev.assigned_vehicle,
      owner_company:
        prev.owner_company ||
        (typeof veh?.owner_company === 'object' ? veh.owner_company?._id : veh?.owner_company) ||
        '',
      owner_company_name:
        prev.owner_company_name ||
        veh?.owner_company_name ||
        veh?.owner_company?.name ||
        '',
    }));
  };

  const handleQuickVehicleCreated = (createdVeh) => {
    const vObj = createdVeh?.data || createdVeh;
    if (!vObj?._id) return;
    setVehicles((prev) => {
      const exists = prev.some((v) => v._id === vObj._id);
      return exists ? prev.map((v) => (v._id === vObj._id ? vObj : v)) : [vObj, ...prev];
    });
    setManualVehicleMode(false);
    setFormData((prev) => ({
      ...prev,
      assigned_vehicle_id: vObj._id,
      assigned_vehicle: vObj.vehicle_number || '',
      owner_company:
        prev.owner_company ||
        (typeof vObj.owner_company === 'object' ? vObj.owner_company?._id : vObj.owner_company) ||
        '',
      owner_company_name:
        prev.owner_company_name || vObj.owner_company_name || vObj.owner_company?.name || '',
    }));
  };

  const handleDocumentsChange = (updatedDocs) => {
    setFormData((prev) => {
      const next = { ...prev, documents: updatedDocs };
      const dlDocs = updatedDocs.filter(
        (d) => String(d.doc_type || '').toUpperCase() === 'LICENCE' && d.expiry_date
      );
      if (dlDocs.length > 0) {
        dlDocs.sort((a, b) => new Date(b.expiry_date) - new Date(a.expiry_date));
        next.licence_expiry = formatDocDateInput(dlDocs[0].expiry_date);
      }
      return next;
    });
  };

  const handleDocFileSelect = async (docRow, file) => {
    if (!file) return;
    if (driverToEdit?._id) {
      try {
        setUploadingDocId(docRow.doc_id);
        const fd = new FormData();
        fd.append('doc_id', docRow.doc_id);
        fd.append('doc_year', docRow.doc_year || '');
        fd.append('doc_type', docRow.doc_type || 'OTHER');
        fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
        if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
        if (docRow.expiry_date) fd.append('expiry_date', docRow.expiry_date);
        if (docRow.remarks) fd.append('remarks', docRow.remarks);
        fd.append('document', file);

        const res = await driverService.uploadDocument(driverToEdit._id, fd);
        const updatedDrv = res?.data || res;
        if (updatedDrv?.documents) {
          setFormData((prev) => ({
            ...prev,
            documents: updatedDrv.documents.map((d, idx) => ({
              ...d,
              doc_id: d.doc_id || d._id || `DDOC-${idx}-${Date.now()}`,
              issue_date: formatDocDateInput(d.issue_date),
              expiry_date: formatDocDateInput(d.expiry_date),
            })),
            licence_expiry: formatDocDateInput(updatedDrv.licence_expiry) || prev.licence_expiry,
          }));
        }
      } catch (err) {
        setError(err?.response?.data?.message || err.message || 'Failed to upload document');
      } finally {
        setUploadingDocId('');
      }
    } else {
      setPendingFiles((prev) => ({ ...prev, [docRow.doc_id]: file }));
    }
  };

  const handleRemoveDoc = async (docRow) => {
    if (pendingFiles[docRow.doc_id]) {
      setPendingFiles((prev) => {
        const copy = { ...prev };
        delete copy[docRow.doc_id];
        return copy;
      });
    }
    if (driverToEdit?._id && docRow.file_url) {
      try {
        await driverService.removeDocument(driverToEdit._id, docRow.doc_id);
      } catch (err) {
        console.warn('Error removing driver doc:', err);
      }
    }
    setFormData((prev) => ({
      ...prev,
      documents: (prev.documents || []).filter((d) => d.doc_id !== docRow.doc_id),
    }));
  };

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
      const payload = {
        ...formData,
        assigned_vehicle_id: formData.assigned_vehicle_id || null,
        owner_company: formData.owner_company || null,
        documents: (formData.documents || []).map((d) => ({
          doc_id: d.doc_id,
          doc_year: d.doc_year || '',
          doc_type: d.doc_type || 'OTHER',
          doc_label: d.doc_label || d.doc_type || 'Document',
          file_url: d.file_url || '',
          file_name: d.file_name || '',
          mime_type: d.mime_type || '',
          issue_date: d.issue_date || null,
          expiry_date: d.expiry_date || null,
          remarks: d.remarks || '',
        })),
      };

      const res = driverToEdit?._id
        ? await driverService.updateDriver(driverToEdit._id, payload)
        : await driverService.createDriver(payload);

      let saved = res?.data || res;

      // Upload queued files on newly created driver
      const pendingList = Object.entries(pendingFiles).filter(([, f]) => Boolean(f));
      if (saved?._id && pendingList.length > 0) {
        for (const [docId, file] of pendingList) {
          const docRow = (formData.documents || []).find((d) => d.doc_id === docId);
          if (!docRow) continue;
          const fd = new FormData();
          fd.append('doc_id', docRow.doc_id);
          fd.append('doc_year', docRow.doc_year || '');
          fd.append('doc_type', docRow.doc_type || 'OTHER');
          fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
          if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
          if (docRow.expiry_date) fd.append('expiry_date', docRow.expiry_date);
          if (docRow.remarks) fd.append('remarks', docRow.remarks);
          fd.append('document', file);

          const upRes = await driverService.uploadDocument(saved._id, fd);
          saved = upRes?.data || saved;
        }
      }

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
    <div
      className={`driver-modal-overlay ${isNested ? 'is-nested-modal' : ''}`}
      onClick={onClose}
    >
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
                  <SelectWithOther
                    className="driver-select"
                    value={formData.blood_group}
                    onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
                    inputPlaceholder="e.g. A1+"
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
                  </SelectWithOther>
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
                  <SelectWithOther
                    className="driver-select"
                    value={formData.licence_type}
                    onChange={(e) => setFormData({ ...formData, licence_type: e.target.value })}
                    inputPlaceholder="Type licence category..."
                    uppercase
                  >
                    <option value="HMV">HMV (Heavy Commercial)</option>
                    <option value="TRANS">TRANS (Transport Goods)</option>
                    <option value="TRAILER">TRAILER (Multi-Axle)</option>
                    <option value="HAZMAT">HAZMAT (Hazardous)</option>
                    <option value="LMV">LMV (Light Commercial)</option>
                  </SelectWithOther>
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
                    <span>Operating Company</span>
                  </label>
                  <select
                    className="driver-select"
                    value={formData.owner_company}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const comp = companies.find((c) => c._id === cid);
                      setFormData((prev) => ({
                        ...prev,
                        owner_company: cid,
                        owner_company_name: comp?.name || '',
                      }));
                    }}
                  >
                    <option value="">-- Any / General Fleet --</option>
                    {companies.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="driver-field-group span-2">
                  <label className="driver-field-label">
                    <span>Assigned Vehicle (Two-Way Linked)</span>
                  </label>
                  <div className="driver-assign-row">
                    <select
                      className="driver-select font-mono font-bold"
                      value={manualVehicleMode ? '__MANUAL__' : formData.assigned_vehicle_id}
                      onChange={handleVehicleSelectChange}
                    >
                      <option value="">-- Unassigned / Select Vehicle --</option>
                      {vehicles.map((veh) => {
                        const drvLabel =
                          veh.assigned_driver?.name || veh.assigned_driver_name || '';
                        return (
                          <option key={veh._id} value={veh._id}>
                            {veh.vehicle_number} ({veh.truck_size || '40 ft'})
                            {veh.owner_company_code ? ` • ${veh.owner_company_code}` : ''}
                            {drvLabel && veh._id !== formData.assigned_vehicle_id
                              ? ` [Driver: ${drvLabel}]`
                              : ''}
                          </option>
                        );
                      })}
                      <option value="__MANUAL__">Other / Unlisted Vehicle Number...</option>
                    </select>

                    {allowQuickVehicle && (
                      <button
                        type="button"
                        className="btn-driver-quick-add"
                        onClick={() => setShowQuickVehicleModal(true)}
                        title="Register a new vehicle and link it to this driver"
                      >
                        <Plus size={13} />
                        <span>New Vehicle</span>
                      </button>
                    )}
                  </div>

                  {manualVehicleMode && (
                    <input
                      type="text"
                      className="driver-input font-mono font-bold"
                      style={{ marginTop: '6px' }}
                      value={formData.assigned_vehicle}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          assigned_vehicle_id: '',
                          assigned_vehicle: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="Type unlisted vehicle plate e.g. GJ-12-AB-1234"
                    />
                  )}
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Fleet Affiliation</span>
                  </label>
                  <SelectWithOther
                    className="driver-select"
                    value={formData.carrier_type}
                    onChange={(e) => setFormData({ ...formData, carrier_type: e.target.value })}
                    inputPlaceholder="Type affiliation..."
                  >
                    <option value="OWN_FLEET">Own Goyam Fleet</option>
                    <option value="MARKET_ATTACHED">Market / Attached</option>
                  </SelectWithOther>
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

            {/* ── SECTION 05: YEAR-WISE DOCUMENTS & VALIDATION ── */}
            <div className="driver-section-card">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill orange">
                    <FileText size={12} /> 05
                  </span>
                  <span>Year-Wise KYC Documents &amp; Validation Dates</span>
                </div>
                <span className="driver-section-hint">DL expiry syncs automatically</span>
              </div>

              <YearWiseDocumentsPanel
                title="Driver Compliance Documents (PDF / Image + Validation Date)"
                documents={formData.documents}
                onChangeDocuments={handleDocumentsChange}
                docTypeOptions={DRIVER_DOC_OPTIONS}
                pendingFiles={pendingFiles}
                onFileSelect={handleDocFileSelect}
                onRemoveDoc={handleRemoveDoc}
                uploadingDocId={uploadingDocId}
              />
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

      {/* Nested Quick-Add Vehicle Modal */}
      {showQuickVehicleModal && (
        <Suspense fallback={null}>
          <LazyVehicleFormModal
            isOpen={showQuickVehicleModal}
            isNested={true}
            allowQuickDriver={false}
            defaultDriverId={driverToEdit?._id || ''}
            onClose={() => setShowQuickVehicleModal(false)}
            onSuccess={handleQuickVehicleCreated}
          />
        </Suspense>
      )}
    </div>
  );
};

export default DriverFormModal;
