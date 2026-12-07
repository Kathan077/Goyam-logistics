import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Power,
  AlertCircle,
  MapPin,
  FileText,
  Users,
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { consignorService } from '../../services/master.service';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import ConsignorFormModal from './ConsignorFormModal';
import '../bookings/booking.css';
import '../opsModules.css';

export const ConsignorsPage = () => {
  const { activeCompany } = useAuth();

  const [records, setRecords] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, consignors: 0, consignees: 0, both: 0, lrOnly: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [customerFilter, setCustomerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('true');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    customerService
      .getCustomers({ company: activeCompany?._id, limit: 500 })
      .then((res) => {
        const list = res?.data?.customers || res?.data || [];
        setCustomers(Array.isArray(list) ? list : []);
      })
      .catch(() => setCustomers([]));
  }, [activeCompany?._id]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        company: activeCompany?._id,
        party_role: roleFilter === 'ALL' ? undefined : roleFilter,
        customer_id: customerFilter || undefined,
        isActive: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch.trim() || undefined,
        limit: 200,
      };
      const [listRes, statsRes] = await Promise.all([
        consignorService.getConsignors(params),
        consignorService.getConsignorStats({ company: activeCompany?._id }).catch(() => null),
      ]);
      const items = listRes?.data?.items || listRes?.data || [];
      setRecords(Array.isArray(items) ? items : []);
      if (statsRes?.data) {
        setStats(statsRes.data);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load Consignor & Consignee Master.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, roleFilter, customerFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleStatus = async (rec) => {
    try {
      await consignorService.toggleConsignorStatus(rec._id);
      loadData();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to update status.');
    }
  };

  return (
    <AppLayout title="Consignor & Consignee Master" breadcrumb="Masters / Consignors & Consignees">
      <div className="bookings-page-shell">
        <div className="bookings-action-header">
          <div className="header-meta-left">
            <div className="bookings-header-icon-box" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
              <Building2 size={24} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span className="crumb-root">Masters</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Consignor &amp; Consignee</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Consignor &amp; Consignee Directory</h1>
                <span className="bookings-count-pill font-mono">{stats.active || records.length} Active</span>
              </div>
              <p className="bookings-header-subtitle">
                Customer-linked Multiple Dispatch/Delivery Parties &amp; LR Standalone Addresses &bull; {activeCompany?.name || 'All Companies'}
              </p>
            </div>
          </div>

          <div className="header-actions-right">
            <button type="button" className="btn-refresh-bookings" onClick={loadData} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={() => {
                setEditingRecord(null);
                setIsModalOpen(true);
              }}
            >
              <Plus size={16} />
              <span>Add Consignor / Consignee</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue"><Building2 size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Master Parties</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.total}</h3></div>
              <span className="kpi-footer-sub">Active: {stats.active}</span>
            </div>
          </div>
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange"><Users size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Consignors (Dispatch)</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.consignors}</h3></div>
              <span className="kpi-footer-sub">Includes Both-role parties</span>
            </div>
          </div>
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#ECFDF5', color: '#059669' }}><MapPin size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Consignees (Delivery)</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.consignees}</h3></div>
              <span className="kpi-footer-sub">LR auto-address pickup</span>
            </div>
          </div>
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#FEF3C7', color: '#D97706' }}><FileText size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">LR Standalone Parties</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.lrOnly}</h3></div>
              <span className="kpi-footer-sub">Saved directly from LR/Booking</span>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bookings-toolbar-card">
          <div className="search-input-wrapper">
            <Search size={17} className="search-icon" />
            <input
              type="text"
              className="bookings-search-input"
              placeholder="Search Firm Name, Address, City, GSTIN, Mobile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button type="button" className="btn-clear-search" onClick={() => setSearchTerm('')}>
                Clear
              </button>
            )}
          </div>

          <select className="ops-filter-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="ALL">All Roles</option>
            <option value="Consignor">Consignors</option>
            <option value="Consignee">Consignees</option>
            <option value="Both">Both</option>
          </select>

          <select className="ops-filter-select" value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)}>
            <option value="">All Customers</option>
            {customers.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>

          <select className="ops-filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
            <option value="ALL">All Status</option>
          </select>
        </div>

        {/* Data Table */}
        <div className="bookings-table-card">
          {error && (
            <div className="ops-error-banner" style={{ margin: '14px' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="table-responsive-wrapper">
            <table className="bookings-data-table">
              <thead>
                <tr>
                  <th>Party Name &amp; Contact</th>
                  <th>Role</th>
                  <th>Full Address &amp; Location</th>
                  <th>GSTIN / PAN</th>
                  <th>Linked Customers</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && records.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#94A3B8' }}>
                      Loading Consignor &amp; Consignee Master...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#64748B' }}>
                      No Consignor / Consignee records found. Click <strong>+ Add Consignor / Consignee</strong> to create one.
                    </td>
                  </tr>
                ) : (
                  records.map((rec) => (
                    <tr key={rec._id} className="booking-row">
                      <td>
                        <div style={{ fontWeight: 800, color: '#0F172A' }}>{rec.name}</div>
                        {(rec.contact_person || rec.mobile) && (
                          <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '2px' }} className="font-mono">
                            {[rec.contact_person, rec.mobile].filter(Boolean).join(' • ')}
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <span className={`ops-status-pill ${rec.party_role === 'Consignor' ? 'is-blue' : rec.party_role === 'Consignee' ? 'is-green' : 'is-purple'}`}>
                            {rec.party_role}
                          </span>
                          {rec.party_roles?.is_customer && (
                            <span className="ops-status-pill is-blue" style={{ fontSize: '0.65rem' }}>CUST</span>
                          )}
                          {rec.party_roles?.is_billing_party && (
                            <span className="ops-status-pill is-purple" style={{ fontSize: '0.65rem' }}>BILL</span>
                          )}
                        </div>
                        {rec.lr_only && (
                          <div style={{ fontSize: '0.68rem', color: '#B45309', fontWeight: 700, marginTop: '3px' }}>
                            LR Standalone
                          </div>
                        )}
                      </td>

                      <td style={{ maxWidth: '280px' }}>
                        <div style={{ fontSize: '0.78rem', color: '#334155' }}>{rec.address || '—'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '2px' }}>
                          {[rec.city, rec.state, rec.pincode].filter(Boolean).join(', ')}
                        </div>
                      </td>

                      <td>
                        <div className="font-mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                          {rec.gstin || '—'}
                        </div>
                        {rec.pan_no && (
                          <div className="font-mono" style={{ fontSize: '0.7rem', color: '#64748B' }}>
                            PAN: {rec.pan_no}
                          </div>
                        )}
                      </td>

                      <td>
                        {Array.isArray(rec.linked_customers) && rec.linked_customers.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {rec.linked_customers.map((c) => (
                              <span
                                key={c._id || c}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '999px',
                                  background: '#EFF6FF',
                                  color: '#1D4ED8',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                }}
                              >
                                {c.name || c}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Global / LR Only</span>
                        )}
                      </td>

                      <td>
                        <span className={`ops-status-pill ${rec.isActive ? 'is-green' : 'is-amber'}`}>
                          {rec.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            className="ops-action-btn is-primary"
                            title="Edit Party"
                            onClick={() => {
                              setEditingRecord(rec);
                              setIsModalOpen(true);
                            }}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className={`ops-action-btn ${rec.isActive ? 'is-danger' : ''}`}
                            title={rec.isActive ? 'Deactivate' : 'Activate'}
                            onClick={() => handleToggleStatus(rec)}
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
      </div>

      <ConsignorFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingRecord={editingRecord}
        customersList={customers}
        onSuccess={loadData}
      />
    </AppLayout>
  );
};

export default ConsignorsPage;

