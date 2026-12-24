import React, { useState, useEffect } from 'react';
import { X, Building2, MapPin, AlertCircle, UserCheck, Plus, Trash2 } from 'lucide-react';
import { consignorService } from '../../services/master.service';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import '../opsModules.css';

export const ConsignorFormModal = ({
  isOpen,
  onClose,
  editingRecord = null,
  defaultRole = 'Both',
  defaultCustomerId = '',
  defaultCustomerName = '',
  parentBillingPartyId = '',
  parentBillingPartyName = '',
  defaultLrOnly = false,
  isNested = false,
  customersList = null,
  onSuccess,
}) => {
  const { activeCompany } = useAuth();
  const isEditMode = Boolean(editingRecord?._id);

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [formData, setFormData] = useState({
    party_role: defaultRole || 'Both',
    party_roles: {
      is_customer: !defaultLrOnly,
      is_consignor: defaultRole === 'Consignor' || defaultRole === 'Both',
      is_consignee: defaultRole === 'Consignee' || defaultRole === 'Both',
      is_billing_party: false,
      is_cha_forwarder: false,
    },
    name: '',
    code: '',
    linked_customers: defaultCustomerId ? [defaultCustomerId] : [],
    lr_only: Boolean(defaultLrOnly),
    address: '',
    city: '',
    state: '',
    state_code: '',
    pincode: '',
    gstin: '',
    pan_no: '',
    contact_person: '',
    mobile: '',
    email: '',
    factory_addresses: [],
    remarks: '',
    isActive: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    if (Array.isArray(customersList)) {
      setCustomers(customersList);
    } else {
      customerService
        .getCustomers({ company: activeCompany?._id, limit: 500 })
        .then((res) => {
          const list = res?.data?.customers || res?.data || res?.customers || [];
          setCustomers(Array.isArray(list) ? list : []);
        })
        .catch(() => setCustomers([]));
    }
  }, [isOpen, customersList, activeCompany?._id]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingRecord) {
      const linked = Array.isArray(editingRecord.linked_customers)
        ? editingRecord.linked_customers.map((c) => (typeof c === 'object' ? c._id : c)).filter(Boolean)
        : [];
      const r = editingRecord.party_role || defaultRole || 'Both';
      setFormData({
        party_role: r,
        party_roles: {
          is_customer: editingRecord.party_roles?.is_customer !== undefined ? Boolean(editingRecord.party_roles.is_customer) : !Boolean(editingRecord.lr_only),
          is_consignor: editingRecord.party_roles?.is_consignor !== undefined ? Boolean(editingRecord.party_roles.is_consignor) : (r === 'Consignor' || r === 'Both'),
          is_consignee: editingRecord.party_roles?.is_consignee !== undefined ? Boolean(editingRecord.party_roles.is_consignee) : (r === 'Consignee' || r === 'Both'),
          is_billing_party: Boolean(editingRecord.party_roles?.is_billing_party),
          is_cha_forwarder: Boolean(editingRecord.party_roles?.is_cha_forwarder),
        },
        name: editingRecord.name || '',
        code: editingRecord.code || '',
        linked_customers: linked,
        lr_only: Boolean(editingRecord.lr_only),
        address: editingRecord.address || '',
        city: editingRecord.city || '',
        state: editingRecord.state || '',
        state_code: editingRecord.state_code || '',
        pincode: editingRecord.pincode || '',
        gstin: editingRecord.gstin || '',
        pan_no: editingRecord.pan_no || '',
        contact_person: editingRecord.contact_person || '',
        mobile: editingRecord.mobile || '',
        email: editingRecord.email || '',
        factory_addresses: Array.isArray(editingRecord.factory_addresses)
          ? editingRecord.factory_addresses.map((fa) => ({ ...fa }))
          : [],
        remarks: editingRecord.remarks || '',
        isActive: editingRecord.isActive !== false,
      });
    } else {
      setFormData({
        party_role: defaultRole || 'Both',
        party_roles: {
          is_customer: !Boolean(defaultLrOnly),
          is_consignor: (defaultRole || 'Both') === 'Consignor' || (defaultRole || 'Both') === 'Both',
          is_consignee: (defaultRole || 'Both') === 'Consignee' || (defaultRole || 'Both') === 'Both',
          is_billing_party: false,
          is_cha_forwarder: false,
        },
        name: '',
        code: '',
        linked_customers: defaultCustomerId && !defaultLrOnly ? [defaultCustomerId] : [],
        lr_only: Boolean(defaultLrOnly),
        address: '',
        city: '',
        state: '',
        state_code: '',
        pincode: '',
        gstin: '',
        pan_no: '',
        contact_person: '',
        mobile: '',
        email: '',
        factory_addresses: [],
        remarks: '',
        isActive: true,
      });
    }
  }, [isOpen, editingRecord, defaultRole, defaultCustomerId, defaultLrOnly]);

  if (!isOpen) return null;

  const toggleLinkedCustomer = (custId) => {
    setFormData((prev) => {
      const exists = prev.linked_customers.includes(custId);
      return {
        ...prev,
        linked_customers: exists
          ? prev.linked_customers.filter((id) => id !== custId)
          : [...prev.linked_customers, custId],
      };
    });
  };

  const handleGstinChange = (val) => {
    const gst = val.toUpperCase();
    setFormData((prev) => ({
      ...prev,
      gstin: gst,
      pan_no: gst.length >= 12 && !prev.pan_no ? gst.substring(2, 12) : prev.pan_no,
      state_code: gst.length >= 2 && !prev.state_code ? gst.substring(0, 2) : prev.state_code,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!formData.name.trim()) {
      setError('Firm / Consignor-Consignee Name is required.');
      return;
    }
    if (formData.gstin.trim() && formData.gstin.trim().length !== 15) {
      setError('GSTIN must be exactly 15 characters when provided.');
      return;
    }

    try {
      setLoading(true);
      const derivedRole =
        formData.party_roles?.is_consignor && formData.party_roles?.is_consignee
          ? 'Both'
          : formData.party_roles?.is_consignor
            ? 'Consignor'
            : formData.party_roles?.is_consignee
              ? 'Consignee'
              : (formData.party_role || 'Both');
      const payload = {
        ...formData,
        party_role: derivedRole,
        company: activeCompany?._id,
        name: formData.name.trim(),
        linked_customers: formData.lr_only ? [] : formData.linked_customers,
        ...(parentBillingPartyId && !formData.lr_only ? { parent_billing_party: parentBillingPartyId } : {}),
        factory_addresses: (Array.isArray(formData.factory_addresses) ? formData.factory_addresses : []).filter(
          (fa) => fa && (fa.unit_name || fa.short_name || fa.address || fa.city || fa.pincode)
        ),
      };
      const res = isEditMode
        ? await consignorService.updateConsignor(editingRecord._id, payload)
        : await consignorService.createConsignor(payload);
      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save Consignor / Consignee.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="ops-modal-overlay"
      style={isNested ? { zIndex: 1400 } : undefined}
      onClick={onClose}
    >
      <div
        className="ops-modal-card"
        style={{ maxWidth: '720px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="ops-modal-icon" style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1.5px solid #BFDBFE' }}>
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="ops-modal-title">
                {isEditMode ? `Edit ${editingRecord.name}` : 'Add Consignor / Consignee'}
              </h2>
              <p className="ops-modal-subtitle">
                Saved permanently in Consignor/Consignee Master with full Address &amp; GSTIN for Booking &amp; LR
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {error && (
              <div className="ops-error-banner">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* Unified 4-Role Checkboxes (Single Entry Fulfills Customer / Consignor / Consignee / Billing Party) */}
            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 12px' }}>
              <label className="ops-label" style={{ marginBottom: '6px', color: '#1E3A8A' }}>
                Party Roles * <span style={{ fontWeight: 600, color: '#3B82F6', textTransform: 'none' }}>(Enter once — tick all roles this company serves)</span>
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { key: 'is_customer', label: 'Customer', color: '#1D4ED8' },
                  { key: 'is_consignor', label: 'Consignor (Shipper)', color: '#C2410C' },
                  { key: 'is_consignee', label: 'Consignee (Receiver)', color: '#047857' },
                  { key: 'is_billing_party', label: 'Billing Party (Invoice)', color: '#7C3AED' },
                  { key: 'is_cha_forwarder', label: 'CHA / Forwarder', color: '#0369A1' },
                ].map((r) => {
                  const checked = Boolean(formData.party_roles?.[r.key]);
                  return (
                    <label
                      key={r.key}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 10px',
                        borderRadius: '8px',
                        background: checked ? '#FFFFFF' : '#F8FAFC',
                        border: `1.5px solid ${checked ? r.color : '#CBD5E1'}`,
                        color: checked ? r.color : '#64748B',
                        fontWeight: 800,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextRoles = {
                            ...(formData.party_roles || {}),
                            [r.key]: e.target.checked,
                          };
                          setFormData((prev) => ({
                            ...prev,
                            party_roles: nextRoles,
                            party_role:
                              nextRoles.is_consignor && nextRoles.is_consignee
                                ? 'Both'
                                : nextRoles.is_consignor
                                  ? 'Consignor'
                                  : nextRoles.is_consignee
                                    ? 'Consignee'
                                    : prev.party_role,
                          }));
                        }}
                        style={{ accentColor: r.color }}
                      />
                      <span>{r.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Name, GSTIN, PAN */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 0.8fr', gap: '10px' }}>
              <div>
                <label className="ops-label">Consignor / Consignee Name <span className="req">*</span> <FieldHelp title="Party Name" text={FIELD_HELP.consignor.name} /></label>
                <input
                  type="text"
                  className="ops-input font-bold"
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Legal Firm / Factory / Party Name"
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="ops-label">GSTIN (15 chars) <FieldHelp title="GSTIN" text={FIELD_HELP.consignor.gstin} /></label>
                <input
                  type="text"
                  maxLength={15}
                  className="ops-input font-mono text-uppercase"
                  value={formData.gstin}
                  onChange={(e) => handleGstinChange(e.target.value)}
                  placeholder="24ABCDE1234F1Z5"
                />
              </div>
              <div>
                <label className="ops-label">PAN <FieldHelp title="PAN" text={FIELD_HELP.consignor.pan} /></label>
                <input
                  type="text"
                  maxLength={10}
                  className="ops-input font-mono text-uppercase"
                  value={formData.pan_no}
                  onChange={(e) => setFormData((prev) => ({ ...prev, pan_no: e.target.value.toUpperCase() }))}
                  placeholder="ABCDE1234F"
                />
              </div>
            </div>

            {/* Full Address for LR */}
            <div>
              <label className="ops-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <MapPin size={12} color="#EA580C" /> Full Dispatch / Delivery Address (Auto-picked on LR &amp; PDF)
                <FieldHelp title="Dispatch / Delivery Address" text={FIELD_HELP.consignor.address} />
              </label>
              <input
                type="text"
                className="ops-input"
                value={formData.address}
                onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Plot / Survey No, GIDC / Industrial Park, Landmark..."
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.6fr 0.7fr', gap: '10px' }}>
              <div>
                <label className="ops-label">City <FieldHelp title="City" text={FIELD_HELP.consignor.city} /></label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.city}
                  onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                  placeholder="Ahmedabad"
                />
              </div>
              <div>
                <label className="ops-label">State <FieldHelp title="State" text={FIELD_HELP.consignor.state} /></label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.state}
                  onChange={(e) => setFormData((prev) => ({ ...prev, state: e.target.value }))}
                  placeholder="Gujarat"
                />
              </div>
              <div>
                <label className="ops-label">St. Code <FieldHelp title="State Code" text={FIELD_HELP.consignor.stateCode} /></label>
                <input
                  type="text"
                  maxLength={2}
                  className="ops-input font-mono"
                  value={formData.state_code}
                  onChange={(e) => setFormData((prev) => ({ ...prev, state_code: e.target.value }))}
                  placeholder="24"
                />
              </div>
              <div>
                <label className="ops-label">Pincode <FieldHelp title="Pincode" text={FIELD_HELP.consignor.pincode} /></label>
                <input
                  type="text"
                  maxLength={10}
                  className="ops-input font-mono"
                  value={formData.pincode}
                  onChange={(e) => setFormData((prev) => ({ ...prev, pincode: e.target.value }))}
                  placeholder="382110"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
              <div>
                <label className="ops-label">Contact Person <FieldHelp title="Contact Person" text={FIELD_HELP.consignor.contactPerson} /></label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.contact_person}
                  onChange={(e) => setFormData((prev) => ({ ...prev, contact_person: e.target.value }))}
                  placeholder="Dispatch Manager"
                />
              </div>
              <div>
                <label className="ops-label">Mobile No. <FieldHelp title="Mobile No." text={FIELD_HELP.consignor.mobile} /></label>
                <input
                  type="tel"
                  className="ops-input font-mono"
                  value={formData.mobile}
                  onChange={(e) => setFormData((prev) => ({ ...prev, mobile: e.target.value }))}
                  placeholder="98250XXXXX"
                />
              </div>
              <div>
                <label className="ops-label">Email <FieldHelp title="Email" text={FIELD_HELP.consignor.email} /></label>
                <input
                  type="email"
                  className="ops-input"
                  value={formData.email}
                  onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="dispatch@party.com"
                />
              </div>
            </div>

            {/* Factory / Plant Units for this Consignor / Consignee */}
            <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#92400E' }}>
                  Factory / Plant Units ({(formData.factory_addresses || []).length})
                </span>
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
                            area_name: '',
                            area_code: '',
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
                    padding: '3px 9px',
                    borderRadius: '6px',
                    border: '1px solid #F59E0B',
                    background: '#FFFFFF',
                    color: '#B45309',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={12} /> Add Unit / Factory
                </button>
              </div>

              {Array.isArray(formData.factory_addresses) && formData.factory_addresses.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {formData.factory_addresses.map((fa, faIdx) => (
                    <div
                      key={`cc-fa-${faIdx}`}
                      style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: '0.7fr 1fr 1fr 0.7fr auto', gap: '6px', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="ops-input font-mono font-bold"
                          placeholder="Unit 1"
                          value={fa.unit_number || ''}
                          onChange={(e) => {
                            const list = [...formData.factory_addresses];
                            list[faIdx] = { ...list[faIdx], unit_number: e.target.value };
                            setFormData((prev) => ({ ...prev, factory_addresses: list }));
                          }}
                        />
                        <input
                          type="text"
                          className="ops-input font-bold"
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
                          className="ops-input"
                          placeholder="Company Short Name"
                          value={fa.short_name || ''}
                          onChange={(e) => {
                            const list = [...formData.factory_addresses];
                            list[faIdx] = { ...list[faIdx], short_name: e.target.value };
                            setFormData((prev) => ({ ...prev, factory_addresses: list }));
                          }}
                        />
                        <input
                          type="text"
                          className="ops-input font-mono text-uppercase"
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
                          style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', borderRadius: '6px', padding: '5px', cursor: 'pointer' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="ops-input"
                        placeholder="Factory Plot / GIDC / MIDC Address..."
                        value={fa.address || ''}
                        onChange={(e) => {
                          const list = [...formData.factory_addresses];
                          list[faIdx] = { ...list[faIdx], address: e.target.value };
                          setFormData((prev) => ({ ...prev, factory_addresses: list }));
                        }}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr 1fr', gap: '6px' }}>
                        <input
                          type="text"
                          className="ops-input"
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
                          className="ops-input"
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
                          className="ops-input font-mono"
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
                          className="ops-input"
                          placeholder="Plant Contact / Phone"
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
                <div style={{ fontSize: '0.72rem', color: '#92400E', fontStyle: 'italic' }}>
                  Optional: Add factory / plant addresses for this Consignor / Consignee.
                </div>
              )}
            </div>

            {/* Customer Linking / LR Only Option */}
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <UserCheck size={14} color="#2563EB" /> Link Under Customer Master (e.g. Multiple under 1 Customer)
                </span>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 700, color: '#B45309', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.lr_only}
                    onChange={(e) => setFormData((prev) => ({ ...prev, lr_only: e.target.checked }))}
                    style={{ accentColor: '#D97706' }}
                  />
                  <span>Standalone / LR-Only Party (Not tied to a Customer)</span>
                </label>
              </div>

              {!formData.lr_only && (
                <>
                  {(parentBillingPartyName || (defaultCustomerName && formData.linked_customers.includes(defaultCustomerId))) && (
                    <div style={{ fontSize: '0.73rem', color: '#047857', fontWeight: 700, marginBottom: '6px' }}>
                      {parentBillingPartyName
                        ? `Auto-Billing Link: LRs for this party will bill to Parent CHA (${parentBillingPartyName})`
                        : `Auto-linked to Customer: ${defaultCustomerName}`}
                    </div>
                  )}
                  <select
                    className="ops-select"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) toggleLinkedCustomer(e.target.value);
                    }}
                  >
                    <option value="">+ Link Additional Customer (Multiple supported)...</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}{c.common_name ? ` (${c.common_name})` : ''}
                      </option>
                    ))}
                  </select>

                  {formData.linked_customers.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                      {formData.linked_customers.map((cid) => {
                        const cObj = customers.find((c) => c._id === cid);
                        const label = cObj?.name || (cid === defaultCustomerId ? defaultCustomerName : cid);
                        return (
                          <span
                            key={cid}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              background: '#DBEAFE',
                              color: '#1E40AF',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                            }}
                          >
                            {label}
                            <button
                              type="button"
                              onClick={() => toggleLinkedCustomer(cid)}
                              style={{ border: 'none', background: 'transparent', color: '#1E40AF', cursor: 'pointer', padding: 0, fontWeight: 900 }}
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="ops-modal-footer">
            <button type="button" className="ops-btn-secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="ops-btn-primary" disabled={loading}>
              {loading ? 'Saving...' : isEditMode ? 'Update Party' : 'Save to Master'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ConsignorFormModal;

