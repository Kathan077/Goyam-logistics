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
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import YearWiseDocumentsPanel, { formatDocDateInput, buildDocRow } from '../../components/common/YearWiseDocumentsPanel';
import InlineDocUploadChip from '../../components/common/InlineDocUploadChip';
import { getCurrentFinancialYear } from '../../utils/financialYear';
import './vehicles.css';

const LazyDriverFormModal = lazy(() => import('./DriverFormModal'));
const LazyCustomerFormModal = lazy(() => import('./CustomerFormModal'));

const VEHICLE_COMMON_PRESETS = [
  { doc_type: 'RC_BOOK', doc_label: 'RC Book (Registration Certificate)', is_lifetime: true, mandatory: true },
  { doc_type: 'ROAD_TAX_LIFETIME', doc_label: 'One-Time / Lifetime Road Tax Receipt', is_lifetime: true },
];

const VEHICLE_DOC_OPTIONS = [
  { value: 'INSURANCE', label: 'Motor Insurance Policy' },
  { value: 'FITNESS', label: 'RTO Fitness Certificate' },
  { value: 'PERMIT', label: 'National / State Permit' },
  { value: 'PUC', label: 'PUC Emission Certificate' },
  { value: 'ROAD_TAX', label: 'Annual / State Road Tax' },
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
  allowQuickOwner = true,
  defaultDriverId = '',
  defaultVehicleNumber = '',
  defaultOwnerCustomer = null,
}) => {
  const { user } = useAuth();
  const canEditOwnership =
    user?.role === 'ADMIN' ||
    user?.role === 'ACCOUNTS' ||
    user?.permissions?.admin_controls?.can_edit_vehicle_ownership === true;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [ownershipOption, setOwnershipOption] = useState('Own');
  const [customOwnershipType, setCustomOwnershipType] = useState('');
  const [pendingFiles, setPendingFiles] = useState({});
  const [uploadingDocId, setUploadingDocId] = useState('');
  const [showQuickDriverModal, setShowQuickDriverModal] = useState(false);
  const [showQuickOwnerModal, setShowQuickOwnerModal] = useState(false);
  const [autoAddOwnerToCustomer, setAutoAddOwnerToCustomer] = useState(true);

  const initialFormState = {
    vehicle_number: '',
    truck_size: '40 ft',
    type: 'Own',
    ownership_mode: 'OWN',
    contract_hire: {
      start_date: '',
      end_date: '',
      rate_amount: '',
      billing_cycle: 'Annual',
      notes: '',
    },
    transporter_name: '',
    owner_company: '',
    owner_company_name: '',
    owner_company_code: '',
    owner_company_type: '',
    owner_company_gstin: '',
    owner_customer: '',
    owner_customer_name: '',
    owner_customer_mobile: '',
    owner_customer_gstin: '',
    owner_customer_pan: '',
    owner_details: '',
    assigned_driver: '',
    assigned_driver_name: '',
    assigned_driver_mobile: '',
    driver_assigned_from: new Date().toISOString().slice(0, 10),
    insurance_expiry: '',
    fitness_expiry: '',
    permit_expiry: '',
    puc_expiry: '',
    tax_expiry: '',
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
        const [compRes, drvRes, custRes] = await Promise.all([
          vehicleService.getCompanies().catch(() => ({ data: [] })),
          driverService.getDrivers({ limit: 500 }).catch(() => ({ data: [] })),
          customerService.getCustomers({ limit: 500 }).catch(() => ({ data: [] })),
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
        const custList = Array.isArray(custRes?.data?.customers)
          ? custRes.data.customers
          : Array.isArray(custRes?.data)
          ? custRes.data
          : [];

        setCompanies(compList);
        setDrivers(drvList);
        setCustomers(custList);

        // If creating fresh vehicle with no ownership chosen yet and companies loaded, preselect first operating company
        if (!vehicleToEdit && !defaultOwnerCustomer && compList.length > 0) {
          setFormData((prev) => {
            if (prev.owner_company || prev.owner_customer || prev.type === 'Market') return prev;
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
  }, [isOpen, vehicleToEdit, defaultOwnerCustomer]);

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

      const ownerCustObj =
        vehicleToEdit.owner_customer && typeof vehicleToEdit.owner_customer === 'object'
          ? vehicleToEdit.owner_customer
          : null;
      const ownerCustId = ownerCustObj?._id || vehicleToEdit.owner_customer || '';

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
      const mode = vehicleToEdit.ownership_mode || (rawType === 'Market' ? 'MARKET' : 'OWN');
      if (mode === 'CONTRACT_OWN') {
        setOwnershipOption('CONTRACT_OWN');
        setCustomOwnershipType('');
      } else if (ownerCompId) {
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
        ownership_mode: mode,
        contract_hire: {
          start_date: toDateInputValue(vehicleToEdit.contract_hire?.start_date),
          end_date: toDateInputValue(vehicleToEdit.contract_hire?.end_date),
          rate_amount: vehicleToEdit.contract_hire?.rate_amount ?? '',
          billing_cycle: vehicleToEdit.contract_hire?.billing_cycle || 'Annual',
          notes: vehicleToEdit.contract_hire?.notes || '',
        },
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
        owner_customer: ownerCustId,
        owner_customer_name:
          ownerCustObj?.name || vehicleToEdit.owner_customer_name || '',
        owner_customer_mobile:
          ownerCustObj?.phone ||
          ownerCustObj?.contact_no ||
          vehicleToEdit.owner_customer_mobile ||
          '',
        owner_customer_gstin:
          ownerCustObj?.gstin || vehicleToEdit.owner_customer_gstin || '',
        owner_customer_pan:
          ownerCustObj?.pan_no || vehicleToEdit.owner_customer_pan || '',
        owner_details: vehicleToEdit.owner_details || '',
        assigned_driver: assignedDrvId,
        assigned_driver_name: assignedDrvName,
        assigned_driver_mobile: assignedDrvMobile,
        driver_assigned_from: toDateInputValue(vehicleToEdit.driver_assigned_from) || new Date().toISOString().slice(0, 10),
        insurance_expiry: toDateInputValue(vehicleToEdit.insurance_expiry),
        fitness_expiry: toDateInputValue(vehicleToEdit.fitness_expiry),
        permit_expiry: toDateInputValue(vehicleToEdit.permit_expiry),
        puc_expiry: toDateInputValue(vehicleToEdit.puc_expiry),
        tax_expiry: toDateInputValue(vehicleToEdit.tax_expiry),
        documents: normalizedDocs,
        isActive: vehicleToEdit.isActive !== undefined ? vehicleToEdit.isActive : true,
      });
      setAutoAddOwnerToCustomer(true);
    } else if (defaultOwnerCustomer?._id) {
      setOwnershipOption('Market');
      setCustomOwnershipType('');
      setAutoAddOwnerToCustomer(true);
      setFormData({
        ...initialFormState,
        type: 'Market',
        vehicle_number: (defaultVehicleNumber || '').toUpperCase(),
        assigned_driver: defaultDriverId || '',
        owner_customer: defaultOwnerCustomer._id,
        owner_customer_name: defaultOwnerCustomer.name || '',
        owner_customer_mobile: defaultOwnerCustomer.phone || defaultOwnerCustomer.contact_no || '',
        owner_customer_gstin: defaultOwnerCustomer.gstin || '',
        owner_customer_pan: defaultOwnerCustomer.pan_no || '',
        transporter_name: defaultOwnerCustomer.name || '',
      });
    } else {
      setOwnershipOption('Own');
      setCustomOwnershipType('');
      setAutoAddOwnerToCustomer(true);
      setFormData({
        ...initialFormState,
        vehicle_number: (defaultVehicleNumber || '').toUpperCase(),
        assigned_driver: defaultDriverId || '',
      });
    }
  }, [vehicleToEdit, isOpen, defaultDriverId, defaultVehicleNumber, defaultOwnerCustomer]);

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

  const currentFY = useMemo(() => getCurrentFinancialYear(), []);

  const ownerCustomerGroups = useMemo(() => {
    const owners = [];
    const others = [];
    for (const c of customers) {
      if (['VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'].includes(c.party_category)) {
        owners.push(c);
      } else {
        others.push(c);
      }
    }
    return { owners, others };
  }, [customers]);

  const selectedOwnerCustomer = useMemo(
    () => customers.find((c) => c._id === formData.owner_customer) || null,
    [customers, formData.owner_customer]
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
        ownership_mode: 'OWN',
        owner_company: compId,
        owner_company_name: comp?.name || '',
        owner_company_code: comp?.code || '',
        owner_company_type: comp?.type || '',
        owner_company_gstin: comp?.gstin || '',
        owner_customer: '',
        owner_customer_name: '',
        owner_customer_mobile: '',
        owner_customer_gstin: '',
        owner_customer_pan: '',
        transporter_name: comp?.name || prev.transporter_name,
      }));
    } else if (val === 'CONTRACT_OWN') {
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Own',
        ownership_mode: 'CONTRACT_OWN',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
      }));
    } else if (val === 'Market') {
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Market',
        ownership_mode: 'MARKET',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
        transporter_name:
          prev.transporter_name && prev.transporter_name === prev.owner_company_name
            ? ''
            : prev.transporter_name,
      }));
    } else if (val === 'Own') {
      setCustomOwnershipType('');
      setFormData((prev) => ({
        ...prev,
        type: 'Own',
        ownership_mode: 'OWN',
        owner_company: '',
        owner_company_name: '',
        owner_company_code: '',
        owner_company_type: '',
        owner_company_gstin: '',
        owner_customer: '',
        owner_customer_name: '',
        owner_customer_mobile: '',
        owner_customer_gstin: '',
        owner_customer_pan: '',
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
    const initialDrvId =
      typeof vehicleToEdit?.assigned_driver === 'object'
        ? vehicleToEdit?.assigned_driver?._id || ''
        : vehicleToEdit?.assigned_driver || '';
    const isSameInitial = drvId && drvId === initialDrvId;
    const todayStr = new Date().toISOString().slice(0, 10);

    setFormData((prev) => ({
      ...prev,
      assigned_driver: drvId,
      assigned_driver_name: drv?.name || '',
      assigned_driver_mobile: drv?.mobile || '',
      driver_assigned_from: isSameInitial
        ? toDateInputValue(vehicleToEdit?.driver_assigned_from) || todayStr
        : drvId
        ? todayStr
        : '',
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
      driver_assigned_from: new Date().toISOString().slice(0, 10),
    }));
  };

  const handleOwnerCustomerSelectChange = (e) => {
    const custId = e.target.value;
    if (!custId) {
      setFormData((prev) => ({
        ...prev,
        owner_customer: '',
        owner_customer_name: '',
      }));
      return;
    }
    const cust = customers.find((c) => c._id === custId);
    if (!cust) return;
    setFormData((prev) => ({
      ...prev,
      owner_customer: cust._id,
      owner_customer_name: cust.name || '',
      owner_customer_mobile: cust.phone || cust.contact_no || prev.owner_customer_mobile || '',
      owner_customer_gstin: cust.gstin || prev.owner_customer_gstin || '',
      owner_customer_pan: cust.pan_no || prev.owner_customer_pan || '',
      transporter_name: cust.name || prev.transporter_name || '',
    }));
  };

  const handleQuickOwnerCreated = (createdCust) => {
    const custObj = createdCust?.data || createdCust;
    if (!custObj?._id) return;
    setCustomers((prev) => {
      const exists = prev.some((c) => c._id === custObj._id);
      return exists ? prev.map((c) => (c._id === custObj._id ? custObj : c)) : [custObj, ...prev];
    });
    setFormData((prev) => ({
      ...prev,
      type: prev.owner_company ? prev.type : 'Market',
      owner_customer: custObj._id,
      owner_customer_name: custObj.name || '',
      owner_customer_mobile: custObj.phone || custObj.contact_no || '',
      owner_customer_gstin: custObj.gstin || '',
      owner_customer_pan: custObj.pan_no || '',
      transporter_name: custObj.name || prev.transporter_name,
    }));
  };

  const getVehicleInlineDoc = (docType) => {
    const matches = (formData.documents || []).filter(
      (d) => String(d.doc_type || '').toUpperCase() === String(docType || '').toUpperCase()
    );
    if (matches.length === 0) return null;
    matches.sort((a, b) => new Date(b.expiry_date || 0) - new Date(a.expiry_date || 0));
    return matches[0];
  };

  const handleVehicleInlineFile = async ({ docType, docLabel, expiryDate = '', file }) => {
    if (!file) return;
    const existing = getVehicleInlineDoc(docType);
    const docRow = existing
      ? {
          ...existing,
          doc_year: existing.doc_year || currentFY,
          doc_scope: 'YEAR_WISE',
          is_lifetime: false,
          expiry_date: expiryDate || existing.expiry_date || '',
        }
      : {
          ...buildDocRow(currentFY, docType, docLabel, { doc_scope: 'YEAR_WISE', is_lifetime: false }),
          expiry_date: expiryDate || '',
        };

    setFormData((prev) => {
      const list = prev.documents || [];
      const idx = existing ? list.findIndex((d) => d.doc_id === existing.doc_id) : -1;
      const nextDocs = idx >= 0 ? list.map((d, i) => (i === idx ? docRow : d)) : [...list, docRow];
      return { ...prev, documents: nextDocs };
    });

    await handleDocFileSelect(docRow, file);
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
      const tax = pickLatestExpiry('ROAD_TAX') || pickLatestExpiry('TAX');
      if (ins) next.insurance_expiry = ins;
      if (fit) next.fitness_expiry = fit;
      if (per) next.permit_expiry = per;
      if (puc) next.puc_expiry = puc;
      if (tax) next.tax_expiry = tax;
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
        fd.append('doc_scope', docRow.doc_scope || 'YEAR_WISE');
        fd.append('doc_type', docRow.doc_type || 'OTHER');
        fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
        if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
        if (docRow.expiry_date && !docRow.is_lifetime) fd.append('expiry_date', docRow.expiry_date);
        fd.append('is_lifetime', docRow.is_lifetime ? 'true' : 'false');
        fd.append('is_extra', docRow.is_extra ? 'true' : 'false');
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
            tax_expiry: toDateInputValue(updatedVehicle.tax_expiry) || prev.tax_expiry,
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

      const effectiveOwnershipMode =
        ownershipOption === 'CONTRACT_OWN'
          ? 'CONTRACT_OWN'
          : effectiveType === 'Market'
          ? 'MARKET'
          : 'OWN';

      const payload = {
        vehicle_number: formData.vehicle_number.toUpperCase().trim(),
        truck_size: formData.truck_size.trim(),
        type: effectiveOwnershipMode === 'MARKET' ? 'Market' : 'Own',
        ownership_mode: effectiveOwnershipMode,
        contract_hire:
          effectiveOwnershipMode === 'CONTRACT_OWN'
            ? {
                start_date: formData.contract_hire?.start_date || null,
                end_date: formData.contract_hire?.end_date || null,
                rate_amount: parseFloat(formData.contract_hire?.rate_amount) || 0,
                billing_cycle: formData.contract_hire?.billing_cycle || 'Annual',
                notes: String(formData.contract_hire?.notes || '').trim(),
              }
            : undefined,
        transporter_name:
          effectiveType === 'Market' || !formData.owner_company
            ? formData.transporter_name.trim()
            : formData.owner_company_name || formData.transporter_name.trim(),
        owner_company: formData.owner_company || null,
        owner_company_name: formData.owner_company_name || '',
        owner_company_code: formData.owner_company_code || '',
        owner_company_type: formData.owner_company_type || '',
        owner_company_gstin: formData.owner_company_gstin || '',
        owner_customer: formData.owner_customer || null,
        owner_customer_name:
          formData.owner_customer_name.trim() || formData.transporter_name.trim(),
        owner_customer_mobile: formData.owner_customer_mobile.trim(),
        owner_customer_gstin: formData.owner_customer_gstin.trim().toUpperCase(),
        owner_customer_pan: formData.owner_customer_pan.trim().toUpperCase(),
        auto_add_owner_to_customer: autoAddOwnerToCustomer,
        owner_details: formData.owner_details.trim(),
        assigned_driver: formData.assigned_driver || null,
        assigned_driver_name: formData.assigned_driver_name || '',
        assigned_driver_mobile: formData.assigned_driver_mobile || '',
        driver_assigned_from: formData.assigned_driver ? (formData.driver_assigned_from || null) : null,
        insurance_expiry: formData.insurance_expiry || null,
        fitness_expiry: formData.fitness_expiry || null,
        permit_expiry: formData.permit_expiry || null,
        puc_expiry: formData.puc_expiry || null,
        tax_expiry: formData.tax_expiry || null,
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
          fd.append('doc_scope', docRow.doc_scope || 'YEAR_WISE');
          fd.append('doc_type', docRow.doc_type || 'OTHER');
          fd.append('doc_label', docRow.doc_label || docRow.doc_type || 'Document');
          if (docRow.issue_date) fd.append('issue_date', docRow.issue_date);
          if (docRow.expiry_date && !docRow.is_lifetime) fd.append('expiry_date', docRow.expiry_date);
          fd.append('is_lifetime', docRow.is_lifetime ? 'true' : 'false');
          fd.append('is_extra', docRow.is_extra ? 'true' : 'false');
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
                  <label className="vehicle-form-label"><span>Vehicle Registration No * <FieldHelp title="Registration No." text={FIELD_HELP.vehicle.regNo} /></span></label>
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
                  <label className="vehicle-form-label"><span>Truck Physical Size * <FieldHelp title="Truck Size" text={FIELD_HELP.vehicle.truckSize} /></span></label>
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
                  <FieldHelp title="Bidirectional Driver Sync" text={FIELD_HELP.vehicle.assignedDriver} />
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
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginTop: '6px',
                      fontSize: '0.74rem',
                      color: '#0F172A',
                      background: '#FFF7ED',
                      border: '1px solid #FED7AA',
                      borderRadius: '8px',
                      padding: '6px 10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.71rem', fontWeight: 750, color: '#9A3412' }}>
                      <span>Start / Transfer Date:</span>
                      <input
                        type="date"
                        className="vehicle-form-input font-mono"
                        style={{ padding: '4px 8px', height: '28px', width: '132px', fontSize: '0.72rem' }}
                        value={formData.driver_assigned_from || ''}
                        onChange={(e) => setFormData((prev) => ({ ...prev, driver_assigned_from: e.target.value }))}
                        title="Previous driver closes on this date and new driver starts on this date"
                      />
                    </label>
                  </div>
                )}

                {/* Inline Driver Tenure History Table inside Edit Modal */}
                {Array.isArray(vehicleToEdit?.driver_history) && vehicleToEdit.driver_history.length > 0 && (
                  <div
                    style={{
                      marginTop: '8px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: '10px',
                      padding: '8px 10px',
                    }}
                  >
                    <div style={{ fontSize: '0.68rem', fontWeight: 850, textTransform: 'uppercase', color: '#475569', marginBottom: '5px' }}>
                      Driver Tenure History ({vehicleToEdit.driver_history.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '115px', overflowY: 'auto' }}>
                      {[...vehicleToEdit.driver_history].reverse().map((h, i) => (
                        <div
                          key={h._id || i}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            fontSize: '0.72rem',
                            padding: '4px 8px',
                            background: h.is_current ? '#FFF7ED' : '#FFFFFF',
                            border: `1px solid ${h.is_current ? '#FED7AA' : '#E2E8F0'}`,
                            borderRadius: '6px',
                          }}
                        >
                          <span style={{ fontWeight: 750, color: '#0F172A' }}>
                            {h.driver_name || 'Pilot'}
                            {h.is_current ? ' (Current)' : ''}
                          </span>
                          <span className="font-mono" style={{ color: '#64748B', fontSize: '0.69rem' }}>
                            {h.from_date ? new Date(h.from_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                            {' → '}
                            {h.is_current
                              ? 'Present'
                              : h.to_date
                              ? new Date(h.to_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                              : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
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
                  <label className="vehicle-form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Owner Company / Fleet Type *</span>
                    {!canEditOwnership && vehicleToEdit && (
                      <span style={{ fontSize: '0.65rem', color: '#B45309', fontWeight: 800 }}>🔒 Admin Locked</span>
                    )}
                  </label>
                  <select
                    className="vehicle-form-input"
                    value={ownershipOption}
                    onChange={handleOwnershipSelectChange}
                    disabled={!canEditOwnership && Boolean(vehicleToEdit)}
                  >
                    {companies.length > 0 && (
                      <optgroup label="Operating Companies (Own Fleet — Works Across All 3)">
                        {companies.map((c) => (
                          <option key={c._id} value={`COMPANY:${c._id}`}>
                            {c.name} ({c.code} — {c.type === 'NON_GST' ? 'NON-GST' : 'GST'})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="General / Hired Fleet">
                      <option value="Own">Own Goyam Fleet (General)</option>
                      {canEditOwnership && (
                        <option value="CONTRACT_OWN">Contract Hired (1-Yr / Fixed Period — Treated as Own)</option>
                      )}
                      <option value="Market">Market / 3rd-Party Truck (Per-Trip Hire)</option>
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

              {(formData.ownership_mode === 'CONTRACT_OWN' || ownershipOption === 'CONTRACT_OWN') && (
                <div
                  style={{
                    marginTop: '6px',
                    background: '#EFF6FF',
                    border: '1px solid #BFDBFE',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 850, color: '#1E3A8A', textTransform: 'uppercase' }}>
                      Fixed-Period Contract Hire (Treated as Company Own Fleet on LR)
                    </span>
                    {formData.contract_hire?.end_date && new Date(formData.contract_hire.end_date) < new Date() && (
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, background: '#FEE2E2', color: '#B91C1C', padding: '2px 8px', borderRadius: '99px' }}>
                        Contract Expired
                      </span>
                    )}
                  </div>
                  <div className="vehicle-grid-4">
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label">Contract Start Date *</label>
                      <input
                        type="date"
                        className="vehicle-form-input"
                        disabled={!canEditOwnership}
                        value={formData.contract_hire?.start_date || ''}
                        onChange={e => setFormData(prev => ({ ...prev, contract_hire: { ...prev.contract_hire, start_date: e.target.value } }))}
                      />
                    </div>
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label">Contract End Date *</label>
                      <input
                        type="date"
                        className="vehicle-form-input"
                        disabled={!canEditOwnership}
                        value={formData.contract_hire?.end_date || ''}
                        onChange={e => setFormData(prev => ({ ...prev, contract_hire: { ...prev.contract_hire, end_date: e.target.value } }))}
                      />
                    </div>
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label">Agreed Hire Rate (₹)</label>
                      <input
                        type="number"
                        className="vehicle-form-input font-mono font-bold"
                        disabled={!canEditOwnership}
                        value={formData.contract_hire?.rate_amount ?? ''}
                        onChange={e => setFormData(prev => ({ ...prev, contract_hire: { ...prev.contract_hire, rate_amount: e.target.value } }))}
                        placeholder="e.g. 1200000"
                      />
                    </div>
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label">Billing Cycle</label>
                      <select
                        className="vehicle-form-input"
                        disabled={!canEditOwnership}
                        value={formData.contract_hire?.billing_cycle || 'Annual'}
                        onChange={e => setFormData(prev => ({ ...prev, contract_hire: { ...prev.contract_hire, billing_cycle: e.target.value } }))}
                      >
                        <option value="Annual">Annual</option>
                        <option value="Monthly">Monthly</option>
                        <option value="Fixed">Fixed Contract</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {(formData.type === 'Market' || formData.ownership_mode === 'CONTRACT_OWN' || ownershipOption === '__OTHER__' || Boolean(formData.owner_customer)) && (
                <div
                  style={{
                    marginTop: '6px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '0.73rem', fontWeight: 850, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Owner / Transporter — Customer Master Sync
                    </span>
                    {selectedOwnerCustomer && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#15803D', background: '#DCFCE7', padding: '2px 8px', borderRadius: '99px' }}>
                        Linked to Customer Master
                      </span>
                    )}
                  </div>

                  <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                    <label className="vehicle-form-label">Select Existing Owner / Customer</label>
                    <div className="fleet-assign-row">
                      <select
                        className="vehicle-form-input"
                        value={formData.owner_customer}
                        onChange={handleOwnerCustomerSelectChange}
                      >
                        <option value="">-- Type New Owner below or Select Customer --</option>
                        {ownerCustomerGroups.owners.length > 0 && (
                          <optgroup label="Vehicle Owners & Transporters">
                            {ownerCustomerGroups.owners.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.name}
                                {c.phone || c.contact_no ? ` (${c.phone || c.contact_no})` : ''}
                                {c.gstin ? ` • ${c.gstin}` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {ownerCustomerGroups.others.length > 0 && (
                          <optgroup label="All Other Customer Master Parties">
                            {ownerCustomerGroups.others.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.name}
                                {c.phone || c.contact_no ? ` (${c.phone || c.contact_no})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      {allowQuickOwner && (
                        <button
                          type="button"
                          className="btn-quick-add-link"
                          onClick={() => setShowQuickOwnerModal(true)}
                          title="Open Customer Master form to add & link this Owner"
                        >
                          <UserPlus size={14} />
                          <span>New Owner</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="vehicle-grid-3">
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label">Owner Mobile</label>
                      <input
                        type="text"
                        name="owner_customer_mobile"
                        value={formData.owner_customer_mobile}
                        onChange={handleChange}
                        placeholder="10-digit contact"
                        className="vehicle-form-input font-mono"
                      />
                    </div>
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label"><span>Owner GSTIN <FieldHelp title="Owner GSTIN" text={FIELD_HELP.customer.gstin} /></span></label>
                      <input
                        type="text"
                        name="owner_customer_gstin"
                        value={formData.owner_customer_gstin}
                        onChange={handleChange}
                        placeholder="15-char GSTIN"
                        className="vehicle-form-input font-mono"
                        style={{ textTransform: 'uppercase' }}
                        maxLength={15}
                      />
                    </div>
                    <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                      <label className="vehicle-form-label"><span>Owner PAN <FieldHelp title="Owner PAN" text={FIELD_HELP.customer.pan} /></span></label>
                      <input
                        type="text"
                        name="owner_customer_pan"
                        value={formData.owner_customer_pan}
                        onChange={handleChange}
                        placeholder="10-char PAN"
                        className="vehicle-form-input font-mono"
                        style={{ textTransform: 'uppercase' }}
                        maxLength={10}
                      />
                    </div>
                  </div>

                  <div className="vehicle-form-group" style={{ marginBottom: 0 }}>
                    <label className="vehicle-form-label">Market Owner / Fleet Details &amp; Broker Notes</label>
                    <input
                      type="text"
                      name="owner_details"
                      value={formData.owner_details}
                      onChange={handleChange}
                      placeholder="Agreement terms, city, or broker reference..."
                      className="vehicle-form-input"
                    />
                  </div>

                  {!formData.owner_customer && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', fontWeight: 700, color: '#0369A1', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={autoAddOwnerToCustomer}
                        onChange={(e) => setAutoAddOwnerToCustomer(e.target.checked)}
                        style={{ accentColor: '#0284C7', width: '15px', height: '15px' }}
                      />
                      <span>Automatically create &amp; sync this Owner into Customer Master on Save</span>
                    </label>
                  )}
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
                  <InlineDocUploadChip
                    uploadLabel="Upload Insurance PDF/Img"
                    docRow={getVehicleInlineDoc('INSURANCE')}
                    queuedFile={pendingFiles?.[getVehicleInlineDoc('INSURANCE')?.doc_id]}
                    uploading={uploadingDocId === getVehicleInlineDoc('INSURANCE')?.doc_id}
                    onSelectFile={(file) =>
                      handleVehicleInlineFile({
                        docType: 'INSURANCE',
                        docLabel: 'Motor Insurance Policy',
                        expiryDate: formData.insurance_expiry,
                        file,
                      })
                    }
                    onRemove={() => {
                      const d = getVehicleInlineDoc('INSURANCE');
                      if (d) handleRemoveDoc(d);
                    }}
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
                  <InlineDocUploadChip
                    uploadLabel="Upload Fitness PDF/Img"
                    docRow={getVehicleInlineDoc('FITNESS')}
                    queuedFile={pendingFiles?.[getVehicleInlineDoc('FITNESS')?.doc_id]}
                    uploading={uploadingDocId === getVehicleInlineDoc('FITNESS')?.doc_id}
                    onSelectFile={(file) =>
                      handleVehicleInlineFile({
                        docType: 'FITNESS',
                        docLabel: 'RTO Fitness Certificate',
                        expiryDate: formData.fitness_expiry,
                        file,
                      })
                    }
                    onRemove={() => {
                      const d = getVehicleInlineDoc('FITNESS');
                      if (d) handleRemoveDoc(d);
                    }}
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
                  <InlineDocUploadChip
                    uploadLabel="Upload Permit PDF/Img"
                    docRow={getVehicleInlineDoc('PERMIT')}
                    queuedFile={pendingFiles?.[getVehicleInlineDoc('PERMIT')?.doc_id]}
                    uploading={uploadingDocId === getVehicleInlineDoc('PERMIT')?.doc_id}
                    onSelectFile={(file) =>
                      handleVehicleInlineFile({
                        docType: 'PERMIT',
                        docLabel: 'National / State Permit',
                        expiryDate: formData.permit_expiry,
                        file,
                      })
                    }
                    onRemove={() => {
                      const d = getVehicleInlineDoc('PERMIT');
                      if (d) handleRemoveDoc(d);
                    }}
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
                  <InlineDocUploadChip
                    uploadLabel="Upload PUC PDF/Img"
                    docRow={getVehicleInlineDoc('PUC')}
                    queuedFile={pendingFiles?.[getVehicleInlineDoc('PUC')?.doc_id]}
                    uploading={uploadingDocId === getVehicleInlineDoc('PUC')?.doc_id}
                    onSelectFile={(file) =>
                      handleVehicleInlineFile({
                        docType: 'PUC',
                        docLabel: 'PUC Emission Certificate',
                        expiryDate: formData.puc_expiry,
                        file,
                      })
                    }
                    onRemove={() => {
                      const d = getVehicleInlineDoc('PUC');
                      if (d) handleRemoveDoc(d);
                    }}
                  />
                </div>

                <div className="vehicle-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="vehicle-form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> Annual / State Road Tax Expiry (MV Tax)
                  </label>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="date"
                      name="tax_expiry"
                      value={formData.tax_expiry}
                      onChange={handleChange}
                      className="vehicle-form-input font-mono"
                      style={{ maxWidth: '240px' }}
                    />
                    <InlineDocUploadChip
                      uploadLabel="Upload Road Tax PDF/Img"
                      docRow={getVehicleInlineDoc('ROAD_TAX')}
                      queuedFile={pendingFiles?.[getVehicleInlineDoc('ROAD_TAX')?.doc_id]}
                      uploading={uploadingDocId === getVehicleInlineDoc('ROAD_TAX')?.doc_id}
                      onSelectFile={(file) =>
                        handleVehicleInlineFile({
                          docType: 'ROAD_TAX',
                          docLabel: 'Annual / State Road Tax',
                          expiryDate: formData.tax_expiry,
                          file,
                        })
                      }
                      onRemove={() => {
                        const d = getVehicleInlineDoc('ROAD_TAX');
                        if (d) handleRemoveDoc(d);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Common Lifetime (RC Book) + Year-Wise Documents Panel */}
              <YearWiseDocumentsPanel
                commonTitle="Common / Lifetime Documents (RC Book & One-Time Tax — Permanent)"
                commonPresets={VEHICLE_COMMON_PRESETS}
                title="Year-Wise Renewable & Extra Compliance Docs (Insurance / Fitness / Permit / PUC)"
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

      {/* Nested Quick-Add Owner / Customer Modal */}
      {showQuickOwnerModal && (
        <Suspense fallback={null}>
          <LazyCustomerFormModal
            isOpen={showQuickOwnerModal}
            isNested={true}
            allowQuickVehicle={false}
            defaultPartyCategory="VEHICLE_OWNER"
            prefillOwner={{
              name: formData.transporter_name || formData.owner_customer_name || '',
              phone: formData.owner_customer_mobile || '',
              gstin: formData.owner_customer_gstin || '',
              pan_no: formData.owner_customer_pan || '',
            }}
            onClose={() => setShowQuickOwnerModal(false)}
            onSuccess={handleQuickOwnerCreated}
          />
        </Suspense>
      )}
    </div>
  );
};

export default VehicleFormModal;
