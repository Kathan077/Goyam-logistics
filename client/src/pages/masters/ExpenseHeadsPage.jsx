import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Receipt, Plus, Search, RefreshCw, Edit2, Power, MapPin, CheckCircle2, Layers, Wallet } from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { expenseHeadService } from '../../services/master.service';
import ExpenseHeadQuickModal from '../../components/common/ExpenseHeadQuickModal';
import '../opsModules.css';

const PAYMENT_MODE_TONE = {
  'Cash': 'is-green',
  'PD Account': 'is-blue',
  'Online / Bank': 'is-purple',
};

export const ExpenseHeadsPage = () => {
  const [heads, setHeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHead, setEditingHead] = useState(null);

  const loadHeads = useCallback(async () => {
    try {
      setLoading(true);
      const res = await expenseHeadService.getExpenseHeads({
        limit: 200,
        search: search || undefined,
        target_module: moduleFilter !== 'ALL' ? moduleFilter : undefined,
      });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setHeads(list);
    } catch (err) {
      console.error('Error loading charge heads:', err);
    } finally {
      setLoading(false);
    }
  }, [search, moduleFilter]);

  useEffect(() => {
    loadHeads();
  }, [loadHeads]);

  const handleToggleStatus = async (h) => {
    try {
      await expenseHeadService.toggleExpenseHeadStatus(h._id);
      loadHeads();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to toggle status');
    }
  };

  const kpiStats = useMemo(() => {
    const active = heads.filter((h) => h.isActive !== false).length;
    const lrScoped = heads.filter((h) => (h.target_module || 'LR') === 'LR').length;
    const pdOrYard = heads.filter((h) => h.requires_yard || h.default_payment_mode === 'PD Account').length;
    return { total: heads.length, active, lrScoped, pdOrYard };
  }, [heads]);

  return (
    <AppLayout title="Charge & Expense Master" breadcrumb="Masters / Charges & Expenses">
      <div className="ops-page-container">
        <div className="ops-header-card">
          <div className="ops-header-title-row">
            <div className="ops-icon-badge" style={{ background: 'linear-gradient(135deg, #F3E8FF 0%, #E9D5FF 100%)', color: '#7E22CE', borderColor: '#D8B4FE' }}>
              <Receipt size={24} />
            </div>
            <div>
              <div className="ops-header-breadcrumb">
                <span>Masters</span>
                <span>/</span>
                <span className="crumb-active">Charge &amp; Expense Master</span>
              </div>
              <div className="ops-title-cluster">
                <h1 className="ops-page-title">Module-Scoped Charge &amp; Expense Master</h1>
                <span className="ops-count-pill">{kpiStats.active} Active</span>
              </div>
              <p className="ops-page-sub">
                Configure Charge Categories, Target UI Sections &amp; Default Payment Modes (Cash / Yard PD / Online)
              </p>
            </div>
          </div>
          <div className="ops-header-actions">
            <button type="button" className="btn-ops-secondary" onClick={loadHeads} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-ops-primary"
              onClick={() => {
                setEditingHead(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} />
              <span>Add Charge Head</span>
            </button>
          </div>
        </div>

        <div className="ops-kpi-ribbon">
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#FFF7ED', color: '#EA580C', border: '1px solid #FED7AA' }}>
              <Receipt size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Total Charge Heads</span>
              <span className="ops-kpi-val">{kpiStats.total}</span>
              <span className="ops-kpi-sub">Configured heads in view</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Active Heads</span>
              <span className="ops-kpi-val">{kpiStats.active}</span>
              <span className="ops-kpi-sub">Visible in LR &amp; Booking dropdowns</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE' }}>
              <Layers size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">LR Trip Charges</span>
              <span className="ops-kpi-val">{kpiStats.lrScoped}</span>
              <span className="ops-kpi-sub">Mapped to LR Section 04</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#F5F3FF', color: '#7C3AED', border: '1px solid #DDD6FE' }}>
              <Wallet size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">PD / Yard Linked</span>
              <span className="ops-kpi-val">{kpiStats.pdOrYard}</span>
              <span className="ops-kpi-sub">Prepaid Yard or CFS heads</span>
            </div>
          </div>
        </div>

        <div className="ops-toolbar-card">
          <div className="ops-search-box">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search charge head, code, category, or section..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="ops-search-clear" onClick={() => setSearch('')}>
                Clear
              </button>
            )}
          </div>
          <select
            className="ops-filter-select"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <option value="ALL">All Modules</option>
            <option value="LR">LR Module</option>
            <option value="BOOKING">Booking Module</option>
            <option value="PURCHASE">Purchasing Module</option>
          </select>
        </div>

        <div className="ops-table-card">
          <div className="ops-table-scroll">
            <table className="ops-data-table">
              <thead>
                <tr>
                  <th>Charge Name</th>
                  <th>Category</th>
                  <th>Exact Placement Path (Module &rarr; Section)</th>
                  <th>Default Paid Mode</th>
                  <th>Yard Req.</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="ops-empty-state">
                        <RefreshCw size={22} className="spin-icon" color="#EA580C" />
                        <p className="ops-empty-title">Loading charge heads...</p>
                      </div>
                    </td>
                  </tr>
                ) : heads.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="ops-empty-state">
                        <div className="ops-empty-icon"><Receipt size={22} /></div>
                        <p className="ops-empty-title">No charge heads found</p>
                        <p className="ops-empty-sub">
                          {search || moduleFilter !== 'ALL'
                            ? 'Try clearing your search or switching module filter.'
                            : 'Click "+ Add Charge Head" above to configure charge categories & default payment modes.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  heads.map((h) => {
                    const mode = h.default_payment_mode || 'Cash';
                    const modeTone = PAYMENT_MODE_TONE[mode] || 'is-blue';
                    return (
                      <tr key={h._id}>
                        <td>
                          <span className="ops-primary-name">{h.name}</span>
                          {h.code && <span className="ops-code-chip">{h.code}</span>}
                        </td>
                        <td>{h.charge_category || 'Terminal / Yard'}</td>
                        <td>
                          <span className="ops-path-pill">
                            <MapPin size={12} /> {h.target_module || 'LR'} &rarr; {h.target_section || 'Section 04: Trip Charges'}
                          </span>
                        </td>
                        <td>
                          <span className={`ops-badge ${modeTone}`}>{mode}</span>
                        </td>
                        <td>
                          <span className={`ops-badge ${h.requires_yard ? 'is-amber' : ''}`}>
                            {h.requires_yard ? 'Yes (Yard)' : 'No'}
                          </span>
                        </td>
                        <td>
                          <span className={`ops-status-pill ${h.isActive ? 'active' : 'inactive'}`}>
                            {h.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn-ops-icon"
                              onClick={() => { setEditingHead(h); setModalOpen(true); }}
                              title="Edit Charge Head"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              className={`btn-ops-icon ${h.isActive ? 'is-toggle-off' : 'is-toggle-on'}`}
                              onClick={() => handleToggleStatus(h)}
                              title={h.isActive ? 'Deactivate' : 'Activate'}
                            >
                              <Power size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ExpenseHeadQuickModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          headToEdit={editingHead}
          onSuccess={() => loadHeads()}
        />
      </div>
    </AppLayout>
  );
};

export default ExpenseHeadsPage;

