import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  X,
  Truck,
  ShieldCheck,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Building2,
  User,
  UserPlus
} from 'lucide-react';
import vehicleService from '../../services/vehicle.service';
import driverService from '../../services/driver.service';
import SelectWithOther from '../../components/common/SelectWithOther';
import YearWiseDocumentsPanel, { formatDocDateInput } from '../../components/common/YearWiseDocumentsPanel';

const LazyDriverFormModal = lazy(() => import('./DriverFormModal'));

const VEHICLE_DOC_OPTIONS = [
  { value: 'INSURANCE', label: 'Motor Insurance Policy' },
  { value: 'FITNESS', label: 'RTO Fitness Certificate' },
  { value: 'PERMIT', label: 'National / State Permit' },
  { value: 'PUC', label: 'PUC Emission Certificate' },
  { value: 'RC_BOOK', label: 'RC Book / Registration' },
  { value: 'ROAD_TAX', label: 'Road Tax / Green Tax' },
  { value: 'OTHER', label: 'Other Compliance Doc' },
];

const toDateInputValue = (val) => formatDocDateInput(val);

export const VehicleFormModal = ({
  isOpen,
  onClose,
  onSuccess,
  vehicleToEdit = null,
  isNested = false,
  allowQuickDriver = true,
  defaultDriverId = '',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [ownershipOption, setOwnershipOption] = useState('Own');
  const [customOwnershipType, setCustomOwnershipType] = useState('');
  const [pendingFiles, setPendingFiles] = useState({});
  const [uploadingDocId, setUploadingDocId] = useState('');
  const [showQuickDriverModal, setShowQuickDriverModal] = useState(false);

  const initialFormState = {
    vehicle_number: '',
    truck_size: '40 ft',
    type: 'Own',
    transporter_name: '',
    owner_company: '',
    owner_company_name: '',
    owner_company_code: '',
    owner_company_type: '',
    owner_company_gstin: '',
    owner_details: '',
    assigned_driver: '',
    assigned_driver_name: '',
    assigned_driver_mobile: '',
    insurance_expiry: '',
    fitness_expiry: '',
    permit_expiry: '',
    puc_expiry: '',
    documents: [],
    isActive: true,
  };

  const [formData, setFormData] = useState(initialFormState);

  // Load operating companies & active drivers when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadReferences = async () => {
      try {
        const [compRes, drvRes] = await Promise.all([
          vehicleService.getCompanies().catch(() => ({ data: [] })),
          driverService.getDrivers({ limit: 500 }).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;

        const compList = Array.isArray(compRes?.data)
          ? compRes.data
          : Array.isArray(compRes)
          ? compRes
          : [];
        const drvList = Array.isArray(drvRes?.data?.drivers)
          ? drvRes.data.drivers
          : Array.isArray(drvRes?.data)
          ? drvRes.data
          : [];

        setCompanies(compList);
        setDrivers(drvList);

        // If creating fresh vehicle with no ownership chosen yet and companies loaded, preselect first operating company
        if (!vehicleToEdit && compList.length > 0) {
          setFormData((prev) => {
            if (prev.owner_company || prev.type === 'Market') return prev;
            const c = compList[0];
            setOwnershipOption(`COMPANY:${c._id}`);
            return {
              ...prev,
              type: 'Own',
              owner_company: c._id,
              owner_company_name: c.name || '',
              owner_company_code: c.code || '',
              owner_company_type: c.type || '',
              owner_company_gstin: c.gstin || '',
              transporter_name: c.name || '',
            };
          });
        }
      } catch (err) {
        console.error('Error loading vehicle modal references:', err);
      }
    };

    loadReferences();
    return () => {
      cancelled = true;
    };
  }, [isOpen, vehicleToEdit]);

  // Populate form state for Create / Edit
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPendingFiles({});
    setUploadingDocId('');

    if (vehicleToEdit) {
      const ownerCompId =
        typeof vehicleToEdit.owner_company === 'object'
          ? vehicleToEdit.owner_company?._id || ''
          : vehicleToEdit.owner_company || '';

      const assignedDrvId =
        typeof vehicleToEdit.assigned_driver === 'object'
          ? vehicleToEdit.assigned_driver?._id || ''
          : vehicleToEdit.assigned_driver ||
            (typeof vehicleToEdit.current_driver === 'object'
              ? vehicleToEdit.current_driver?._id || ''
              : vehicleToEdit.current_driver || '');

      const assignedDrvName =
        (typeof vehicleToEdit.assigned_driver === 'object' && vehicleToEdit.assigned_driver?.name) ||
        vehicleToEdit.assigned_driver_name ||
        (typeof vehicleToEdit.current_driver === 'object' && vehicleToEdit.current_driver?.name) ||
        '';

      const assignedDrvMobile =
        (typeof vehicleToEdit.assigned_driver === 'object' && vehicleToEdit.assigned_driver?.mobile) ||
        vehicleToEdit.assigned_driver_mobile ||
        (typeof vehicleToEdit.current_driver === 'object' && vehicleToEdit.current_driver?.mobile) ||
        '';

      const rawType = vehicleToEdit.type || 'Own';
      if (ownerCompId) {
        setOwnershipOption(`COMPANY:${ownerCompId}`);
        setCustomOwnershipType('');
      } else if (rawType === 'Market' || rawType === 'Own') {
        setOwnershipOption(rawType);
        setCustomOwnershipType('');
      } else {
        setOwnershipOption('__OTHER__');
        setCustomOwnershipType(rawType);
      }

      const normalizedDocs = Array.isArray(vehicleToEdit.documents)
        ? vehicleToEdit.documents.map((d, idx) => ({
            ...d,
            doc_id: d.doc_id || d._id || `VDOC-${idx}-${Date.now()}`,
            issue_date: toDateInputValue(d.issue_date),
            expiry_date: toDateInputValue(d.expiry_date),
          }))
        : [];

      setFormData({
        vehicle_number: vehicleToEdit.vehicle_number || '',
        truck_size: vehicleToEdit.truck_size || '40 ft',
        type: rawType,
        transporter_name: vehicleToEdit.transporter_name || '',
        owner_company: ownerCompId,
        owner_company_name:
          vehicleToEdit.owner_company?.name || vehicleToEdit.owner_company_name || '',
        owner_company_code:
          vehicleToEdit.owner_company?.code || vehicleToEdit.owner_company_code || '',
        owner_company_type:
          vehicleToEdit.owner_company?.type || vehicleToEdit.owner_company_type || '',
        owner_company_gstin:
          vehicleToEdit.owner_company?.gstin || vehicleToEdit.owner_company_gstin || '',
        owner_details: vehicleToEdit.owner_details || '',
        assigned_driver: assignedDrvId,
        assigned_driver_name: assignedDrvName,
        assigned_driver_mobile: assignedDrvMobile,
        insurance_expiry: toDateInputValue(vehicleToEdit.insurance_expiry),
        fitness_expiry: toDateInputValue(vehicleToEdit.fitness_expiry),
        permit_expiry: toDateInputValue(vehicleToEdit.permit_expiry),
        puc_expiry: toDateInputValue(vehicleToEdit.puc_expiry),
        documents: normalizedDocs,
        isActive: vehicleToEdit.isActive !== undefined ? vehicleToEdit.isActive : true,
      });
    } else {
      setOwnershipOption('Own');
      setCustomOwnershipType('');
      setFormData({
        ...initialFormState,
        assigned_driver: defaultDriverId || '',
      });
    }
  }, [vehicleToEdit, isOpen, defaultDriverId]);

  const selectedCompany = useMemo(() => {
    if (!formData.owner_company) return null;
    const matched = companies.find((c) => c._id === formData.owner_company);
    if (matched) return matched;
    if (vehicleToEdit?.owner_company && typeof vehicleToEdit.owner_company === 'object') {
      return vehicleToEdit.owner_company;
    }
    return formData.owner_company_name
      ? {
          _id: formData.owner_company,
          name: formData.owner_company_name,
          code: formData.owner_company_code,
          type: formData.owner_company_type,
          gstin: formData.owner_company_gstin,
        }
      : null;
  }, [companies, formData, vehicleToEdit]);

  const selectedDriver = useMemo(
    () => drivers.find((d) => d._id === formData.assigned_driver) || null,
    [drivers, formData.assigned_driver]
  );

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleOwnershipSelectChange = (e) => {
    const val = e.target.value;
    setOwnershipOption(val);

    if (val.startsWith('COMPANY:')) {
      const compId = val.replace('COMPANY:', '');
      const comp = companies.find((c) => c._id === compId);
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Own',
        owner_company: compId,
        owner_company_name: comp?.name || '',
        owner_company_code: comp?.code || '',
        owner_company_type: comp?.type || '',
        owner_company_gstin: comp?.gstin || '',
        transporter_name: comp?.name || prev.transporter_name,
      }));
    } else if (val === 'Market') {
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Market',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
      }));
    } else if (val === 'Own') {
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Own',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
      }));
    } else if (val === '__OTHER__') {
      setFormData((prev) => ({
        ...prev,
        type: customOwnershipType || '',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
      }));
    }
  };

  const handleDriverSelectChange = (e) => {
    const drvId = e.target.value;
    const drv = drivers.find((d) => d._id === drvId);
    setFormData((prev) => ({
      ...prev,
      assigned_driver: drvId,
      assigned_driver_name: drv?.name || '',
      assigned_driver_mobile: drv?.mobile || '',
    }));
  };

  const handleQuickDriverCreated = (createdDrv) => {
    const drvObj = createdDrv?.data || createdDrv;
    if (!drvObj?._id) return;
    setDrivers((prev) => {
      const exists = prev.some((d) => d._id === drvObj._id);
      return exists ? prev.map((d) => (d._id === drvObj._id ? drvObj : d)) : [drvObj, ...prev];
    });
    setFormData((prev) => ({
      ...prev,
      assigned_driver: drvObj._id,
      assigned_driver_name: drvObj.name || '',
      assigned_driver_mobile: drvObj.mobile || '',
    }));
  };

  const handleDocumentsChange = (updatedDocs) => {
    setFormData((prev) => {
      const next = { ...prev, documents: updatedDocs };
      const pickLatestExpiry = (typeKey) => {
        const matches = updatedDocs.filter(
          (d) => String(d.doc_type || '').toUpperCase() === typeKey && d.expiry_date
        );
        if (matches.length === 0) return null;
        matches.sort((a, b) => new Date(b.expiry_date) - new Date(a.expiry_date));
        return formatDocDateInput(matches[0].expiry_date);
      };
      const ins = pickLatestExpiry('INSURANCE');
      const fit = pickLatestExpiry('FITNESS');
      const per = pickLatestExpiry('PERMIT');
      const puc = pickLatestExpiry('PUC');
      if (ins) next.insurance_expiry = ins;
      if (fit) next.fitness_expiry = fit;
      if (per) next.permit_expiry = per;
      if (puc) next.puc_expiry = puc;
      return next;
    });
  };

  const handleDocFileSelect = async (docRow, file) => {
    if (!file) return;
    if (vehicleToEdit?._id) {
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

        const res = await vehicleService.uploadDocument(vehicleToEdit._id, fd);
        const updatedVehicle = res?.data || res;
        if (updatedVehicle?.documents) {
          setFormData((prev) => ({
            ...prev,
            documents: updatedVehicle.documents.map((d, idx) => ({
              ...d,
              doc_id: d.doc_id || d._id || `VDOC-${idx}-${Date.now()}`,
              issue_date: toDateInputValue(d.issue_date),
              expiry_date: toDateInputValue(d.expiry_date),
            })),
            insurance_expiry: toDateInputValue(updatedVehicle.insurance_expiry) || prev.insurance_expiry,
            fitness_expiry: toDateInputValue(updatedVehicle.fitness_expiry) || prev.fitness_expiry,
            permit_expiry: toDateInputValue(updatedVehicle.permit_expiry) || prev.permit_expiry,
            puc_expiry: toDateInputValue(updatedVehicle.puc_expiry) || prev.puc_expiry,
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
    if (vehicleToEdit?._id && docRow.file_url) {
      try {
        await vehicleService.removeDocument(vehicleToEdit._id, docRow.doc_id);
      } catch (err) {
        console.warn('Error removing document from server:', err);
      }
    }
    setFormData((prev) => ({
      ...prev,
      documents: (prev.documents || []).filter((d) => d.doc_id !== docRow.doc_id),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const effectiveType =
        ownershipOption === '__OTHER__'
          ? customOwnershipType.trim() || 'Own'
          : formData.type || 'Own';

      const payload = {
        vehicle_number: formData.vehicle_number.toUpperCase().trim(),
        truck_size: formData.truck_size.trim(),
        type: effectiveType,
        transporter_name:
          effectiveType === 'Market' || !formData.owner_company
            ? formData.transporter_name.trim()
            : formData.owner_company_name || formData.transporter_name.trim(),
        owner_company: formData.owner_company || null,
        owner_company_name: formData.owner_company_name || '',
        owner_company_code: formData.owner_company_code || '',
        owner_company_type: formData.owner_company_type || '',
        owner_company_gstin: formData.owner_company_gstin || '',
        owner_details: formData.owner_details.trim(),
        assigned_driver: formData.assigned_driver || null,
        assigned_driver_name: formData.assigned_driver_name || '',
        assigned_driver_mobile: formData.assigned_driver_mobile || '',
        insurance_expiry: formData.insurance_expiry || null,
        fitness_expiry: formData.fitness_expiry || null,
        permit_expiry: formData.permit_expiry || null,
        puc_expiry: formData.puc_expiry || null,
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
        isActive: formData.isActive,
      };

      let savedVehicle = null;
      if (vehicleToEdit) {
        const res = await vehicleService.updateVehicle(vehicleToEdit._id, payload);
        savedVehicle = res?.data || res;
      } else {
        const res = await vehicleService.createVehicle(payload);
        savedVehicle = res?.data || res;
      }

      // Upload queued year-wise files for newly created vehicle
      const pendingList = Object.entries(pendingFiles).filter(([, f]) => Boolean(f));
      if (savedVehicle?._id && pendingList.length > 0) {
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

          const upRes = await vehicleService.uploadDocument(savedVehicle._id, fd);
          savedVehicle = upRes?.data || savedVehicle;
        }
      }

      if (onSuccess) onSuccess(savedVehicle);
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message || err.message || 'Failed to save vehicle details'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`vehicle-modal-overlay ${isNested ? 'is-nested-modal' : ''}`}
      onClick={onClose}
    >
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
                border: '1px solid #FED7AA',
              }}
            >
              <Truck size={20} />
            </div>
            <div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.15rem',
                  fontWeight: 850,
                  color: '#0F172A',
                }}
              >
                {vehicleToEdit ? 'Edit Fleet Asset' : 'Register New Vehicle'}
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#64748B' }}>
                Company ownership, two-way driver linking &amp; year-wise RTO documents
              </p>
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

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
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

            {/* Section 1: Registration, Size & Assigned Driver */}
            <div className="vehicle-section-card">
              <div className="vehicle-section-header">
                <span className="vehicle-section-title">
                  <Truck size={14} color="#EA580C" /> Vehicle Identity &amp; Driver Link
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>
                  Live two-way sync
                </span>
              </div>

              <div className="vehicle-grid-2">
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label">Vehicle Registration No *</label>
                  <input
                    type="text"
                    name="vehicle_number"
                    value={formData.vehicle_number}
                    onChange={handleChange}
                    placeholder="e.g. GJ12BW4567"
                    className="vehicle-form-input font-mono"
                    style={{ textTransform: 'uppercase', fontWeight: 750 }}
                    required
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label">Truck Physical Size *</label>
                  <SelectWithOther
                    name="truck_size"
                    value={formData.truck_size}
                    onChange={handleChange}
                    className="vehicle-form-input"
                    inputPlaceholder="e.g. 32 ft MXL / Open Body"
                    required
                  >
                    <option value="40 ft">40 ft (Holds 1x40ft or 2x20ft)</option>
                    <option value="20 ft">20 ft (Holds 1x20ft)</option>
                  </SelectWithOther>
                </div>
              </div>

              {/* Linked Driver Picker + Quick Add Driver */}
              <div className="vehicle-form-group">
                <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <User size={13} color="#EA580C" /> Assigned Driver (Bidirectional Sync)
                </label>
                <div className="fleet-assign-row">
                  <select
                    className="vehicle-form-input"
                    value={formData.assigned_driver}
                    onChange={handleDriverSelectChange}
                  >
                    <option value="">-- Unassigned / Select Driver --</option>
                    {drivers.map((drv) => {
                      const prevTruck =
                        drv.assigned_vehicle_id?.vehicle_number || drv.assigned_vehicle || '';
                      return (
                        <option key={drv._id} value={drv._id}>
                          {drv.name} ({drv.mobile || 'No mobile'})
                          {drv.licence_number ? ` • DL: ${drv.licence_number}` : ''}
                          {prevTruck && drv._id !== formData.assigned_driver ? ` [On: ${prevTruck}]` : ''}
                        </option>
                      );
                    })}
                  </select>

                  {allowQuickDriver && (
                    <button
                      type="button"
                      className="btn-quick-add-link"
                      onClick={() => setShowQuickDriverModal(true)}
                      title="Create new driver and automatically link to this vehicle"
                    >
                      <UserPlus size={14} />
                      <span>New Driver</span>
                    </button>
                  )}
                </div>

                {(selectedDriver || formData.assigned_driver_name) && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginTop: '4px',
                      fontSize: '0.74rem',
                      color: '#0F172A',
                      background: '#FFF7ED',
                      border: '1px solid #FED7AA',
                      borderRadius: '8px',
                      padding: '6px 10px',
                    }}
                  >
                    <span style={{ fontWeight: 800, color: '#C2410C' }}>
                      Linked Driver: {selectedDriver?.name || formData.assigned_driver_name}
                    </span>
                    <span className="font-mono" style={{ color: '#475569' }}>
                      {selectedDriver?.mobile || formData.assigned_driver_mobile || '—'}
                    </span>
                    {selectedDriver?.licence_number && (
                      <span className="font-mono" style={{ color: '#64748B' }}>
                        DL: {selectedDriver.licence_number}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Company Ownership (All 3 Operating Companies + Full Details) */}
            <div className="vehicle-section-card">
              <div className="vehicle-section-header">
                <span className="vehicle-section-title">
                  <Building2 size={14} color="#2563EB" /> Ownership &amp; Operating Company
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>
                  All {companies.length || 3} companies + Hired
                </span>
              </div>

              <div className="vehicle-grid-2">
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label">Owner Company / Fleet Type *</label>
                  <select
                    className="vehicle-form-input"
                    value={ownershipOption}
                    onChange={handleOwnershipSelectChange}
                  >
                    {companies.length > 0 && (
                      <optgroup label="Operating Companies (Own Fleet)">
                        {companies.map((c) => (
                          <option key={c._id} value={`COMPANY:${c._id}`}>
                            {c.name} ({c.code} — {c.type === 'NON_GST' ? 'NON-GST' : 'GST'})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="General / Hired Fleet">
                      <option value="Own">Own Goyam Fleet (General)</option>
                      <option value="Market">Market / Hired Truck</option>
                    </optgroup>
                    <option value="__OTHER__">Other (Type Manually)...</option>
                  </select>

                  {ownershipOption === '__OTHER__' && (
                    <input
                      type="text"
                      className="vehicle-form-input"
                      style={{ marginTop: '6px' }}
                      placeholder="Type custom ownership or company name..."
                      value={customOwnershipType}
                      onChange={(e) => {
                        setCustomOwnershipType(e.target.value);
                        setFormData((prev) => ({ ...prev, type: e.target.value }));
                      }}
                      required
                    />
                  )}
                </div>

                {formData.type === 'Market' || ownershipOption === '__OTHER__' ? (
                  <div className="vehicle-form-group">
                    <label className="vehicle-form-label">Transporter / Broker Company</label>
                    <input
                      type="text"
                      name="transporter_name"
                      value={formData.transporter_name}
                      onChange={handleChange}
                      placeholder="e.g. Patel Roadlines"
                      className="vehicle-form-input"
                    />
                  </div>
                ) : (
                  <div className="vehicle-form-group">
                    <label className="vehicle-form-label">Owner / Hypothecation Notes</label>
                    <input
                      type="text"
                      name="owner_details"
                      value={formData.owner_details}
                      onChange={handleChange}
                      placeholder="e.g. Financed by HDFC / Chassis note"
                      className="vehicle-form-input"
                    />
                  </div>
                )}
              </div>

              {(formData.type === 'Market' || ownershipOption === '__OTHER__') && (
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label">Market Owner / Fleet Details</label>
                  <input
                    type="text"
                    name="owner_details"
                    value={formData.owner_details}
                    onChange={handleChange}
                    placeholder="Owner phone, GSTIN, pan or agreement details..."
                    className="vehicle-form-input"
                  />
                </div>
              )}

              {/* Rich Operating Company Details Preview Card */}
              {selectedCompany && (
                <div className="company-ownership-preview">
                  <div className="company-ownership-top">
                    <span className="company-ownership-name">
                      <Building2 size={15} color="#0284C7" />
                      <span>{selectedCompany.name}</span>
                      {selectedCompany.code && (
                        <span className="font-mono" style={{ fontSize: '0.72rem', color: '#0369A1', fontWeight: 800 }}>
                          ({selectedCompany.code})
                        </span>
                      )}
                    </span>
                    <span
                      className={`company-type-pill ${
                        selectedCompany.type === 'NON_GST' ? 'non-gst' : 'gst'
                      }`}
                    >
                      {selectedCompany.type === 'NON_GST' ? 'NON-GST Entity' : 'GST Registered'}
                    </span>
                  </div>

                  <div className="company-ownership-grid">
                    <div className="company-ownership-item">
                      <span className="lbl">GSTIN</span>
                      <span className="val font-mono">
                        {selectedCompany.gstin || 'N/A (Non-GST)'}
                      </span>
                    </div>
                    <div className="company-ownership-item">
                      <span className="lbl">PAN / State</span>
                      <span className="val font-mono">
                        {selectedCompany.pan || '—'}
                        {selectedCompany.state ? ` • ${selectedCompany.state}` : ''}
                      </span>
                    </div>
                    <div className="company-ownership-item">
                      <span className="lbl">Contact Phone</span>
                      <span className="val font-mono">{selectedCompany.phone || '—'}</span>
                    </div>
                    {selectedCompany.address && (
                      <div className="company-ownership-item" style={{ gridColumn: '1 / -1' }}>
                        <span className="lbl">Registered Office Address</span>
                        <span className="val">{selectedCompany.address}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Statutory RTO Expiry Dates + Year-Wise Document Uploads */}
            <div className="vehicle-section-card">
              <div className="vehicle-section-header">
                <span className="vehicle-section-title">
                  <ShieldCheck size={14} color="#EA580C" /> RTO Compliance &amp; Year-Wise Documents
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>
                  Syncs expiry automatically
                </span>
              </div>

              <div className="vehicle-grid-2">
                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> Insurance Expiry Date
                  </label>
                  <input
                    type="date"
                    name="insurance_expiry"
                    value={formData.insurance_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input font-mono"
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> Fitness (FC) Expiry Date
                  </label>
                  <input
                    type="date"
                    name="fitness_expiry"
                    value={formData.fitness_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input font-mono"
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> National / State Permit Expiry
                  </label>
                  <input
                    type="date"
                    name="permit_expiry"
                    value={formData.permit_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input font-mono"
                  />
                </div>

                <div className="vehicle-form-group">
                  <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> PUC Emission Expiry
                  </label>
                  <input
                    type="date"
                    name="puc_expiry"
                    value={formData.puc_expiry}
                    onChange={handleChange}
                    className="vehicle-form-input font-mono"
                  />
                </div>
              </div>

              {/* Year-Wise Documents & Validation Date Panel */}
              <YearWiseDocumentsPanel
                title="Year-Wise Compliance Documents (PDF / Image + Validation Date)"
                documents={formData.documents}
                onChangeDocuments={handleDocumentsChange}
                docTypeOptions={VEHICLE_DOC_OPTIONS}
                pendingFiles={pendingFiles}
                onFileSelect={handleDocFileSelect}
                onRemoveDoc={handleRemoveDoc}
                uploadingDocId={uploadingDocId}
              />
            </div>

            {/* Active Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 4px' }}>
              <input
                type="checkbox"
                id="vehicleIsActive"
                name="isActive"
                checked={formData.isActive}
                onChange={handleChange}
                style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#EA580C' }}
              />
              <label
                htmlFor="vehicleIsActive"
                style={{ fontSize: '0.84rem', fontWeight: 700, color: '#334155', cursor: 'pointer' }}
              >
                Active in fleet roster &amp; ready for dispatch allocation
              </label>
            </div>
          </div>

          {/* Sticky Modal Footer */}
          <div className="vehicle-modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary-v">
              Cancel
            </button>
            <button type="submit" disabled={loading} className="btn-primary-v">
              <CheckCircle2 size={16} />
              <span>{loading ? 'Saving Asset...' : vehicleToEdit ? 'Update Vehicle' : 'Save Vehicle'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Nested Quick-Add Driver Modal */}
      {showQuickDriverModal && (
        <Suspense fallback={null}>
          <LazyDriverFormModal
            isOpen={showQuickDriverModal}
            isNested={true}
            allowQuickVehicle={false}
            onClose={() => setShowQuickDriverModal(false)}
            onSuccess={handleQuickDriverCreated}
          />
        </Suspense>
      )}
    </div>
  );
};

export default VehicleFormModal;
