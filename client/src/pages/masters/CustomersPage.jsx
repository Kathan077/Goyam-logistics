import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  User,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Building2,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Boxes,
  Edit2,
  Eye,
  Trash2,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Table as TableIcon,
  X,
  ExternalLink,
  CreditCard,
  FileText,
  Download
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import CustomerFormModal from './CustomerFormModal';
import CustomerDetailsDrawer from './CustomerDetailsDrawer';
import { triggerBlobPdfDownload } from '../../utils/customerDocUtils';
import './customers.css';

export const CustomersPage = () => {
  const { activeCompany } = useAuth();

  // Query & Pagination State
  const [customers, setCustomers] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    gstVerified: 0,
    totalBookings: 0,
    topCities: [],
  });
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedGst, setSelectedGst] = useState('ALL');
  const [selectedPartyCategory, setSelectedPartyCategory] = useState('ALL');
  const [selectedCustomerCategory, setSelectedCustomerCategory] = useState('ALL');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'

  // UI States
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [copiedGstId, setCopiedGstId] = useState(null);

  // Modals & Drawers
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState(null);
  const [drawerCustomerId, setDrawerCustomerId] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Search Debouncing (250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load KPI Stats
  const loadStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const res = await customerService.getCustomerStats({ company: activeCompany?._id });
      const data = res?.data || res;
      if (data) {
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load customer statistics:', err);
    } finally {
      setStatsLoading(false);
    }
  }, [activeCompany?._id]);

  // Load Customers List from MongoDB Atlas
  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page,
        limit,
        company: activeCompany?._id,
        search: debouncedSearch.trim() || undefined,
        isActive: selectedStatus === 'ALL' ? undefined : selectedStatus === 'ACTIVE',
        hasGst: selectedGst === 'ALL' ? undefined : selectedGst === 'YES',
        party_category: selectedPartyCategory === 'ALL' ? undefined : selectedPartyCategory,
        customer_category: selectedCustomerCategory === 'ALL' ? undefined : selectedCustomerCategory,
        role: selectedRole === 'ALL' ? undefined : selectedRole,
      };

      const res = await customerService.getCustomers(params);
      const list = res?.data?.customers || res?.data || res?.customers || [];
      const total = res?.data?.total || res?.total || res?.meta?.pagination?.total || list.length;
      const pages = res?.data?.totalPages || res?.totalPages || res?.meta?.pagination?.totalPages || (Math.ceil(total / limit) || 1);

      setCustomers(list);
      setTotalCount(total);
      setTotalPages(pages);
    } catch (err) {
      console.error('Failed to load customers from database:', err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedStatus, selectedGst, selectedPartyCategory, selectedCustomerCategory, selectedRole, activeCompany?._id]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Copy GSTIN helper
  const handleCopyGst = (gstin, id, e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(gstin);
    setCopiedGstId(id);
    setTimeout(() => setCopiedGstId(null), 1800);
  };

  // Open Form Modal for New Customer
  const handleOpenAddModal = () => {
    setCustomerToEdit(null);
    setIsFormModalOpen(true);
  };

  // Open Form Modal for Editing Customer
  const handleOpenEditModal = (cust, e) => {
    if (e) e.stopPropagation();
    setCustomerToEdit(cust);
    setIsFormModalOpen(true);
  };

  // Open Details Drawer
  const handleOpenDrawer = (cust) => {
    setDrawerCustomerId(cust._id);
    setIsDrawerOpen(true);
  };

  // Toggle active status
  const handleToggleStatus = async (cust, e) => {
    e.stopPropagation();
    const action = cust.isActive ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${action} "${cust.name}"?`)) return;

    try {
      await customerService.deleteCustomer(cust._id);
      loadCustomers();
      loadStats();
    } catch (err) {
      alert('Failed to update status: ' + (err.message || 'Server error'));
    }
  };

  // Download pre-filled Customer KYC PDF directly from row/card
  const handleDownloadKycPdf = async (cust, e) => {
    if (e) e.stopPropagation();
    try {
      const blob = await customerService.downloadKycPdf(cust._id);
      const safeTag = String(cust.code || cust.name || 'CUSTOMER')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 30);
      triggerBlobPdfDownload(blob, `KYC_FORM_${safeTag}.pdf`);
    } catch (err) {
      alert('Failed to download KYC PDF: ' + (err.message || 'Server error'));
    }
  };

  return (
    <AppLayout
      title="Customers Directory"
      breadcrumb="Directory / Customers"
    >
      <div className="customers-page-container">
        {/* ── TOP ACTION HEADER BAR (PRO LEVEL CARD) ── */}
        <div className="customers-action-header">
          <div className="customers-header-left">
            <div className="customers-header-icon-box">
              <Users size={24} />
            </div>
            <div>
              <div className="customers-header-breadcrumb">
                <span className="crumb-root">Directory</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Customers</span>
              </div>
              <div className="customers-header-title-row">
                <h1 className="customers-header-title">Customers Directory</h1>
                <span className="customers-count-pill font-mono">
                  {totalCount} Total Customers
                </span>
              </div>
              <p className="customers-header-subtitle">
                Operating Carrier: <strong>{activeCompany?.name || 'All Companies'}</strong> {activeCompany ? (activeCompany.type === 'GST' || activeCompany.isGst ? '(GST Registered)' : '(Non-GST Entity)') : ''}
              </p>
            </div>
          </div>

          <div className="customers-header-right">
            <button
              type="button"
              className="btn-refresh-customers"
              onClick={() => {
                loadCustomers();
                loadStats();
              }}
              disabled={loading}
              title="Refresh customer records"
            >
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              className="btn-primary-new-customer"
              onClick={handleOpenAddModal}
            >
              <Plus size={18} />
              <span>New Customer</span>
            </button>
          </div>
        </div>

        {/* ── KPI METRICS RIBBON (4 EXECUTIVE STAT CARDS) ── */}
        {/* ── KPI METRICS RIBBON (4 EXECUTIVE STAT CARDS) ── */}
        <div className="customers-kpi-grid">
          {/* Card 1: Total Shippers */}
          <div className="customer-kpi-card kpi-orange">
            <div className="kpi-card-header">
              <span className="kpi-card-label">Total Shippers</span>
              <div className="kpi-icon-pill icon-orange">
                <Building2 size={20} strokeWidth={2.2} />
              </div>
            </div>
            <div className="kpi-card-body">
              <div className="kpi-num-row">
                <h3 className="kpi-card-val font-mono">
                  {statsLoading ? '...' : stats.total}
                </h3>
                <span className="kpi-trend-pill pill-orange">
                  <span className="kpi-pulse-dot dot-orange" />
                  Verified Shippers
                </span>
              </div>
              <span className="kpi-card-subtext">Active corporate directory</span>
            </div>
            <div className="kpi-card-footer-track">
              <div className="kpi-progress-bar bar-orange" style={{ width: '100%' }} />
            </div>
          </div>

          {/* Card 2: Active Accounts */}
          <div className="customer-kpi-card kpi-emerald">
            <div className="kpi-card-header">
              <span className="kpi-card-label">Active Accounts</span>
              <div className="kpi-icon-pill icon-emerald">
                <CheckCircle2 size={20} strokeWidth={2.2} />
              </div>
            </div>
            <div className="kpi-card-body">
              <div className="kpi-num-row">
                <h3 className="kpi-card-val font-mono">
                  {statsLoading ? '...' : stats.active}
                </h3>
                <span className="kpi-trend-pill pill-emerald">
                  <span className="kpi-pulse-dot dot-emerald" />
                  Trading
                </span>
              </div>
              <span className="kpi-card-subtext">{stats.inactive} Inactive accounts</span>
            </div>
            <div className="kpi-card-footer-track">
              <div
                className="kpi-progress-bar bar-emerald"
                style={{
                  width: stats.total ? `${Math.min(100, Math.round((stats.active / stats.total) * 100))}%` : '100%'
                }}
              />
            </div>
          </div>

          {/* Card 3: GST Verified */}
          <div className="customer-kpi-card kpi-blue">
            <div className="kpi-card-header">
              <span className="kpi-card-label">GST Verified</span>
              <div className="kpi-icon-pill icon-blue">
                <ShieldCheck size={20} strokeWidth={2.2} />
              </div>
            </div>
            <div className="kpi-card-body">
              <div className="kpi-num-row">
                <h3 className="kpi-card-val font-mono">
                  {statsLoading ? '...' : stats.gstVerified}
                </h3>
                <span className="kpi-trend-pill pill-blue">
                  <span className="kpi-pulse-dot dot-blue" />
                  15-Digit GST
                </span>
              </div>
              <span className="kpi-card-subtext">Tax verified accounts</span>
            </div>
            <div className="kpi-card-footer-track">
              <div
                className="kpi-progress-bar bar-blue"
                style={{
                  width: stats.total ? `${Math.min(100, Math.round((stats.gstVerified / stats.total) * 100))}%` : '100%'
                }}
              />
            </div>
          </div>

          {/* Card 4: Freight Bookings */}
          <div className="customer-kpi-card kpi-amber">
            <div className="kpi-card-header">
              <span className="kpi-card-label">Freight Bookings</span>
              <div className="kpi-icon-pill icon-amber">
                <Boxes size={20} strokeWidth={2.2} />
              </div>
            </div>
            <div className="kpi-card-body">
              <div className="kpi-num-row">
                <h3 className="kpi-card-val font-mono">
                  {statsLoading ? '...' : stats.totalBookings}
                </h3>
                <span className="kpi-trend-pill pill-amber">
                  <span className="kpi-pulse-dot dot-amber" />
                  Total
                </span>
              </div>
              <span className="kpi-card-subtext">Linked across manifests</span>
            </div>
            <div className="kpi-card-footer-track">
              <div className="kpi-progress-bar bar-amber" style={{ width: '100%' }} />
            </div>
          </div>
        </div>

        {/* ── TOOLBAR & SEARCH DOCK ── */}
        <div className="customers-toolbar-card">
          <div className="toolbar-left-group">
            <div className="search-input-wrapper">
              <Search size={16} className="search-icon-inside" />
              <input
                type="text"
                placeholder="Search by company name, code, contact, GSTIN..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input-field"
              />
              {searchTerm && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearchTerm('')}
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Status Filter Pills */}
            <div className="status-filter-pills">
              {[
                { label: 'All Accounts', value: 'ALL' },
                { label: 'Active', value: 'ACTIVE' },
                { label: 'Inactive', value: 'INACTIVE' },
              ].map((pill) => (
                <button
                  key={pill.value}
                  type="button"
                  className={`filter-pill-btn ${selectedStatus === pill.value ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedStatus(pill.value);
                    setPage(1);
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* GST Filter */}
            <div className="filter-dropdown-wrap">
              <select
                className="filter-select-box"
                value={selectedGst}
                onChange={(e) => {
                  setSelectedGst(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All GST Status</option>
                <option value="YES">GST Registered</option>
                <option value="NO">Unregistered / Exempt</option>
              </select>
            </div>

            {/* Party Role / Vehicle Owner Filter */}
            <div className="filter-dropdown-wrap">
              <select
                className="filter-select-box"
                value={selectedPartyCategory}
                onChange={(e) => {
                  setSelectedPartyCategory(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Party Roles</option>
                <option value="CUSTOMER">Customers / Billing</option>
                <option value="VEHICLE_OWNER">Vehicle Owners / Transporters</option>
                <option value="BOTH">Both (Customer &amp; Owner)</option>
              </select>
            </div>

            {/* Exim Trade Category Filter */}
            <div className="filter-dropdown-wrap">
              <select
                className="filter-select-box"
                value={selectedCustomerCategory}
                onChange={(e) => {
                  setSelectedCustomerCategory(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Exim Categories</option>
                <option value="EXPORTER">Exporter</option>
                <option value="IMPORTER">Importer</option>
                <option value="BOTH">Importer &amp; Exporter</option>
                <option value="CHA_FORWARDER">CHA / Forwarder</option>
                <option value="DOMESTIC">Domestic</option>
              </select>
            </div>

            {/* Unified 4-Role Filter */}
            <div className="filter-dropdown-wrap">
              <select
                className="filter-select-box"
                value={selectedRole}
                onChange={(e) => {
                  setSelectedRole(e.target.value);
                  setPage(1);
                }}
                title="Filter by Unified Party Role"
              >
                <option value="ALL">All Roles (4-in-1)</option>
                <option value="customer">Customer</option>
                <option value="consignor">Consignor</option>
                <option value="consignee">Consignee</option>
                <option value="billing">Billing Party</option>
                <option value="cha">CHA / Forwarder</option>
              </select>
            </div>
          </div>

          <div className="toolbar-right-group">
            <div className="view-mode-toggle-dock">
              <button
                type="button"
                className={`view-mode-btn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Table View"
              >
                <TableIcon size={15} />
                <span>Table</span>
              </button>
              <button
                type="button"
                className={`view-mode-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Card Grid View"
              >
                <LayoutGrid size={15} />
                <span>Cards</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── CUSTOMERS DATA TABLE VIEW ── */}
        {viewMode === 'table' ? (
          <div className="customers-table-card">
            <div className="table-responsive-container">
              <table className="enterprise-data-table">
                <thead>
                  <tr>
                    <th className="th-shipper">Shipper / Company</th>
                    <th className="th-contact">Contact Details</th>
                    <th className="th-center th-gstin">GSTIN & Tax</th>
                    <th className="th-center th-state">State & Code</th>
                    <th className="th-center th-balance">Opening Bal. (Cr)</th>
                    <th className="th-center th-status">Status</th>
                    <th className="th-center th-history">Freight History</th>
                    <th className="th-right th-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && customers.length === 0 ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="skeleton-row">
                        <td colSpan={8}>
                          <div className="skeleton-line" />
                        </td>
                      </tr>
                    ))
                  ) : customers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="table-empty-cell">
                        <div className="empty-state-card">
                          <div className="empty-icon-wrap">
                            <Building2 size={36} />
                          </div>
                          <h3 className="empty-title">No customers found</h3>
                          <p className="empty-desc">
                            {debouncedSearch
                              ? `No records matching "${debouncedSearch}". Try a different keyword.`
                              : 'No customer accounts registered yet. Create your first customer.'}
                          </p>
                          <button
                            type="button"
                            className="btn-empty-action"
                            onClick={handleOpenAddModal}
                          >
                            <Plus size={16} />
                            <span>Create First Customer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => {
                      const initials = c.name
                        ? c.name
                            .split(' ')
                            .map((w) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()
                        : 'CU';
                      const isGstCopied = copiedGstId === c._id;

                      return (
                        <tr
                          key={c._id}
                          className="customer-table-row"
                          onClick={() => handleOpenDrawer(c)}
                        >
                          {/* Company Name & Code */}
                          <td className="td-shipper">
                            <div className="customer-identity-cell">
                              <div className="customer-avatar-box">{initials}</div>
                              <div className="customer-info-meta">
                                <span className="customer-name-text font-bold" title={c.name}>
                                  {c.name}
                                  {c.common_name && c.common_name !== c.name && (
                                    <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', marginLeft: '6px' }}>
                                      ({c.common_name})
                                    </span>
                                  )}
                                </span>
                                <div className="customer-sub-meta">
                                  {c.code && (
                                    <span className="customer-code-pill font-mono">{c.code}</span>
                                  )}
                                  {c.customer_category && (
                                    <span
                                      className="customer-code-pill font-mono"
                                      style={{
                                        background: c.customer_category === 'CHA_FORWARDER' ? '#EEF2FF' : '#F8FAFC',
                                        color: c.customer_category === 'CHA_FORWARDER' ? '#4338CA' : '#334155',
                                        borderColor: '#CBD5E1',
                                      }}
                                    >
                                      {c.customer_category === 'CONSIGNOR_CONSIGNEE'
                                        ? 'Cnor / Cnee'
                                        : c.customer_category === 'BOTH'
                                        ? 'Cnor & Cnee'
                                        : c.customer_category === 'CHA_FORWARDER'
                                        ? 'CHA / Fwd'
                                        : c.customer_category === 'FORWARDER'
                                        ? 'Forwarder'
                                        : c.customer_category === 'DOMESTIC'
                                        ? 'Domestic'
                                        : c.customer_category === 'TRANSPORTER'
                                        ? 'Transporter'
                                        : c.customer_category}
                                    </span>
                                  )}
                                  {(c.area_name || c.area_code) && (
                                    <span className="customer-code-pill font-mono" style={{ background: '#F8FAFC', color: '#475569' }}>
                                      {c.area_code || c.area_name}
                                    </span>
                                  )}
                                  {(['VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'].includes(c.party_category) ||
                                    (Array.isArray(c.owned_vehicles) && c.owned_vehicles.length > 0)) && (
                                    <span
                                      className="customer-code-pill font-mono"
                                      style={{ background: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' }}
                                      title={
                                        Array.isArray(c.owned_vehicles) && c.owned_vehicles.length > 0
                                          ? `Owned Vehicles: ${c.owned_vehicles.map((ov) => ov.vehicle_number).join(', ')}`
                                          : 'Vehicle Owner / Transporter'
                                      }
                                    >
                                      Owner
                                      {Array.isArray(c.owned_vehicles) && c.owned_vehicles.length > 0
                                        ? ` (${c.owned_vehicles.length})`
                                        : ''}
                                    </span>
                                  )}
                                  {Array.isArray(c.factory_addresses) && c.factory_addresses.length > 0 && (
                                    <span
                                      className="customer-code-pill font-mono"
                                      style={{ background: '#F0FDF4', color: '#15803D', borderColor: '#BBF7D0' }}
                                      title={c.factory_addresses.map((fa) => `${fa.unit_number || 'Unit'} (${fa.unit_name || 'Plant'}${fa.area_code ? ` • ${fa.area_code}` : ''}): ${fa.address || fa.city}`).join(' | ')}
                                    >
                                      Units ({c.factory_addresses.length})
                                    </span>
                                  )}
                                  {c.party_roles && (
                                    <span style={{ display: 'inline-flex', gap: '3px', flexWrap: 'wrap' }}>
                                      {c.party_roles.is_customer && (
                                        <span className="customer-code-pill font-mono" style={{ background: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' }}>CUST</span>
                                      )}
                                      {c.party_roles.is_consignor && (
                                        <span className="customer-code-pill font-mono" style={{ background: '#FFF7ED', color: '#C2410C', borderColor: '#FDBA74' }}>CNOR</span>
                                      )}
                                      {c.party_roles.is_consignee && (
                                        <span className="customer-code-pill font-mono" style={{ background: '#ECFDF5', color: '#047857', borderColor: '#A7F3D0' }}>CNEE</span>
                                      )}
                                      {c.party_roles.is_billing_party && (
                                        <span className="customer-code-pill font-mono" style={{ background: '#F5F3FF', color: '#7C3AED', borderColor: '#DDD6FE' }}>BILL</span>
                                      )}
                                    </span>
                                  )}
                                  {Array.isArray(c.party_link_rules) && c.party_link_rules.length > 0 && (
                                    <span className="customer-code-pill font-mono" style={{ background: '#E0F2FE', color: '#0369A1', borderColor: '#7DD3FC' }}>
                                      Links ({c.party_link_rules.length})
                                    </span>
                                  )}
                                  {c.billing_mode && c.billing_mode !== 'DIRECT' && c.billing_party_name && (
                                    <span
                                      className="customer-code-pill font-mono"
                                      style={{ background: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' }}
                                      title={`Bills To: ${c.billing_party_name}${c.billing_party_gstin ? ` (${c.billing_party_gstin})` : ''}`}
                                    >
                                      Bill: {c.billing_party_name}
                                    </span>
                                  )}
                                  <span className="customer-city-sub text-muted">
                                    <MapPin size={11} />
                                    <span>{c.city || 'Office Hub'}</span>
                                  </span>
                                  {(c.ref_company_name || c.referred_by_name || c.referred_by?.name) && (
                                    <span
                                      className="customer-code-pill font-mono"
                                      style={{ background: '#FFF7ED', color: '#C2410C', borderColor: '#FDBA74' }}
                                      title={`Referred By: ${c.ref_company_name || c.referred_by?.name || c.referred_by_name}${c.ref_type ? ` • ${c.ref_type}` : ''}${c.ref_person_name ? ` • ${c.ref_person_name}` : ''}${c.ref_person_designation ? ` (${c.ref_person_designation})` : ''}`}
                                    >
                                      Ref: {c.ref_company_name || c.referred_by?.name || c.referred_by_name}
                                      {c.ref_type ? ` • ${c.ref_type}` : ''}
                                      {c.ref_person_name ? ` (${c.ref_person_name})` : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Contact Coordinates */}
                          <td className="td-contact">
                            <div className="contact-meta-group">
                              <span className="contact-person-name" title={c.contact_person || 'Representative'}>
                                {c.contact_person || 'Not Assigned'}
                                {Array.isArray(c.contact_persons) && c.contact_persons.filter((p) => p.name || p.mobile).length > 1 && (
                                  <span
                                    style={{
                                      marginLeft: '6px',
                                      fontSize: '0.66rem',
                                      background: '#F1F5F9',
                                      color: '#475569',
                                      padding: '1px 5px',
                                      borderRadius: '4px',
                                      fontWeight: 700,
                                    }}
                                    title={c.contact_persons
                                      .filter((p) => p.name || p.mobile)
                                      .map((p) => `${p.designation || p.slot_label}: ${p.name}${p.mobile ? ` (${p.mobile})` : ''}`)
                                      .join(' | ')}
                                  >
                                    +{c.contact_persons.filter((p) => p.name || p.mobile).length - 1} roles
                                  </span>
                                )}
                              </span>
                              <div className="contact-details-sub">
                                {(c.contact_no || c.phone) && (
                                  <span className="contact-phone font-mono">
                                    <Phone size={11} className="contact-icon-phone" />
                                    <span>{c.contact_no || c.phone}</span>
                                  </span>
                                )}
                                {c.email && (
                                  <span className="contact-email text-muted" title={c.email}>
                                    <Mail size={11} className="contact-icon-mail" />
                                    <span>{c.email}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* GSTIN & PAN */}
                          <td className="td-center td-gstin">
                            <div className="tax-compliance-cell center-align">
                              {c.gstin ? (
                                <div className="gstin-capsule-wrap">
                                  <span className="gstin-code-text font-mono font-bold">
                                    {c.gstin}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-copy-mini"
                                    onClick={(e) => handleCopyGst(c.gstin, c._id, e)}
                                    title="Copy GSTIN"
                                  >
                                    {isGstCopied ? (
                                      <Check size={12} color="#16A34A" />
                                    ) : (
                                      <Copy size={12} />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span className="badge-exempt">Unregistered</span>
                              )}
                              <div className="pan-tds-sub-row">
                                {c.pan_no && (
                                  <span className="pan-number-sub font-mono">PAN: {c.pan_no}</span>
                                )}
                                {c.tds && (
                                  <span className="tds-badge font-mono">TDS: {c.tds}</span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* State & State Code */}
                          <td className="td-center td-state">
                            <div className="state-region-cell center-align">
                              <span className="state-name font-bold">{c.state || '—'}</span>
                              {c.state_code && (
                                <span className="state-code-badge font-mono">
                                  Code: {c.state_code}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Opening Balance (Cr) */}
                          <td className="td-center td-balance">
                            <div className="opening-balance-cell center-align font-mono">
                              <span className="op-bal-val font-bold">
                                ₹{(Number(c.opening_balance_cr) || 0).toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                })}
                              </span>
                              {c.opening_balance_bills && c.opening_balance_bills.length > 0 ? (
                                <span className="bills-count-sub font-mono">
                                  <FileText size={10} />
                                  <span>{c.opening_balance_bills.length} bills</span>
                                </span>
                              ) : (
                                <span className="direct-ledger-sub text-muted">Direct</span>
                              )}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="td-center td-status">
                            <div className="status-cell center-align">
                              <span className={`subtext-pill ${c.isActive ? 'pill-green' : 'pill-orange'}`}>
                                <span className={`pill-dot ${c.isActive ? 'dot-green' : 'dot-orange'}`} />
                                <span>{c.isActive ? 'Active' : 'Inactive'}</span>
                              </span>
                            </div>
                          </td>

                          {/* Freight History */}
                          <td className="td-center td-history">
                            <div className="freight-history-cell center-align">
                              <span className="booking-count-pill font-mono">
                                <Boxes size={12} />
                                <span>{c.bookingCount || 0} Bookings</span>
                              </span>
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="td-right td-actions">
                            <div className="row-actions-group" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="btn-action-icon action-view"
                                onClick={(e) => handleDownloadKycPdf(c, e)}
                                title="Download Customer KYC Form PDF"
                              >
                                <Download size={16} />
                              </button>
                              <button
                                type="button"
                                className="btn-action-icon action-view"
                                onClick={() => handleOpenDrawer(c)}
                                title="View Customer Profile"
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                type="button"
                                className="btn-action-icon action-edit"
                                onClick={(e) => handleOpenEditModal(c, e)}
                                title="Edit Customer Details"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                type="button"
                                className={`btn-action-icon ${c.isActive ? 'action-delete' : 'action-activate'}`}
                                onClick={(e) => handleToggleStatus(c, e)}
                                title={c.isActive ? 'Deactivate Customer' : 'Activate Customer'}
                              >
                                <Trash2 size={16} />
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

            {/* ── TABLE PAGINATION FOOTER ── */}
            <div className="bookings-pagination-footer">
              <div className="pagination-info">
                Showing <strong>{customers.length}</strong> of <strong>{totalCount}</strong> customer records
              </div>

              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn-page-nav"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                  <span>Previous</span>
                </button>

                <span className="page-indicator">
                  Page <strong>{page}</strong> of <strong>{totalPages || 1}</strong>
                </span>

                <button
                  type="button"
                  className="btn-page-nav"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ── MODE: CARD GRID VIEW ── */
          <div className="customers-cards-grid">
            {customers.map((c) => {
              const initials = c.name
                ? c.name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()
                : 'CU';
              const isGstCopied = copiedGstId === c._id;

              return (
                <div
                  key={c._id}
                  className="customer-glass-card"
                  onClick={() => handleOpenDrawer(c)}
                >
                  {/* Card Header */}
                  <div className="card-top-header">
                    <div className="customer-avatar-box">{initials}</div>
                    <div className="card-title-wrap">
                      <h4 className="card-company-name font-bold" title={c.name}>
                        {c.name}
                      </h4>
                      <div className="card-badges-sub-row">
                        {c.code && (
                          <span className="customer-code-pill font-mono">{c.code}</span>
                        )}
                        {(c.city || c.state) && (
                          <span className="card-location-pill" title={`${c.city || ''}${c.state ? `, ${c.state}` : ''}`}>
                            <MapPin size={11} className="card-icon-pin" />
                            <span>{c.city ? `${c.city}${c.state ? `, ${c.state}` : ''}` : c.state}</span>
                          </span>
                        )}
                        {(c.ref_company_name || c.referred_by_name || c.referred_by?.name) && (
                          <span
                            className="customer-code-pill font-mono"
                            style={{ background: '#FFF7ED', color: '#C2410C', borderColor: '#FDBA74' }}
                            title={`Referred By: ${c.ref_company_name || c.referred_by?.name || c.referred_by_name}${c.ref_type ? ` • ${c.ref_type}` : ''}${c.ref_person_name ? ` • ${c.ref_person_name}` : ''}${c.ref_person_designation ? ` (${c.ref_person_designation})` : ''}`}
                          >
                            Ref: {c.ref_company_name || c.referred_by?.name || c.referred_by_name}
                            {c.ref_type ? ` • ${c.ref_type}` : ''}
                            {c.ref_person_name ? ` (${c.ref_person_name})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="card-header-right-dock">
                      <span className="card-booking-badge font-mono" title={`${c.bookingCount || 0} Bookings`}>
                        <Boxes size={12} />
                        <span>{c.bookingCount || 0}</span>
                      </span>
                    </div>
                  </div>

                  {/* Card Body Grid / Sections */}
                  <div className="card-body-specs">
                    {/* Row 1: Contact Details */}
                    <div className="card-spec-section">
                      <div className="card-section-label">Contact Details</div>
                      <div className="card-contact-details">
                        <div className="card-contact-person">
                          <User size={12} className="card-icon-user" />
                          <span className="font-bold">{c.contact_person || 'Representative N/A'}</span>
                        </div>
                        <div className="card-contact-sub-items">
                          {(c.contact_no || c.phone) && (
                            <span className="card-contact-phone font-mono">
                              <Phone size={11} className="contact-icon-phone" />
                              <span>{c.contact_no || c.phone}</span>
                            </span>
                          )}
                          {c.email && (
                            <span className="card-contact-email" title={c.email}>
                              <Mail size={11} className="contact-icon-mail" />
                              <span>{c.email}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Tax & Compliance (GSTIN, PAN, TDS, State Code) */}
                    <div className="card-spec-section">
                      <div className="card-section-label">GSTIN & Tax Compliance</div>
                      <div className="card-tax-row">
                        {c.gstin ? (
                          <div className="gstin-capsule-wrap card-gstin-capsule">
                            <span className="gstin-code-text font-mono font-bold">
                              {c.gstin}
                            </span>
                            <button
                              type="button"
                              className="btn-copy-mini"
                              onClick={(e) => handleCopyGst(c.gstin, c._id, e)}
                              title="Copy GSTIN"
                            >
                              {isGstCopied ? (
                                <Check size={12} color="#16A34A" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="badge-exempt">GST Unregistered</span>
                        )}

                        <div className="card-tax-sub-badges">
                          {c.pan_no && (
                            <span className="pan-number-sub font-mono">PAN: {c.pan_no}</span>
                          )}
                          {c.tds && (
                            <span className="tds-badge font-mono">TDS: {c.tds}</span>
                          )}
                          {c.state_code && (
                            <span className="state-code-badge font-mono">
                              Code: {c.state_code}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Financial Balances */}
                    <div className="card-financials-dock">
                      <div className="financial-sub-col">
                        <span className="fin-label">Opening Bal (Cr)</span>
                        <span className="fin-amount font-mono">
                          ₹{(Number(c.opening_balance_cr) || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                      <div className="financial-sub-col align-right">
                        <span className="fin-label">Ledger Setup</span>
                        {c.opening_balance_bills && c.opening_balance_bills.length > 0 ? (
                          <span className="bills-count-sub font-mono">
                            <FileText size={10} />
                            <span>{c.opening_balance_bills.length} bills</span>
                          </span>
                        ) : (
                          <span className="direct-ledger-sub text-muted">Direct</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Status Pill + Full Actions Suite (View/Seen, Edit, Delete) */}
                  <div className="card-footer-dock" onClick={(e) => e.stopPropagation()}>
                    <span className={`subtext-pill ${c.isActive ? 'pill-green' : 'pill-orange'}`}>
                      <span className={`pill-dot ${c.isActive ? 'dot-green' : 'dot-orange'}`} />
                      <span>{c.isActive ? 'Active' : 'Inactive'}</span>
                    </span>

                    <div className="row-actions-group">
                      <button
                        type="button"
                        className="btn-action-icon action-view"
                        onClick={(e) => handleDownloadKycPdf(c, e)}
                        title="Download KYC Form PDF"
                      >
                        <Download size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn-action-icon action-view"
                        onClick={() => handleOpenDrawer(c)}
                        title="View Profile (Seen)"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn-action-icon action-edit"
                        onClick={(e) => handleOpenEditModal(c, e)}
                        title="Edit Customer"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        type="button"
                        className={`btn-action-icon ${c.isActive ? 'action-delete' : 'action-activate'}`}
                        onClick={(e) => handleToggleStatus(c, e)}
                        title={c.isActive ? 'Deactivate Customer' : 'Activate Customer'}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── CUSTOMER FORM MODAL (WHERE ALL 14+ ERP FIELDS LIVE) ── */}
        <CustomerFormModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          customerToEdit={customerToEdit}
          onSuccess={() => {
            loadCustomers();
            loadStats();
          }}
        />

        {/* ── CUSTOMER DETAILS DRAWER ── */}
        <CustomerDetailsDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          customerId={drawerCustomerId}
          onEdit={(cust) => {
            handleOpenEditModal(cust);
          }}
        />
      </div>
    </AppLayout>
  );
};

export default CustomersPage;
