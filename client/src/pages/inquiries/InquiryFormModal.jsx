import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ClipboardList,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Boxes,
  IndianRupee,
  Ruler,
} from 'lucide-react';
import inquiryService from '../../services/inquiry.service';
import bookingService from '../../services/booking.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import RouteMovementFields from '../../components/common/RouteMovementFields';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import QuickAddMasterButton from '../../components/common/QuickAddMasterButton';
import CustomerFormModal from '../masters/CustomerFormModal';
import { getCurrentFinancialYear, getFinancialYearOptions } from '../../utils/financialYear';
import '../opsModules.css';

const CHARGE_TYPE_OPTIONS = [
  'Basic Freight / Transportation',
  'Empty Container Pickup Charge',
  'Loaded Drop / Lift-Off Charge',
  'LOLO (Lift On / Lift Off)',
  'Detention / Halting Charge',
  'Toll & Highway Tax',
  'Weighment (Kanta) Charge',
  'ODC / Out-of-Gauge Surcharge',
  'Escort / Pilot Vehicle Charge',
  'Port Gate / Customs Docs Charge',
  'Loading / Unloading / Labour',
  'Misc / Halting Overnight',
];

const SOURCE_CARDS = [
  {
    val: 'CHA',
    title: 'CHA',
    sub: 'Customs House Agent',
    accent: '#0284C7',
    bg: '#E0F2FE',
  },
  {
    val: 'Forwarder',
    title: 'Forwarder',
    sub: 'Freight Forwarder / Liner',
    accent: '#7C3AED',
    bg: '#F3E8FF',
  },
  {
    val: 'Direct Customer',
    title: 'Direct Customer',
    sub: 'Direct Exporter / Importer',
    accent: '#059669',
    bg: '#ECFDF5',
  },
  {
    val: 'Other Entity',
    title: 'Other Entity',
    sub: 'Outstation Transporter / State',
    accent: '#D97706',
    bg: '#FEF3C7',
  },
];

const buildEmptyContainerLine = (defaultDimUnit = 'ft') => ({
  container_size: '20 ft',
  custom_size: '',
  container_type: 'Dry',
  container_category: 'IMP',
  quantity: 1,
  is_loose: false,
  length: '',
  width: '',
  height: '',
  dimension_unit: defaultDimUnit,
  weight_mt: '',
  cargo_description: '',
});

const buildEmptyChargeLine = (defaultType = 'Basic Freight / Transportation') => ({
  charge_type: defaultType,
  custom_charge_label: '',
  charge_basis: 'Per Trip',
  quantity: 1,
  rate: '',
  amount: '',
  remarks: '',
});

export const InquiryFormModal = ({
  isOpen,
  onClose,
  editingInquiry = null,
  onSaved,
}) => {
  const { activeCompany, user, isAdmin } = useAuth();
  const canManageRates = Boolean(isAdmin || user?.permissions?.admin_controls?.can_manage_quotations);
  const isEditMode = Boolean(editingInquiry?._id);
  const defaultFY = getCurrentFinancialYear();
  const [isQuickCustomerOpen, setIsQuickCustomerOpen] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [nextQuotationPreview, setNextQuotationPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [formData, setFormData] = useState({
    quotation_no: '',
    inquiry_date: new Date().toISOString().split('T')[0],
    financial_year: defaultFY,
    inquiry_source: 'CHA',
    source_entity_type: '',
    source_name: '',
    source_mobile: '',
    source_state: '',
    source_city: '',
    customer: '',
    customer_name: '',
    customer_mobile: '',
    customer_state: '',
    customer_city: '',
    operation_type: 'Export',
    gauge_type: 'In-Gauge',
    container_lines: [buildEmptyContainerLine('ft')],
    dimension_unit: 'ft',
    cargo_length: '',
    cargo_width: '',
    cargo_height: '',
    cargo_weight_mt: '',
    selected_route_id: '',
    empty_start_location: '',
    empty_container_pickup_location: '',
    loaded_pickup_location: '',
    loaded_container_drop_location: '',
    pickup_locations: [],
    drop_locations: [],
    total_distance_km: 0,
    toll_expense: 0,
    commodity: '',
    charges: [buildEmptyChargeLine()],
    status: 'Open',
    remarks: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    bookingService
      .getMasterDropdowns({ company: activeCompany?._id })
      .then((res) => setCustomers(res?.customers || []))
      .catch(() => {});

    if (!isEditMode) {
      inquiryService
        .getNextPreview({ company: activeCompany?._id })
        .then((res) => setNextQuotationPreview(res?.data?.next_quotation_no || ''))
        .catch(() => setNextQuotationPreview(''));
    } else {
      setNextQuotationPreview('');
    }
  }, [isOpen, isEditMode, activeCompany?._id]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingInquiry) {
      const existingLines =
        Array.isArray(editingInquiry.container_lines) && editingInquiry.container_lines.length > 0
          ? editingInquiry.container_lines.map((l) => ({
              container_size: l.container_size || '20 ft',
              custom_size: l.custom_size || '',
              container_type: l.container_type || 'Dry',
              container_category: l.container_category || 'IMP',
              quantity: l.quantity || 1,
              is_loose: Boolean(l.is_loose || l.container_size === 'Loose'),
              length: l.length ? String(l.length) : '',
              width: l.width ? String(l.width) : '',
              height: l.height ? String(l.height) : '',
              dimension_unit: l.dimension_unit || editingInquiry.dimension_unit || 'ft',
              weight_mt: l.weight_mt ? String(l.weight_mt) : '',
              cargo_description: l.cargo_description || '',
            }))
          : [
              {
                container_size: editingInquiry.container_size || '20 ft',
                custom_size: '',
                container_type: editingInquiry.container_type || 'Dry',
                container_category: editingInquiry.container_category || 'IMP',
                quantity: editingInquiry.container_quantity || 1,
                is_loose: Boolean(editingInquiry.is_loose || editingInquiry.container_size === 'Loose'),
                length: editingInquiry.cargo_length ? String(editingInquiry.cargo_length) : '',
                width: editingInquiry.cargo_width ? String(editingInquiry.cargo_width) : '',
                height: editingInquiry.cargo_height ? String(editingInquiry.cargo_height) : '',
                dimension_unit: editingInquiry.dimension_unit || 'ft',
                weight_mt: editingInquiry.cargo_weight_mt ? String(editingInquiry.cargo_weight_mt) : '',
                cargo_description: editingInquiry.commodity || '',
              },
            ];

      const existingCharges =
        Array.isArray(editingInquiry.charges) && editingInquiry.charges.length > 0
          ? editingInquiry.charges.map((c) => ({
              charge_type: c.charge_type || 'Basic Freight / Transportation',
              custom_charge_label: c.custom_charge_label || '',
              charge_basis: c.charge_basis || 'Per Trip',
              quantity: c.quantity ?? 1,
              rate: c.rate ? String(c.rate) : '',
              amount: c.amount !== undefined && c.amount !== null ? String(c.amount) : '',
              remarks: c.remarks || '',
            }))
          : [
              {
                charge_type: 'Basic Freight / Transportation',
                custom_charge_label: '',
                charge_basis: 'Per Trip',
                quantity: 1,
                rate: editingInquiry.rate_quoted ? String(editingInquiry.rate_quoted) : '',
                amount: editingInquiry.rate_quoted ? String(editingInquiry.rate_quoted) : '',
                remarks: '',
              },
            ];

      setFormData({
        quotation_no: editingInquiry.quotation_no || editingInquiry.inquiry_no || '',
        inquiry_date: editingInquiry.inquiry_date
          ? new Date(editingInquiry.inquiry_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        financial_year: editingInquiry.financial_year || defaultFY,
        inquiry_source: editingInquiry.inquiry_source || 'CHA',
        source_entity_type: editingInquiry.source_entity_type || '',
        source_name: editingInquiry.source_name || '',
        source_mobile: editingInquiry.source_mobile || editingInquiry.source_contact || '',
        source_state: editingInquiry.source_state || '',
        source_city: editingInquiry.source_city || '',
        customer: editingInquiry.customer?._id || editingInquiry.customer || '',
        customer_name: editingInquiry.customer_name || editingInquiry.customer?.name || '',
        customer_mobile: editingInquiry.customer_mobile || editingInquiry.customer?.phone || '',
        customer_state: editingInquiry.customer_state || editingInquiry.customer?.state || '',
        customer_city: editingInquiry.customer_city || editingInquiry.customer?.city || '',
        operation_type: editingInquiry.operation_type || 'Export',
        gauge_type: editingInquiry.gauge_type || 'In-Gauge',
        container_lines: existingLines,
        dimension_unit: editingInquiry.dimension_unit || 'ft',
        cargo_length: editingInquiry.cargo_length ? String(editingInquiry.cargo_length) : '',
        cargo_width: editingInquiry.cargo_width ? String(editingInquiry.cargo_width) : '',
        cargo_height: editingInquiry.cargo_height ? String(editingInquiry.cargo_height) : '',
        cargo_weight_mt: editingInquiry.cargo_weight_mt ? String(editingInquiry.cargo_weight_mt) : '',
        selected_route_id: editingInquiry.selected_route_id || '',
        empty_start_location: editingInquiry.empty_start_location || '',
        empty_container_pickup_location: editingInquiry.empty_container_pickup_location || '',
        loaded_pickup_location: editingInquiry.loaded_pickup_location || editingInquiry.pickup_location || '',
        loaded_container_drop_location: editingInquiry.loaded_container_drop_location || editingInquiry.drop_location || '',
        pickup_locations: editingInquiry.pickup_locations || [],
        drop_locations: editingInquiry.drop_locations || [],
        total_distance_km: editingInquiry.total_distance_km || 0,
        toll_expense: editingInquiry.toll_expense || 0,
        commodity: editingInquiry.commodity || '',
        charges: existingCharges,
        status: editingInquiry.status || 'Open',
        remarks: editingInquiry.remarks || '',
      });
    } else {
      setFormData({
        quotation_no: '',
        inquiry_date: new Date().toISOString().split('T')[0],
        financial_year: defaultFY,
        inquiry_source: 'CHA',
        source_entity_type: '',
        source_name: '',
        source_mobile: '',
        source_state: '',
        source_city: '',
        customer: '',
        customer_name: '',
        customer_mobile: '',
        customer_state: '',
        customer_city: '',
        operation_type: 'Export',
        gauge_type: 'In-Gauge',
        container_lines: [buildEmptyContainerLine('ft')],
        dimension_unit: 'ft',
        cargo_length: '',
        cargo_width: '',
        cargo_height: '',
        cargo_weight_mt: '',
        selected_route_id: '',
        empty_start_location: '',
        empty_container_pickup_location: '',
        loaded_pickup_location: '',
        loaded_container_drop_location: '',
        pickup_locations: [],
        drop_locations: [],
        total_distance_km: 0,
        toll_expense: 0,
        commodity: '',
        charges: [buildEmptyChargeLine()],
        status: 'Open',
        remarks: '',
      });
    }
  }, [isOpen, editingInquiry, defaultFY]);

  const totalQuotedAmount = useMemo(() => {
    return (formData.charges || []).reduce((sum, ch) => sum + (parseFloat(ch.amount) || 0), 0);
  }, [formData.charges]);

  if (!isOpen) return null;

  const isOutOfGauge = formData.gauge_type === 'Out-of-Gauge';

  const updateContainerLine = (idx, patch) => {
    setFormData((prev) => ({
      ...prev,
      container_lines: prev.container_lines.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    }));
  };

  const addContainerLine = () => {
    setFormData((prev) => ({
      ...prev,
      container_lines: [...prev.container_lines, buildEmptyContainerLine(prev.dimension_unit || 'ft')],
    }));
  };

  const removeContainerLine = (idx) => {
    setFormData((prev) => ({
      ...prev,
      container_lines: prev.container_lines.length <= 1 ? prev.container_lines : prev.container_lines.filter((_, i) => i !== idx),
    }));
  };

  const updateChargeLine = (idx, patch) => {
    setFormData((prev) => ({
      ...prev,
      charges: prev.charges.map((ch, i) => (i === idx ? { ...ch, ...patch } : ch)),
    }));
  };

  const addChargeLine = () => {
    setFormData((prev) => ({
      ...prev,
      charges: [...prev.charges, buildEmptyChargeLine('')],
    }));
  };

  const removeChargeLine = (idx) => {
    setFormData((prev) => ({
      ...prev,
      charges: prev.charges.length <= 1 ? prev.charges : prev.charges.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.inquiry_source) {
      setError('Please select Inquiry Source.');
      return;
    }
    if (!formData.customer && !formData.customer_name.trim() && !formData.source_name.trim()) {
      setError('Please select or type Customer / Party Name.');
      return;
    }

    try {
      setLoading(true);
      const cleanedLines = (formData.container_lines || []).map((row) => ({
        container_size: row.container_size || '20 ft',
        custom_size: row.container_size === 'Other' ? (row.custom_size || '').trim() : '',
        container_type: row.container_type || 'Dry',
        container_category: row.container_category || 'IMP',
        quantity: Math.max(1, parseInt(row.quantity, 10) || 1),
        is_loose: Boolean(row.is_loose || row.container_size === 'Loose'),
        length: parseFloat(row.length) || 0,
        width: parseFloat(row.width) || 0,
        height: parseFloat(row.height) || 0,
        dimension_unit: row.dimension_unit || formData.dimension_unit || 'ft',
        weight_mt: parseFloat(row.weight_mt) || 0,
        cargo_description: (row.cargo_description || '').trim(),
      }));

      const cleanedCharges = (formData.charges || [])
        .map((ch) => ({
          charge_type: (ch.charge_type || '').trim() || 'Basic Freight / Transportation',
          custom_charge_label: (ch.custom_charge_label || '').trim(),
          charge_basis: (ch.charge_basis || 'Per Trip').trim(),
          quantity: parseFloat(ch.quantity) || 1,
          rate: parseFloat(ch.rate) || parseFloat(ch.amount) || 0,
          amount: parseFloat(ch.amount) || 0,
          remarks: (ch.remarks || '').trim(),
        }))
        .filter((ch) => ch.charge_type || ch.custom_charge_label || ch.amount > 0);

      const firstDimRow = cleanedLines.find((r) => r.length > 0 || r.width > 0 || r.height > 0);
      const effectiveName = formData.customer_name.trim() || formData.source_name.trim();

      const payload = {
        quotation_no: formData.quotation_no?.trim() || undefined,
        inquiry_date: formData.inquiry_date,
        financial_year: formData.financial_year,
        company: activeCompany?._id,
        inquiry_source: formData.inquiry_source,
        source_entity_type: formData.source_entity_type.trim(),
        source_name: formData.source_name.trim(),
        source_mobile: formData.source_mobile.trim(),
        source_contact: formData.source_mobile.trim(),
        source_state: formData.source_state.trim(),
        source_city: formData.source_city.trim(),
        customer: formData.customer || null,
        customer_name: effectiveName,
        customer_mobile: formData.customer_mobile.trim(),
        customer_state: formData.customer_state.trim(),
        customer_city: formData.customer_city.trim(),
        operation_type: formData.operation_type,
        gauge_type: formData.gauge_type,
        container_lines: cleanedLines,
        dimension_unit: firstDimRow?.dimension_unit || formData.dimension_unit || 'ft',
        cargo_length: firstDimRow?.length || parseFloat(formData.cargo_length) || 0,
        cargo_width: firstDimRow?.width || parseFloat(formData.cargo_width) || 0,
        cargo_height: firstDimRow?.height || parseFloat(formData.cargo_height) || 0,
        cargo_weight_mt: cleanedLines.reduce((s, r) => s + (r.weight_mt || 0), 0),
        selected_route_id: formData.selected_route_id || null,
        empty_start_location: formData.empty_start_location.trim(),
        empty_container_pickup_location: formData.empty_container_pickup_location.trim(),
        loaded_pickup_location: formData.loaded_pickup_location.trim(),
        loaded_container_drop_location: formData.loaded_container_drop_location.trim(),
        pickup_locations: formData.pickup_locations || [],
        drop_locations: formData.drop_locations || [],
        pickup_location: (formData.loaded_pickup_location || formData.empty_container_pickup_location || formData.empty_start_location || '').trim(),
        drop_location: (formData.loaded_container_drop_location || '').trim(),
        total_distance_km: parseFloat(formData.total_distance_km) || 0,
        toll_expense: parseFloat(formData.toll_expense) || 0,
        commodity: formData.commodity.trim(),
        charges: cleanedCharges,
        total_charges: totalQuotedAmount,
        rate_quoted: totalQuotedAmount,
        rate_valid_from: formData.rate_valid_from || null,
        rate_valid_to: formData.rate_valid_to || null,
        is_active_rate_card: canManageRates ? Boolean(formData.is_active_rate_card) : false,
        rate_revision_reason: (formData.rate_revision_reason || '').trim(),
        status: formData.status,
        remarks: formData.remarks.trim(),
      };

      const res = isEditMode
        ? await inquiryService.updateInquiry(editingInquiry._id, payload)
        : await inquiryService.createInquiry(payload);

      if (onSaved) onSaved(res?.data || res);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save quotation / inquiry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ops-modal-overlay" onClick={onClose}>
      <div
        className="ops-modal-card"
        style={{ maxWidth: '1040px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="ops-modal-icon" style={{ background: '#EFF6FF', color: '#0C3866', border: '1.5px solid #BFDBFE' }}>
              <ClipboardList size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="ops-modal-title">
                  {isEditMode
                    ? `Quotation #${editingInquiry.quotation_no || editingInquiry.inquiry_no}`
                    : 'New Quotation / Trade Enquiry'}
                </h2>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '0.73rem',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: '#ECFDF5',
                    color: '#047857',
                    border: '1px solid #A7F3D0',
                  }}
                >
                  {isEditMode
                    ? editingInquiry.quotation_no || editingInquiry.inquiry_no
                    : `Auto QT#: ${nextQuotationPreview || 'AUTO'}`}
                </span>
              </div>
              <p className="ops-modal-subtitle">
                Auto-numbered Quotation &bull; 4-Stage Pickup/Drop &bull; Containers / Loose &amp; OOG Dimensions &bull; Dynamic Charges
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {error && (
              <div className="ops-error-banner">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Enquiry Source & Outstation Entity / Party Details */}
            <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD5E1', borderRadius: '12px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <label className="ops-label" style={{ margin: 0, fontSize: '0.82rem', fontWeight: 800, color: '#0F172A' }}>
                  1. Enquiry / Quotation Source &amp; Party (CHA / Forwarder / Customer / Other Entity) <span className="req">*</span>
                </label>
                <span style={{ fontSize: '0.71rem', color: '#64748B', fontWeight: 600 }}>
                  Manual Outstation / Other State Transporter supported
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '12px' }}>
                {SOURCE_CARDS.map((src) => {
                  const active = formData.inquiry_source === src.val;
                  return (
                    <button
                      key={src.val}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, inquiry_source: src.val }))}
                      style={{
                        textAlign: 'left',
                        padding: '9px 11px',
                        borderRadius: '10px',
                        border: `2px solid ${active ? src.accent : '#E2E8F0'}`,
                        background: active ? src.bg : '#FFFFFF',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.8rem', color: active ? src.accent : '#0F172A' }}>
                          {src.title}
                        </div>
                        <div style={{ fontSize: '0.67rem', color: '#64748B', marginTop: '1px' }}>{src.sub}</div>
                      </div>
                      {active && <CheckCircle2 size={15} color={src.accent} />}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                {formData.inquiry_source === 'Other Entity' && (
                  <div className="form-field-group">
                    <label className="ops-label">Entity Type (Manual / Preset)</label>
                    <SelectWithOther
                      className="ops-select font-bold"
                      value={formData.source_entity_type}
                      onChange={(e) => setFormData((prev) => ({ ...prev, source_entity_type: e.target.value }))}
                      inputPlaceholder="e.g. Outstation Transporter"
                    >
                      <option value="">-- Select Type --</option>
                      <option value="Outstation Transporter">Outstation Transporter</option>
                      <option value="Other State Broker">Other State Broker</option>
                      <option value="Shipping Agent">Shipping Agent</option>
                      <option value="Manufacturer / Shipper">Manufacturer / Shipper</option>
                    </SelectWithOther>
                  </div>
                )}

                <div className="form-field-group" style={{ gridColumn: formData.inquiry_source === 'Other Entity' ? 'span 1' : 'span 2' }}>
                  <label className="ops-label">{formData.inquiry_source} Firm / Party Name</label>
                  <SelectWithOther
                    className="ops-select font-bold"
                    value={formData.source_name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, source_name: e.target.value }))}
                    otherLabel="Other (Type Manual Party / Transporter)..."
                    inputPlaceholder="Type firm or transporter name..."
                  >
                    <option value="">-- Pick Party or Type Manually --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c.name}>
                        {c.name}{c.customer_category ? ` [${c.customer_category}]` : ''}
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <label className="ops-label">Mobile No.</label>
                  <input
                    type="tel"
                    className="ops-input font-mono font-bold"
                    value={formData.source_mobile}
                    onChange={(e) => setFormData((prev) => ({ ...prev, source_mobile: e.target.value }))}
                    placeholder="e.g. 98250XXXXX"
                  />
                </div>

                <div className="form-field-group">
                  <label className="ops-label">State / City (Outstation)</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <input
                      type="text"
                      className="ops-input"
                      value={formData.source_state}
                      onChange={(e) => setFormData((prev) => ({ ...prev, source_state: e.target.value }))}
                      placeholder="State"
                    />
                    <input
                      type="text"
                      className="ops-input"
                      value={formData.source_city}
                      onChange={(e) => setFormData((prev) => ({ ...prev, source_city: e.target.value }))}
                      placeholder="City"
                    />
                  </div>
                </div>
              </div>

              {/* Client & Quotation Meta Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '10px', marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed #CBD5E1' }}>
                <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <label className="ops-label" style={{ margin: 0 }}>Customer Master / Walk-in Client <span className="req">*</span></label>
                    <QuickAddMasterButton
                      onClick={() => setIsQuickCustomerOpen(true)}
                      title="Add New Customer to Master"
                    />
                  </div>
                  <SelectWithOther
                    className="ops-select font-bold"
                    value={formData.customer}
                    isEntitySelect
                    otherLabel="Other (Manual Client Entry)..."
                    inputPlaceholder="Type client name..."
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = customers.find((c) => c._id === val);
                      if (matched) {
                        setFormData((prev) => ({
                          ...prev,
                          customer: matched._id,
                          customer_name: matched.name,
                          customer_mobile: matched.phone || matched.contact_no || prev.customer_mobile,
                          customer_state: matched.state || prev.customer_state,
                          customer_city: matched.city || prev.customer_city,
                        }));
                      } else {
                        setFormData((prev) => ({
                          ...prev,
                          customer: '',
                          customer_name: val,
                        }));
                      }
                    }}
                  >
                    <option value="">-- Prospect / New Customer --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}{c.common_name ? ` (${c.common_name})` : ''}
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
                  <label className="ops-label"><span>Client / Shipper Name <span className="req">*</span> <FieldHelp title="Client Name" text={FIELD_HELP.inquiry.customer} /></span></label>
                  <input
                    type="text"
                    className="ops-input font-bold"
                    value={formData.customer_name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, customer_name: e.target.value }))}
                    placeholder="Client Legal / Trade Name"
                  />
                </div>

                <div className="form-field-group">
                  <label className="ops-label">Client Mobile</label>
                  <input
                    type="tel"
                    className="ops-input font-mono"
                    value={formData.customer_mobile}
                    onChange={(e) => setFormData((prev) => ({ ...prev, customer_mobile: e.target.value }))}
                    placeholder="98XXXXXXXX"
                  />
                </div>

                <div className="form-field-group">
                  <label className="ops-label"><span>Quotation Date / FY <FieldHelp title="Date & Financial Year" text={FIELD_HELP.inquiry.fy} /></span></label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '4px' }}>
                    <input
                      type="date"
                      className="ops-input"
                      value={formData.inquiry_date}
                      onChange={(e) => setFormData((prev) => ({ ...prev, inquiry_date: e.target.value }))}
                    />
                    <select
                      className="ops-select font-mono"
                      value={formData.financial_year}
                      onChange={(e) => setFormData((prev) => ({ ...prev, financial_year: e.target.value }))}
                    >
                      {getFinancialYearOptions(formData.financial_year).map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Operation (Import/Export) + Gauge (In-Gauge / Out-of-Gauge) + Commodity */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr 0.7fr', gap: '12px', alignItems: 'end', background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '12px', padding: '12px' }}>
              <div>
                <label className="ops-label"><span>Operation (Import / Export / Domestic) <FieldHelp title="Operation Type" text={FIELD_HELP.inquiry.operationType} /></span></label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                  {['Export', 'Import', 'Domestic'].map((op) => {
                    const active = formData.operation_type === op;
                    const color = op === 'Domestic' ? '#047857' : '#1D4ED8';
                    const bg = op === 'Domestic' ? '#ECFDF5' : '#EFF6FF';
                    return (
                      <button
                        key={op}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, operation_type: op }))}
                        style={{
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: `1.5px solid ${active ? color : '#CBD5E1'}`,
                          background: active ? bg : '#F8FAFC',
                          color: active ? color : '#475569',
                          fontWeight: 800,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                        }}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="ops-label">Cargo Gauge (In-Gauge / Out-of-Gauge)</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  {['In-Gauge', 'Out-of-Gauge'].map((g) => {
                    const active = formData.gauge_type === g;
                    const isOOG = g === 'Out-of-Gauge';
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, gauge_type: g }))}
                        style={{
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: `1.5px solid ${active ? (isOOG ? '#DC2626' : '#059669') : '#CBD5E1'}`,
                          background: active ? (isOOG ? '#FEF2F2' : '#ECFDF5') : '#F8FAFC',
                          color: active ? (isOOG ? '#B91C1C' : '#047857') : '#475569',
                          fontWeight: 800,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                        }}
                      >
                        {isOOG ? 'Out-of-Gauge (OOG)' : 'In-Gauge'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="ops-label">Commodity / Cargo Description</label>
                <input
                  type="text"
                  className="ops-input"
                  value={formData.commodity}
                  onChange={(e) => setFormData((prev) => ({ ...prev, commodity: e.target.value }))}
                  placeholder="e.g. Machinery / Tiles / Pipes"
                />
              </div>

              <div>
                <label className="ops-label">Status</label>
                <select
                  className="ops-select font-bold"
                  value={formData.status}
                  disabled={editingInquiry?.status === 'Converted'}
                  onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
                >
                  <option value="Open">Open</option>
                  <option value="Quoted">Quoted</option>
                  <option value="Closed">Closed</option>
                  {editingInquiry?.status === 'Converted' && <option value="Converted">Converted</option>}
                </select>
              </div>
            </div>

            {/* 3. Multi-Row Containers & Loose Cargo + Conditional Dimensions */}
            <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD5E1', borderRadius: '12px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Boxes size={16} color="#1D4ED8" />
                  <span style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                    2. Container / Loose Cargo Rows ({formData.container_lines.length})
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 600 }}>
                    Sizes: 20 ft, 40 ft, 40 ft HC, Loose, Other
                  </span>
                </div>
                <button
                  type="button"
                  onClick={addContainerLine}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 11px',
                    borderRadius: '8px',
                    border: '1px solid #93C5FD',
                    background: '#EFF6FF',
                    color: '#1D4ED8',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={14} /> Add Container / Cargo Row
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {formData.container_lines.map((row, idx) => {
                  const isLooseRow = row.is_loose || row.container_size === 'Loose';
                  const showDimensions = isLooseRow || isOutOfGauge;
                  return (
                    <div
                      key={`cline-${idx}`}
                      style={{
                        background: '#FFFFFF',
                        border: `1.5px solid ${showDimensions ? '#FDBA74' : '#E2E8F0'}`,
                        borderRadius: '10px',
                        padding: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: row.container_size === 'Other' ? '1fr 0.9fr 1fr 0.6fr 0.6fr 0.7fr auto' : '1.1fr 1fr 0.65fr 0.65fr 0.8fr auto', gap: '8px', alignItems: 'end' }}>
                        <div>
                          <label className="ops-label" style={{ fontSize: '0.68rem' }}>Size / Mode #{idx + 1}</label>
                          <select
                            className="ops-select font-bold"
                            value={row.container_size}
                            onChange={(e) => {
                              const sz = e.target.value;
                              updateContainerLine(idx, {
                                container_size: sz,
                                is_loose: sz === 'Loose',
                              });
                            }}
                          >
                            <option value="20 ft">20 ft</option>
                            <option value="40 ft">40 ft</option>
                            <option value="40 ft HC">40 ft HC</option>
                            <option value="Loose">Loose</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        {row.container_size === 'Other' && (
                          <div>
                            <label className="ops-label" style={{ fontSize: '0.68rem' }}>Custom Size *</label>
                            <input
                              type="text"
                              className="ops-input"
                              value={row.custom_size}
                              onChange={(e) => updateContainerLine(idx, { custom_size: e.target.value })}
                              placeholder="e.g. 22 ft Trailer"
                            />
                          </div>
                        )}

                        <div>
                          <label className="ops-label" style={{ fontSize: '0.68rem' }}>
                            {isLooseRow ? 'Cargo Type / Gauge' : 'Container Type'}
                          </label>
                          {isLooseRow ? (
                            <select
                              className="ops-select font-bold"
                              value={formData.gauge_type || 'In-Gauge'}
                              onChange={(e) => setFormData((prev) => ({ ...prev, gauge_type: e.target.value }))}
                            >
                              <option value="In-Gauge">In-Gauge (Loose)</option>
                              <option value="Out-of-Gauge">Out-of-Gauge (OOG)</option>
                            </select>
                          ) : (
                            <SelectWithOther
                              className="ops-select"
                              value={row.container_type}
                              onChange={(e) => updateContainerLine(idx, { container_type: e.target.value })}
                              inputPlaceholder="Flat Rack / ODC"
                            >
                              <option value="Dry">Dry</option>
                              <option value="Reefer">Reefer</option>
                              <option value="Open Top">Open Top</option>
                              <option value="Flat Rack">Flat Rack</option>
                              <option value="Tank">Tank</option>
                            </SelectWithOther>
                          )}
                        </div>

                        <div>
                          <label className="ops-label" style={{ fontSize: '0.68rem' }}>Cat (EX/IMP)</label>
                          <select
                            className="ops-select font-mono"
                            value={row.container_category}
                            onChange={(e) => updateContainerLine(idx, { container_category: e.target.value })}
                          >
                            <option value="IMP">IMP</option>
                            <option value="EX">EX</option>
                          </select>
                        </div>

                        <div>
                          <label className="ops-label" style={{ fontSize: '0.68rem' }}>Qty</label>
                          <input
                            type="number"
                            min="1"
                            className="ops-input font-mono font-bold"
                            value={row.quantity}
                            onChange={(e) => updateContainerLine(idx, { quantity: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="ops-label" style={{ fontSize: '0.68rem' }}>Weight (MT)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="ops-input font-mono"
                            value={row.weight_mt}
                            onChange={(e) => updateContainerLine(idx, { weight_mt: e.target.value })}
                            placeholder="0.0"
                          />
                        </div>

                        {formData.container_lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeContainerLine(idx)}
                            className="ops-action-btn is-danger"
                            title="Remove row"
                            style={{ height: '34px' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>

                      {/* Conditional Dimensions Panel for Loose OR Out-of-Gauge */}
                      {showDimensions && (
                        <div style={{ display: 'grid', gridTemplateColumns: '0.9fr 1fr 1fr 1fr 1.2fr', gap: '8px', background: '#FFF7ED', padding: '8px 10px', borderRadius: '8px', border: '1px solid #FED7AA', alignItems: 'end' }}>
                          <div>
                            <label className="ops-label" style={{ fontSize: '0.67rem', color: '#9A3412', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Ruler size={12} /> Dim Unit
                            </label>
                            <select
                              className="ops-select font-bold"
                              value={row.dimension_unit || 'ft'}
                              onChange={(e) => updateContainerLine(idx, { dimension_unit: e.target.value })}
                            >
                              <option value="ft">Feet (ft)</option>
                              <option value="in">Inch (in)</option>
                              <option value="m">Meter (m)</option>
                              <option value="cm">Centimeter (cm)</option>
                            </select>
                          </div>
                          <div>
                            <label className="ops-label" style={{ fontSize: '0.67rem', color: '#9A3412' }}>Length ({row.dimension_unit || 'ft'})</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="ops-input font-mono font-bold"
                              value={row.length}
                              onChange={(e) => updateContainerLine(idx, { length: e.target.value })}
                              placeholder="Length"
                            />
                          </div>
                          <div>
                            <label className="ops-label" style={{ fontSize: '0.67rem', color: '#9A3412' }}>Width ({row.dimension_unit || 'ft'})</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="ops-input font-mono font-bold"
                              value={row.width}
                              onChange={(e) => updateContainerLine(idx, { width: e.target.value })}
                              placeholder="Width"
                            />
                          </div>
                          <div>
                            <label className="ops-label" style={{ fontSize: '0.67rem', color: '#9A3412' }}>Height ({row.dimension_unit || 'ft'})</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="ops-input font-mono font-bold"
                              value={row.height}
                              onChange={(e) => updateContainerLine(idx, { height: e.target.value })}
                              placeholder="Height"
                            />
                          </div>
                          <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#9A3412', background: '#FFEDD5', padding: '7px 9px', borderRadius: '7px', textAlign: 'center' }}>
                            {isOutOfGauge ? 'OOG' : 'LOOSE'}: {row.length || 0}×{row.width || 0}×{row.height || 0} {row.dimension_unit || 'ft'}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Two-Column 4-Stage Pickup & Drop Routing (Exact LR & Booking Standard) */}
            <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD5E1', borderRadius: '12px', padding: '14px' }}>
              <RouteMovementFields
                formData={formData}
                setFormData={setFormData}
                inputClass="ops-input"
                labelClass="ops-label"
                showMasterPresetBar={true}
                allowQuickSaveRoute={true}
              />
            </div>

            {/* 5. Dynamic Charges Section (+ Add Charge, 12 Types + Manual Type) */}
            <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD5E1', borderRadius: '12px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <IndianRupee size={16} color="#059669" />
                  <span style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                    3. Quotation Charges &amp; Rate Breakdown ({formData.charges.length})
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="font-mono" style={{ fontSize: '0.85rem', fontWeight: 800, color: '#047857', background: '#ECFDF5', padding: '4px 10px', borderRadius: '8px', border: '1px solid #A7F3D0' }}>
                    Total Quote: ₹{totalQuotedAmount.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    onClick={addChargeLine}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 11px',
                      borderRadius: '8px',
                      border: '1px solid #6EE7B7',
                      background: '#ECFDF5',
                      color: '#047857',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={14} /> Add Charge
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {formData.charges.map((ch, idx) => (
                  <div
                    key={`charge-${idx}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1.4fr 0.8fr 0.8fr 1.1fr auto',
                      gap: '8px',
                      alignItems: 'end',
                      background: '#FFFFFF',
                      padding: '8px 10px',
                      borderRadius: '9px',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <label className="ops-label" style={{ fontSize: '0.67rem' }}>Charge Type #{idx + 1}</label>
                      <SelectWithOther
                        className="ops-select font-bold"
                        value={ch.charge_type}
                        onChange={(e) => updateChargeLine(idx, { charge_type: e.target.value })}
                        otherLabel="Other (Type Manual Charge Name)..."
                        inputPlaceholder="Enter manual charge name..."
                      >
                        <option value="">-- Select Charge Type --</option>
                        {CHARGE_TYPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </SelectWithOther>
                    </div>

                    <div>
                      <label className="ops-label" style={{ fontSize: '0.67rem' }}>Basis</label>
                      <select
                        className="ops-select"
                        value={ch.charge_basis}
                        onChange={(e) => updateChargeLine(idx, { charge_basis: e.target.value })}
                      >
                        <option value="Per Trip">Per Trip</option>
                        <option value="Per Container">Per Container</option>
                        <option value="Per MT">Per MT</option>
                        <option value="Fixed">Fixed</option>
                      </select>
                    </div>

                    <div>
                      <label className="ops-label" style={{ fontSize: '0.67rem' }}>Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        className="ops-input font-mono font-bold"
                        value={ch.amount}
                        onChange={(e) => updateChargeLine(idx, { amount: e.target.value, rate: e.target.value })}
                        placeholder="0"
                      />
                    </div>

                    <div>
                      <label className="ops-label" style={{ fontSize: '0.67rem' }}>Remarks / Note</label>
                      <input
                        type="text"
                        className="ops-input"
                        value={ch.remarks}
                        onChange={(e) => updateChargeLine(idx, { remarks: e.target.value })}
                        placeholder="Optional note..."
                      />
                    </div>

                    {formData.charges.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeChargeLine(idx)}
                        className="ops-action-btn is-danger"
                        title="Remove charge"
                        style={{ height: '34px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Quotation Terms / Follow-up Remarks</label>
              <input
                type="text"
                className="ops-input"
                value={formData.remarks}
                onChange={(e) => setFormData((prev) => ({ ...prev, remarks: e.target.value }))}
                placeholder="Rate validity, toll/detention free days, ODC permit notes..."
              />
            </div>
          </div>

          <div className="ops-modal-footer" style={{ justifyContent: 'space-between' }}>
            <div className="font-mono" style={{ fontSize: '0.84rem', fontWeight: 800, color: '#047857' }}>
              Grand Total Quote: ₹{totalQuotedAmount.toLocaleString('en-IN')}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="ops-btn-secondary" onClick={onClose} disabled={loading}>
                Cancel
              </button>
              <button type="submit" className="ops-btn-primary" disabled={loading}>
                {loading ? 'Saving...' : isEditMode ? 'Update Quotation' : 'Save Quotation'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {isQuickCustomerOpen && (
        <CustomerFormModal
          isOpen={isQuickCustomerOpen}
          onClose={() => setIsQuickCustomerOpen(false)}
          onSuccess={(created) => {
            const cust = created?.data || created;
            if (!cust?._id) return;
            setCustomers((prev) => [cust, ...prev.filter((c) => c._id !== cust._id)]);
            setFormData((prev) => ({
              ...prev,
              customer: cust._id,
              customer_name: cust.name || prev.customer_name,
              customer_mobile: cust.phone || cust.contact_no || prev.customer_mobile,
              customer_state: cust.state || prev.customer_state,
            }));
            setIsQuickCustomerOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default InquiryFormModal;
