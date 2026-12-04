import React, { useState, useEffect } from 'react';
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
  ExternalLink
} from 'lucide-react';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import {
  buildInitialCustomerDocuments,
  getDocExpiryStatus,
  resolveUploadedFileUrl,
  triggerBlobPdfDownload,
} from '../../utils/customerDocUtils';
import './customers.css';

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
  onSuccess
}) => {
  const isEditMode = Boolean(customerToEdit);
  const { activeCompany } = useAuth();

  // Form State matching ERP Fields
  const [formData, setFormData] = useState({
    company: '',
    code: '',
    name: '',
    address: '',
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
    tds: '',
    opening_balance_cr: '',
    opening_balance_db: '',
    opening_balance_bills: [],
    documents: buildInitialCustomerDocuments(),
    isActive: true,
  });

  // Pending document files queued on New Customer creation before customer ID exists
  const [pendingDocFiles, setPendingDocFiles] = useState({});
  const [uploadingDocType, setUploadingDocType] = useState('');
  const [downloadingKyc, setDownloadingKyc] = useState(false);

  // Available customers for "Referred By / Customer Reference" dropdown
  const [referenceOptions, setReferenceOptions] = useState([]);

  // State for adding a new bill line in "Balance Brief Information"
  const [newBill, setNewBill] = useState({
    against_bill: '',
    bill_date: '',
    amount: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  // Reset or pre-fill on open
  useEffect(() => {
    if (isOpen) {
      if (customerToEdit) {
        setFormData({
          company: customerToEdit.company?._id || customerToEdit.company || activeCompany?._id || '',
          code: customerToEdit.code || '',
          name: customerToEdit.name || '',
          address: customerToEdit.address || '',
          city: customerToEdit.city || '',
          state: customerToEdit.state || '',
          state_code: customerToEdit.state_code || '',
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
          tds: customerToEdit.tds || '',
          opening_balance_cr: customerToEdit.opening_balance_cr ?? '',
          opening_balance_db: customerToEdit.opening_balance_db ?? '',
          opening_balance_bills: Array.isArray(customerToEdit.opening_balance_bills)
            ? [...customerToEdit.opening_balance_bills]
            : [],
          documents: buildInitialCustomerDocuments(customerToEdit.documents),
          isActive: customerToEdit.isActive !== false,
        });
      } else {
        setFormData({
          company: activeCompany?._id || '',
          code: '',
          name: '',
          address: '',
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
          tds: '',
          opening_balance_cr: '',
          opening_balance_db: '',
          opening_balance_bills: [],
          documents: buildInitialCustomerDocuments(),
          isActive: true,
        });
      }
      setPendingDocFiles({});
      setUploadingDocType('');
      setNewBill({ against_bill: '', bill_date: '', amount: '' });
      setErrors({});
      setServerError(null);

      // Load existing customers for Referred By dropdown
      customerService
        .getCustomers({ company: activeCompany?._id, limit: 500 })
        .then((res) => {
          const list = res?.data?.customers || res?.data || res?.customers || [];
          setReferenceOptions(Array.isArray(list) ? list : []);
        })
        .catch(() => setReferenceOptions([]));
    }
  }, [isOpen, customerToEdit, activeCompany]);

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

      return updated;
    });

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
        code: formData.code.trim() || undefined,
        company: formData.company || activeCompany?._id || undefined,
        address: formData.address.trim(),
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

  return (
    <div className="modal-overlay-backdrop" onClick={onClose}>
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
                    <span>1. Company Profile & Details</span>
                  </div>
                  <span className="category-section-step-pill">Entity Profile</span>
                </div>

                <div className="form-grid-row form-grid-code-name">
                  <div className="form-group-field">
                    <label className="field-label">Customer Code</label>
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
                      Customer / Company Name <span className="required-star">*</span>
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
                </div>

                <div className="form-group-field">
                  <label className="field-label">Full Address</label>
                  <textarea
                    name="address"
                    placeholder="Office / Factory plot address, Industrial area..."
                    value={formData.address}
                    onChange={handleChange}
                    className="field-textarea"
                    rows={1}
                  />
                </div>

                <div className="form-group-field">
                  <label className="field-label">
                    <span>Referred By / Customer Reference</span>
                    <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: 600 }}>
                      Company Name &rarr; CHA / Forwarder &rarr; Person &rarr; Designation
                    </span>
                  </label>
                  <div className="form-grid-referral-4">
                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        Company Name
                      </label>
                      <SelectWithOther
                        name="ref_company_name"
                        value={formData.ref_company_name}
                        className="field-input"
                        otherLabel="Other (Type Company Manually)..."
                        inputPlaceholder="Type company name..."
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = referenceOptions.find(
                            (c) =>
                              (!customerToEdit || c._id !== customerToEdit._id) &&
                              c.name.trim().toLowerCase() === val.trim().toLowerCase()
                          );
                          setFormData((prev) => ({
                            ...prev,
                            ref_company_name: val,
                            referred_by: matched ? matched._id : '',
                            referred_by_name: matched ? matched.name : val.trim(),
                          }));
                        }}
                      >
                        <option value="">-- Select Company --</option>
                        {referenceOptions
                          .filter((c) => !customerToEdit || c._id !== customerToEdit._id)
                          .map((c) => (
                            <option key={c._id} value={c.name}>
                              {c.name}{c.code ? ` (${c.code})` : ''}{c.city ? ` - ${c.city}` : ''}
                            </option>
                          ))}
                      </SelectWithOther>
                    </div>

                    <div className="form-group-field">
                      <label className="field-label" style={{ fontSize: '0.66rem', color: '#475569' }}>
                        CHA / Forwarder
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
                        Person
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
                        Designation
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
                    <label className="field-label">City</label>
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
                    <label className="field-label">State</label>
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
                    <label className="field-label">State Code (2 Digits)</label>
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
                    <span>2. Contact Communication & Remarks</span>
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
                    <label className="field-label">Accounts / Billing Email</label>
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
                    <label className="field-label">Remarks / Special Notes</label>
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
                    <label className="field-label">GSTIN (15 Digits)</label>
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
                    <label className="field-label">PAN NO (10 Digits)</label>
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
                    <label className="field-label">TDS Rate</label>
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

              {/* Section 4: Opening Balances & Brief Bills Breakdown */}
              <div className="form-category-card">
                <div className="category-card-header">
                  <div className="category-card-header-left">
                    <div className="category-header-icon-pill">
                      <FileSpreadsheet size={14} />
                    </div>
                    <span>4. Financial Balances & Unpaid Bills</span>
                  </div>
                  <span className="category-section-step-pill">Ledger & Bills</span>
                </div>

                <div className="form-grid-row form-grid-2">
                  <div className="form-group-field">
                    <label className="field-label">Opening Balance [Cr] (₹)</label>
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
                    <label className="field-label">Opening Balance [Db] (₹)</label>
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
                      <span>Balance Brief Information (Unpaid Opening Bills)</span>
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
                    <span>5. Compliance Docs &amp; KYC Upload</span>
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
                              style={{ height: '20px', fontSize: '0.64rem', padding: '0 4px', width: '68px' }}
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
    </div>
  );
};

export default CustomerFormModal;
