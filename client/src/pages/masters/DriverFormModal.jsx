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
  Trash2,
  FileText,
  Building2
} from 'lucide-react';
import driverService from '../../services/driver.service';
import vehicleService from '../../services/vehicle.service';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import YearWiseDocumentsPanel, { formatDocDateInput, buildDocRow } from '../../components/common/YearWiseDocumentsPanel';
import InlineDocUploadChip from '../../components/common/InlineDocUploadChip';
import './drivers.css';

const LazyVehicleFormModal = lazy(() => import('./VehicleFormModal'));

const DRIVER_COMMON_PRESETS = [
  { doc_type: 'AADHAAR', doc_label: 'Aadhaar Card', is_lifetime: true, mandatory: true },
  { doc_type: 'PAN', doc_label: 'PAN Card', is_lifetime: true, mandatory: true },
  { doc_type: 'BANK_PASSBOOK', doc_label: 'Bank Proof / Cheque', is_lifetime: true },
  { doc_type: 'ADDRESS_PROOF', doc_label: 'Home Address Proof', is_lifetime: true },
];

const DRIVER_DOC_OPTIONS = [
  { value: 'LICENCE', label: 'Driving Licence (DL)' },
  { value: 'POLICE_VERIFICATION', label: 'Police Verification Certificate' },
  { value: 'MEDICAL_FITNESS', label: 'Medical / Eye Fitness' },
  { value: 'EXPERIENCE_LETTER', label: 'Joining / Experience Letter' },
  { value: 'OTHER', label: 'Other Driver Doc' },
];

const createEmptyBankRow = (isPrimary = false) => ({
  bank_name: '',
  account_holder_name: '',
  bank_account_no: '',
  bank_ifsc: '',
  upi_id: '',
  is_primary: isPrimary,
  remarks: '',
});

const createEmptyMobileRow = (isPrimary = false) => ({
  number: '',
  label: isPrimary ? 'Primary' : 'Alternate',
  is_primary: isPrimary,
});

const initialFormState = {
  driver_id: '',
  name: '',
  mobile: '',
  mobile_numbers: [createEmptyMobileRow(true)],
  emergency_contact: '',
  joining_date: new Date().toISOString().slice(0, 10),
  leaving_date: '',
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
  vehicle_assigned_from: new Date().toISOString().slice(0, 10),
  experience_years: 0,
  status: 'AVAILABLE',
  bank_name: '',
  bank_account_no: '',
  bank_ifsc: '',
  upi_id: '',
  bank_accounts: [createEmptyBankRow(true)],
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
  const [nextIdPreview, setNextIdPreview] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadReferences = async () => {
      try {
        const [vehRes, compRes, idRes] = await Promise.all([
          vehicleService.getVehicles({ limit: 500 }).catch(() => ({ data: [] })),
          vehicleService.getCompanies().catch(() => ({ data: [] })),
          !driverToEdit ? driverService.getNextDriverId().catch(() => null) : Promise.resolve(null),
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
        setNextIdPreview(idRes?.data?.nextDriverId || idRes?.nextDriverId || '');
      } catch (err) {
        console.warn('Error loading vehicles/companies in driver modal:', err);
      }
    };

    loadReferences();
    return () => {
      cancelled = true;
    };
  }, [isOpen, driverToEdit]);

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
        driver_id: driverToEdit.driver_id || '',
        name: driverToEdit.name || '',
        mobile: driverToEdit.mobile || '',
        mobile_numbers:
          Array.isArray(driverToEdit.mobile_numbers) && driverToEdit.mobile_numbers.length > 0
            ? driverToEdit.mobile_numbers.map((m, idx) => ({
                number: m.number || '',
                label: m.label || (idx === 0 ? 'Primary' : 'Alternate'),
                is_primary: Boolean(m.is_primary) || idx === 0,
              }))
            : [
                {
                  number: driverToEdit.mobile || '',
                  label: 'Primary',
                  is_primary: true,
                },
              ],
        emergency_contact: driverToEdit.emergency_contact || '',
        joining_date: formatDocDateInput(driverToEdit.joining_date),
        leaving_date: formatDocDateInput(driverToEdit.leaving_date),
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
        vehicle_assigned_from:
          formatDocDateInput(
            driverToEdit.vehicle_assigned_from ||
              driverToEdit.assigned_vehicle_id?.driver_assigned_from
          ) || new Date().toISOString().slice(0, 10),
        experience_years: driverToEdit.experience_years || 0,
        status: driverToEdit.status || 'AVAILABLE',
        bank_name: driverToEdit.bank_name || '',
        bank_account_no: driverToEdit.bank_account_no || '',
        bank_ifsc: driverToEdit.bank_ifsc || '',
        upi_id: driverToEdit.upi_id || '',
        bank_accounts:
          Array.isArray(driverToEdit.bank_accounts) && driverToEdit.bank_accounts.length > 0
            ? driverToEdit.bank_accounts.map((b, idx) => ({
                bank_name: b.bank_name || '',
                account_holder_name: b.account_holder_name || '',
                bank_account_no: b.bank_account_no || '',
                bank_ifsc: b.bank_ifsc || '',
                upi_id: b.upi_id || '',
                is_primary: Boolean(b.is_primary) || idx === 0,
                remarks: b.remarks || '',
              }))
            : driverToEdit.bank_name || driverToEdit.bank_account_no || driverToEdit.upi_id
            ? [
                {
                  bank_name: driverToEdit.bank_name || '',
                  account_holder_name: driverToEdit.name || '',
                  bank_account_no: driverToEdit.bank_account_no || '',
                  bank_ifsc: driverToEdit.bank_ifsc || '',
                  upi_id: driverToEdit.upi_id || '',
                  is_primary: true,
                  remarks: '',
                },
              ]
            : [createEmptyBankRow(true)],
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

    const initialVehId =
      typeof driverToEdit?.assigned_vehicle_id === 'object'
        ? driverToEdit?.assigned_vehicle_id?._id || ''
        : driverToEdit?.assigned_vehicle_id || '';
    const isSameInitial = val === initialVehId;
    const todayStr = new Date().toISOString().slice(0, 10);

    const veh = vehicles.find((v) => v._id === val);
    setFormData((prev) => ({
      ...prev,
      assigned_vehicle_id: val,
      assigned_vehicle: veh?.vehicle_number || prev.assigned_vehicle,
      vehicle_assigned_from: isSameInitial
        ? formatDocDateInput(driverToEdit?.vehicle_assigned_from) || todayStr
        : todayStr,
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
      vehicle_assigned_from: new Date().toISOString().slice(0, 10),
      owner_company:
        prev.owner_company ||
        (typeof vObj.owner_company === 'object' ? vObj.owner_company?._id : vObj.owner_company) ||
        '',
      owner_company_name:
        prev.owner_company_name || vObj.owner_company_name || vObj.owner_company?.name || '',
    }));
  };

  const getInlineDocSlot = (docType) =>
    (formData.documents || []).find(
      (d) => String(d.doc_type || '').toUpperCase() === String(docType || '').toUpperCase()
    ) || null;

  const handleInlineDocFile = async ({
    docType,
    docLabel,
    docScope = 'COMMON',
    isLifetime = true,
    docYear = 'COMMON',
    expiryDate = '',
    file,
  }) => {
    if (!file) return;
    const existing = getInlineDocSlot(docType);
    const docRow = existing
      ? {
          ...existing,
          doc_scope: docScope,
          doc_year: docScope === 'COMMON' ? 'COMMON' : existing.doc_year || docYear,
          is_lifetime: isLifetime,
          expiry_date: isLifetime ? '' : expiryDate || existing.expiry_date || '',
        }
      : {
          ...buildDocRow(docScope === 'COMMON' ? 'COMMON' : docYear, docType, docLabel, {
            doc_scope: docScope,
            is_lifetime: isLifetime,
          }),
          expiry_date: isLifetime ? '' : expiryDate || '',
        };

    setFormData((prev) => {
      const list = prev.documents || [];
      const idx = list.findIndex(
        (d) => String(d.doc_type || '').toUpperCase() === String(docType || '').toUpperCase()
      );
      const nextDocs = idx >= 0 ? list.map((d, i) => (i === idx ? docRow : d)) : [...list, docRow];
      return { ...prev, documents: nextDocs };
    });

    await handleDocFileSelect(docRow, file);
  };

  const handleRemoveInlineDoc = async (docType) => {
    const existing = getInlineDocSlot(docType);
    if (existing) {
      await handleRemoveDoc(existing);
    }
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
        fd.append('doc_scope', docRow.doc_scope || 'YEAR_WISE');
        fd.append('doc_type', docRow.doc_type || 'OTHER');
        fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
        if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
        if (docRow.expiry_date && !docRow.is_lifetime) fd.append('expiry_date', docRow.expiry_date);
        fd.append('is_lifetime', docRow.is_lifetime ? 'true' : 'false');
        fd.append('is_extra', docRow.is_extra ? 'true' : 'false');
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

    const cleanedMobiles = (formData.mobile_numbers || [])
      .map((m, idx) => ({
        number: String(m.number || '').trim(),
        label: String(m.label || '').trim() || (idx === 0 ? 'Primary' : 'Alternate'),
        is_primary: Boolean(m.is_primary),
      }))
      .filter((m) => m.number.length > 0);

    if (cleanedMobiles.length > 0 && !cleanedMobiles.some((m) => m.is_primary)) {
      cleanedMobiles[0].is_primary = true;
    }
    const primaryMobileObj = cleanedMobiles.find((m) => m.is_primary) || cleanedMobiles[0];
    const effectivePrimaryMobile = (primaryMobileObj?.number || formData.mobile || '').trim();

    if (!effectivePrimaryMobile || effectivePrimaryMobile.length < 10) {
      setError('Valid 10-digit primary driver mobile number is required.');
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
      const cleanedBanks = (formData.bank_accounts || [])
        .map((b) => ({
          bank_name: (b.bank_name || '').trim(),
          account_holder_name: (b.account_holder_name || '').trim(),
          bank_account_no: (b.bank_account_no || '').trim(),
          bank_ifsc: (b.bank_ifsc || '').trim().toUpperCase(),
          upi_id: (b.upi_id || '').trim(),
          is_primary: Boolean(b.is_primary),
          remarks: (b.remarks || '').trim(),
        }))
        .filter((b) => b.bank_name || b.bank_account_no || b.bank_ifsc || b.upi_id);
      if (cleanedBanks.length > 0 && !cleanedBanks.some((b) => b.is_primary)) {
        cleanedBanks[0].is_primary = true;
      }
      const primaryBank = cleanedBanks.find((b) => b.is_primary) || cleanedBanks[0] || {};

      const payload = {
        ...formData,
        mobile: effectivePrimaryMobile,
        mobile_numbers:
          cleanedMobiles.length > 0
            ? cleanedMobiles
            : [{ number: effectivePrimaryMobile, label: 'Primary', is_primary: true }],
        bank_accounts: cleanedBanks,
        bank_name: primaryBank.bank_name || '',
        bank_account_no: primaryBank.bank_account_no || '',
        bank_ifsc: primaryBank.bank_ifsc || '',
        upi_id: primaryBank.upi_id || '',
        joining_date: formData.joining_date || null,
        leaving_date: formData.leaving_date || null,
        vehicle_assigned_from: formData.assigned_vehicle_id ? (formData.vehicle_assigned_from || null) : null,
        assigned_vehicle_id: formData.assigned_vehicle_id || null,
        owner_company: formData.owner_company || null,
        documents: (formData.documents || []).map((d) => ({
          doc_id: d.doc_id,
          doc_year: d.doc_year || '',
          doc_scope: d.doc_scope || 'YEAR_WISE',
          doc_type: d.doc_type || 'OTHER',
          doc_label: d.doc_label || d.doc_type || 'Document',
          file_url: d.file_url || '',
          file_name: d.file_name || '',
          mime_type: d.mime_type || '',
          issue_date: d.issue_date || null,
          expiry_date: d.is_lifetime ? null : d.expiry_date || null,
          is_lifetime: Boolean(d.is_lifetime),
          is_extra: Boolean(d.is_extra),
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
          fd.append('doc_scope', docRow.doc_scope || 'YEAR_WISE');
          fd.append('doc_type', docRow.doc_type || 'OTHER');
          fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
          if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
          if (docRow.expiry_date && !docRow.is_lifetime) fd.append('expiry_date', docRow.expiry_date);
          fd.append('is_lifetime', docRow.is_lifetime ? 'true' : 'false');
          fd.append('is_extra', docRow.is_extra ? 'true' : 'false');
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
                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Driver ID #</span>
                    <span style={{ fontSize: '0.62rem', color: '#0369A1', fontWeight: 700, textTransform: 'none' }}>
                      Optional (Auto)
                    </span>
                  </label>
                  <input
                    type="text"
                    className="driver-input font-mono font-bold"
                    value={formData.driver_id || ''}
                    onChange={(e) => setFormData({ ...formData, driver_id: e.target.value.toUpperCase() })}
                    placeholder={nextIdPreview ? `Auto: ${nextIdPreview}` : 'Auto: DRV-0001'}
                    title="Optional — leave blank for automatic unique sequential ID"
                  />
                </div>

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

                <div className="driver-field-group" style={{ gridColumn: 'span 2' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '8px' }}>
                    <label className="driver-field-label" style={{ margin: 0 }}>
                      <span>Driver Mobile Numbers <span className="req">*</span></span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          mobile_numbers: [
                            ...(Array.isArray(prev.mobile_numbers) ? prev.mobile_numbers : []),
                            createEmptyMobileRow(false),
                          ],
                        }))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 9px',
                        borderRadius: '6px',
                        border: '1px solid #FDBA74',
                        background: '#FFF7ED',
                        color: '#C2410C',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                      title="Add another mobile / WhatsApp number for this driver"
                    >
                      <Plus size={12} />
                      <span>Add Number</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {(formData.mobile_numbers && formData.mobile_numbers.length > 0
                      ? formData.mobile_numbers
                      : [createEmptyMobileRow(true)]
                    ).map((mRow, mIdx) => (
                      <div
                        key={`mob-${mIdx}`}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(95px, 0.7fr) minmax(135px, 1.4fr) auto auto',
                          gap: '6px',
                          alignItems: 'center',
                        }}
                      >
                        <select
                          className="driver-select"
                          style={{ padding: '7px 8px', fontSize: '0.74rem', fontWeight: 700 }}
                          value={mRow.label || 'Alternate'}
                          onChange={(e) => {
                            const list = [...(formData.mobile_numbers || [])];
                            list[mIdx] = { ...list[mIdx], label: e.target.value };
                            setFormData((prev) => ({ ...prev, mobile_numbers: list }));
                          }}
                        >
                          <option value="Primary">Primary</option>
                          <option value="Alternate">Alternate</option>
                          <option value="WhatsApp">WhatsApp</option>
                          <option value="Personal">Personal</option>
                          <option value="Home / Family">Home / Family</option>
                        </select>

                        <input
                          type="tel"
                          className="driver-input font-mono"
                          value={mRow.number || ''}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                            const list = [...(formData.mobile_numbers || [])];
                            list[mIdx] = { ...list[mIdx], number: digits };
                            const primary = list.find((x) => x.is_primary) || list[0];
                            setFormData((prev) => ({
                              ...prev,
                              mobile_numbers: list,
                              mobile: primary?.number || prev.mobile,
                            }));
                          }}
                          placeholder={`10-digit number ${mIdx === 0 ? '*' : '(optional)'}`}
                          required={mIdx === 0 || mRow.is_primary}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const list = (formData.mobile_numbers || []).map((row, idx) => ({
                              ...row,
                              is_primary: idx === mIdx,
                            }));
                            setFormData((prev) => ({
                              ...prev,
                              mobile_numbers: list,
                              mobile: list[mIdx]?.number || prev.mobile,
                            }));
                          }}
                          style={{
                            padding: '6px 8px',
                            borderRadius: '6px',
                            border: `1px solid ${mRow.is_primary ? '#16A34A' : '#CBD5E1'}`,
                            background: mRow.is_primary ? '#F0FDF4' : '#F8FAFC',
                            color: mRow.is_primary ? '#15803D' : '#64748B',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                          title="Set as Primary calling number"
                        >
                          {mRow.is_primary ? 'Primary' : 'Make Primary'}
                        </button>

                        {(formData.mobile_numbers?.length || 1) > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = (formData.mobile_numbers || []).filter((_, idx) => idx !== mIdx);
                              if (filtered.length > 0 && !filtered.some((x) => x.is_primary)) {
                                filtered[0].is_primary = true;
                              }
                              const primary = filtered.find((x) => x.is_primary) || filtered[0];
                              setFormData((prev) => ({
                                ...prev,
                                mobile_numbers: filtered,
                                mobile: primary?.number || '',
                              }));
                            }}
                            style={{
                              background: '#FEF2F2',
                              border: '1px solid #FECACA',
                              color: '#DC2626',
                              borderRadius: '6px',
                              padding: '6px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            title="Remove number"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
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
                    <span>Joining Date</span>
                  </label>
                  <input
                    type="date"
                    className="driver-input font-mono"
                    value={formData.joining_date || ''}
                    onChange={(e) => setFormData({ ...formData, joining_date: e.target.value })}
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Leaving Date (If Left)</span>
                  </label>
                  <input
                    type="date"
                    className="driver-input font-mono"
                    value={formData.leaving_date || ''}
                    onChange={(e) => setFormData({ ...formData, leaving_date: e.target.value })}
                  />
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

                <div className="driver-field-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="driver-field-label">
                    <span>Permanent / Home Address</span>
                    <span style={{ fontSize: '0.62rem', color: '#64748B', fontWeight: 700, textTransform: 'none' }}>
                      Optional: attach address proof beside address
                    </span>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(210px, 1fr)', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="driver-input"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Transport Nagar, Kalamboli, Navi Mumbai, Maharashtra"
                    />
                    <InlineDocUploadChip
                      uploadLabel="Upload Address Proof"
                      docRow={getInlineDocSlot('ADDRESS_PROOF')}
                      queuedFile={pendingFiles?.[getInlineDocSlot('ADDRESS_PROOF')?.doc_id]}
                      uploading={uploadingDocId === getInlineDocSlot('ADDRESS_PROOF')?.doc_id}
                      onSelectFile={(file) =>
                        handleInlineDocFile({
                          docType: 'ADDRESS_PROOF',
                          docLabel: 'Home Address Proof',
                          docScope: 'COMMON',
                          isLifetime: true,
                          file,
                        })
                      }
                      onRemove={() => handleRemoveInlineDoc('ADDRESS_PROOF')}
                    />
                  </div>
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
                    <span>Driving Licence No <span className="req">*</span> <FieldHelp title="Driving Licence (DL)" text={FIELD_HELP.driver.licenceNo} /></span>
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
                    <span>Licence Expiry <span className="req">*</span> <FieldHelp title="Licence Expiry" text={FIELD_HELP.driver.licenceExpiry} /></span>
                  </label>
                  <input
                    type="date"
                    className="driver-input font-mono"
                    value={formData.licence_expiry}
                    onChange={(e) => setFormData({ ...formData, licence_expiry: e.target.value })}
                    required
                  />
                  <InlineDocUploadChip
                    uploadLabel="Upload DL Copy"
                    docRow={getInlineDocSlot('LICENCE')}
                    queuedFile={pendingFiles?.[getInlineDocSlot('LICENCE')?.doc_id]}
                    uploading={uploadingDocId === getInlineDocSlot('LICENCE')?.doc_id}
                    onSelectFile={(file) =>
                      handleInlineDocFile({
                        docType: 'LICENCE',
                        docLabel: 'Driving Licence (DL)',
                        docScope: 'YEAR_WISE',
                        docYear: 'DRIVER',
                        isLifetime: false,
                        expiryDate: formData.licence_expiry,
                        file,
                      })
                    }
                    onRemove={() => handleRemoveInlineDoc('LICENCE')}
                  />
                </div>

                <div className="driver-field-group">
                  <label className="driver-field-label">
                    <span>Licence Category <FieldHelp title="Licence Category" text={FIELD_HELP.driver.licenceType} /></span>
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
                  <InlineDocUploadChip
                    uploadLabel="Upload Aadhaar"
                    docRow={getInlineDocSlot('AADHAAR')}
                    queuedFile={pendingFiles?.[getInlineDocSlot('AADHAAR')?.doc_id]}
                    uploading={uploadingDocId === getInlineDocSlot('AADHAAR')?.doc_id}
                    onSelectFile={(file) =>
                      handleInlineDocFile({
                        docType: 'AADHAAR',
                        docLabel: 'Aadhaar Card',
                        docScope: 'COMMON',
                        isLifetime: true,
                        file,
                      })
                    }
                    onRemove={() => handleRemoveInlineDoc('AADHAAR')}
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
                  <InlineDocUploadChip
                    uploadLabel="Upload PAN Card"
                    docRow={getInlineDocSlot('PAN')}
                    queuedFile={pendingFiles?.[getInlineDocSlot('PAN')?.doc_id]}
                    uploading={uploadingDocId === getInlineDocSlot('PAN')?.doc_id}
                    onSelectFile={(file) =>
                      handleInlineDocFile({
                        docType: 'PAN',
                        docLabel: 'PAN Card',
                        docScope: 'COMMON',
                        isLifetime: true,
                        file,
                      })
                    }
                    onRemove={() => handleRemoveInlineDoc('PAN')}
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
                    <span>Assigned From / Transfer Date</span>
                  </label>
                  <input
                    type="date"
                    className="driver-input font-mono"
                    value={formData.vehicle_assigned_from || ''}
                    onChange={(e) => setFormData({ ...formData, vehicle_assigned_from: e.target.value })}
                    title="Old vehicle tenure closes on this date & new vehicle starts on this date"
                  />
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

              {/* Inline Vehicle Transfer Notice + Date History inside Edit Modal */}
              {Array.isArray(driverToEdit?.vehicle_history) && driverToEdit.vehicle_history.length > 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px',
                    padding: '8px 10px',
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 850, textTransform: 'uppercase', color: '#475569', marginBottom: '5px' }}>
                    Vehicle Assignment History ({driverToEdit.vehicle_history.length}) — Automatically shifts on transfer
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '115px', overflowY: 'auto' }}>
                    {[...driverToEdit.vehicle_history].reverse().map((vh, i) => (
                      <div
                        key={vh._id || i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          fontSize: '0.72rem',
                          padding: '4px 8px',
                          background: vh.is_current ? '#FFF7ED' : '#FFFFFF',
                          border: `1px solid ${vh.is_current ? '#FED7AA' : '#E2E8F0'}`,
                          borderRadius: '6px',
                        }}
                      >
                        <span className="font-mono font-bold" style={{ color: '#0F172A' }}>
                          {vh.vehicle_number || '—'}
                          {vh.is_current ? ' (Current)' : ''}
                        </span>
                        <span className="font-mono" style={{ color: '#64748B', fontSize: '0.69rem' }}>
                          {vh.from_date ? new Date(vh.from_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          {' → '}
                          {vh.is_current
                            ? 'Present'
                            : vh.to_date
                            ? new Date(vh.to_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                            : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ── SECTION 04: MULTIPLE BANK ACCOUNTS & ADVANCES ── */}
            <div className="driver-section-card sec-purple">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill purple">
                    <CreditCard size={12} /> 04
                  </span>
                  <span>Bank Accounts, UPI &amp; Settlement Notes ({(formData.bank_accounts || []).length})</span>
                </div>
                <button
                  type="button"
                  className="btn-driver-quick-add"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      bank_accounts: [
                        ...(prev.bank_accounts || []),
                        createEmptyBankRow((prev.bank_accounts || []).length === 0),
                      ],
                    }))
                  }
                  title="Add another bank account or UPI for this driver"
                >
                  <Plus size={13} />
                  <span>Add Bank Account</span>
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(formData.bank_accounts || []).map((acc, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: acc.is_primary ? '#F5F3FF' : '#F8FAFC',
                      border: `1.5px solid ${acc.is_primary ? '#C4B5FD' : '#E2E8F0'}`,
                      borderRadius: '11px',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="font-mono" style={{ fontSize: '0.73rem', fontWeight: 850, color: '#4C1D95' }}>
                          Bank Account #{idx + 1}
                        </span>
                        {acc.is_primary ? (
                          <span
                            style={{
                              fontSize: '0.62rem',
                              fontWeight: 850,
                              background: '#DCFCE7',
                              color: '#166534',
                              border: '1px solid #86EFAC',
                              padding: '1px 7px',
                              borderRadius: '99px',
                            }}
                          >
                            PRIMARY PAYOUT
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                bank_accounts: prev.bank_accounts.map((row, rIdx) => ({
                                  ...row,
                                  is_primary: rIdx === idx,
                                })),
                              }))
                            }
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 800,
                              background: '#FFFFFF',
                              color: '#475569',
                              border: '1px solid #CBD5E1',
                              padding: '1px 7px',
                              borderRadius: '99px',
                              cursor: 'pointer',
                            }}
                          >
                            Set as Primary
                          </button>
                        )}
                      </div>

                      {(formData.bank_accounts || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormData((prev) => {
                              const next = prev.bank_accounts.filter((_, rIdx) => rIdx !== idx);
                              if (next.length > 0 && !next.some((r) => r.is_primary)) {
                                next[0] = { ...next[0], is_primary: true };
                              }
                              return { ...prev, bank_accounts: next };
                            })
                          }
                          title="Remove this bank account"
                          style={{
                            border: '1px solid #FECACA',
                            background: '#FEF2F2',
                            color: '#DC2626',
                            borderRadius: '7px',
                            padding: '3px 7px',
                            fontSize: '0.68rem',
                            fontWeight: 750,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={12} />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="driver-form-grid-4">
                      <div className="driver-field-group">
                        <label className="driver-field-label">
                          <span>Bank Name</span>
                        </label>
                        <input
                          type="text"
                          className="driver-input"
                          value={acc.bank_name}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, bank_name: e.target.value } : row
                              ),
                            }))
                          }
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
                          value={acc.bank_account_no}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, bank_account_no: e.target.value } : row
                              ),
                            }))
                          }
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
                          value={acc.bank_ifsc}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, bank_ifsc: e.target.value.toUpperCase() } : row
                              ),
                            }))
                          }
                          placeholder="SBIN0001234"
                        />
                      </div>

                      <div className="driver-field-group">
                        <label className="driver-field-label">
                          <span>UPI ID (GPay/PhonePe)</span>
                        </label>
                        <input
                          type="text"
                          className="driver-input font-mono"
                          value={acc.upi_id}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, upi_id: e.target.value.trim() } : row
                              ),
                            }))
                          }
                          placeholder="9876543210@okaxis"
                        />
                      </div>

                      <div className="driver-field-group span-2">
                        <label className="driver-field-label">
                          <span>Account Holder Name (Optional)</span>
                        </label>
                        <input
                          type="text"
                          className="driver-input"
                          value={acc.account_holder_name}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, account_holder_name: e.target.value } : row
                              ),
                            }))
                          }
                          placeholder="If different from driver name (e.g. spouse/brother)"
                        />
                      </div>

                      <div className="driver-field-group span-2">
                        <label className="driver-field-label">
                          <span>Account Purpose / Note</span>
                        </label>
                        <input
                          type="text"
                          className="driver-input"
                          value={acc.remarks}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              bank_accounts: prev.bank_accounts.map((row, rIdx) =>
                                rIdx === idx ? { ...row, remarks: e.target.value } : row
                              ),
                            }))
                          }
                          placeholder="e.g. Salary Account / Diesel Advance"
                        />
                      </div>

                      <div className="driver-field-group" style={{ gridColumn: '1 / -1' }}>
                        <InlineDocUploadChip
                          uploadLabel={`Upload Bank Passbook / Cancelled Cheque (#${idx + 1})`}
                          docRow={getInlineDocSlot(idx === 0 ? 'BANK_PASSBOOK' : `BANK_PASSBOOK_${idx + 1}`)}
                          queuedFile={pendingFiles?.[getInlineDocSlot(idx === 0 ? 'BANK_PASSBOOK' : `BANK_PASSBOOK_${idx + 1}`)?.doc_id]}
                          uploading={uploadingDocId === getInlineDocSlot(idx === 0 ? 'BANK_PASSBOOK' : `BANK_PASSBOOK_${idx + 1}`)?.doc_id}
                          onSelectFile={(file) =>
                            handleInlineDocFile({
                              docType: idx === 0 ? 'BANK_PASSBOOK' : `BANK_PASSBOOK_${idx + 1}`,
                              docLabel: `Bank Proof (${acc.bank_name || `Account #${idx + 1}`})`,
                              docScope: 'COMMON',
                              isLifetime: true,
                              file,
                            })
                          }
                          onRemove={() => handleRemoveInlineDoc(idx === 0 ? 'BANK_PASSBOOK' : `BANK_PASSBOOK_${idx + 1}`)}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <div className="driver-field-group full-width" style={{ marginTop: '4px' }}>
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

            {/* ── SECTION 05: DRIVER-WISE KYC DOCUMENTS & VALIDATION ── */}
            <div className="driver-section-card">
              <div className="driver-section-header">
                <div className="driver-section-badge">
                  <span className="driver-section-pill orange">
                    <FileText size={12} /> 05
                  </span>
                  <span>Driver KYC Documents &amp; Validation Dates</span>
                </div>
                <span className="driver-section-hint">Driver-wise KYC (DL expiry syncs automatically)</span>
              </div>

              <YearWiseDocumentsPanel
                showYearGrouping={false}
                commonPresets={[]}
                title="Extra & Additional Driver Documents (Police Verification, Medical, Remarks)"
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
