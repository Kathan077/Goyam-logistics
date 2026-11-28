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
  ShieldCheck
} from 'lucide-react';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import './customers.css';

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
    remarks: '',
    referred_by: '',
    referred_by_name: '',
    tds: '',
    opening_balance_cr: '',
    opening_balance_db: '',
    opening_balance_bills: [],
    isActive: true,
  });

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
          remarks: customerToEdit.remarks || '',
          referred_by: customerToEdit.referred_by?._id || customerToEdit.referred_by || '',
          referred_by_name: customerToEdit.referred_by?.name || customerToEdit.referred_by_name || '',
          tds: customerToEdit.tds || '',
          opening_balance_cr: customerToEdit.opening_balance_cr ?? '',
          opening_balance_db: customerToEdit.opening_balance_db ?? '',
          opening_balance_bills: Array.isArray(customerToEdit.opening_balance_bills)
            ? [...customerToEdit.opening_balance_bills]
            : [],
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
          remarks: '',
          referred_by: '',
          referred_by_name: '',
          tds: '',
          opening_balance_cr: '',
          opening_balance_db: '',
          opening_balance_bills: [],
          isActive: true,
        });
      }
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

  // Validate form
  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) {
      errs.name = 'Customer / Company Name is required.';
    } else if (formData.name.trim().length < 2) {
      errs.name = 'Name must be at least 2 characters.';
    }

    if (formData.email && formData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        errs.email = 'Please provide a valid corporate email.';
      }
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
        contact_person: formData.contact_person.trim(),
        phone: formData.phone.trim() || formData.contact_no.trim(),
        contact_no: formData.contact_no.trim() || formData.phone.trim(),
        email: formData.email.trim().toLowerCase(),
        remarks: formData.remarks.trim(),
        referred_by: formData.referred_by || null,
        referred_by_name: formData.referred_by ? formData.referred_by_name : '',
        tds: formData.tds.trim(),
        opening_balance_cr: parseFloat(formData.opening_balance_cr) || 0,
        opening_balance_db: parseFloat(formData.opening_balance_db) || 0,
        opening_balance_bills: formData.opening_balance_bills,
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
                  <label className="field-label">Referred By / Customer Reference</label>
                  <select
                    name="referred_by"
                    value={formData.referred_by}
                    onChange={(e) => {
                      const refId = e.target.value;
                      const refObj = referenceOptions.find((c) => c._id === refId);
                      setFormData((prev) => ({
                        ...prev,
                        referred_by: refId,
                        referred_by_name: refObj ? refObj.name : '',
                      }));
                    }}
                    className="field-input"
                  >
                    <option value="">-- Direct Customer / No Reference --</option>
                    {referenceOptions
                      .filter((c) => !customerToEdit || c._id !== customerToEdit._id)
                      .map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}{c.code ? ` (${c.code})` : ''}{c.city ? ` - ${c.city}` : ''}
                        </option>
                      ))}
                  </select>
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
                  <span className="category-section-step-pill">Communication</span>
                </div>

                <div className="form-grid-row form-grid-contact">
                  <div className="form-group-field">
                    <label className="field-label">Contact Person</label>
                    <input
                      type="text"
                      name="contact_person"
                      placeholder="Primary representative name"
                      value={formData.contact_person}
                      onChange={handleChange}
                      className="field-input"
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="field-label">Contact No. / Mobile</label>
                    <input
                      type="text"
                      name="contact_no"
                      placeholder="e.g. +91 98765 43210"
                      value={formData.contact_no}
                      onChange={handleChange}
                      className="field-input font-mono"
                    />
                  </div>
                </div>

                <div className="form-grid-row form-grid-contact-sub">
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
