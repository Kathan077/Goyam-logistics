import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import {
  X,
  Building2,
  User,
  Phone,
  Mail,
  FileText,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Plus,
  Trash2,
  CreditCard,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  Download,
  ExternalLink,
  Truck
} from 'lucide-react';
import customerService from '../../services/customer.service';
import vehicleService from '../../services/vehicle.service';
import { consignorService } from '../../services/master.service';
import ConsignorFormModal from './ConsignorFormModal';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import {
  buildInitialCustomerDocuments,
  getDocExpiryStatus,
  resolveUploadedFileUrl,
  triggerBlobPdfDownload,
} from '../../utils/customerDocUtils';
import './customers.css';

const LazyVehicleFormModal = lazy(() => import('./VehicleFormModal'));

const DESIGNATION_PRESETS = [
  'Director',
  'Sales Person',
  'Accountant',
  'Operations / Dispatch',
  'Manager',
  'Owner / Partner',
  'Export / Import Executive',
  'Logistics Head',
];

const REF_TYPE_PRESETS = [
  'CHA',
  'Forwarder',
  'CHA / Forwarder',
  'Broker / Agent',
  'Customer Reference',
  'Freight Partner',
];

const buildDefaultContactPersons = (existingList = [], legacyName = '', legacyMobile = '') => {
  const basePresets = ['Director', 'Sales Person', 'Accountant', 'Operations / Dispatch'];
  const normalized = Array.isArray(existingList)
    ? existingList.map((p, idx) => ({
        slot_label: p?.slot_label || `Person ${idx + 1}`,
        designation: p?.designation || basePresets[idx] || 'Contact Person',
        name: p?.name || '',
        mobile: p?.mobile || '',
        email: p?.email || '',
        is_primary: idx === 0 ? true : Boolean(p?.is_primary),
      }))
    : [];

  while (normalized.length < 4) {
    const idx = normalized.length;
    normalized.push({
      slot_label: `Person ${idx + 1}`,
      designation: basePresets[idx] || 'Contact Person',
      name: idx === 0 && legacyName ? legacyName : '',
      mobile: idx === 0 && legacyMobile ? legacyMobile : '',
      email: '',
      is_primary: idx === 0,
    });
  }

  return normalized;
};

export const CustomerFormModal = ({
  isOpen,
  onClose,
  customerToEdit = null,
  onSuccess,
  isNested = false,
  allowQuickVehicle = true,
  allowQuickSubParty = true,
  defaultPartyCategory = 'CUSTOMER',
  defaultCustomerCategory = 'BOTH',
  prefillOwner = null,
}) => {
  const isEditMode = Boolean(customerToEdit);
  const { activeCompany } = useAuth();

  // Form State matching ERP Fields
  const [formData, setFormData] = useState({
    company: '',
    code: '',
    name: '',
    common_name: '',
    customer_category: 'CONSIGNOR_CONSIGNEE',
    party_category: 'CUSTOMER',
    ledger_group: 'Sundry Debtors',
    area_name: '',
    area_code: '',
    address: '',
    courier_same_as_gst: false,
    courier_address: '',
    courier_city: '',
    courier_state: '',
    courier_pincode: '',
    pincode: '',
    party_roles: {
      is_customer: true,
      is_consignor: false,
      is_consignee: false,
      is_billing_party: false,
      is_cha_forwarder: false,
    },
    party_link_rules: [],
    factory_addresses: [],
    city: '',
    state: '',
    state_code: '',
    gstin: '',
    pan_no: '',
    contact_person: '',
    phone: '',
    contact_no: '',
    email: '',
    contact_persons: buildDefaultContactPersons(),
    remarks: '',
    referred_by: '',
    referred_by_name: '',
    ref_company_name: '',
    ref_type: '',
    ref_person_name: '',
    ref_person_designation: '',
    billing_mode: 'DIRECT',
    billing_party: '',
    billing_party_name: '',
    billing_party_gstin: '',
    billing_party_pan: '',
    billing_party_address: '',
    billing_party_city: '',
    billing_party_state: '',
    billing_party_state_code: '',
    billing_party_contact_person: '',
    billing_party_phone: '',
    billing_party_email: '',
    billing_party_tds: '',
    tds: '',
    opening_balance_cr: '',
    opening_balance_db: '',
    opening_balance_bills: [],
    documents: buildInitialCustomerDocuments(),
    isActive: true,
  });

  // Quick CHA / Forwarder & Billing Party Popup states (keep hooks before early return)
  const [showQuickSubPartyModal, setShowQuickSubPartyModal] = useState(false);
  const [quickSubPartyTarget, setQuickSubPartyTarget] = useState('CHA');
  const [autoRegisterCha, setAutoRegisterCha] = useState(true);
  const [autoRegisterBillingParty, setAutoRegisterBillingParty] = useState(true);
  const [showBillingPopup, setShowBillingPopup] = useState(false);
  const [billingPopupError, setBillingPopupError] = useState('');
  const [billingDraft, setBillingDraft] = useState({
    billing_mode: 'CUSTOM_BILLING_PARTY',
    billing_party: '',
    billing_party_name: '',
    billing_party_gstin: '',
    billing_party_pan: '',
    billing_party_address: '',
    billing_party_city: '',
    billing_party_state: '',
    billing_party_state_code: '',
    billing_party_contact_person: '',
    billing_party_phone: '',
    billing_party_email: '',
    billing_party_tds: '',
  });

  // Pending document files queued on New Customer creation before customer ID exists
  const [pendingDocFiles, setPendingDocFiles] = useState({});
  const [uploadingDocType, setUploadingDocType] = useState('');
  const [downloadingKyc, setDownloadingKyc] = useState(false);

  // Available customers for "Referred By / Customer Reference" dropdown
  const [referenceOptions, setReferenceOptions] = useState([]);

  // Bidirectional Vehicle Master Owner Sync state
  const [allVehicles, setAllVehicles] = useState([]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState([]);
  const [attachVehiclePick, setAttachVehiclePick] = useState('');
  const [showQuickVehicleModal, setShowQuickVehicleModal] = useState(false);

  // Linked Consignors & Consignees (Multi-link per Customer)
  const [linkedConsignors, setLinkedConsignors] = useState([]);
  const [pendingConsignorIds, setPendingConsignorIds] = useState([]);
  const [showConsignorModal, setShowConsignorModal] = useState(false);
  const [editingConsignorRecord, setEditingConsignorRecord] = useState(null);

  // State for adding a new bill line in "Balance Brief Information"
  const [newBill, setNewBill] = useState({
    against_bill: '',
    bill_date: '',
    amount: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);
  const initSessionKeyRef = useRef('');

  // Reset or pre-fill only when modal opens or edited record changes (prevents typed data disappearing on re-renders)
  useEffect(() => {
    if (!isOpen) {
      initSessionKeyRef.current = '';
      return;
    }
    const sessionKey = `${customerToEdit?._id || 'NEW'}::${activeCompany?._id || ''}::${defaultPartyCategory || ''}::${defaultCustomerCategory || ''}`;
    if (initSessionKeyRef.current === sessionKey) {
      return;
    }
    initSessionKeyRef.current = sessionKey;

    if (isOpen) {
      if (customerToEdit) {
        setFormData({
          company: customerToEdit.company?._id || customerToEdit.company || activeCompany?._id || '',
          code: customerToEdit.code || '',
          name: customerToEdit.name || '',
          common_name: customerToEdit.common_name || '',
          customer_category: customerToEdit.customer_category || 'CONSIGNOR_CONSIGNEE',
          party_category: customerToEdit.party_category || 'CUSTOMER',
          area_name: customerToEdit.area_name || '',
          area_code: customerToEdit.area_code || '',
          address: customerToEdit.address || '',
          pincode: customerToEdit.pincode || '',
          party_roles: {
            is_customer: customerToEdit.party_roles?.is_customer !== false,
            is_consignor: Boolean(customerToEdit.party_roles?.is_consignor),
            is_consignee: Boolean(customerToEdit.party_roles?.is_consignee),
            is_billing_party: Boolean(customerToEdit.party_roles?.is_billing_party),
            is_cha_forwarder:
              Boolean(customerToEdit.party_roles?.is_cha_forwarder) ||
              ['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(customerToEdit.customer_category),
          },
          party_link_rules: Array.isArray(customerToEdit.party_link_rules)
            ? customerToEdit.party_link_rules.map((r) => ({
                operation_type: r.operation_type || 'All',
                consignor_id: r.consignor_id?._id || r.consignor_id || '',
                consignor_name: r.consignor_id?.name || r.consignor_name || '',
                consignee_id: r.consignee_id?._id || r.consignee_id || '',
                consignee_name: r.consignee_id?.name || r.consignee_name || '',
                billing_party_id: r.billing_party_id?._id || r.billing_party_id || '',
                billing_party_name: r.billing_party_id?.name || r.billing_party_name || '',
                factory_unit_number: r.factory_unit_number || '',
                is_default: Boolean(r.is_default),
                notes: r.notes || '',
              }))
            : [],
          factory_addresses: Array.isArray(customerToEdit.factory_addresses)
            ? customerToEdit.factory_addresses.map((fa, faIdx) => ({
                unit_number: fa.unit_number || `Unit ${faIdx + 1}`,
                unit_name: fa.unit_name || '',
                area_name: fa.area_name || '',
                area_code: fa.area_code || '',
                address: fa.address || '',
                city: fa.city || '',
                state: fa.state || '',
                pincode: fa.pincode || '',
                contact_person: fa.contact_person || '',
                contact_no: fa.contact_no || '',
              }))
            : [],
          city: customerToEdit.city || '',
          state: customerToEdit.state || '',
          state_code: customerToEdit.state_code || '',
          ledger_group: customerToEdit.ledger_group || (['VEHICLE_OWNER', 'TRANSPORTER'].includes(customerToEdit.party_category) ? 'Sundry Creditors' : 'Sundry Debtors'),
          courier_same_as_gst: Boolean(customerToEdit.courier_same_as_gst),
          courier_address: customerToEdit.courier_address || '',
          courier_city: customerToEdit.courier_city || '',
          courier_state: customerToEdit.courier_state || '',
          courier_pincode: customerToEdit.courier_pincode || '',
          gstin: customerToEdit.gstin || '',
          pan_no: customerToEdit.pan_no || '',
          contact_person: customerToEdit.contact_person || '',
          phone: customerToEdit.phone || customerToEdit.contact_no || '',
          contact_no: customerToEdit.contact_no || customerToEdit.phone || '',
          email: customerToEdit.email || '',
          contact_persons: buildDefaultContactPersons(
            customerToEdit.contact_persons,
            customerToEdit.contact_person || '',
            customerToEdit.contact_no || customerToEdit.phone || ''
          ),
          remarks: customerToEdit.remarks || '',
          referred_by: customerToEdit.referred_by?._id || customerToEdit.referred_by || '',
          referred_by_name: customerToEdit.referred_by?.name || customerToEdit.referred_by_name || '',
          ref_company_name:
            customerToEdit.ref_company_name ||
            customerToEdit.referred_by?.name ||
            customerToEdit.referred_by_name ||
            '',
          ref_type: customerToEdit.ref_type || '',
          ref_person_name: customerToEdit.ref_person_name || '',
          ref_person_designation: customerToEdit.ref_person_designation || '',
          billing_mode: customerToEdit.billing_mode || 'DIRECT',
          billing_party: customerToEdit.billing_party?._id || customerToEdit.billing_party || '',
          billing_party_name:
            customerToEdit.billing_party?.name || customerToEdit.billing_party_name || customerToEdit.name || '',
          billing_party_gstin:
            customerToEdit.billing_party?.gstin || customerToEdit.billing_party_gstin || '',
          billing_party_pan:
            customerToEdit.billing_party?.pan_no || customerToEdit.billing_party_pan || '',
          billing_party_address:
            customerToEdit.billing_party?.address || customerToEdit.billing_party_address || '',
          billing_party_city:
            customerToEdit.billing_party?.city || customerToEdit.billing_party_city || '',
          billing_party_state:
            customerToEdit.billing_party?.state || customerToEdit.billing_party_state || '',
          billing_party_state_code:
            customerToEdit.billing_party?.state_code || customerToEdit.billing_party_state_code || '',
          billing_party_contact_person:
            customerToEdit.billing_party?.contact_person || customerToEdit.billing_party_contact_person || '',
          billing_party_phone:
            customerToEdit.billing_party?.phone ||
            customerToEdit.billing_party?.contact_no ||
            customerToEdit.billing_party_phone ||
            '',
          billing_party_email:
            customerToEdit.billing_party?.email || customerToEdit.billing_party_email || '',
          billing_party_tds:
            customerToEdit.billing_party?.tds || customerToEdit.billing_party_tds || '',
          tds: customerToEdit.tds || '',
          opening_balance_cr: customerToEdit.opening_balance_cr ?? '',
          opening_balance_db: customerToEdit.opening_balance_db ?? '',
          opening_balance_bills: Array.isArray(customerToEdit.opening_balance_bills)
            ? [...customerToEdit.opening_balance_bills]
            : [],
          documents: buildInitialCustomerDocuments(customerToEdit.documents),
          isActive: customerToEdit.isActive !== false,
        });
        const initialOwnedIds = Array.isArray(customerToEdit.owned_vehicles)
          ? customerToEdit.owned_vehicles
              .map((ov) => (typeof ov?.vehicle === 'object' ? ov.vehicle?._id : ov?.vehicle))
              .filter(Boolean)
          : [];
        setSelectedVehicleIds(initialOwnedIds);
      } else {
        const initGst = (prefillOwner?.gstin || '').toUpperCase();
        const initPan =
          (prefillOwner?.pan_no || '').toUpperCase() ||
          (initGst.length >= 12 ? initGst.substring(2, 12) : '');
        const initStateCode = initGst.length >= 2 ? initGst.substring(0, 2) : '';
        const initPhone = prefillOwner?.phone || '';
        const initName = prefillOwner?.name || '';

        const initCat = defaultCustomerCategory || 'CONSIGNOR_CONSIGNEE';
        const isChaCat = ['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(initCat);
        const isConsCat = ['CONSIGNOR_CONSIGNEE', 'BOTH'].includes(initCat);

        setFormData({
          company: activeCompany?._id || '',
          code: '',
          name: initName,
          common_name: initName,
          customer_category: initCat,
          party_category: initCat === 'TRANSPORTER' ? 'TRANSPORTER' : (defaultPartyCategory || 'CUSTOMER'),
          ledger_group: (initCat === 'TRANSPORTER' || ['VEHICLE_OWNER', 'TRANSPORTER'].includes(defaultPartyCategory)) ? 'Sundry Creditors' : 'Sundry Debtors',
          area_name: '',
          area_code: '',
          address: '',
          courier_same_as_gst: false,
          courier_address: '',
          courier_city: '',
          courier_state: '',
          courier_pincode: '',
          pincode: '',
          party_roles: {
            is_customer: true,
            is_consignor: isConsCat,
            is_consignee: isConsCat,
            is_billing_party: false,
            is_cha_forwarder: isChaCat,
          },
          party_link_rules: [],
          factory_addresses: [],
          city: '',
          state: '',
          state_code: initStateCode,
          gstin: initGst,
          pan_no: initPan,
          contact_person: initName,
          phone: initPhone,
          contact_no: initPhone,
          email: '',
          contact_persons: buildDefaultContactPersons([], initName, initPhone),
          remarks: '',
          referred_by: '',
          referred_by_name: '',
          ref_company_name: '',
          ref_type: '',
          ref_person_name: '',
          ref_person_designation: '',
          billing_mode: 'DIRECT',
          billing_party: '',
          billing_party_name: initName,
          billing_party_gstin: initGst,
          billing_party_pan: initPan,
          billing_party_address: '',
          billing_party_city: '',
          billing_party_state: '',
          billing_party_state_code: initStateCode,
          billing_party_contact_person: initName,
          billing_party_phone: initPhone,
          billing_party_email: '',
          billing_party_tds: '',
          tds: '',
          opening_balance_cr: '',
          opening_balance_db: '',
          opening_balance_bills: [],
          documents: buildInitialCustomerDocuments(),
          isActive: true,
        });
        setSelectedVehicleIds([]);
      }
      setAttachVehiclePick('');
      setShowQuickVehicleModal(false);
      setShowConsignorModal(false);
      setPendingConsignorIds([]);
      if (customerToEdit?._id) {
        consignorService
          .getConsignors({ customer_id: customerToEdit._id, isActive: true, limit: 100 })
          .then((res) => {
            const list = res?.data?.items || res?.data || [];
            setLinkedConsignors(Array.isArray(list) ? list : []);
          })
          .catch(() => setLinkedConsignors([]));
      } else {
        setLinkedConsignors([]);
      }
      setShowBillingPopup(false);
      setBillingPopupError('');
      setPendingDocFiles({});
      setUploadingDocType('');
      setNewBill({ against_bill: '', bill_date: '', amount: '' });
      setErrors({});
      setServerError(null);

      // Auto-preview next Customer Code in Add mode
      if (!customerToEdit && activeCompany?._id) {
        customerService
          .getNextCustomerCode({ company: activeCompany._id })
          .then((res) => {
            const nextCode = res?.data?.next_code || res?.next_code || '';
            if (nextCode) {
              setFormData((prev) => (prev.code ? prev : { ...prev, code: nextCode }));
            }
          })
          .catch(() => {});
      }

      // Load existing customers (for Referred By) & Vehicles (for Owner Fleet Sync)
      customerService
        .getCustomers({ company: activeCompany?._id, limit: 500 })
        .then((res) => {
          const list = res?.data?.customers || res?.data || res?.customers || [];
          setReferenceOptions(Array.isArray(list) ? list : []);
        })
        .catch(() => setReferenceOptions([]));

      vehicleService
        .getVehicles({ limit: 500 })
        .then((res) => {
          const vList = res?.data?.vehicles || res?.data || [];
          setAllVehicles(Array.isArray(vList) ? vList : []);
        })
        .catch(() => setAllVehicles([]));
    }
  }, [isOpen, customerToEdit, activeCompany, defaultPartyCategory, prefillOwner]);

  if (!isOpen) return null;

  // Handle Input Changes with auto-extraction of PAN and State Code from GSTIN
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let val = type === 'checkbox' ? checked : value;

    if (name === 'gstin' || name === 'code' || name === 'pan_no' || name === 'state_code') {
      val = typeof val === 'string' ? val.toUpperCase() : val;
    }

    setFormData((prev) => {
      const updated = { ...prev, [name]: val };

      // Auto-extract PAN & State Code from GSTIN
      if (name === 'gstin') {
        const cleanGst = (val || '').trim().toUpperCase();
        if (cleanGst.length >= 2 && !prev.state_code) {
          updated.state_code = cleanGst.substring(0, 2);
        }
        if (cleanGst.length >= 12 && !prev.pan_no) {
          updated.pan_no = cleanGst.substring(2, 12);
        }
      }

      // Sync phone & contact_no
      if (name === 'phone') {
        updated.contact_no = val;
      } else if (name === 'contact_no') {
        updated.phone = val;
      }

      // Auto-map Accounting Ledger Group when Party Category changes
      if (name === 'party_category') {
        if (['VEHICLE_OWNER', 'TRANSPORTER'].includes(val) && prev.ledger_group === 'Sundry Debtors') {
          updated.ledger_group = 'Sundry Creditors';
        } else if (['CUSTOMER', 'BOTH'].includes(val) && prev.ledger_group === 'Sundry Creditors') {
          updated.ledger_group = 'Sundry Debtors';
        }
      }

      // Auto-sync Party Roles, Transporter & CHA/Forwarder ref_type when Type of Company changes
      if (name === 'customer_category') {
        const nextRoles = { ...(prev.party_roles || {}) };
        if (val === 'CHA' || val === 'FORWARDER' || val === 'CHA_FORWARDER') {
          nextRoles.is_cha_forwarder = true;
          const mappedRefType = val === 'CHA' ? 'CHA' : val === 'FORWARDER' ? 'Forwarder' : 'CHA / Forwarder';
          if (!prev.ref_type || ['CHA', 'Forwarder', 'CHA / Forwarder'].includes(prev.ref_type)) {
            updated.ref_type = mappedRefType;
          }
        } else if (val === 'CONSIGNOR_CONSIGNEE' || val === 'BOTH') {
          nextRoles.is_consignor = true;
          nextRoles.is_consignee = true;
        } else if (val === 'TRANSPORTER') {
          updated.party_category = 'TRANSPORTER';
          updated.ledger_group = 'Sundry Creditors';
          nextRoles.is_vehicle_owner = true;
        }
        updated.party_roles = nextRoles;
      }

      return updated;
    });

    // Auto-fill Courier City & State when 6-digit Courier Pincode is entered
    if (name === 'courier_pincode') {
      const cleanPin = String(val || '').replace(/\D/g, '').slice(0, 6);
      if (cleanPin.length === 6) {
        fetch(`https://api.postalpincode.in/pincode/${cleanPin}`)
          .then((r) => r.json())
          .then((arr) => {
            const po = arr?.[0]?.PostOffice?.[0];
            if (po) {
              setFormData((prev) =>
                prev.courier_same_as_gst
                  ? prev
                  : {
                      ...prev,
                      courier_city: prev.courier_city || po.District || po.Block || '',
                      courier_state: prev.courier_state || po.State || '',
                    }
              );
            }
          })
          .catch(() => {});
      }
    }

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
    setServerError(null);
  };

  // Add bill to opening bills list
  const handleAddBill = () => {
    if (!newBill.against_bill.trim()) {
      alert('Please enter Against Bill number / reference.');
      return;
    }
    const amountVal = parseFloat(newBill.amount) || 0;
    if (amountVal <= 0) {
      alert('Please enter a valid bill amount greater than 0.');
      return;
    }

    const nextSrNo = formData.opening_balance_bills.length + 1;
    const billItem = {
      sr_no: nextSrNo,
      against_bill: newBill.against_bill.trim().toUpperCase(),
      bill_date: newBill.bill_date ? new Date(newBill.bill_date) : null,
      amount: amountVal,
    };

    setFormData((prev) => ({
      ...prev,
      opening_balance_bills: [...prev.opening_balance_bills, billItem],
    }));

    setNewBill({ against_bill: '', bill_date: '', amount: '' });
  };

  // Remove bill from opening bills list
  const handleRemoveBill = (index) => {
    setFormData((prev) => {
      const filtered = prev.opening_balance_bills.filter((_, idx) => idx !== index);
      // Re-index sr_no
      const reindexed = filtered.map((item, idx) => ({ ...item, sr_no: idx + 1 }));
      return { ...prev, opening_balance_bills: reindexed };
    });
  };

  // Contact Persons (Person 1-4 + dynamic add/remove)
  const handleContactPersonChange = (index, field, value) => {
    setFormData((prev) => {
      const updated = prev.contact_persons.map((row, i) =>
        i === index ? { ...row, [field]: value } : row
      );
      const firstPopulated = updated.find((r) => r.name?.trim() || r.mobile?.trim()) || updated[0];
      return {
        ...prev,
        contact_persons: updated,
        contact_person: firstPopulated?.name?.trim() || '',
        contact_no: firstPopulated?.mobile?.trim() || '',
        phone: firstPopulated?.mobile?.trim() || '',
      };
    });
  };

  const handleAddContactPersonRow = () => {
    setFormData((prev) => {
      const nextIndex = prev.contact_persons.length + 1;
      return {
        ...prev,
        contact_persons: [
          ...prev.contact_persons,
          {
            slot_label: `Person ${nextIndex}`,
            designation: '',
            name: '',
            mobile: '',
            email: '',
            is_primary: false,
          },
        ],
      };
    });
  };

  const handleRemoveContactPersonRow = (index) => {
    setFormData((prev) => {
      if (prev.contact_persons.length <= 1) return prev;
      const updated = prev.contact_persons
        .filter((_, i) => i !== index)
        .map((row, idx) => ({ ...row, slot_label: `Person ${idx + 1}`, is_primary: idx === 0 }));
      const firstPopulated = updated.find((r) => r.name?.trim() || r.mobile?.trim()) || updated[0];
      return {
        ...prev,
        contact_persons: updated,
        contact_person: firstPopulated?.name?.trim() || '',
        contact_no: firstPopulated?.mobile?.trim() || '',
        phone: firstPopulated?.mobile?.trim() || '',
      };
    });
  };

  // Document Slot Dates, Upload, Remove & KYC PDF Download Handlers
  const handleDocumentDateChange = (docType, field, value) => {
    setFormData((prev) => ({
      ...prev,
      documents: (prev.documents || []).map((doc) =>
        doc.doc_type === docType ? { ...doc, [field]: value } : doc
      ),
    }));
  };

  const handleDocumentFileSelect = async (docType, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const slot = (formData.documents || []).find((d) => d.doc_type === docType) || {};

    if (isEditMode && customerToEdit?._id) {
      try {
        setUploadingDocType(docType);
        setServerError(null);
        const fd = new FormData();
        fd.append('doc_type', docType);
        fd.append('doc_label', slot.doc_label || docType);
        if (slot.doc_year) fd.append('doc_year', slot.doc_year);
        if (slot.issue_date) fd.append('issue_date', slot.issue_date);
        if (slot.expiry_date) fd.append('expiry_date', slot.expiry_date);
        fd.append('document', file);

        const res = await customerService.uploadDocument(customerToEdit._id, fd);
        const updatedCust = res?.data || res;
        if (updatedCust?.documents) {
          setFormData((prev) => ({
            ...prev,
            documents: buildInitialCustomerDocuments(updatedCust.documents),
          }));
        }
      } catch (err) {
        setServerError(err.response?.data?.message || err.message || `Failed to upload ${docType} file.`);
      } finally {
        setUploadingDocType('');
      }
    } else {
      setPendingDocFiles((prev) => ({ ...prev, [docType]: file }));
    }
  };

  const handleRemoveDocumentSlot = async (docType) => {
    if (pendingDocFiles[docType]) {
      setPendingDocFiles((prev) => {
        const copy = { ...prev };
        delete copy[docType];
        return copy;
      });
    }

    const slot = (formData.documents || []).find((d) => d.doc_type === docType);
    if (isEditMode && customerToEdit?._id && slot?.file_url) {
      try {
        setUploadingDocType(docType);
        await customerService.removeDocument(customerToEdit._id, docType);
      } catch (err) {
        setServerError(err.response?.data?.message || err.message || `Failed to remove ${docType}.`);
      } finally {
        setUploadingDocType('');
      }
    }

    setFormData((prev) => ({
      ...prev,
      documents: (prev.documents || []).map((doc) =>
        doc.doc_type === docType
          ? { ...doc, file_url: '', file_name: '', mime_type: '', uploaded_at: null }
          : doc
      ),
    }));
  };

  const handleDownloadKycFormPdf = async () => {
    try {
      setDownloadingKyc(true);
      setServerError(null);
      const safeTag = String(formData.code || formData.name || 'CUSTOMER')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 30);

      let blob;
      if (isEditMode && customerToEdit?._id) {
        blob = await customerService.downloadKycPdf(customerToEdit._id);
      } else {
        blob = await customerService.downloadKycPdfPreview({
          ...formData,
          company: formData.company || activeCompany?._id || null,
        });
      }
      triggerBlobPdfDownload(blob, `KYC_FORM_${safeTag}.pdf`);
    } catch (err) {
      setServerError(err?.message || 'Failed to generate KYC Form PDF.');
    } finally {
      setDownloadingKyc(false);
    }
  };

  // Validate form
  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) {
      errs.name = 'Customer / Company Name is required.';
    } else if (formData.name.trim().length < 2) {
      errs.name = 'Name must be at least 2 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (formData.email && formData.email.trim()) {
      if (!emailRegex.test(formData.email.trim())) {
        errs.email = 'Please provide a valid corporate email.';
      }
    }

    const badPersonEmail = (formData.contact_persons || []).find(
      (p) => p.email && p.email.trim() && !emailRegex.test(p.email.trim())
    );
    if (badPersonEmail) {
      errs.contact_persons_email = `Invalid email address on ${badPersonEmail.slot_label || 'Contact Person'}: ${badPersonEmail.email}`;
    }

    if (formData.gstin && formData.gstin.trim()) {
      if (formData.gstin.trim().length !== 15) {
        errs.gstin = 'GSTIN must be exactly 15 characters.';
      }
    }

    if (formData.pan_no && formData.pan_no.trim()) {
      if (formData.pan_no.trim().length !== 10) {
        errs.pan_no = 'PAN must be exactly 10 characters.';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      setServerError(null);

      const sanitizedContacts = (formData.contact_persons || [])
        .map((p, idx) => ({
          slot_label: p.slot_label || `Person ${idx + 1}`,
          designation: (p.designation || '').trim(),
          name: (p.name || '').trim(),
          mobile: (p.mobile || '').trim(),
          email: (p.email || '').trim().toLowerCase(),
          is_primary: idx === 0,
        }))
        .filter((p) => p.name || p.mobile || p.email || p.designation);

      const primaryContact =
        sanitizedContacts.find((p) => p.name || p.mobile) || sanitizedContacts[0] || null;

      const trimmedRefCompany = (formData.ref_company_name || '').trim();
      const matchedCustomerRef = referenceOptions.find(
        (c) =>
          (!customerToEdit || c._id !== customerToEdit._id) &&
          c.name.trim().toLowerCase() === trimmedRefCompany.toLowerCase()
      );

      const payload = {
        name: formData.name.trim(),
        common_name: (formData.common_name || '').trim(),
        customer_category: formData.customer_category || 'BOTH',
        area_name: (formData.area_name || '').trim(),
        area_code: (formData.area_code || '').trim().toUpperCase(),
        pincode: (formData.pincode || '').trim(),
        party_roles: formData.party_roles,
        party_link_rules: (formData.party_link_rules || [])
          .map((r) => ({
            operation_type: r.operation_type || 'All',
            consignor_id: r.consignor_id || null,
            consignor_name: (r.consignor_name || '').trim(),
            consignee_id: r.consignee_id || null,
            consignee_name: (r.consignee_name || '').trim(),
            billing_party_id: r.billing_party_id || null,
            billing_party_name: (r.billing_party_name || '').trim(),
            factory_unit_number: (r.factory_unit_number || '').trim(),
            is_default: Boolean(r.is_default),
            notes: (r.notes || '').trim(),
          }))
          .filter((r) => r.consignor_name || r.consignee_name || r.billing_party_name || r.consignor_id || r.consignee_id || r.billing_party_id),
        code: formData.code.trim() || undefined,
        company: formData.company || activeCompany?._id || undefined,
        party_category: formData.party_category || 'CUSTOMER',
        ledger_group: formData.ledger_group || 'Sundry Debtors',
        owned_vehicle_ids: selectedVehicleIds,
        address: formData.address.trim(),
        courier_same_as_gst: Boolean(formData.courier_same_as_gst),
        courier_address: (formData.courier_same_as_gst ? formData.address : formData.courier_address || '').trim(),
        courier_city: (formData.courier_same_as_gst ? formData.city : formData.courier_city || '').trim(),
        courier_state: (formData.courier_same_as_gst ? formData.state : formData.courier_state || '').trim(),
        courier_pincode: (formData.courier_same_as_gst ? formData.pincode : formData.courier_pincode || '').trim(),
        factory_addresses: (formData.factory_addresses || [])
          .map((fa, idx) => ({
            unit_number: (fa.unit_number || '').trim() || `Unit ${idx + 1}`,
            unit_name: (fa.unit_name || '').trim(),
            area_name: (fa.area_name || '').trim(),
            area_code: (fa.area_code || '').trim().toUpperCase(),
            address: (fa.address || '').trim(),
            city: (fa.city || '').trim(),
            state: (fa.state || '').trim(),
            pincode: (fa.pincode || '').trim(),
            contact_person: (fa.contact_person || '').trim(),
            contact_no: (fa.contact_no || '').trim(),
          }))
          .filter((fa) => fa.unit_name || fa.address || fa.city || fa.pincode || fa.area_name || fa.area_code),
        city: formData.city.trim(),
        state: formData.state.trim(),
        state_code: formData.state_code.trim(),
        gstin: formData.gstin.trim(),
        pan_no: formData.pan_no.trim(),
        contact_person: (primaryContact?.name || formData.contact_person || '').trim(),
        phone: (primaryContact?.mobile || formData.phone || formData.contact_no || '').trim(),
        contact_no: (primaryContact?.mobile || formData.contact_no || formData.phone || '').trim(),
        email: formData.email.trim().toLowerCase(),
        contact_persons: sanitizedContacts,
        remarks: formData.remarks.trim(),
        referred_by: matchedCustomerRef ? matchedCustomerRef._id : (formData.referred_by || null),
        referred_by_name: matchedCustomerRef ? matchedCustomerRef.name : trimmedRefCompany,
        ref_company_name: trimmedRefCompany,
        ref_type: (formData.ref_type || '').trim(),
        ref_person_name: (formData.ref_person_name || '').trim(),
        ref_person_designation: (formData.ref_person_designation || '').trim(),
        auto_register_cha: autoRegisterCha,
        auto_register_billing_party: autoRegisterBillingParty,
        billing_mode: formData.billing_mode || 'DIRECT',
        billing_party: formData.billing_party || null,
        billing_party_name: (formData.billing_party_name || '').trim(),
        billing_party_gstin: (formData.billing_party_gstin || '').trim().toUpperCase(),
        billing_party_pan: (formData.billing_party_pan || '').trim().toUpperCase(),
        billing_party_address: (formData.billing_party_address || '').trim(),
        billing_party_city: (formData.billing_party_city || '').trim(),
        billing_party_state: (formData.billing_party_state || '').trim(),
        billing_party_state_code: (formData.billing_party_state_code || '').trim(),
        billing_party_contact_person: (formData.billing_party_contact_person || '').trim(),
        billing_party_phone: (formData.billing_party_phone || '').trim(),
        billing_party_email: (formData.billing_party_email || '').trim().toLowerCase(),
        billing_party_tds: (formData.billing_party_tds || '').trim(),
        tds: formData.tds.trim(),
        opening_balance_cr: parseFloat(formData.opening_balance_cr) || 0,
        opening_balance_db: parseFloat(formData.opening_balance_db) || 0,
        opening_balance_bills: formData.opening_balance_bills,
        documents: (formData.documents || [])
          .filter((d) => d.file_url || d.issue_date || d.expiry_date || d.remarks)
          .map((d) => ({
            doc_year: d.doc_year || '',
            doc_type: d.doc_type,
            doc_label: d.doc_label,
            file_url: d.file_url || '',
            file_name: d.file_name || '',
            mime_type: d.mime_type || '',
            issue_date: d.issue_date || null,
            expiry_date: d.expiry_date || null,
            uploaded_at: d.uploaded_at || null,
            remarks: d.remarks || '',
          })),
        isActive: formData.isActive,
      };

      let createdCustomer = null;
      if (isEditMode) {
        const res = await customerService.updateCustomer(customerToEdit._id, payload);
        createdCustomer = res?.data || res;
      } else {
        const res = await customerService.createCustomer(payload);
        createdCustomer = res?.data || res;
      }

      if (createdCustomer?._id && pendingConsignorIds.length > 0) {
        const isChaParent =
          ['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(formData.customer_category) ||
          Boolean(formData.party_roles?.is_cha_forwarder);
        for (const pcId of pendingConsignorIds) {
          await consignorService
            .updateConsignor(pcId, {
              customer_id: createdCustomer._id,
              ...(isChaParent ? { parent_billing_party: createdCustomer._id } : {}),
            })
            .catch(() => {});
        }
      }

      // Upload any queued files selected before saving (or new files pending upload)
      const pendingEntries = Object.entries(pendingDocFiles || {}).filter(([, f]) => Boolean(f));
      if (createdCustomer?._id && pendingEntries.length > 0) {
        for (const [docType, file] of pendingEntries) {
          const docSlot = (formData.documents || []).find((d) => d.doc_type === docType) || {};
          const fd = new FormData();
          fd.append('doc_type', docType);
          fd.append('doc_label', docSlot.doc_label || docType);
          if (docSlot.doc_year) fd.append('doc_year', docSlot.doc_year);
          if (docSlot.issue_date) fd.append('issue_date', docSlot.issue_date);
          if (docSlot.expiry_date) fd.append('expiry_date', docSlot.expiry_date);
          fd.append('document', file);
          const upRes = await customerService.uploadDocument(createdCustomer._id, fd);
          createdCustomer = upRes?.data || createdCustomer;
        }
      }

      if (onSuccess) onSuccess(createdCustomer);
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Operation failed. Please try again.';
      setServerError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalBillsAmount = formData.opening_balance_bills.reduce(
    (sum, b) => sum + (Number(b.amount) || 0),
    0
  );

  const handleAttachExistingVehicle = (vehId) => {
    if (!vehId) return;
    setSelectedVehicleIds((prev) => (prev.includes(vehId) ? prev : [...prev, vehId]));
    setAttachVehiclePick('');
    setFormData((prev) => ({
      ...prev,
      party_category: prev.party_category === 'CUSTOMER' ? 'BOTH' : prev.party_category,
    }));
  };

  const handleDetachVehicle = (vehId) => {
    setSelectedVehicleIds((prev) => prev.filter((id) => id !== vehId));
  };

  const handleQuickVehicleCreated = (createdVeh) => {
    const vObj = createdVeh?.data || createdVeh;
    if (!vObj?._id) return;
    setAllVehicles((prev) => {
      const exists = prev.some((v) => v._id === vObj._id);
      return exists ? prev.map((v) => (v._id === vObj._id ? vObj : v)) : [vObj, ...prev];
    });
    setSelectedVehicleIds((prev) => (prev.includes(vObj._id) ? prev : [...prev, vObj._id]));
    setFormData((prev) => ({
      ...prev,
      party_category: prev.party_category === 'CUSTOMER' ? 'BOTH' : prev.party_category,
    }));
  };

  const applyBillingPartyFromDoc = (docObj, modeOverride = null) => {
    if (!docObj) return;
    setFormData((prev) => ({
      ...prev,
      ...(modeOverride ? { billing_mode: modeOverride } : {}),
      billing_party: docObj._id || '',
      billing_party_name: docObj.name || '',
      billing_party_gstin: docObj.gstin || '',
      billing_party_pan: docObj.pan_no || '',
      billing_party_address: docObj.address || '',
      billing_party_city: docObj.city || '',
      billing_party_state: docObj.state || '',
      billing_party_state_code: docObj.state_code || '',
      billing_party_contact_person: docObj.contact_person || '',
      billing_party_phone: docObj.phone || docObj.contact_no || '',
      billing_party_email: docObj.email || '',
      billing_party_tds: docObj.tds || '',
    }));
  };

  const openBillingPopup = (modeOverride = null) => {
    const nextMode = modeOverride || (formData.billing_mode === 'REFERRED_PARTY' ? 'REFERRED_PARTY' : 'CUSTOM_BILLING_PARTY');
    const isFreshFromDirect = formData.billing_mode === 'DIRECT' && nextMode === 'CUSTOM_BILLING_PARTY';
    setBillingPopupError('');
    setBillingDraft({
      billing_mode: nextMode,
      billing_party: isFreshFromDirect ? '' : (formData.billing_party || ''),
      billing_party_name: isFreshFromDirect ? '' : (formData.billing_party_name || ''),
      billing_party_gstin: isFreshFromDirect ? '' : (formData.billing_party_gstin || ''),
      billing_party_pan: isFreshFromDirect ? '' : (formData.billing_party_pan || ''),
      billing_party_address: isFreshFromDirect ? '' : (formData.billing_party_address || ''),
      billing_party_city: isFreshFromDirect ? '' : (formData.billing_party_city || ''),
      billing_party_state: isFreshFromDirect ? '' : (formData.billing_party_state || ''),
      billing_party_state_code: isFreshFromDirect ? '' : (formData.billing_party_state_code || ''),
      billing_party_contact_person: isFreshFromDirect ? '' : (formData.billing_party_contact_person || ''),
      billing_party_phone: isFreshFromDirect ? '' : (formData.billing_party_phone || ''),
      billing_party_email: isFreshFromDirect ? '' : (formData.billing_party_email || ''),
      billing_party_tds: isFreshFromDirect ? '' : (formData.billing_party_tds || ''),
    });
    setShowBillingPopup(true);
  };

  const handleSaveBillingPopup = () => {
    if (!String(billingDraft.billing_party_name || '').trim()) {
      setBillingPopupError('Billing Party Name is required.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      billing_mode: billingDraft.billing_mode || 'CUSTOM_BILLING_PARTY',
      billing_party: billingDraft.billing_party || '',
      billing_party_name: (billingDraft.billing_party_name || '').trim(),
      billing_party_gstin: (billingDraft.billing_party_gstin || '').trim().toUpperCase(),
      billing_party_pan: (billingDraft.billing_party_pan || '').trim().toUpperCase(),
      billing_party_address: (billingDraft.billing_party_address || '').trim(),
      billing_party_city: (billingDraft.billing_party_city || '').trim(),
      billing_party_state: (billingDraft.billing_party_state || '').trim(),
      billing_party_state_code: (billingDraft.billing_party_state_code || '').trim(),
      billing_party_contact_person: (billingDraft.billing_party_contact_person || '').trim(),
      billing_party_phone: (billingDraft.billing_party_phone || '').trim(),
      billing_party_email: (billingDraft.billing_party_email || '').trim().toLowerCase(),
      billing_party_tds: (billingDraft.billing_party_tds || '').trim(),
    }));
    setBillingPopupError('');
    setShowBillingPopup(false);
  };

  const handleBillingModeChange = (mode) => {
    if (mode === 'DIRECT') {
      setFormData((prev) => ({
        ...prev,
        billing_mode: 'DIRECT',
        billing_party: '',
        billing_party_name: prev.name || '',
        billing_party_gstin: prev.gstin || '',
        billing_party_pan: prev.pan_no || '',
        billing_party_address: prev.address || '',
        billing_party_city: prev.city || '',
        billing_party_state: prev.state || '',
        billing_party_state_code: prev.state_code || '',
        billing_party_contact_person: prev.contact_person || '',
        billing_party_phone: prev.phone || prev.contact_no || '',
        billing_party_email: prev.email || '',
        billing_party_tds: prev.tds || '',
      }));
    } else if (mode === 'REFERRED_PARTY') {
      const matchedRef =
        referenceOptions.find((c) => c._id === formData.referred_by) ||
        referenceOptions.find(
          (c) =>
            formData.ref_company_name &&
            c.name?.trim().toLowerCase() === formData.ref_company_name.trim().toLowerCase()
        );
      setFormData((prev) => ({
        ...prev,
        billing_mode: 'REFERRED_PARTY',
        billing_party: matchedRef?._id || prev.referred_by || '',
        billing_party_name: matchedRef?.name || prev.ref_company_name || '',
        billing_party_gstin: matchedRef?.gstin || '',
        billing_party_pan: matchedRef?.pan_no || '',
        billing_party_address: matchedRef?.address || '',
        billing_party_city: matchedRef?.city || '',
        billing_party_state: matchedRef?.state || '',
        billing_party_state_code: matchedRef?.state_code || '',
        billing_party_contact_person: matchedRef?.contact_person || prev.ref_person_name || '',
        billing_party_phone: matchedRef?.phone || matchedRef?.contact_no || '',
        billing_party_email: matchedRef?.email || '',
        billing_party_tds: matchedRef?.tds || '',
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        billing_mode: 'CUSTOM_BILLING_PARTY',
      }));
      openBillingPopup('CUSTOM_BILLING_PARTY');
    }
  };

  const handleQuickSubPartyCreated = (createdDoc) => {
    const cObj = createdDoc?.data || createdDoc;
    if (!cObj?._id) return;
    setReferenceOptions((prev) => {
      const exists = prev.some((c) => c._id === cObj._id);
      return exists ? prev.map((c) => (c._id === cObj._id ? cObj : c)) : [cObj, ...prev];
    });
    if (quickSubPartyTarget === 'CHA') {
      setFormData((prev) => ({
        ...prev,
        referred_by: cObj._id,
        referred_by_name: cObj.name || '',
        ref_company_name: cObj.name || '',
        ref_type: prev.ref_type || 'CHA / Forwarder',
        ...(prev.billing_mode === 'REFERRED_PARTY'
          ? {
              billing_party: cObj._id,
              billing_party_name: cObj.name || '',
              billing_party_gstin: cObj.gstin || '',
              billing_party_pan: cObj.pan_no || '',
              billing_party_address: cObj.address || '',
              billing_party_city: cObj.city || '',
              billing_party_state: cObj.state || '',
              billing_party_state_code: cObj.state_code || '',
              billing_party_contact_person: cObj.contact_person || '',
              billing_party_phone: cObj.phone || cObj.contact_no || '',
              billing_party_email: cObj.email || '',
              billing_party_tds: cObj.tds || '',
            }
          : {}),
      }));
    } else {
      applyBillingPartyFromDoc(cObj, 'CUSTOM_BILLING_PARTY');
    }
  };

  return (
    <div
      className="modal-overlay-backdrop"
      style={isNested ? { zIndex: 1300 } : undefined}
      onClick={onClose}
    >
      <div
        className="customer-modal-window modal-window-large"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="modal-header-dock">
          <div className="modal-title-wrap">
            <div className="modal-icon-badge">
              <Building2 size={24} strokeWidth={2.4} />
            </div>
            <div>
              <div className="modal-title-row">
                <h3 className="modal-title-text">
                  {isEditMode ? 'Edit Customer Profile' : 'Add New Customer'}
                </h3>
                <span className="modal-mode-badge">
                  {isEditMode ? 'Editing Record' : 'Customer Account'}
                </span>
              </div>
              <p className="modal-sub-text">
                Operating Company: <strong>{activeCompany?.name || 'Goyam Logistics'}</strong>
                <span className="modal-gst-verified-pill">
                  <ShieldCheck size={12} strokeWidth={2.4} /> GST Registered
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        {/* Server Error Alert */}
        {serverError && (
          <div className="modal-server-error-banner">
            <AlertCircle size={18} />
            <span>{serverError}</span>
          </div>
        )}

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="modal-scroll-body">
          <div className="customer-form-two-column-layout">
            {/* ── LEFT COLUMN: COORDINATES & CONTACT ── */}
            <div className="customer-form-col">
              {/* Section 1: Entity & Location Coordinates */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <Building2 size={14} />
                    </div>
                    <span>1. Company Profile &amp; Unified Party Roles</span>
                  </div>
                  <span className="category-section-step-pill">Single-Entry Profile</span>
                </div>

                {/* 4-Role Checkboxes: Single Master Entry Fulfills Customer / Consignor / Consignee / Billing */}
                <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '9px', padding: '8px 10px', marginBottom: '10px' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Active Party Roles (Single Entry Used Everywhere Checked) <FieldHelp title="Active Party Roles" text={FIELD_HELP.customer.partyRoles} />
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {[
                      { key: 'is_customer', label: 'Customer', color: '#1D4ED8' },
                      { key: 'is_consignor', label: 'Consignor (Dispatch)', color: '#C2410C' },
                      { key: 'is_consignee', label: 'Consignee (Delivery)', color: '#047857' },
                      { key: 'is_billing_party', label: 'Billing Party (Invoice)', color: '#7C3AED' },
                      { key: 'is_cha_forwarder', label: 'CHA / Forwarder', color: '#0369A1' },
                    ].map((r) => (
                      <label
                        key={r.key}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: formData.party_roles?.[r.key] ? r.color : '#64748B',
                          cursor: 'pointer',
                          background: formData.party_roles?.[r.key] ? '#FFFFFF' : 'transparent',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: `1px solid ${formData.party_roles?.[r.key] ? r.color : '#E2E8F0'}`,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(formData.party_roles?.[r.key])}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              party_roles: {
                                ...(prev.party_roles || {}),
                                [r.key]: e.target.checked,
                              },
                            }))
                          }
                          style={{ accentColor: r.color }}
                        />
                        <span>{r.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="form-grid-row" style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.2fr 1.2fr', gap: '10px' }}>
                  <div className="form-group-field">
                    <label className="field-label"><span>Customer Code <FieldHelp title="Customer Code" text={FIELD_HELP.customer.code} /></span></label>
                    <input
                      type="text"
                      name="code"
                      placeholder="e.g. CUST001"
                      value={formData.code}
                      onChange={handleChange}
                      className="field-input font-mono font-bold"
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="field-label">
                      <span>Legal / Company Name <span className="required-star">*</span> <FieldHelp title="Legal Name" text={FIELD_HELP.customer.name} /></span>
                    </label>
                    <input
                      type="text"
                      name="name"
                      placeholder="e.g. A.B. LOGISTICS PVT LTD"
                      value={formData.name}
                      onChange={handleChange}
                      className="field-input font-bold"
                      required
                    />
                    {errors.name && <span className="field-error-hint">{errors.name}</span>}
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Common / Trade Name <FieldHelp title="Trade Name" text={FIELD_HELP.customer.commonName} /></span></label>
                    <input
                      type="text"
                      name="common_name"
                      placeholder="Short / Popular name (e.g. AB Logistics)"
                      value={formData.common_name}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>
                </div>

                <div className="form-grid-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 0.7fr', gap: '10px' }}>
                  <div className="form-group-field">
                    <label className="field-label"><span>Customer Category (Exim) <FieldHelp title="Exim Category" text={FIELD_HELP.customer.category} /></span></label>
                    <select
                      name="customer_category"
                      value={formData.customer_category}
                      onChange={handleChange}
                      className="field-input font-bold"
                    >
                      <option value="CONSIGNOR_CONSIGNEE">Consignor / Consignee</option>
                      <option value="BOTH">Consignor &amp; Consignee (Both)</option>
                      <option value="CHA">CHA</option>
                      <option value="FORWARDER">Forwarder</option>
                      <option value="DOMESTIC">Domestic Cargo Party</option>
                      <option value="TRANSPORTER">Transporter</option>
                      <option value="OTHER">Other</option>
                      {['EXPORTER', 'IMPORTER', 'CHA_FORWARDER'].includes(formData.customer_category) && (
                        <option value={formData.customer_category}>
                          {formData.customer_category === 'CHA_FORWARDER'
                            ? 'CHA / Forwarder (Legacy)'
                            : formData.customer_category}
                        </option>
                      )}
                    </select>
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Party / Fleet Role <FieldHelp title="Party Role" text={FIELD_HELP.customer.fleetRole} /></span></label>
                    <select
                      name="party_category"
                      value={formData.party_category}
                      onChange={handleChange}
                      className="field-input font-bold"
                    >
                      <option value="CUSTOMER">Customer / Billing Party</option>
                      <option value="VEHICLE_OWNER">Vehicle Owner / Fleet</option>
                      <option value="TRANSPORTER">Transporter / Broker</option>
                      <option value="BOTH">Both (Customer &amp; Owner)</option>
                    </select>
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Account / Ledger Group <FieldHelp title="Ledger Group" text={FIELD_HELP.customer.ledgerGroup} /></span></label>
                    <select
                      name="ledger_group"
                      value={formData.ledger_group || 'Sundry Debtors'}
                      onChange={handleChange}
                      className="field-input font-bold"
                      style={{ color: formData.ledger_group === 'Sundry Creditors' ? '#B45309' : '#047857' }}
                    >
                      <option value="Sundry Debtors">Sundry Debtors (Customer)</option>
                      <option value="Sundry Creditors">Sundry Creditors (Vendor/Owner)</option>
                      <option value="Other">Other Ledger</option>
                    </select>
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Common Area Name <FieldHelp title="Area Name" text={FIELD_HELP.customer.areaName} /></span></label>
                    <input
                      type="text"
                      name="area_name"
                      placeholder="e.g. Sanand GIDC"
                      value={formData.area_name}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Area Code <FieldHelp title="Area Code" text={FIELD_HELP.customer.areaCode} /></span></label>
                    <input
                      type="text"
                      name="area_code"
                      placeholder="SND-01"
                      value={formData.area_code}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          area_code: e.target.value.toUpperCase(),
                        }))
                      }
                      className="field-input font-mono font-bold text-uppercase"
                    />
                  </div>
                </div>

                <div className="form-group-field">
                  <label className="field-label">
                    <span>GST / Registered Address <FieldHelp title="GST Address" text={FIELD_HELP.customer.gstAddress} /></span>
                    <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: 600, marginLeft: '6px' }}>
                      (Statutory Tax Invoice / GST Address)
                    </span>
                  </label>
                  <textarea
                    name="address"
                    placeholder="Registered GST billing office address..."
                    value={formData.address}
                    onChange={handleChange}
                    className="field-textarea"
                    rows={1}
                  />
                </div>

                {/* Separate Courier / Postal Dispatch Address */}
                <div
                  style={{
                    background: '#F0F9FF',
                    border: '1px solid #BAE6FD',
                    borderRadius: '9px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <label className="field-label" style={{ margin: 0, color: '#0369A1' }}>
                      <span>Courier / Postal Address <FieldHelp title="Courier / Postal Address" text={FIELD_HELP.customer.courierAddress} /></span>
                      <span style={{ fontSize: '0.66rem', color: '#0284C7', fontWeight: 600, marginLeft: '6px' }}>
                        (For POD &amp; Hard-Copy Bill Dispatch)
                      </span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.73rem', fontWeight: 700, color: '#0F172A', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(formData.courier_same_as_gst)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData((prev) => ({
                            ...prev,
                            courier_same_as_gst: checked,
                            ...(checked
                              ? {
                                  courier_address: prev.address || '',
                                  courier_city: prev.city || '',
                                  courier_state: prev.state || '',
                                  courier_pincode: prev.pincode || '',
                                }
                              : {}),
                          }));
                        }}
                      />
                      <span>Same as GST Address</span>
                    </label>
                  </div>
                  <textarea
                    name="courier_address"
                    placeholder="Separate courier / mailing address (street, floor, landmark)..."
                    value={formData.courier_same_as_gst ? formData.address : formData.courier_address}
                    onChange={handleChange}
                    disabled={Boolean(formData.courier_same_as_gst)}
                    className="field-textarea"
                    style={{ background: formData.courier_same_as_gst ? '#E0F2FE' : '#FFFFFF' }}
                    rows={1}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr', gap: '6px' }}>
                    <input
                      type="text"
                      name="courier_city"
                      placeholder="Courier City"
                      value={formData.courier_same_as_gst ? formData.city : formData.courier_city}
                      onChange={handleChange}
                      disabled={Boolean(formData.courier_same_as_gst)}
                      className="field-input"
                      style={{ background: formData.courier_same_as_gst ? '#E0F2FE' : '#FFFFFF', fontSize: '0.74rem' }}
                    />
                    <input
                      type="text"
                      name="courier_state"
                      placeholder="Courier State"
                      value={formData.courier_same_as_gst ? formData.state : formData.courier_state}
                      onChange={handleChange}
                      disabled={Boolean(formData.courier_same_as_gst)}
                      className="field-input"
                      style={{ background: formData.courier_same_as_gst ? '#E0F2FE' : '#FFFFFF', fontSize: '0.74rem' }}
                    />
                    <input
                      type="text"
                      name="courier_pincode"
                      placeholder="Courier Pincode"
                      maxLength={6}
                      value={formData.courier_same_as_gst ? formData.pincode : formData.courier_pincode}
                      onChange={handleChange}
                      disabled={Boolean(formData.courier_same_as_gst)}
                      className="field-input font-mono"
                      style={{ background: formData.courier_same_as_gst ? '#E0F2FE' : '#FFFFFF', fontSize: '0.74rem' }}
                    />
                  </div>
                </div>

                {/* Multiple Numbered Factory / Plant Units with + Add Button */}
                <div className="form-group-field">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
                    <label className="field-label" style={{ margin: 0 }}>
                      <span>Factory / Plant Units ({(formData.factory_addresses || []).length}) <FieldHelp title="Factory / Plant Units" text={FIELD_HELP.customer.factoryUnits} /></span>
                      <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: 600 }}>
                        Unit 1, Unit 2, Unit 3... + Area Code (Auto-picks in LR)
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => {
                          const nextNum = (prev.factory_addresses?.length || 0) + 1;
                          return {
                            ...prev,
                            factory_addresses: [
                              ...(Array.isArray(prev.factory_addresses) ? prev.factory_addresses : []),
                              {
                                unit_number: `Unit ${nextNum}`,
                                unit_name: `Plant ${nextNum}`,
                                short_name: '',
                                area_name: prev.area_name || '',
                                area_code: prev.area_code || '',
                                address: '',
                                city: prev.city || '',
                                state: prev.state || '',
                                pincode: '',
                                contact_person: '',
                                contact_no: '',
                              },
                            ],
                          };
                        })
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '7px',
                        border: '1px solid #FDBA74',
                        background: '#FFF7ED',
                        color: '#C2410C',
                        fontSize: '0.73rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                      title="Add numbered Unit / Plant factory address"
                    >
                      <Plus size={13} />
                      <span>Add Unit / Factory</span>
                    </button>
                  </div>

                  {Array.isArray(formData.factory_addresses) && formData.factory_addresses.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {formData.factory_addresses.map((fa, faIdx) => (
                        <div
                          key={`fa-${faIdx}`}
                          style={{
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            borderRadius: '9px',
                            padding: '8px 10px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <div style={{ display: 'grid', gridTemplateColumns: '0.75fr 1.1fr 1fr 0.9fr 0.65fr auto', gap: '6px', alignItems: 'center' }}>
                            <SelectWithOther
                              className="field-input font-mono font-bold"
                              style={{ background: '#FFFFFF' }}
                              value={fa.unit_number || `Unit ${faIdx + 1}`}
                              inputPlaceholder="e.g. Unit 1 / Shed A"
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], unit_number: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            >
                              {['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4', 'Unit 5', 'Unit 6'].map((u) => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </SelectWithOther>
                            <input
                              type="text"
                              className="field-input"
                              style={{ fontWeight: 700, background: '#FFFFFF' }}
                              placeholder="Unit / Plant Name"
                              value={fa.unit_name || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], unit_name: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input font-bold"
                              style={{ background: '#FFFFFF' }}
                              placeholder="Company Short Name"
                              maxLength={60}
                              value={fa.short_name || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], short_name: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input"
                              style={{ background: '#FFFFFF' }}
                              placeholder="Area Name"
                              value={fa.area_name || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], area_name: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input font-mono font-bold text-uppercase"
                              style={{ background: '#FFFFFF' }}
                              placeholder="Area Code"
                              value={fa.area_code || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], area_code: e.target.value.toUpperCase() };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  factory_addresses: (prev.factory_addresses || []).filter((_, i) => i !== faIdx),
                                }))
                              }
                              style={{
                                background: '#FEF2F2',
                                border: '1px solid #FECACA',
                                color: '#DC2626',
                                borderRadius: '6px',
                                padding: '6px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                              }}
                              title="Remove unit"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          <textarea
                            rows={1}
                            className="field-textarea"
                            style={{ background: '#FFFFFF' }}
                            placeholder="Plot / GIDC / MIDC full factory address..."
                            value={fa.address || ''}
                            onChange={(e) => {
                              const list = [...formData.factory_addresses];
                              list[faIdx] = { ...list[faIdx], address: e.target.value };
                              setFormData((prev) => ({ ...prev, factory_addresses: list }));
                            }}
                          />

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.8fr 0.7fr 1fr 1fr', gap: '6px' }}>
                            <input
                              type="text"
                              className="field-input"
                              style={{ background: '#FFFFFF', fontSize: '0.74rem' }}
                              placeholder="City"
                              value={fa.city || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], city: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input"
                              style={{ background: '#FFFFFF', fontSize: '0.74rem' }}
                              placeholder="State"
                              value={fa.state || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], state: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input font-mono"
                              style={{ background: '#FFFFFF', fontSize: '0.74rem' }}
                              placeholder="Pincode"
                              maxLength={6}
                              value={fa.pincode || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], pincode: e.target.value.replace(/\D/g, '').slice(0, 6) };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="text"
                              className="field-input"
                              style={{ background: '#FFFFFF', fontSize: '0.74rem' }}
                              placeholder="Plant Contact"
                              value={fa.contact_person || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], contact_person: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                            <input
                              type="tel"
                              className="field-input font-mono"
                              style={{ background: '#FFFFFF', fontSize: '0.74rem' }}
                              placeholder="Plant Phone"
                              value={fa.contact_no || ''}
                              onChange={(e) => {
                                const list = [...formData.factory_addresses];
                                list[faIdx] = { ...list[faIdx], contact_no: e.target.value };
                                setFormData((prev) => ({ ...prev, factory_addresses: list }));
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '0.74rem', color: '#94A3B8', fontStyle: 'italic' }}>
                      No factory units added yet. Click &ldquo;+ Add Unit / Factory&rdquo; to add Unit 1, Unit 2 with Area &amp; Address.
                    </p>
                  )}
                </div>

                {/* Conditional Consignor / Consignee Sub-Section:
                    Case A (Direct Customer): Auto-populates self as Consignor/Consignee — sub-section hidden.
                    Case B (CHA / Forwarder): Shows Sub-Clients / Consignors & Consignees with Factory Units & Parent CHA Billing link. */}
                {(['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(formData.customer_category) ||
                  Boolean(formData.party_roles?.is_cha_forwarder)) ? (
                  <div className="form-group-field">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
                      <label className="field-label" style={{ margin: 0 }}>
                        Sub-Clients / Linked Consignors &amp; Consignees ({linkedConsignors.length})
                        <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: 600 }}>
                          CHA/Forwarder sub-clients (LRs auto-bill to {formData.name || 'this CHA/Forwarder'})
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingConsignorRecord(null);
                          setShowConsignorModal(true);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 10px',
                          borderRadius: '7px',
                          border: '1px solid #93C5FD',
                          background: '#EFF6FF',
                          color: '#1D4ED8',
                          fontSize: '0.73rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        <Plus size={13} />
                        <span>Add Consignor / Consignee</span>
                      </button>
                    </div>

                    {linkedConsignors.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {linkedConsignors.map((cc) => (
                          <div
                            key={cc._id}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '8px',
                              background: '#F8FAFC',
                              border: '1px solid #CBD5E1',
                              borderRadius: '8px',
                              padding: '8px 10px',
                              fontSize: '0.76rem',
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <strong style={{ color: '#0F172A' }}>{cc.name}</strong>
                                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1D4ED8', background: '#DBEAFE', padding: '1px 6px', borderRadius: '999px' }}>
                                  {cc.party_role}
                                </span>
                                <span style={{ fontSize: '0.66rem', fontWeight: 700, color: '#6D28D9', background: '#F3E8FF', padding: '1px 6px', borderRadius: '999px' }}>
                                  Billing → {cc.billing_party_name || formData.name || 'Parent CHA'}
                                </span>
                              </div>
                              {(cc.address || cc.city) && (
                                <div style={{ fontSize: '0.71rem', color: '#475569', marginTop: '2px' }}>
                                  {[cc.address, cc.city, cc.state, cc.pincode].filter(Boolean).join(', ')}
                                  {cc.gstin ? ` • GSTIN: ${cc.gstin}` : ''}
                                </div>
                              )}
                              {Array.isArray(cc.factory_addresses) && cc.factory_addresses.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' }}>
                                  {cc.factory_addresses.map((fa, fIdx) => (
                                    <span
                                      key={fIdx}
                                      style={{
                                        fontSize: '0.67rem',
                                        fontWeight: 700,
                                        background: '#FFFBEB',
                                        color: '#92400E',
                                        border: '1px solid #FDE68A',
                                        padding: '1px 6px',
                                        borderRadius: '6px',
                                      }}
                                    >
                                      {fa.unit_number || `Unit ${fIdx + 1}`}: {fa.unit_name || fa.short_name || fa.city || 'Factory'}
                                      {fa.short_name ? ` (${fa.short_name})` : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingConsignorRecord(cc);
                                setShowConsignorModal(true);
                              }}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                border: '1px solid #CBD5E1',
                                background: '#FFFFFF',
                                color: '#334155',
                                fontSize: '0.69rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              Edit / Factory
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: '0.74rem', color: '#94A3B8', fontStyle: 'italic' }}>
                        No sub-clients added under this CHA / Forwarder yet. Click &ldquo;+ Add Consignor / Consignee&rdquo; to register clients and their factory units.
                      </p>
                    )}
                  </div>
                ) : (
                  <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '9px', padding: '8px 11px', fontSize: '0.74rem', color: '#065F46', fontWeight: 600 }}>
                    <strong>Direct Consignor / Consignee Mode:</strong> This customer&apos;s own company details &amp; factory units will automatically populate as the Consignor / Consignee in Booking &amp; LR.
                  </div>
                )}

                {/* 4-Way Operation-Aware Party Link Matrix (Export / Import / Domestic -> Auto-fills All 4 in Booking & LR) */}
                <div className="form-group-field" style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                    <label className="field-label" style={{ margin: 0, color: '#0369A1' }}>
                      <span>4-Way Party Link Matrix ({(formData.party_link_rules || []).length}) <FieldHelp title="4-Way Party Link Matrix" text={FIELD_HELP.customer.partyLinkMatrix} /></span>
                      <span style={{ fontSize: '0.67rem', color: '#0284C7', fontWeight: 600, display: 'block' }}>
                        Set Export / Import / Domestic defaults: Customer → Consignor → Consignee → Billing Party
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          party_link_rules: [
                            ...(prev.party_link_rules || []),
                            {
                              operation_type: 'Export',
                              consignor_id: customerToEdit?._id || '',
                              consignor_name: prev.name || '',
                              consignee_id: '',
                              consignee_name: '',
                              billing_party_id: customerToEdit?._id || '',
                              billing_party_name: prev.name || '',
                              factory_unit_number: '',
                              is_default: (prev.party_link_rules || []).length === 0,
                              notes: '',
                            },
                          ],
                        }))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '7px',
                        border: '1px solid #7DD3FC',
                        background: '#FFFFFF',
                        color: '#0369A1',
                        fontSize: '0.73rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={13} /> Add Link Rule
                    </button>
                  </div>

                  {(formData.party_link_rules || []).length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {formData.party_link_rules.map((rule, rIdx) => {
                        const partyChoices = [
                          ...(formData.name
                            ? [{ _id: customerToEdit?._id || '__SELF__', name: `${formData.name} (Self Customer)` , rawName: formData.name }]
                            : []),
                          ...linkedConsignors.map((cc) => ({ _id: cc._id, name: cc.name, rawName: cc.name })),
                          ...referenceOptions
                            .filter((refC) => refC._id !== customerToEdit?._id && !linkedConsignors.some((l) => l._id === refC._id))
                            .map((refC) => ({ _id: refC._id, name: refC.name, rawName: refC.name })),
                        ];
                        const updateRule = (patch) =>
                          setFormData((prev) => ({
                            ...prev,
                            party_link_rules: prev.party_link_rules.map((item, idx) => (idx === rIdx ? { ...item, ...patch } : item)),
                          }));

                        return (
                          <div key={`rule-${rIdx}`} style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1fr 1fr auto', gap: '6px', alignItems: 'center' }}>
                              <select
                                className="field-input font-bold"
                                value={rule.operation_type}
                                onChange={(e) => updateRule({ operation_type: e.target.value })}
                              >
                                <option value="Export">Export</option>
                                <option value="Import">Import</option>
                                <option value="Domestic">Domestic</option>
                                <option value="All">All Operations</option>
                              </select>

                              <select
                                className="field-input"
                                value={rule.factory_unit_number || ''}
                                onChange={(e) => updateRule({ factory_unit_number: e.target.value })}
                              >
                                <option value="">-- Any Factory Unit --</option>
                                {(formData.factory_addresses || []).map((fa, fIdx) => {
                                  const uNo = fa.unit_number || `Unit ${fIdx + 1}`;
                                  return (
                                    <option key={uNo} value={uNo}>
                                      {uNo}{fa.unit_name ? ` (${fa.unit_name})` : ''}
                                    </option>
                                  );
                                })}
                              </select>

                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.71rem', fontWeight: 700, color: '#0369A1', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(rule.is_default)}
                                  onChange={(e) => updateRule({ is_default: e.target.checked })}
                                />
                                <span>Default for {rule.operation_type}</span>
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    party_link_rules: prev.party_link_rules.filter((_, idx) => idx !== rIdx),
                                  }))
                                }
                                style={{ border: 'none', background: '#FEF2F2', color: '#DC2626', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer' }}
                                title="Remove Link Rule"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                              <div>
                                <label className="field-label" style={{ fontSize: '0.65rem' }}>Consignor (From)</label>
                                <select
                                  className="field-input"
                                  value={rule.consignor_id || ''}
                                  onChange={(e) => {
                                    const pick = partyChoices.find((p) => p._id === e.target.value);
                                    updateRule({
                                      consignor_id: e.target.value === '__SELF__' ? '' : e.target.value,
                                      consignor_name: pick ? pick.rawName : '',
                                    });
                                  }}
                                >
                                  <option value="">-- Pick Consignor --</option>
                                  {partyChoices.map((p) => (
                                    <option key={`cnor-${p._id}`} value={p._id}>{p.name}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="field-label" style={{ fontSize: '0.65rem' }}>Consignee (To)</label>
                                <select
                                  className="field-input"
                                  value={rule.consignee_id || ''}
                                  onChange={(e) => {
                                    const pick = partyChoices.find((p) => p._id === e.target.value);
                                    updateRule({
                                      consignee_id: e.target.value === '__SELF__' ? '' : e.target.value,
                                      consignee_name: pick ? pick.rawName : '',
                                    });
                                  }}
                                >
                                  <option value="">-- Pick Consignee --</option>
                                  {partyChoices.map((p) => (
                                    <option key={`cnee-${p._id}`} value={p._id}>{p.name}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="field-label" style={{ fontSize: '0.65rem' }}>Billing Party</label>
                                <select
                                  className="field-input"
                                  value={rule.billing_party_id || ''}
                                  onChange={(e) => {
                                    const pick = partyChoices.find((p) => p._id === e.target.value);
                                    updateRule({
                                      billing_party_id: e.target.value === '__SELF__' ? '' : e.target.value,
                                      billing_party_name: pick ? pick.rawName : '',
                                    });
                                  }}
                                >
                                  <option value="">-- Pick Billing Party --</option>
                                  {partyChoices.map((p) => (
                                    <option key={`bp-${p._id}`} value={p._id}>{p.name}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '0.72rem', color: '#0369A1' }}>
                      Tip: Add Export / Import / Domestic rules once to auto-fill Consignor, Consignee &amp; Billing Party automatically in Booking &amp; LR!
                    </p>
                  )}
                </div>

                <div className="form-group-field">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                    <label className="field-label" style={{ margin: 0 }}>
                      <span>Referred By / CHA / Forwarder <FieldHelp title="Referred By / CHA / Forwarder" text={FIELD_HELP.customer.referredBy} /></span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {formData.ref_company_name && !formData.referred_by && (
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.69rem', fontWeight: 700, color: '#0369A1', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={autoRegisterCha}
                            onChange={(e) => setAutoRegisterCha(e.target.checked)}
                            style={{ accentColor: '#0284C7' }}
                          />
                          <span>Auto-register CHA</span>
                        </label>
                      )}
                      {allowQuickSubParty && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickSubPartyTarget('CHA');
                            setShowQuickSubPartyModal(true);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            border: '1px solid #93C5FD',
                            background: '#EFF6FF',
                            color: '#1D4ED8',
                            fontSize: '0.71rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                          title="Register a new CHA / Forwarder in Customer Master immediately"
                        >
                          <Plus size={12} />
                          <span>Register CHA / Forwarder</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="form-grid-referral-4">
                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        <span>Company Name <FieldHelp title="Referring Company" text="Select the CHA, Forwarder, or agent company that referred this customer (or type to auto-register)." /></span>
                      </label>
                      <SelectWithOther
                        name="ref_company_name"
                        value={formData.ref_company_name}
                        className="field-input"
                        otherLabel="Other (Type & Auto-Register)..."
                        inputPlaceholder="Type CHA / Forwarder name..."
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = referenceOptions.find(
                            (c) =>
                              (!customerToEdit || c._id !== customerToEdit._id) &&
                              c.name.trim().toLowerCase() === val.trim().toLowerCase()
                          );
                          setFormData((prev) => {
                            const autoRefType =
                              !prev.ref_type && matched
                                ? matched.customer_category === 'CHA'
                                  ? 'CHA'
                                  : matched.customer_category === 'FORWARDER'
                                    ? 'Forwarder'
                                    : matched.customer_category === 'CHA_FORWARDER' || matched.party_roles?.is_cha_forwarder
                                      ? 'CHA / Forwarder'
                                      : prev.ref_type
                                : prev.ref_type;
                            return {
                              ...prev,
                              ref_company_name: val,
                              referred_by: matched ? matched._id : '',
                              referred_by_name: matched ? matched.name : val.trim(),
                              ref_type: autoRefType || prev.ref_type,
                              ...(prev.billing_mode === 'REFERRED_PARTY' && matched
                                ? {
                                    billing_party: matched._id,
                                    billing_party_name: matched.name || '',
                                    billing_party_gstin: matched.gstin || '',
                                    billing_party_pan: matched.pan_no || '',
                                    billing_party_address: matched.address || '',
                                    billing_party_city: matched.city || '',
                                    billing_party_state: matched.state || '',
                                    billing_party_state_code: matched.state_code || '',
                                    billing_party_contact_person: matched.contact_person || '',
                                    billing_party_phone: matched.phone || matched.contact_no || '',
                                    billing_party_email: matched.email || '',
                                    billing_party_tds: matched.tds || '',
                                  }
                                : {}),
                            };
                          });
                        }}
                      >
                        <option value="">-- Select Company --</option>
                        {referenceOptions
                          .filter((c) => !customerToEdit || c._id !== customerToEdit._id)
                          .map((c) => (
                            <option key={c._id} value={c.name}>
                              {c.name}{c.customer_category === 'CHA_FORWARDER' ? ' [CHA]' : ''}{c.code ? ` (${c.code})` : ''}{c.city ? ` - ${c.city}` : ''}
                            </option>
                          ))}
                      </SelectWithOther>
                    </div>

                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        <span>CHA / Forwarder <FieldHelp title="Reference Type" text="Role of the referring partner (CHA, Forwarder, Broker/Agent, etc.). Auto-fills when a CHA company is selected." /></span>
                      </label>
                      <SelectWithOther
                        name="ref_type"
                        value={formData.ref_type}
                        onChange={handleChange}
                        className="field-input"
                        otherLabel="Other (Type Role/Type)..."
                        inputPlaceholder="Type reference type..."
                      >
                        <option value="">-- Select Type --</option>
                        {REF_TYPE_PRESETS.map((rt) => (
                          <option key={rt} value={rt}>{rt}</option>
                        ))}
                      </SelectWithOther>
                    </div>

                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        <span>Person <FieldHelp title="Referrer Contact Person" text="Name of the contact person at the referring CHA / Forwarder company." /></span>
                      </label>
                      <input
                        type="text"
                        name="ref_person_name"
                        placeholder="Referrer person"
                        value={formData.ref_person_name}
                        onChange={handleChange}
                        className="field-input"
                      />
                    </div>

                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        <span>Designation <FieldHelp title="Referrer Designation" text="Job title or role of the referring contact person (e.g. Director, Operations)." /></span>
                      </label>
                      <SelectWithOther
                        name="ref_person_designation"
                        value={formData.ref_person_designation}
                        onChange={handleChange}
                        className="field-input"
                        otherLabel="Other (Type Designation)..."
                        inputPlaceholder="Type designation..."
                      >
                        <option value="">-- Select Designation --</option>
                        {DESIGNATION_PRESETS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </SelectWithOther>
                    </div>
                  </div>
                </div>

                <div className="form-grid-row form-grid-city-state-code">
                  <div className="form-group-field">
                    <label className="field-label"><span>City <FieldHelp title="City" text={FIELD_HELP.customer.city} /></span></label>
                    <input
                      type="text"
                      name="city"
                      placeholder="e.g. Ahmedabad / Mundra"
                      value={formData.city}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>State <FieldHelp title="State" text={FIELD_HELP.customer.state} /></span></label>
                    <input
                      type="text"
                      name="state"
                      placeholder="e.g. Gujarat"
                      value={formData.state}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>State Code (2 Digits) <FieldHelp title="GST State Code" text={FIELD_HELP.customer.stateCode} /></span></label>
                    <input
                      type="text"
                      name="state_code"
                      placeholder="e.g. 24"
                      maxLength={2}
                      value={formData.state_code}
                      onChange={handleChange}
                      className="field-input font-mono text-center font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Contact Communication & Remarks */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <Phone size={14} />
                    </div>
                    <span>2. Contact Communication &amp; Remarks <FieldHelp title="Contact Persons & Remarks" text={FIELD_HELP.customer.contactPersons} /></span>
                  </div>
                  <button
                    type="button"
                    className="btn-add-person-mini"
                    onClick={handleAddContactPersonRow}
                    title="Add another contact person slot"
                  >
                    <Plus size={12} />
                    <span>Add Person</span>
                  </button>
                </div>

                <div className="contact-persons-stack">
                  <div className="contact-persons-header-row">
                    <span>Slot</span>
                    <span>Designation</span>
                    <span>Person Name</span>
                    <span>Contact No. / Mobile</span>
                    <span>Email (Optional)</span>
                    <span />
                  </div>

                  {(formData.contact_persons || []).map((person, idx) => (
                    <div key={`person-slot-${idx}`} className="contact-person-row-card">
                      <span className="contact-slot-badge">{person.slot_label || `Person ${idx + 1}`}</span>
                      <SelectWithOther
                        className="field-input contact-row-input"
                        value={person.designation}
                        onChange={(e) => handleContactPersonChange(idx, 'designation', e.target.value)}
                        otherLabel="Other (Type Designation)..."
                        inputPlaceholder="Type custom designation..."
                        title="Select preset or choose Other to type custom designation"
                      >
                        <option value="">-- Role --</option>
                        {DESIGNATION_PRESETS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </SelectWithOther>
                      <input
                        type="text"
                        className="field-input contact-row-input"
                        placeholder={`Person ${idx + 1} name`}
                        value={person.name}
                        onChange={(e) => handleContactPersonChange(idx, 'name', e.target.value)}
                      />
                      <input
                        type="text"
                        className="field-input contact-row-input font-mono"
                        placeholder="+91 98765 43210"
                        value={person.mobile}
                        onChange={(e) => handleContactPersonChange(idx, 'mobile', e.target.value)}
                      />
                      <input
                        type="email"
                        className="field-input contact-row-input"
                        placeholder="person@company.com"
                        value={person.email}
                        onChange={(e) => handleContactPersonChange(idx, 'email', e.target.value)}
                      />
                      <button
                        type="button"
                        className="contact-row-remove-btn"
                        onClick={() => handleRemoveContactPersonRow(idx)}
                        disabled={(formData.contact_persons || []).length <= 1}
                        title="Remove contact person row"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {errors.contact_persons_email && (
                    <span className="field-error-hint">{errors.contact_persons_email}</span>
                  )}
                </div>

                <div className="form-grid-row form-grid-contact-sub" style={{ marginTop: '4px' }}>
                  <div className="form-group-field">
                    <label className="field-label"><span>Accounts / Billing Email <FieldHelp title="Accounts / Billing Email" text="Primary email address where invoices, statements, and payment reminders are sent." /></span></label>
                    <input
                      type="email"
                      name="email"
                      placeholder="accounts@company.com"
                      value={formData.email}
                      onChange={handleChange}
                      className="field-input"
                    />
                    {errors.email && <span className="field-error-hint">{errors.email}</span>}
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Remarks / Special Notes <FieldHelp title="Remarks / Special Notes" text="Internal notes about billing terms, credit days, special handling, or route instructions." /></span></label>
                    <input
                      type="text"
                      name="remarks"
                      placeholder="Billing terms, consignee units, route notes..."
                      value={formData.remarks}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2B: Owned / Linked Vehicles (Bidirectional Sync with Vehicle Master) */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill" style={{ background: '#FFF7ED', color: '#EA580C' }}>
                      <Truck size={14} />
                    </div>
                    <span>Owned / Supplied Vehicles ({selectedVehicleIds.length}) <FieldHelp title="Owned / Supplied Vehicles" text="Attach trucks owned or supplied by this party (syncs both ways with Vehicle Master)." /></span>
                  </div>
                  <span className="category-section-step-pill" style={{ background: '#FFF7ED', color: '#C2410C' }}>
                    Vehicle Master Sync
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
                  <select
                    className="field-input"
                    style={{ flex: 1, minWidth: '190px' }}
                    value={attachVehiclePick}
                    onChange={(e) => handleAttachExistingVehicle(e.target.value)}
                  >
                    <option value="">-- Attach Existing Vehicle from Fleet --</option>
                    {allVehicles
                      .filter((v) => !selectedVehicleIds.includes(v._id))
                      .map((v) => (
                        <option key={v._id} value={v._id}>
                          {v.vehicle_number} ({v.truck_size} • {v.type})
                          {v.owner_customer_name ? ` [Curr Owner: ${v.owner_customer_name}]` : ''}
                        </option>
                      ))}
                  </select>

                  {allowQuickVehicle && (
                    <button
                      type="button"
                      onClick={() => setShowQuickVehicleModal(true)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid #FDBA74',
                        background: '#FFF7ED',
                        color: '#C2410C',
                        fontWeight: 800,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                      title="Create new vehicle in Vehicle Master and link to this Owner"
                    >
                      <Plus size={14} />
                      <span>Add Vehicle</span>
                    </button>
                  )}
                </div>

                {selectedVehicleIds.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {selectedVehicleIds.map((vid) => {
                      const vehObj =
                        allVehicles.find((v) => v._id === vid) ||
                        (customerToEdit?.owned_vehicles || []).find(
                          (ov) => (typeof ov.vehicle === 'object' ? ov.vehicle?._id : ov.vehicle) === vid
                        );
                      const plate = vehObj?.vehicle_number || vehObj?.vehicle?.vehicle_number || vid;
                      const size = vehObj?.truck_size || vehObj?.vehicle?.truck_size || '';
                      const drvName = vehObj?.assigned_driver_name || vehObj?.vehicle?.assigned_driver_name || '';

                      return (
                        <div
                          key={vid}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            padding: '6px 10px',
                            borderRadius: '8px',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            fontSize: '0.78rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <Truck size={13} color="#EA580C" />
                            <span className="font-mono font-bold" style={{ color: '#0F172A' }}>{plate}</span>
                            {size && (
                              <span style={{ fontSize: '0.7rem', color: '#475569', background: '#E2E8F0', padding: '1px 6px', borderRadius: '4px' }}>
                                {size}
                              </span>
                            )}
                            {drvName && (
                              <span style={{ fontSize: '0.71rem', color: '#64748B' }}>Driver: {drvName}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDetachVehicle(vid)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#DC2626',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              padding: '2px',
                            }}
                            title="Unlink vehicle from this owner"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#94A3B8', fontStyle: 'italic' }}>
                    No vehicles linked yet. Pick from dropdown or click &ldquo;+ Add Vehicle&rdquo;.
                  </p>
                )}
              </div>
            </div>

            {/* ── RIGHT COLUMN: TAX & BALANCES ── */}
            <div className="customer-form-col">
              {/* Section 3: Tax, Compliance & PAN */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <CreditCard size={14} />
                    </div>
                    <span>3. Tax & Compliance Credentials</span>
                  </div>
                  <span className="category-section-step-pill">Statutory</span>
                </div>

                <div className="form-grid-row form-grid-tax">
                  <div className="form-group-field">
                    <label className="field-label">
                      GSTIN (15 Digits)
                      <FieldHelp title="GST Identification Number" text="15-character Goods & Services Tax number. PAN and State Code are auto-filled from this." />
                    </label>
                    <input
                      type="text"
                      name="gstin"
                      placeholder="e.g. 24ABCDE1234F1Z5"
                      maxLength={15}
                      value={formData.gstin}
                      onChange={handleChange}
                      className="field-input font-mono font-bold text-uppercase"
                    />
                    {errors.gstin && <span className="field-error-hint">{errors.gstin}</span>}
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>PAN NO (10 Digits) <FieldHelp title="PAN Number" text={FIELD_HELP.customer.pan} /></span></label>
                    <input
                      type="text"
                      name="pan_no"
                      placeholder="e.g. ABCDE1234F"
                      maxLength={10}
                      value={formData.pan_no}
                      onChange={handleChange}
                      className="field-input font-mono font-bold text-uppercase"
                    />
                    {errors.pan_no && <span className="field-error-hint">{errors.pan_no}</span>}
                  </div>

                  <div className="form-group-field">
                    <label className="field-label">
                      TDS Rate
                      <FieldHelp title="Tax Deducted at Source" text="Applicable TDS percentage deducted by this party (e.g. 1% for individual, 2% for company, or Nil)." />
                    </label>
                    <input
                      type="text"
                      name="tds"
                      placeholder="e.g. 2%, 1%, or Nil"
                      value={formData.tds}
                      onChange={handleChange}
                      className="field-input font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3B: Billing Party Option (Direct vs Referred CHA vs Custom Billing Party) */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
                      <Building2 size={14} />
                    </div>
                    <span>Billing Party Configuration (Whom to Bill) <FieldHelp title="Billing Party Configuration" text={FIELD_HELP.customer.billingConfig} /></span>
                  </div>
                  <span className="category-section-step-pill" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
                    Direct / Referred / 3rd Party
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  {[
                    { id: 'DIRECT', label: 'Direct (Bill to Self Customer)' },
                    { id: 'REFERRED_PARTY', label: 'Referred Party (Bill to CHA / Forwarder)' },
                    { id: 'CUSTOM_BILLING_PARTY', label: 'Dedicated / 3rd-Party Billing Party' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleBillingModeChange(opt.id)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: `1px solid ${formData.billing_mode === opt.id ? '#2563EB' : '#CBD5E1'}`,
                        background: formData.billing_mode === opt.id ? '#EFF6FF' : '#FFFFFF',
                        color: formData.billing_mode === opt.id ? '#1D4ED8' : '#475569',
                        fontSize: '0.73rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {formData.billing_mode === 'DIRECT' && (
                  <div
                    onClick={() => openBillingPopup('CUSTOM_BILLING_PARTY')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') openBillingPopup('CUSTOM_BILLING_PARTY');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '0.78rem',
                      color: '#334155',
                      background: '#F8FAFC',
                      padding: '10px 12px',
                      borderRadius: '9px',
                      border: '1px dashed #CBD5E1',
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                        Billing Party Name
                      </div>
                      <div style={{ fontWeight: 800, color: '#0F172A' }}>
                        {formData.name || 'Self Customer (Direct Billing)'}
                      </div>
                    </div>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '5px 9px',
                        borderRadius: '7px',
                        background: '#EFF6FF',
                        color: '#1D4ED8',
                        border: '1px solid #BFDBFE',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                      }}
                    >
                      <Plus size={12} /> Add / Change Billing Party
                    </span>
                  </div>
                )}

                {formData.billing_mode !== 'DIRECT' && (
                  <div
                    onClick={() => openBillingPopup(formData.billing_mode)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') openBillingPopup(formData.billing_mode);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      background: '#EFF6FF',
                      padding: '10px 12px',
                      borderRadius: '9px',
                      border: '1px solid #93C5FD',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase' }}>
                        Selected Billing Party Name
                      </div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {formData.billing_party_name || 'Tap here to enter Billing Party details...'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span
                        style={{
                          padding: '5px 9px',
                          borderRadius: '7px',
                          background: '#FFFFFF',
                          color: '#1D4ED8',
                          border: '1px solid #93C5FD',
                          fontSize: '0.71rem',
                          fontWeight: 800,
                        }}
                      >
                        {formData.billing_party_name ? 'View / Edit' : 'Add Details'}
                      </span>
                      {formData.billing_party_name && (
                        <button
                          type="button"
                          title="Reset to Direct Billing"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBillingModeChange('DIRECT');
                          }}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '7px',
                            border: '1px solid #FCA5A5',
                            background: '#FEF2F2',
                            color: '#DC2626',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Opening Balances & Brief Bills Breakdown */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <FileSpreadsheet size={14} />
                    </div>
                    <span>4. Financial Balances &amp; Unpaid Bills <FieldHelp title="Financial Balances" text="Track opening Credit/Debit balances and old unpaid bills for this account." /></span>
                  </div>
                  <span className="category-section-step-pill">Ledger & Bills</span>
                </div>

                <div className="form-grid-row form-grid-2">
                  <div className="form-group-field">
                    <label className="field-label">
                      <span>Opening Balance [Cr] (₹) <FieldHelp title="Credit Opening Balance" text={FIELD_HELP.customer.openingCr} /></span>
                    </label>
                    <div className="erp-currency-input-group">
                      <span className="currency-prefix-badge cr">Cr ₹</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="opening_balance_cr"
                        placeholder="0.00"
                        value={formData.opening_balance_cr}
                        onChange={handleChange}
                        className="currency-field-input"
                      />
                    </div>
                  </div>

                  <div className="form-group-field">
                    <label className="field-label"><span>Opening Balance [Db] (₹) <FieldHelp title="Debit Opening Balance" text={FIELD_HELP.customer.openingDb} /></span></label>
                    <div className="erp-currency-input-group">
                      <span className="currency-prefix-badge db">Db ₹</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="opening_balance_db"
                        placeholder="0.00"
                        value={formData.opening_balance_db}
                        onChange={handleChange}
                        className="currency-field-input"
                      />
                    </div>
                  </div>
                </div>

                {/* Balance Brief Information (Sub-Table) */}
                <div className="sub-table-wrapper">
                  <div className="sub-table-header-title">
                    <div className="flex-align-gap">
                      <FileText size={13} color="#EA580C" />
                      <span>Balance Brief Information (Unpaid Opening Bills) <FieldHelp title="Unpaid Opening Bills" text={FIELD_HELP.customer.openingBills} /></span>
                    </div>
                    <span className="bills-count-badge">
                      {formData.opening_balance_bills.length} {formData.opening_balance_bills.length === 1 ? 'Bill' : 'Bills'}
                    </span>
                  </div>

                  {/* Sub-Table Entry Row */}
                  <div className="sub-table-entry-row">
                    <span className="entry-sr-no">
                      #{formData.opening_balance_bills.length + 1}
                    </span>

                    <div className="entry-input-cell flex-1">
                      <input
                        type="text"
                        placeholder="Against Bill No."
                        value={newBill.against_bill}
                        onChange={(e) => setNewBill({ ...newBill, against_bill: e.target.value })}
                        className="field-input-mini font-mono font-bold"
                      />
                    </div>

                    <div className="entry-input-cell flex-1 cell-date">
                      <input
                        type="date"
                        value={newBill.bill_date}
                        onChange={(e) => setNewBill({ ...newBill, bill_date: e.target.value })}
                        className="field-input-mini font-mono"
                      />
                    </div>

                    <div className="entry-input-cell flex-1">
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Amount (₹)"
                        value={newBill.amount}
                        onChange={(e) => setNewBill({ ...newBill, amount: e.target.value })}
                        className="field-input-mini font-mono font-bold"
                      />
                    </div>

                    <button
                      type="button"
                      className="btn-add-sub-table"
                      onClick={handleAddBill}
                      title="Add Bill Row"
                    >
                      <Plus size={14} strokeWidth={2.4} />
                      <span>Add</span>
                    </button>
                  </div>

                  {/* Sub-Table Rows */}
                  <div className="sub-table-rows-container">
                    {formData.opening_balance_bills.length === 0 ? (
                      <div className="sub-table-empty">
                        <FileSpreadsheet size={15} className="sub-table-empty-icon" />
                        <span>No opening bills entered. Direct ledger balance will apply.</span>
                      </div>
                    ) : (
                      <table className="bills-sub-table">
                        <thead>
                          <tr>
                            <th style={{ width: '52px' }}>Sr No.</th>
                            <th>Against Bill</th>
                            <th>Bill Date</th>
                            <th className="text-right">Amount (₹)</th>
                            <th style={{ width: '40px' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {formData.opening_balance_bills.map((bill, bIdx) => (
                            <tr key={bIdx}>
                              <td className="font-mono text-center">{bill.sr_no || bIdx + 1}</td>
                              <td className="font-mono font-bold">{bill.against_bill}</td>
                              <td className="font-mono">
                                {bill.bill_date
                                  ? new Date(bill.bill_date).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : '—'}
                              </td>
                              <td className="text-right font-mono font-bold">
                                ₹{(Number(bill.amount) || 0).toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                })}
                              </td>
                              <td className="text-center">
                                <button
                                  type="button"
                                  className="btn-remove-sub-row"
                                  onClick={() => handleRemoveBill(bIdx)}
                                  title="Delete Row"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={3} className="text-right font-bold">
                              Total Opening Bills:
                            </td>
                            <td className="text-right font-mono font-bold text-orange">
                              ₹{totalBillsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 5: Statutory Documents & KYC Upload (Below Balances on Right Column) */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <ShieldCheck size={14} />
                    </div>
                    <span>5. Compliance Docs &amp; KYC Upload <FieldHelp title="Compliance Docs & KYC" text={FIELD_HELP.customer.kycDocs} /></span>
                  </div>
                  <button
                    type="button"
                    className="btn-kyc-download-pill"
                    onClick={handleDownloadKycFormPdf}
                    disabled={downloadingKyc}
                    title="Download formatted Client KYC Form PDF (ready for client signature & stamp)"
                  >
                    {downloadingKyc ? <Loader2 size={12} className="spin-icon" /> : <Download size={12} />}
                    <span>Download KYC Form</span>
                  </button>
                </div>

                <div className="cust-docs-grid-2">
                  {(formData.documents || []).map((docItem) => {
                    const queuedFile = pendingDocFiles[docItem.doc_type];
                    const hasFile = Boolean(docItem.file_url || queuedFile);
                    const isUploading = uploadingDocType === docItem.doc_type;
                    const expiryStatus = getDocExpiryStatus(docItem.expiry_date);

                    return (
                      <div key={docItem.doc_type} className="cust-doc-slot-card">
                        <div className="cust-doc-slot-header">
                          <span className="cust-doc-slot-title">{docItem.doc_label}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <select
                              className="field-input-mini font-mono"
                              style={{ height: '22px', fontSize: '0.65rem', padding: '0 4px', width: '78px' }}
                              value={docItem.doc_year || '2026-27'}
                              onChange={(e) => handleDocumentDateChange(docItem.doc_type, 'doc_year', e.target.value)}
                              title="Document Financial Year"
                            >
                              {['2024-25', '2025-26', '2026-27', '2027-28', '2028-29', 'All Years'].map((yr) => (
                                <option key={yr} value={yr}>{yr}</option>
                              ))}
                            </select>
                            {expiryStatus.label && (
                              <span className={`cust-doc-badge tone-${expiryStatus.tone}`}>
                                {expiryStatus.label}
                              </span>
                            )}
                            <span className={`cust-doc-badge ${hasFile ? 'uploaded' : 'pending'}`}>
                              {isUploading ? 'Uploading...' : queuedFile ? 'Queued' : docItem.file_url ? 'Uploaded' : 'Pending'}
                            </span>
                          </div>
                        </div>

                        <div className="cust-doc-upload-bar">
                          <label className="cust-doc-upload-label">
                            <Upload size={12} />
                            <span>{hasFile ? 'Replace' : 'Upload PDF/Img'}</span>
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              style={{ display: 'none' }}
                              disabled={isUploading}
                              onChange={(e) => handleDocumentFileSelect(docItem.doc_type, e)}
                            />
                          </label>

                          <div className="cust-doc-file-meta">
                            {queuedFile ? (
                              <span className="text-truncate" title={queuedFile.name}>
                                {queuedFile.name}
                              </span>
                            ) : docItem.file_url ? (
                              <>
                                <a
                                  href={resolveUploadedFileUrl(docItem.file_url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-truncate"
                                  style={{ color: '#2563EB', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px', maxWidth: '115px' }}
                                  title={docItem.file_name || 'Open uploaded file'}
                                >
                                  <span className="text-truncate">{docItem.file_name || 'View File'}</span>
                                  <ExternalLink size={10} />
                                </a>
                              </>
                            ) : (
                              <span style={{ color: '#94A3B8' }}>No file</span>
                            )}

                            {hasFile && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDocumentSlot(docItem.doc_type)}
                                title={`Remove ${docItem.doc_label}`}
                                style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '1px', display: 'inline-flex' }}
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="cust-doc-dates-row">
                          <div className="cust-doc-date-col">
                            <label className="cust-doc-date-lbl">Doc / Issue Date</label>
                            <input
                              type="date"
                              className="field-input-mini font-mono"
                              value={docItem.issue_date}
                              onChange={(e) => handleDocumentDateChange(docItem.doc_type, 'issue_date', e.target.value)}
                            />
                          </div>
                          <div className="cust-doc-date-col">
                            <label className="cust-doc-date-lbl">Expiry Date</label>
                            <input
                              type="date"
                              className="field-input-mini font-mono"
                              value={docItem.expiry_date}
                              onChange={(e) => handleDocumentDateChange(docItem.doc_type, 'expiry_date', e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer Controls */}
          <div className="modal-footer-dock">
            <div className="active-toggle-wrap">
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  name="isActive"
                  checked={formData.isActive}
                  onChange={handleChange}
                />
                <span className="toggle-slider"></span>
              </label>
              <div className={`status-pill-indicator ${formData.isActive ? 'active' : 'inactive'}`}>
                <span className="status-indicator-dot"></span>
                <span>{formData.isActive ? 'Active Billing Account' : 'Inactive / Suspended'}</span>
              </div>
            </div>

            <div className="footer-actions-group">
              <button
                type="button"
                className="btn-cancel-modal"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="btn-submit-modal"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="spin-icon" />
                    <span>Saving Customer...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>{isEditMode ? 'Update Customer' : 'Save Customer'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Nested Quick-Add Vehicle Modal for Vehicle Owners */}
      {showQuickVehicleModal && (
        <Suspense fallback={null}>
          <LazyVehicleFormModal
            isOpen={showQuickVehicleModal}
            isNested={true}
            allowQuickOwner={false}
            defaultOwnerCustomer={
              customerToEdit?._id
                ? {
                    _id: customerToEdit._id,
                    name: formData.name || customerToEdit.name,
                    phone: formData.phone || customerToEdit.phone,
                    gstin: formData.gstin || customerToEdit.gstin,
                    pan_no: formData.pan_no || customerToEdit.pan_no,
                  }
                : null
            }
            onClose={() => setShowQuickVehicleModal(false)}
            onSuccess={handleQuickVehicleCreated}
          />
        </Suspense>
      )}
      {/* Focused Billing Party Details Popup */}
      {showBillingPopup && (
        <div
          className="modal-overlay-backdrop"
          style={{ zIndex: 1350 }}
          onClick={() => setShowBillingPopup(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{
              width: 'min(640px, 95vw)',
              background: '#FFFFFF',
              borderRadius: '14px',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)',
              border: '1px solid #E2E8F0',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '90vh',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '9px', background: '#DBEAFE', color: '#1D4ED8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Building2 size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#0F172A' }}>
                    Billing Party Details
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.73rem', color: '#64748B' }}>
                    Fill all billing details — only the Party Name appears in Customer Form
                  </p>
                </div>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowBillingPopup(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {billingPopupError && (
                <div style={{ padding: '8px 10px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#B91C1C', fontSize: '0.76rem', fontWeight: 700 }}>
                  {billingPopupError}
                </div>
              )}

              <div>
                <label className="field-label" style={{ fontSize: '0.71rem' }}>Quick Pick Existing Party from Customer Master (Optional)</label>
                <select
                  className="field-input"
                  value={billingDraft.billing_party || ''}
                  onChange={(e) => {
                    const bpId = e.target.value;
                    if (!bpId) {
                      setBillingDraft((prev) => ({ ...prev, billing_party: '' }));
                      return;
                    }
                    const matched = referenceOptions.find((c) => c._id === bpId);
                    if (matched) {
                      setBillingDraft((prev) => ({
                        ...prev,
                        billing_party: matched._id,
                        billing_party_name: matched.name || '',
                        billing_party_gstin: matched.gstin || '',
                        billing_party_pan: matched.pan_no || '',
                        billing_party_address: matched.address || '',
                        billing_party_city: matched.city || '',
                        billing_party_state: matched.state || '',
                        billing_party_state_code: matched.state_code || '',
                        billing_party_contact_person: matched.contact_person || '',
                        billing_party_phone: matched.phone || matched.contact_no || '',
                        billing_party_email: matched.email || '',
                        billing_party_tds: matched.tds || '',
                      }));
                    }
                  }}
                >
                  <option value="">-- Enter New Billing Party Below or Select Existing --</option>
                  {referenceOptions.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}{c.gstin ? ` (${c.gstin})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 0.8fr', gap: '8px' }}>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>Billing Party Name *</label>
                  <input
                    type="text"
                    value={billingDraft.billing_party_name}
                    onChange={(e) => {
                      setBillingPopupError('');
                      setBillingDraft((prev) => ({ ...prev, billing_party: '', billing_party_name: e.target.value }));
                    }}
                    placeholder="Legal Billing Party Name"
                    className="field-input font-bold"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>GSTIN (15 chars)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={billingDraft.billing_party_gstin}
                    onChange={(e) => {
                      const gst = e.target.value.toUpperCase();
                      setBillingDraft((prev) => ({
                        ...prev,
                        billing_party_gstin: gst,
                        billing_party_pan: gst.length >= 12 && !prev.billing_party_pan ? gst.substring(2, 12) : prev.billing_party_pan,
                        billing_party_state_code: gst.length >= 2 && !prev.billing_party_state_code ? gst.substring(0, 2) : prev.billing_party_state_code,
                      }));
                    }}
                    placeholder="24ABCDE1234F1Z5"
                    className="field-input font-mono text-uppercase"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>PAN Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={billingDraft.billing_party_pan}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_pan: e.target.value.toUpperCase() }))}
                    placeholder="ABCDE1234F"
                    className="field-input font-mono text-uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="field-label" style={{ fontSize: '0.71rem' }}>Registered Billing Address</label>
                <input
                  type="text"
                  value={billingDraft.billing_party_address}
                  onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_address: e.target.value }))}
                  placeholder="Plot / Street / Industrial Estate..."
                  className="field-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.6fr', gap: '8px' }}>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>City</label>
                  <input
                    type="text"
                    value={billingDraft.billing_party_city}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_city: e.target.value }))}
                    placeholder="City"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>State</label>
                  <input
                    type="text"
                    value={billingDraft.billing_party_state}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_state: e.target.value }))}
                    placeholder="Gujarat"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>State Code</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={billingDraft.billing_party_state_code}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_state_code: e.target.value }))}
                    placeholder="24"
                    className="field-input font-mono"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 0.7fr', gap: '8px' }}>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>Contact Person</label>
                  <input
                    type="text"
                    value={billingDraft.billing_party_contact_person}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_contact_person: e.target.value }))}
                    placeholder="Accounts Head"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>Phone / Mobile</label>
                  <input
                    type="tel"
                    value={billingDraft.billing_party_phone}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_phone: e.target.value }))}
                    placeholder="98XXXXXXXX"
                    className="field-input font-mono"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>Billing Email</label>
                  <input
                    type="email"
                    value={billingDraft.billing_party_email}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_email: e.target.value }))}
                    placeholder="accounts@party.com"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: '0.71rem' }}>TDS</label>
                  <input
                    type="text"
                    value={billingDraft.billing_party_tds}
                    onChange={(e) => setBillingDraft((prev) => ({ ...prev, billing_party_tds: e.target.value }))}
                    placeholder="e.g. 2% 194C"
                    className="field-input"
                  />
                </div>
              </div>

              {!billingDraft.billing_party && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.75rem', fontWeight: 700, color: '#0369A1', cursor: 'pointer', marginTop: '2px' }}>
                  <input
                    type="checkbox"
                    checked={autoRegisterBillingParty}
                    onChange={(e) => setAutoRegisterBillingParty(e.target.checked)}
                    style={{ accentColor: '#0284C7' }}
                  />
                  <span>Auto-register this Billing Party in Customer Master when saving Customer</span>
                </label>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '12px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
              <button type="button" className="btn-modal-cancel" onClick={() => setShowBillingPopup(false)}>
                Cancel
              </button>
              <button type="button" className="btn-modal-save" onClick={handleSaveBillingPopup}>
                Add Billing Party
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Nested Quick-Add CHA / Forwarder Modal */}
      {showQuickSubPartyModal && (
        <CustomerFormModal
          isOpen={showQuickSubPartyModal}
          isNested={true}
          allowQuickVehicle={false}
          allowQuickSubParty={false}
          defaultCustomerCategory={quickSubPartyTarget === 'CHA' ? 'CHA_FORWARDER' : 'BOTH'}
          onClose={() => setShowQuickSubPartyModal(false)}
          onSuccess={handleQuickSubPartyCreated}
        />
      )}

      {/* Quick-Add Unified Party (4 Roles) Linked Under Customer */}
      {showConsignorModal && (
        <ConsignorFormModal
          isOpen={showConsignorModal}
          isNested={true}
          editingRecord={editingConsignorRecord}
          defaultRole="Both"
          defaultCustomerId={customerToEdit?._id || ''}
          defaultCustomerName={formData.name || customerToEdit?.name || ''}
          parentBillingPartyId={
            (['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(formData.customer_category) ||
              Boolean(formData.party_roles?.is_cha_forwarder))
              ? (customerToEdit?._id || '')
              : ''
          }
          parentBillingPartyName={
            (['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(formData.customer_category) ||
              Boolean(formData.party_roles?.is_cha_forwarder))
              ? (formData.name || customerToEdit?.name || '')
              : ''
          }
          customersList={referenceOptions}
          onClose={() => {
            setShowConsignorModal(false);
            setEditingConsignorRecord(null);
          }}
          onSuccess={(savedCC) => {
            if (!savedCC?._id) return;
            setLinkedConsignors((prev) =>
              prev.some((x) => x._id === savedCC._id)
                ? prev.map((x) => (x._id === savedCC._id ? savedCC : x))
                : [...prev, savedCC]
            );
            setReferenceOptions((prev) =>
              prev.some((x) => x._id === savedCC._id)
                ? prev.map((x) => (x._id === savedCC._id ? savedCC : x))
                : [savedCC, ...prev]
            );
            if (!customerToEdit?._id) {
              setPendingConsignorIds((prev) =>
                prev.includes(savedCC._id) ? prev : [...prev, savedCC._id]
              );
            }
            setEditingConsignorRecord(null);
          }}
        />
      )}
    </div>
  );
};

export default CustomerFormModal;
