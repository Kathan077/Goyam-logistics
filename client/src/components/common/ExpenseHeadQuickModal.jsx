import React, { useState, useEffect } from 'react';
import { X, Receipt, CheckCircle2, AlertCircle, MapPin } from 'lucide-react';
import { expenseHeadService } from '../../services/master.service';
import '../../pages/lrs/lr.css';

const MODULE_SECTIONS = {
  LR: [
    'Section 04: Trip Charges',
    'Section 03: Incidental Surcharges',
    'Section 05: Audit Vouchers',
  ],
  BOOKING: ['Booking Surcharges & Estimates'],
  PURCHASE: ['Purchasing & Spares'],
  ALL: ['General Across All Modules'],
};

const CHARGE_CATEGORIES = [
  'Terminal / Yard',
  'Loading / Unloading',
  'Detention / Waiting',
  'Weighment & Survey',
  'Washing & Repair',
  'Freight / Haulage',
  'Toll & Border Check',
  'Other',
];

export const ExpenseHeadQuickModal = ({
  isOpen,
  onClose,
  onSuccess,
  headToEdit = null,
  defaultCategory = '',
  isNested = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    category: 'DIRECT_TRIP',
    target_module: 'LR',
    target_section: 'Section 04: Trip Charges',
    target_field: 'Charge Category / Type',
    charge_category: 'Terminal / Yard',
    default_payment_mode: 'Cash',
    requires_yard: false,
    description: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (headToEdit) {
      setFormData({
        name: headToEdit.name || '',
        code: headToEdit.code || '',
        category: headToEdit.category || 'DIRECT_TRIP',
        target_module: headToEdit.target_module || 'LR',
        target_section: headToEdit.target_section || 'Section 04: Trip Charges',
        target_field: headToEdit.target_field || 'Charge Category / Type',
        charge_category: headToEdit.charge_category || defaultCategory || 'Terminal / Yard',
        default_payment_mode: headToEdit.default_payment_mode || 'Cash',
        requires_yard: Boolean(headToEdit.requires_yard),
        description: headToEdit.description || '',
      });
    } else {
      setFormData({
        name: '',
        code: '',
        category: 'DIRECT_TRIP',
        target_module: 'LR',
        target_section: 'Section 04: Trip Charges',
        target_field: 'Charge Category / Type',
        charge_category: defaultCategory || 'Terminal / Yard',
        default_payment_mode: 'Cash',
        requires_yard: false,
        description: '',
      });
    }
  }, [isOpen, headToEdit, defaultCategory]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Charge Type / Head name is required.');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const payload = {
        ...formData,
        name: formData.name.trim(),
        code: formData.code.trim().toUpperCase(),
      };
      const res = headToEdit?._id
        ? await expenseHeadService.updateExpenseHead(headToEdit._id, payload)
        : await expenseHeadService.createExpenseHead(payload);
      const saved = res?.data || res;
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save charge head.');
    } finally {
      setLoading(false);
    }
  };

  const sectionOptions = MODULE_SECTIONS[formData.target_module] || MODULE_SECTIONS.LR;

  return (
    <div
      className={`lr-modal-overlay ${isNested ? 'is-nested-modal' : ''}`}
      style={{ zIndex: isNested ? 10065 : 9999 }}
      onClick={onClose}
    >
      <div className="lr-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '580px' }}>
        <div className="lr-modal-header">
          <div className="header-icon-box" style={{ background: '#F3E8FF', color: '#7E22CE' }}>
            <Receipt size={18} />
          </div>
          <div>
            <h3 className="lr-modal-title">{headToEdit ? 'Edit Charge Head' : 'Add Charge Category / Type'}</h3>
            <p className="lr-modal-sub">Module-scoped Master with exact UI placement &amp; default Cash/PD/Online mode</p>
          </div>
          <button type="button" className="btn-close-modal" onClick={onClose}><X size={17} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="lr-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {error && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            {/* Exact UI Placement Banner */}
            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '8px', padding: '8px 12px', fontSize: '0.75rem', color: '#1E3A8A', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={14} color="#2563EB" />
              <span>
                <strong>Appears at:</strong> {formData.target_module} Module &rarr; {formData.target_section} &rarr; {formData.target_field}
              </span>
            </div>

            <div className="console-grid-2">
              <div className="form-field-group">
                <label className="form-label">Charge Head / Type Name <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input font-bold"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Lift-On / Lift-Off (LOLO)"
                  required
                />
              </div>
              <div className="form-field-group">
                <label className="form-label">Charge Category Group</label>
                <select
                  className="form-select font-bold"
                  value={formData.charge_category}
                  onChange={e => setFormData({ ...formData, charge_category: e.target.value })}
                >
                  {CHARGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="console-grid-2">
              <div className="form-field-group">
                <label className="form-label">Target Module</label>
                <select
                  className="form-select font-bold"
                  value={formData.target_module}
                  onChange={e => {
                    const mod = e.target.value;
                    const firstSec = (MODULE_SECTIONS[mod] || MODULE_SECTIONS.LR)[0];
                    setFormData({ ...formData, target_module: mod, target_section: firstSec });
                  }}
                >
                  <option value="LR">LR Module (Dispatch &amp; Trip Costing)</option>
                  <option value="BOOKING">Booking Module</option>
                  <option value="PURCHASE">Purchasing Module</option>
                  <option value="ALL">All Modules</option>
                </select>
              </div>
              <div className="form-field-group">
                <label className="form-label">Target Section in Form</label>
                <select
                  className="form-select"
                  value={formData.target_section}
                  onChange={e => setFormData({ ...formData, target_section: e.target.value })}
                >
                  {sectionOptions.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="console-grid-3" style={{ gridTemplateColumns: '1.25fr 0.75fr 1fr', alignItems: 'end' }}>
              <div className="form-field-group">
                <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Default Pay Mode</label>
                <select
                  className="form-select font-bold"
                  value={formData.default_payment_mode}
                  onChange={e => setFormData({ ...formData, default_payment_mode: e.target.value })}
                >
                  <option value="Cash">Cash (Office Cashbook)</option>
                  <option value="PD Account">PD Account (Yard Prepaid)</option>
                  <option value="Online / Bank">Online / Bank Transfer</option>
                </select>
              </div>
              <div className="form-field-group">
                <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Short Code</label>
                <input
                  type="text"
                  className="form-input font-mono text-uppercase"
                  value={formData.code}
                  onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="LOLO"
                />
              </div>
              <div className="form-field-group" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, height: '38px', margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={formData.requires_yard}
                    onChange={e => setFormData({ ...formData, requires_yard: e.target.checked })}
                  />
                  <span>Requires Yard / CFS</span>
                </label>
              </div>
            </div>
          </div>

          <div className="lr-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-modal-submit" disabled={loading}>
              <CheckCircle2 size={15} />
              <span>{loading ? 'Saving...' : (headToEdit ? 'Update Charge Head' : 'Save Charge Head')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ExpenseHeadQuickModal;

