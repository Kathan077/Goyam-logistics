import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit3,
  Trash2,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Package,
  Building2,
  Ship
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import inquiryService from '../../services/inquiry.service';
import { useAuth } from '../../context/AuthContext';
import { getFinancialYearOptions } from '../../utils/financialYear';
import InquiryFormModal from './InquiryFormModal';
import InquiryInspectModal from './InquiryInspectModal';
import '../bookings/booking.css';
import '../opsModules.css';

const STATUS_PILLS = ['ALL', 'Open', 'Quoted', 'Converted', 'Closed'];

export const InquiriesPage = () => {
  const { activeCompany } = useAuth();

  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    total: 0,
    open: 0,
    quoted: 0,
    converted: 0,
    chaCount: 0,
    forwarderCount: 0,
  });

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSource, setSelectedSource] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedOpType, setSelectedOpType] = useState('ALL');
  const [selectedFinYear, setSelectedFinYear] = useState('ALL');

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInquiry, setEditingInquiry] = useState(null);
  const [inspectInquiry, setInspectInquiry] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        company: activeCompany?._id,
        inquiry_source: selectedSource === 'ALL' ? undefined : selectedSource,
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        operation_type: selectedOpType === 'ALL' ? undefined : selectedOpType,
        financial_year: selectedFinYear === 'ALL' ? undefined : selectedFinYear,
        search: debouncedSearch.trim() || undefined,
      };
      const [listRes, statsRes] = await Promise.all([
        inquiryService.getInquiries(params),
        inquiryService.getInquiryStats({ company: activeCompany?._id }).catch(() => null),
      ]);
      const rows = Array.isArray(listRes?.data) ? listRes.data : [];
      setInquiries(rows);
      if (statsRes?.data) {
        setStats(statsRes.data);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load inquiries.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, selectedSource, selectedStatus, selectedOpType, selectedFinYear, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = async (inq) => {
    if (!window.confirm(`Delete Inquiry ${inq.inquiry_no}?`)) return;
    try {
      await inquiryService.deleteInquiry(inq._id);
      loadData();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to delete inquiry.');
    }
  };

  return (
    <AppLayout title="Inquiry Management" breadcrumb="Operations / Trade Inquiries">
      <div className="bookings-page-shell">
        {/* Header Bar */}
        <div className="bookings-action-header">
          <div className="header-meta-left">
            <div className="bookings-header-icon-box" style={{ background: '#EFF6FF', color: '#0C3866' }}>
              <ClipboardList size={24} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span className="crumb-root">Operations</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Inquiries</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Trade Inquiries</h1>
                <span className="bookings-count-pill font-mono">{stats.total || inquiries.length} Total</span>
              </div>
              <p className="bookings-header-subtitle">
                Lead &amp; Quotation Tracking by Source (<strong>CHA</strong> / <strong>Forwarder</strong>) &bull; {activeCompany?.name || 'All Companies'}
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
                setEditingInquiry(null);
                setIsFormOpen(true);
              }}
            >
              <Plus size={16} />
              <span>New Inquiry</span>
            </button>
          </div>
        </div>

        {/* KPI Ribbon */}
        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange"><ClipboardList size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Inquiries</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.total}</h3></div>
              <span className="kpi-footer-sub">Open: {stats.open} &bull; Quoted: {stats.quoted}</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue"><Building2 size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">CHA Source Leads</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.chaCount}</h3></div>
              <span className="kpi-footer-sub">Custom House Agent Referrals</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#F3E8FF', color: '#7C3AED' }}><Ship size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Forwarder Leads</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.forwarderCount}</h3></div>
              <span className="kpi-footer-sub">Freight Forwarder Inquiries</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#ECFDF5', color: '#059669' }}><CheckCircle2 size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Converted to Booking</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.converted}</h3></div>
              <span className="kpi-footer-sub">Confirmed Operational Orders</span>
            </div>
          </div>
        </div>

        {/* Filter Dock */}
        <div className="bookings-toolbar-card">
          <div className="search-input-wrapper">
            <Search size={17} className="search-icon" />
            <input
              type="text"
              className="bookings-search-input"
              placeholder="Search Inquiry #, Customer, CHA / Forwarder, Pickup/Drop..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button type="button" className="btn-clear-search" onClick={() => setSearchTerm('')}>
                Clear
              </button>
            )}
          </div>

          <select
            className="ops-filter-select"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            title="Filter by Inquiry Source (CHA or Forwarder)"
          >
            <option value="ALL">All Sources (CHA / Fwd)</option>
            <option value="CHA">Source: CHA</option>
            <option value="Forwarder">Source: Forwarder</option>
          </select>

          <select
            className="ops-filter-select"
            value={selectedOpType}
            onChange={(e) => setSelectedOpType(e.target.value)}
          >
            <option value="ALL">All Ops</option>
            <option value="Export">Export</option>
            <option value="Import">Import</option>
          </select>

          <select
            className="ops-filter-select font-mono"
            value={selectedFinYear}
            onChange={(e) => setSelectedFinYear(e.target.value)}
          >
            <option value="ALL">All FY</option>
            {getFinancialYearOptions(selectedFinYear === 'ALL' ? '' : selectedFinYear).map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <div className="status-filter-pills">
            {STATUS_PILLS.map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill-btn ${selectedStatus === st ? 'active' : ''}`}
                onClick={() => setSelectedStatus(st)}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>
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
                  <th>Inquiry # &amp; Date</th>
                  <th>Inquiry Source (CHA / Forwarder)</th>
                  <th>Customer / Shipper</th>
                  <th>Route &amp; Operation</th>
                  <th>Container &amp; Quote</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#94A3B8' }}>
                      Loading inquiries...
                    </td>
                  </tr>
                ) : inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#64748B' }}>
                      No inquiries found. Click <strong>+ New Inquiry</strong> to log a CHA or Forwarder lead.
                    </td>
                  </tr>
                ) : (
                  inquiries.map((inq) => {
                    const isCHA = inq.inquiry_source === 'CHA';
                    return (
                      <tr key={inq._id} className="booking-row">
                        <td>
                          <div
                            className="font-mono font-bold"
                            style={{ color: '#0C3866', cursor: 'pointer' }}
                            onClick={() => setInspectInquiry(inq)}
                          >
                            {inq.inquiry_no}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '2px' }}>
                            {inq.inquiry_date ? new Date(inq.inquiry_date).toLocaleDateString('en-IN') : ''} &bull; FY {inq.financial_year}
                          </div>
                        </td>

                        <td>
                          <span className={`ops-status-pill ${isCHA ? 'is-blue' : 'is-purple'}`}>
                            {inq.inquiry_source}
                          </span>
                          {inq.source_name && (
                            <div style={{ fontSize: '0.77rem', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                              {inq.source_name}
                            </div>
                          )}
                          {inq.source_contact && (
                            <div style={{ fontSize: '0.71rem', color: '#64748B' }}>{inq.source_contact}</div>
                          )}
                        </td>

                        <td>
                          <div style={{ fontWeight: 700, color: '#0F172A' }}>{inq.customer_name}</div>
                          {inq.commodity && <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '2px' }}>{inq.commodity}</div>}
                        </td>

                        <td>
                          <span className={`ops-status-pill ${inq.operation_type === 'Import' ? 'is-blue' : 'is-amber'}`}>
                            {inq.operation_type}
                          </span>
                          <div style={{ fontSize: '0.77rem', color: '#334155', marginTop: '4px' }}>
                            {inq.pickup_location || 'Pickup TBD'} <ArrowRight size={11} style={{ display: 'inline' }} /> {inq.drop_location || 'Drop TBD'}
                          </div>
                        </td>

                        <td>
                          <div className="font-mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                            {inq.container_quantity || 1} × {inq.container_size} {inq.container_type} ({inq.container_category})
                          </div>
                          <div className="font-mono" style={{ fontSize: '0.82rem', color: '#059669', fontWeight: 800, marginTop: '2px' }}>
                            ₹{(Number(inq.rate_quoted) || 0).toLocaleString('en-IN')}
                          </div>
                        </td>

                        <td>
                          <span className={`ops-status-pill ${inq.status === 'Converted' ? 'is-green' : inq.status === 'Quoted' ? 'is-amber' : 'is-blue'}`}>
                            {inq.status}
                          </span>
                          {inq.linked_booking_no && (
                            <div className="font-mono" style={{ fontSize: '0.71rem', color: '#0284C7', fontWeight: 700, marginTop: '3px' }}>
                              <Package size={10} style={{ display: 'inline', marginRight: '3px' }} />
                              {inq.linked_booking_no}
                            </div>
                          )}
                        </td>

                        <td>
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="ops-action-btn"
                              title="View Inquiry & Source Details"
                              onClick={() => setInspectInquiry(inq)}
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              className="ops-action-btn is-primary"
                              title="Edit Inquiry"
                              onClick={() => {
                                setEditingInquiry(inq);
                                setIsFormOpen(true);
                              }}
                            >
                              <Edit3 size={14} />
                            </button>
                            {inq.status !== 'Converted' && (
                              <button
                                type="button"
                                className="ops-action-btn is-danger"
                                title="Delete Inquiry"
                                onClick={() => handleDelete(inq)}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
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
      </div>

      <InquiryFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingInquiry={editingInquiry}
        onSaved={loadData}
      />

      <InquiryInspectModal
        inquiry={inspectInquiry}
        onClose={() => setInspectInquiry(null)}
        onEdit={(inq) => {
          setEditingInquiry(inq);
          setIsFormOpen(true);
        }}
        onConverted={loadData}
      />
    </AppLayout>
  );
};

export default InquiriesPage;

