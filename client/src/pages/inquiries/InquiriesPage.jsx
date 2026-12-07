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
  Ship,
  Download,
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
  const [selectedGaugeType, setSelectedGaugeType] = useState('ALL');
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
        gauge_type: selectedGaugeType === 'ALL' ? undefined : selectedGaugeType,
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
  }, [activeCompany?._id, selectedSource, selectedStatus, selectedOpType, selectedGaugeType, selectedFinYear, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = async (inq) => {
    const code = inq.quotation_no || inq.inquiry_no;
    if (!window.confirm(`Delete Quotation / Inquiry ${code}?`)) return;
    try {
      await inquiryService.deleteInquiry(inq._id);
      loadData();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to delete inquiry.');
    }
  };

  const handleDownloadQuotationPdf = async (inq) => {
    try {
      const blob = await inquiryService.downloadQuotationPdf(inq._id);
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Quotation_${(inq.quotation_no || inq.inquiry_no || 'QT').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.message || 'Failed to download Quotation PDF.');
    }
  };

  return (
    <AppLayout title="Quotations & Enquiries" breadcrumb="Operations / Quotations & Enquiries">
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
                <span className="crumb-badge">Quotations &amp; Enquiries</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Quotations &amp; Trade Enquiries</h1>
                <span className="bookings-count-pill font-mono">{stats.total || inquiries.length} Total</span>
              </div>
              <p className="bookings-header-subtitle">
                Auto-Numbered Quotes &bull; <strong>CHA</strong> / <strong>Forwarder</strong> / <strong>Direct</strong> / <strong>Other Entity</strong> &bull; {activeCompany?.name || 'All Companies'}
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
              <span>New Quotation</span>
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
            title="Filter by Source"
          >
            <option value="ALL">All Sources</option>
            <option value="CHA">Source: CHA</option>
            <option value="Forwarder">Source: Forwarder</option>
            <option value="Direct Customer">Direct Customer</option>
            <option value="Other Entity">Other Entity / State</option>
          </select>

          <select
            className="ops-filter-select"
            value={selectedOpType}
            onChange={(e) => setSelectedOpType(e.target.value)}
          >
            <option value="ALL">All Ops</option>
            <option value="Export">Export</option>
            <option value="Import">Import</option>
            <option value="Domestic">Domestic</option>
          </select>

          <select
            className="ops-filter-select"
            value={selectedGaugeType}
            onChange={(e) => setSelectedGaugeType(e.target.value)}
          >
            <option value="ALL">All Gauge</option>
            <option value="In-Gauge">In-Gauge</option>
            <option value="Out-of-Gauge">Out-of-Gauge (OOG)</option>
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
                  <th>Quotation # &amp; Date</th>
                  <th>Source &amp; Mobile</th>
                  <th>Customer / Shipper</th>
                  <th>4-Stage Route &amp; Gauge</th>
                  <th>Cargo, Dimensions &amp; Quote</th>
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
                    const isOOG = inq.gauge_type === 'Out-of-Gauge';
                    const cLines = Array.isArray(inq.container_lines) && inq.container_lines.length > 0
                      ? inq.container_lines
                      : [{
                          container_size: inq.container_size || '20 ft',
                          container_type: inq.container_type || 'Dry',
                          quantity: inq.container_quantity || 1,
                          is_loose: inq.is_loose,
                          length: inq.cargo_length,
                          width: inq.cargo_width,
                          height: inq.cargo_height,
                          dimension_unit: inq.dimension_unit || 'ft',
                        }];
                    const dimRow = cLines.find((r) => (Number(r.length) || 0) > 0 || (Number(r.width) || 0) > 0 || (Number(r.height) || 0) > 0);
                    return (
                      <tr key={inq._id} className="booking-row">
                        <td>
                          <div
                            className="font-mono font-bold"
                            style={{ color: '#0C3866', cursor: 'pointer' }}
                            onClick={() => setInspectInquiry(inq)}
                          >
                            {inq.quotation_no || inq.inquiry_no}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '2px' }}>
                            {inq.inquiry_date ? new Date(inq.inquiry_date).toLocaleDateString('en-IN') : ''} &bull; FY {inq.financial_year}
                          </div>
                        </td>

                        <td>
                          <span className={`ops-status-pill ${isCHA ? 'is-blue' : inq.inquiry_source === 'Direct Customer' ? 'is-green' : inq.inquiry_source === 'Other Entity' ? 'is-amber' : 'is-purple'}`}>
                            {inq.inquiry_source}{inq.source_entity_type ? ` • ${inq.source_entity_type}` : ''}
                          </span>
                          {inq.source_name && (
                            <div style={{ fontSize: '0.77rem', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                              {inq.source_name}
                            </div>
                          )}
                          {(inq.source_mobile || inq.source_contact || inq.source_state) && (
                            <div style={{ fontSize: '0.71rem', color: '#64748B' }}>
                              {[inq.source_mobile || inq.source_contact, inq.source_state].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </td>

                        <td>
                          <div style={{ fontWeight: 700, color: '#0F172A' }}>{inq.customer_name}</div>
                          {inq.customer_mobile && (
                            <div className="font-mono" style={{ fontSize: '0.71rem', color: '#475569' }}>{inq.customer_mobile}</div>
                          )}
                          {inq.commodity && <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '2px' }}>{inq.commodity}</div>}
                        </td>

                        <td>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            <span className={`ops-status-pill ${inq.operation_type === 'Import' ? 'is-blue' : inq.operation_type === 'Domestic' ? 'is-green' : 'is-amber'}`}>
                              {inq.operation_type}
                            </span>
                            <span className={`ops-status-pill ${isOOG ? 'is-danger' : 'is-green'}`} style={isOOG ? { background: '#FEE2E2', color: '#B91C1C' } : undefined}>
                              {isOOG ? 'OOG' : 'In-Gauge'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#334155', marginTop: '4px' }}>
                            {inq.empty_start_location ? `${inq.empty_start_location} → ` : ''}
                            {inq.loaded_pickup_location || inq.pickup_location || 'Pickup TBD'} <ArrowRight size={11} style={{ display: 'inline' }} /> {inq.loaded_container_drop_location || inq.drop_location || 'Drop TBD'}
                          </div>
                        </td>

                        <td>
                          <div className="font-mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                            {cLines.map((l) => `${l.quantity || 1}×${l.container_size === 'Other' && l.custom_size ? l.custom_size : l.container_size}`).join(', ')}
                          </div>
                          {dimRow && (
                            <div className="font-mono" style={{ fontSize: '0.71rem', color: '#B45309', fontWeight: 700, marginTop: '2px' }}>
                              Dim: {dimRow.length || 0}×{dimRow.width || 0}×{dimRow.height || 0} {dimRow.dimension_unit || 'ft'}
                            </div>
                          )}
                          <div className="font-mono" style={{ fontSize: '0.82rem', color: '#059669', fontWeight: 800, marginTop: '2px' }}>
                            ₹{(Number(inq.total_charges) || Number(inq.rate_quoted) || 0).toLocaleString('en-IN')}
                            {Array.isArray(inq.charges) && inq.charges.length > 0 && (
                              <span style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: 600, marginLeft: '4px' }}>
                                ({inq.charges.length} chg)
                              </span>
                            )}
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
                              title="View Quotation Details"
                              onClick={() => setInspectInquiry(inq)}
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              className="ops-action-btn"
                              title="Download Quotation PDF"
                              onClick={() => handleDownloadQuotationPdf(inq)}
                            >
                              <Download size={14} />
                            </button>
                            <button
                              type="button"
                              className="ops-action-btn is-primary"
                              title="Edit Quotation"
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
                                title="Delete Quotation"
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

