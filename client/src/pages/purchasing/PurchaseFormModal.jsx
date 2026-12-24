import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ShoppingCart,
  Plus,
  Trash2,
  AlertCircle
} from 'lucide-react';
import purchaseService from '../../services/purchase.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import QuickAddMasterButton from '../../components/common/QuickAddMasterButton';
import ExpenseHeadQuickModal from '../../components/common/ExpenseHeadQuickModal';
import VehicleFormModal from '../masters/VehicleFormModal';
import { getCurrentFinancialYear, getFinancialYearOptions } from '../../utils/financialYear';
import '../opsModules.css';

const PURCHASE_CATEGORIES = [
  'Spare Parts',
  'Tyres & Tubes',
  'Diesel & Fuel',
  'Fleet Maintenance',
  'Office Supplies',
  'Logistics Equipment',
];

const emptyItem = () => ({
  item_name: '',
  quantity: 1,
  unit: 'Nos',
  rate: 0,
  gst_percent: 18,
});

export const PurchaseFormModal = ({
  isOpen,
  onClose,
  editingPurchase = null,
  onSaved
}) => {
  const { activeCompany } = useAuth();
  const isEditMode = Boolean(editingPurchase?._id);
  const defaultFY = getCurrentFinancialYear();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [customCategories, setCustomCategories] = useState([]);
  const [isExpenseHeadModalOpen, setIsExpenseHeadModalOpen] = useState(false);
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    purchase_date: new Date().toISOString().split('T')[0],
    financial_year: defaultFY,
    vendor_name: '',
    vendor_gstin: '',
    vendor_phone: '',
    bill_no: '',
    bill_date: '',
    category: 'Spare Parts',
    vehicle_number: '',
    paid_amount: '',
    payment_status: 'Pending',
    remarks: '',
    items: [emptyItem()],
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingPurchase) {
      setFormData({
        purchase_date: editingPurchase.purchase_date
          ? new Date(editingPurchase.purchase_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        financial_year: editingPurchase.financial_year || defaultFY,
        vendor_name: editingPurchase.vendor_name || '',
        vendor_gstin: editingPurchase.vendor_gstin || '',
        vendor_phone: editingPurchase.vendor_phone || '',
        bill_no: editingPurchase.bill_no || '',
        bill_date: editingPurchase.bill_date
          ? new Date(editingPurchase.bill_date).toISOString().split('T')[0]
          : '',
        category: editingPurchase.category || 'Spare Parts',
        vehicle_number: editingPurchase.vehicle_number || '',
        paid_amount: editingPurchase.paid_amount !== undefined ? String(editingPurchase.paid_amount) : '',
        payment_status: editingPurchase.payment_status || 'Pending',
        remarks: editingPurchase.remarks || '',
        items: Array.isArray(editingPurchase.items) && editingPurchase.items.length > 0
          ? editingPurchase.items.map((it) => ({
              item_name: it.item_name || '',
              quantity: it.quantity || 1,
              unit: it.unit || 'Nos',
              rate: it.rate || 0,
              gst_percent: it.gst_percent ?? 18,
            }))
          : [emptyItem()],
      });
    } else {
      setFormData({
        purchase_date: new Date().toISOString().split('T')[0],
        financial_year: defaultFY,
        vendor_name: '',
        vendor_gstin: '',
        vendor_phone: '',
        bill_no: '',
        bill_date: '',
        category: 'Spare Parts',
        vehicle_number: '',
        paid_amount: '',
        payment_status: 'Pending',
        remarks: '',
        items: [emptyItem()],
      });
    }
  }, [isOpen, editingPurchase, defaultFY]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let gst = 0;
    (formData.items || []).forEach((it) => {
      const base = (parseFloat(it.quantity) || 0) * (parseFloat(it.rate) || 0);
      const itemGst = base * ((parseFloat(it.gst_percent) || 0) / 100);
      subtotal += base;
      gst += itemGst;
    });
    const grandTotal = Math.round((subtotal + gst) * 100) / 100;
    const paid = parseFloat(formData.paid_amount) || 0;
    const balance = Math.max(0, Math.round((grandTotal - paid) * 100) / 100);
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      gst: Math.round(gst * 100) / 100,
      grandTotal,
      balance,
    };
  }, [formData.items, formData.paid_amount]);

  if (!isOpen) return null;

  const updateItem = (idx, key, value) => {
    setFormData((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], [key]: value };
      return { ...prev, items: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.vendor_name.trim()) {
      setError('Vendor / Supplier name is required.');
      return;
    }

    const validItems = (formData.items || [])
      .filter((it) => it.item_name && it.item_name.trim())
      .map((it) => ({
        item_name: it.item_name.trim(),
        quantity: parseFloat(it.quantity) || 1,
        unit: (it.unit || 'Nos').trim(),
        rate: parseFloat(it.rate) || 0,
        gst_percent: parseFloat(it.gst_percent) || 0,
      }));

    if (validItems.length === 0) {
      setError('Please add at least one line item with description.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        ...formData,
        company: activeCompany?._id,
        vendor_name: formData.vendor_name.trim(),
        vendor_gstin: formData.vendor_gstin.trim().toUpperCase(),
        bill_no: formData.bill_no.trim().toUpperCase(),
        bill_date: formData.bill_date || null,
        vehicle_number: formData.vehicle_number.trim().toUpperCase(),
        items: validItems,
        paid_amount: parseFloat(formData.paid_amount) || 0,
      };

      const res = isEditMode
        ? await purchaseService.updatePurchase(editingPurchase._id, payload)
        : await purchaseService.createPurchase(payload);

      if (onSaved) onSaved(res?.data || res);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save purchase record.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ops-modal-overlay" onClick={onClose}>
      <div
        className="ops-modal-card"
        style={{ maxWidth: '920px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ops-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="ops-modal-icon" style={{ background: '#FFF7ED', color: '#EA580C', border: '1.5px solid #FED7AA' }}>
              <ShoppingCart size={20} />
            </div>
            <div>
              <h2 className="ops-modal-title">
                {isEditMode ? `Edit Purchase ${editingPurchase.purchase_no}` : 'New Purchase Entry / Bill'}
              </h2>
              <p className="ops-modal-subtitle">
                Manage Fleet Spare Parts, Tyres, Fuel &amp; Operating Vendor Bills
              </p>
            </div>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ops-modal-body">
          {error && (
            <div className="ops-error-banner">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Vendor & Invoice Metadata */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
            <div className="form-field-group" style={{ gridColumn: 'span 2' }}>
              <label className="ops-label">Vendor / Supplier Name <span className="req">*</span></label>
              <input
                type="text"
                className="ops-input font-bold"
                value={formData.vendor_name}
                onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
                placeholder="e.g. MRF Tyre World / Tata Motors Spares"
                required
              />
            </div>

            <div className="form-field-group">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label className="ops-label" style={{ margin: 0 }}><span>Category <FieldHelp title="Expense Category" text={FIELD_HELP.purchasing.category} /></span></label>
                <QuickAddMasterButton
                  onClick={() => setIsExpenseHeadModalOpen(true)}
                  title="Add Expense Head to Master"
                />
              </div>
              <SelectWithOther
                className="ops-select font-bold"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                inputPlaceholder="Type category manually..."
              >
                {[...PURCHASE_CATEGORIES, ...customCategories].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectWithOther>
            </div>

            <div className="form-field-group">
              <label className="ops-label"><span>Financial Year <FieldHelp title="Financial Year" text={FIELD_HELP.purchasing.fy} /></span></label>
              <SelectWithOther
                className="ops-select font-mono font-bold"
                value={formData.financial_year}
                onChange={(e) => setFormData({ ...formData, financial_year: e.target.value })}
                inputPlaceholder="e.g. 28-29"
              >
                {getFinancialYearOptions(formData.financial_year).map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </SelectWithOther>
            </div>

            <div className="form-field-group">
              <label className="ops-label">Purchase Date</label>
              <input
                type="date"
                className="ops-input"
                value={formData.purchase_date}
                onChange={(e) => setFormData({ ...formData, purchase_date: e.target.value })}
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label"><span>Vendor Invoice / Bill # <FieldHelp title="Invoice / Bill No." text={FIELD_HELP.purchasing.billNo} /></span></label>
              <input
                type="text"
                className="ops-input font-mono"
                value={formData.bill_no}
                onChange={(e) => setFormData({ ...formData, bill_no: e.target.value.toUpperCase() })}
                placeholder="INV-26-884"
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">
                Vendor GSTIN
                <FieldHelp title="Vendor GSTIN" text="15-character GST number of the supplier/vendor for input tax credit." />
              </label>
              <input
                type="text"
                className="ops-input font-mono"
                value={formData.vendor_gstin}
                onChange={(e) => setFormData({ ...formData, vendor_gstin: e.target.value.toUpperCase() })}
                placeholder="24AABCU9603R1ZM"
              />
            </div>

            <div className="form-field-group">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label className="ops-label" style={{ margin: 0 }}>Vehicle # (Optional)</label>
                <QuickAddMasterButton
                  onClick={() => setIsVehicleModalOpen(true)}
                  title="Add New Vehicle to Master"
                />
              </div>
              <input
                type="text"
                className="ops-input font-mono"
                value={formData.vehicle_number}
                onChange={(e) => setFormData({ ...formData, vehicle_number: e.target.value.toUpperCase() })}
                placeholder="GJ12BW1234"
              />
            </div>
          </div>

          {/* Line Items */}
          <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                Purchased Items / Materials Breakdown
              </span>
              <button
                type="button"
                className="ops-btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => setFormData((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }))}
              >
                <Plus size={13} /> Add Item
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {formData.items.map((item, idx) => {
                const lineBase = (parseFloat(item.quantity) || 0) * (parseFloat(item.rate) || 0);
                const lineTotal = lineBase * (1 + (parseFloat(item.gst_percent) || 0) / 100);
                return (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2.2fr 0.7fr 0.7fr 1fr 0.7fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="ops-input font-bold"
                      value={item.item_name}
                      onChange={(e) => updateItem(idx, 'item_name', e.target.value)}
                      placeholder="Item Name / Part Description *"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="ops-input font-mono"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                      placeholder="Qty"
                    />
                    <input
                      type="text"
                      className="ops-input"
                      value={item.unit}
                      onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                      placeholder="Unit"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="ops-input font-mono"
                      value={item.rate}
                      onChange={(e) => updateItem(idx, 'rate', e.target.value)}
                      placeholder="Rate ₹"
                    />
                    <SelectWithOther
                      className="ops-select font-mono"
                      value={item.gst_percent}
                      onChange={(e) => updateItem(idx, 'gst_percent', e.target.value)}
                      inputType="number"
                      otherLabel="Other %..."
                      inputPlaceholder="GST %"
                    >
                      <option value={0}>0%</option>
                      <option value={5}>5%</option>
                      <option value={12}>12%</option>
                      <option value={18}>18%</option>
                      <option value={28}>28%</option>
                    </SelectWithOther>
                    <div className="font-mono font-bold" style={{ fontSize: '0.82rem', textAlign: 'right', color: '#0F172A' }}>
                      ₹{lineTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </div>
                    <button
                      type="button"
                      disabled={formData.items.length <= 1}
                      onClick={() => setFormData((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }))}
                      style={{
                        border: '1px solid #E2E8F0',
                        background: formData.items.length <= 1 ? '#F1F5F9' : '#FEF2F2',
                        color: formData.items.length <= 1 ? '#CBD5E1' : '#DC2626',
                        borderRadius: '6px',
                        padding: '6px',
                        cursor: formData.items.length <= 1 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment & Totals */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr', gap: '12px', alignItems: 'center' }}>
            <div className="form-field-group">
              <label className="ops-label">Paid Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="ops-input font-mono font-bold"
                value={formData.paid_amount}
                onChange={(e) => setFormData({ ...formData, paid_amount: e.target.value })}
                placeholder="0"
              />
            </div>

            <div className="form-field-group">
              <label className="ops-label">Remarks</label>
              <input
                type="text"
                className="ops-input"
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                placeholder="Optional notes"
              />
            </div>

            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '10px 12px', fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal + GST:</span>
                <strong className="font-mono">₹{totals.subtotal.toLocaleString('en-IN')} + ₹{totals.gst.toLocaleString('en-IN')}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginTop: '3px', color: '#0F172A' }}>
                <strong>Grand Total:</strong>
                <strong className="font-mono">₹{totals.grandTotal.toLocaleString('en-IN')}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '3px', color: totals.balance > 0 ? '#DC2626' : '#059669' }}>
                <span>Balance Payable:</span>
                <strong className="font-mono">₹{totals.balance.toLocaleString('en-IN')}</strong>
              </div>
            </div>
          </div>

          </div>
          <div className="ops-modal-footer">
            <button type="button" className="ops-btn-secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="ops-btn-primary" disabled={loading}>
              {loading ? 'Saving...' : isEditMode ? 'Update Purchase' : 'Save Purchase Bill'}
            </button>
          </div>
        </form>
      </div>

      {isExpenseHeadModalOpen && (
        <ExpenseHeadQuickModal
          isOpen={isExpenseHeadModalOpen}
          moduleScope="PURCHASE"
          onClose={() => setIsExpenseHeadModalOpen(false)}
          onSuccess={(head) => {
            const name = head?.name;
            if (!name) return;
            if (!PURCHASE_CATEGORIES.includes(name)) {
              setCustomCategories((prev) => (prev.includes(name) ? prev : [...prev, name]));
            }
            setFormData((prev) => ({ ...prev, category: name }));
            setIsExpenseHeadModalOpen(false);
          }}
        />
      )}

      {isVehicleModalOpen && (
        <VehicleFormModal
          isOpen={isVehicleModalOpen}
          onClose={() => setIsVehicleModalOpen(false)}
          onSuccess={(created) => {
            const v = created?.data || created;
            if (v?.vehicle_number) {
              setFormData((prev) => ({ ...prev, vehicle_number: v.vehicle_number }));
            }
            setIsVehicleModalOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default PurchaseFormModal;

