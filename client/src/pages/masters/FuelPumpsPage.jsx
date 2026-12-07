import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Fuel, Plus, Search, RefreshCw, Edit2, Power, Building2, CheckCircle2, Layers } from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { fuelPumpService } from '../../services/master.service';
import FuelPumpQuickModal from '../../components/common/FuelPumpQuickModal';
import '../opsModules.css';

export const FuelPumpsPage = () => {
  const [pumps, setPumps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPump, setEditingPump] = useState(null);

  const loadPumps = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fuelPumpService.getFuelPumps({
        search: search || undefined,
      });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setPumps(list);
    } catch (err) {
      console.error('Error loading fuel pumps:', err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadPumps();
  }, [loadPumps]);

  const handleToggleStatus = async (p) => {
    try {
      await fuelPumpService.toggleFuelPumpStatus(p._id);
      loadPumps();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to toggle fuel pump status');
    }
  };

  const kpiStats = useMemo(() => {
    const active = pumps.filter((p) => p.isActive !== false).length;
    const mapped = pumps.filter((p) => p.office?.name || p.office_name).length;
    const combined = pumps.filter((p) => p.entry_mode === 'COMBINED_AMOUNT_ONLY').length;
    return { total: pumps.length, active, mapped, combined };
  }, [pumps]);

  return (
    <AppLayout title="Fuel Pump Master" breadcrumb="Masters / Fuel Pumps">
      <div className="ops-page-container">
        <div className="ops-header-card">
          <div className="ops-header-title-row">
            <div className="ops-icon-badge" style={{ background: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)', color: '#D97706', borderColor: '#FCD34D' }}>
              <Fuel size={24} />
            </div>
            <div>
              <div className="ops-header-breadcrumb">
                <span>Masters</span>
                <span>/</span>
                <span className="crumb-active">Fuel Pump Master</span>
              </div>
              <div className="ops-title-cluster">
                <h1 className="ops-page-title">Fuel Pump Master (Munikrupa / Office Mapped)</h1>
                <span className="ops-count-pill">{kpiStats.active} Active</span>
              </div>
              <p className="ops-page-sub">
                Map Fuel Stations to Sanand / Khodiyar Office &amp; enable Combined Total ₹ mode for bundled Diesel + Cash slips
              </p>
            </div>
          </div>
          <div className="ops-header-actions">
            <button type="button" className="btn-ops-secondary" onClick={loadPumps} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-ops-primary"
              onClick={() => {
                setEditingPump(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} />
              <span>Add Fuel Pump</span>
            </button>
          </div>
        </div>

        <div className="ops-kpi-ribbon">
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#FFF7ED', color: '#EA580C', border: '1px solid #FED7AA' }}>
              <Fuel size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Registered Pumps</span>
              <span className="ops-kpi-val">{kpiStats.total}</span>
              <span className="ops-kpi-sub">Total stations configured</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Active Stations</span>
              <span className="ops-kpi-val">{kpiStats.active}</span>
              <span className="ops-kpi-sub">Selectable on LR diesel slips</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE' }}>
              <Building2 size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Office Mapped</span>
              <span className="ops-kpi-val">{kpiStats.mapped}</span>
              <span className="ops-kpi-sub">Linked to Sanand / Khodiyar zone</span>
            </div>
          </div>
          <div className="ops-kpi-card">
            <div className="ops-kpi-icon" style={{ background: '#FFFBEB', color: '#D97706', border: '1px solid #FDE68A' }}>
              <Layers size={20} />
            </div>
            <div>
              <span className="ops-kpi-label">Combined ₹ Mode</span>
              <span className="ops-kpi-val">{kpiStats.combined}</span>
              <span className="ops-kpi-sub">Bundled Diesel + Cash slips</span>
            </div>
          </div>
        </div>

        <div className="ops-toolbar-card">
          <div className="ops-search-box">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search fuel pump name, code, city, or mapped office..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="ops-search-clear" onClick={() => setSearch('')}>
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="ops-table-card">
          <div className="ops-table-scroll">
            <table className="ops-data-table">
              <thead>
                <tr>
                  <th>Pump Name</th>
                  <th>Mapped Office</th>
                  <th>Billing / Entry Mode</th>
                  <th>Default Rate (₹/L)</th>
                  <th>City</th>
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
                        <p className="ops-empty-title">Loading fuel pumps...</p>
                      </div>
                    </td>
                  </tr>
                ) : pumps.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="ops-empty-state">
                        <div className="ops-empty-icon"><Fuel size={22} /></div>
                        <p className="ops-empty-title">No fuel pumps registered yet</p>
                        <p className="ops-empty-sub">
                          {search
                            ? 'No stations match your search query.'
                            : 'Click "+ Add Fuel Pump" to register Munikrupa or other office-mapped fuel pumps.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pumps.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <span className="ops-primary-name">{p.name}</span>
                        {p.code && <span className="ops-code-chip">{p.code}</span>}
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 650, color: '#0F172A' }}>
                          <Building2 size={14} color="#2563EB" />
                          {p.office?.name || p.office_name || 'Unmapped'}
                        </span>
                      </td>
                      <td>
                        <span className={`ops-badge ${p.entry_mode === 'COMBINED_AMOUNT_ONLY' ? 'is-amber' : 'is-blue'}`}>
                          {p.entry_mode === 'COMBINED_AMOUNT_ONLY' ? 'Combined ₹ (Diesel + Cash)' : 'Litre × Rate'}
                        </span>
                      </td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#0F172A' }}>
                        {p.default_diesel_rate ? `₹${p.default_diesel_rate}` : '—'}
                      </td>
                      <td>{p.city || '—'}</td>
                      <td>
                        <span className={`ops-status-pill ${p.isActive ? 'active' : 'inactive'}`}>
                          {p.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'center' }}>
                          <button
                            type="button"
                            className="btn-ops-icon"
                            onClick={() => { setEditingPump(p); setModalOpen(true); }}
                            title="Edit Fuel Pump"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            className={`btn-ops-icon ${p.isActive ? 'is-toggle-off' : 'is-toggle-on'}`}
                            onClick={() => handleToggleStatus(p)}
                            title={p.isActive ? 'Deactivate' : 'Activate'}
                          >
                            <Power size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <FuelPumpQuickModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          pumpToEdit={editingPump}
          onSuccess={() => loadPumps()}
        />
      </div>
    </AppLayout>
  );
};

export default FuelPumpsPage;

