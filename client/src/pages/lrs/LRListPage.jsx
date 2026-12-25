import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Search,
  RefreshCw,
  Calendar,
  Clock,
  ArrowRight,
  Truck,
  User,
  Boxes,
  CheckCircle2,
  AlertCircle,
  Download,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  Package,
  Check,
  Copy,
  Plus,
  Receipt,
  Fuel,
  Eye,
  ChevronDown,
  ChevronUp,
  Building2,
  Edit3,
  X
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import lrService from '../../services/lr.service';
import { useAuth } from '../../context/AuthContext';
import LRStatusModal from './LRStatusModal';
import PODUploadModal from './PODUploadModal';
import CreateLRModal from './CreateLRModal';
import LRInspectModal from './LRInspectModal';
import { getFinancialYearOptions } from '../../utils/financialYear';
import FieldHelp from '../../components/common/FieldHelp';
import './lr.css';

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All LRs' },
  { value: 'Created', label: 'Created' },
  { value: 'Loaded', label: 'Loaded' },
  { value: 'In Transit', label: 'In Transit' },
  { value: 'Delivered', label: 'Delivered' },
  { value: 'Closed', label: 'Closed (POD)' },
  { value: 'Cancelled', label: 'Cancelled' }
];

const getInitials = (name) => {
  if (!name) return 'LR';
  const clean = String(name).trim().replace(/[^a-zA-Z0-9\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const LRListPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialSearchQuery = searchParams.get('search') || '';
  const { activeCompany, user } = useAuth();

  // State
  const [lrs, setLrs] = useState([]);
  const [stats, setStats] = useState({ total: 0, inTransit: 0, delivered: 0, closed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState(initialSearchQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearchQuery);
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedFinYear, setSelectedFinYear] = useState('ALL');
  const [selectedOpType, setSelectedOpType] = useState('ALL');
  const [selectedLRCategory, setSelectedLRCategory] = useState('ALL');
  const [selectedAllocStatus, setSelectedAllocStatus] = useState('ALL');
  const [selectedContCategory, setSelectedContCategory] = useState('ALL');

  // Pagination
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [totalLrs, setTotalLrs] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Modals & Active LR
  const [statusModalLR, setStatusModalLR] = useState(null);
  const [podModalLR, setPodModalLR] = useState(null);
  const [inspectLR, setInspectLR] = useState(null);
  const [editingLR, setEditingLR] = useState(null);
  const [expandedLrId, setExpandedLrId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Debounce Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleCopy = (text, id, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Load LRs from Backend
  const loadLRs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        financial_year: selectedFinYear === 'ALL' ? undefined : selectedFinYear,
        operation_type: selectedOpType === 'ALL' ? undefined : selectedOpType,
        lr_category: selectedLRCategory === 'ALL' ? undefined : selectedLRCategory,
        allocation_status: selectedAllocStatus === 'ALL' ? undefined : selectedAllocStatus,
        container_category: selectedContCategory === 'ALL' ? undefined : selectedContCategory,
        search: debouncedSearch.trim() || undefined,
        company: activeCompany?._id,
      };

      const [res, statsRes] = await Promise.all([
        lrService.getLRs(params),
        lrService.getLRStats(activeCompany?._id ? { company: activeCompany._id } : {}).catch(() => null)
      ]);

      const lrList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.lrs)
        ? res.data.lrs
        : Array.isArray(res?.lrs)
        ? res.lrs
        : [];

      const total =
        res?.meta?.pagination?.total ??
        res?.data?.total ??
        res?.total ??
        lrList.length;

      const totalPgs =
        res?.meta?.pagination?.totalPages ??
        res?.data?.totalPages ??
        res?.totalPages ??
        (Math.ceil(total / limit) || 1);

      setLrs(lrList);
      setTotalLrs(total);
      setTotalPages(totalPgs);

      if (statsRes?.data) {
        setStats({
          total: statsRes.data.total_lrs || statsRes.data.total || total,
          inTransit: statsRes.data.in_transit_lrs || statsRes.data.inTransit || 0,
          delivered: statsRes.data.delivered_lrs || statsRes.data.delivered || 0,
          closed: statsRes.data.closed_lrs || statsRes.data.closed || 0,
        });
      } else {
        setStats({
          total,
          inTransit: lrList.filter((l) => l.status === 'In Transit').length,
          delivered: lrList.filter((l) => l.status === 'Delivered').length,
          closed: lrList.filter((l) => l.status === 'Closed').length,
        });
      }
    } catch (err) {
      console.error('Error fetching LRs:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load Lorry Receipts.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, selectedStatus, selectedFinYear, selectedOpType, selectedLRCategory, selectedAllocStatus, selectedContCategory, debouncedSearch, activeCompany]);

  useEffect(() => {
    loadLRs();
  }, [loadLRs]);

  // Handle PDF Download (Company vs Driver copy per SRS Section 4.7)
  const handleDownloadPDF = async (lr, copyType) => {
    const key = `${lr._id}-${copyType}`;
    try {
      setDownloadingId(key);
      const res = await lrService.downloadPdf(lr._id, copyType);
      const blob = new Blob([res.data || res], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${lr.lr_no}_${copyType}_COPY.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(`Error downloading ${copyType} PDF:`, err);
      alert(`Could not generate ${copyType} PDF copy. Please try again.`);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <AppLayout>
      <div className="lr-page-container">
        {/* ── 1. PAGE HERO HEADER ── */}
        <div className="lr-hero-header">
          <div className="lr-title-cluster">
            <div className="lr-header-icon-box">
              <FileText size={24} />
            </div>
            <div>
              <h1 className="lr-page-title">
                Lorry Receipts &amp; Trip Dispatch (LR){' '}
                <FieldHelp text="An LR (Lorry Receipt) is the official trip manifest and consignment note issued when a truck is dispatched." />
              </h1>
              <p className="lr-page-subtitle">
                Operational trip manifests, container billing, high-speed PDF copies &amp; POD fulfillment
              </p>
            </div>
          </div>

          <div className="lr-header-actions">
            <button
              type="button"
              className="btn-create-lr-primary"
              onClick={() => setIsCreateModalOpen(true)}
              title="Dispatch New Truck & Create LR (Popup Form)"
            >
              <Plus size={16} strokeWidth={3} />
              <span>Create New LR</span>
            </button>

            <button
              type="button"
              className="btn-lr-refresh"
              onClick={loadLRs}
              title="Refresh LRs list"
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-lr-to-bookings"
              onClick={() => navigate('/bookings')}
              title="Navigate to Bookings Dashboard"
            >
              <Package size={14} />
              <span>Bookings</span>
            </button>
          </div>
        </div>

        {/* ── 2. EXECUTIVE 4-METRIC KPI CARDS ── */}
        <div className="lr-kpi-grid">
          <div className="lr-kpi-card kpi-total">
            <div className="kpi-top">
              <span className="kpi-title">Total Active LRs <FieldHelp text="Total number of Lorry Receipts (trip manifests) matching your current view." /></span>
              <div className="kpi-icon-pill">
                <FileText size={15} />
              </div>
            </div>
            <div className="kpi-value-row">
              <span className="kpi-val font-mono">{stats.total}</span>
              <span className="kpi-badge">All Trips</span>
            </div>
            <span className="kpi-sub">Across active customer bookings</span>
          </div>

          <div className="lr-kpi-card kpi-transit">
            <div className="kpi-top">
              <span className="kpi-title">In Transit (Dispatched) <FieldHelp text="Trucks currently dispatched on the highway and not yet marked Delivered." /></span>
              <div className="kpi-icon-pill">
                <Truck size={15} />
              </div>
            </div>
            <div className="kpi-value-row">
              <span className="kpi-val font-mono">{stats.inTransit}</span>
              <span className="kpi-badge">On Road</span>
            </div>
            <span className="kpi-sub">Vehicles currently on highway</span>
          </div>

          <div className="lr-kpi-card kpi-pod">
            <div className="kpi-top">
              <span className="kpi-title">Delivered (Awaiting POD) <FieldHelp text="Cargo delivered at destination, waiting for signed Proof of Delivery (POD) upload." /></span>
              <div className="kpi-icon-pill">
                <Clock size={15} />
              </div>
            </div>
            <div className="kpi-value-row">
              <span className="kpi-val font-mono">{stats.delivered}</span>
              <span className="kpi-badge">POD Pending</span>
            </div>
            <span className="kpi-sub">Requires signed consignee receipt</span>
          </div>

          <div className="lr-kpi-card kpi-closed">
            <div className="kpi-top">
              <span className="kpi-title">Closed &amp; Settled <FieldHelp text="Completed trips with signed POD uploaded and freight charges finalized." /></span>
              <div className="kpi-icon-pill">
                <CheckCircle2 size={15} />
              </div>
            </div>
            <div className="kpi-value-row">
              <span className="kpi-val font-mono">{stats.closed}</span>
              <span className="kpi-badge">Completed</span>
            </div>
            <span className="kpi-sub">POD uploaded &amp; freight finalized</span>
          </div>
        </div>

        {/* ── 3. FILTER & SEARCH DOCK (PRO 2-ROW SEGMENTED DOCK) ── */}
        <div className="lr-filter-dock">
          <div className="lr-toolbar-top">
            <div className="lr-search-input-wrap">
              <Search size={16} color="#64748B" />
              <input
                type="text"
                className="lr-search-input"
                placeholder="Search by LR #, Booking #, Truck #, Container #, Driver, Pickup/Drop..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="lr-toolbar-selects">
              <select
                className="lr-filter-select font-mono"
                value={selectedFinYear}
                onChange={(e) => {
                  setSelectedFinYear(e.target.value);
                  setPage(1);
                }}
                title="Filter by Financial Year"
              >
                <option value="ALL">All Fin. Years</option>
                {getFinancialYearOptions(selectedFinYear === 'ALL' ? '' : selectedFinYear).map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <select
                className="lr-filter-select"
                value={selectedOpType}
                onChange={(e) => {
                  setSelectedOpType(e.target.value);
                  setPage(1);
                }}
                title="Filter by Import (BE) or Export (SB)"
              >
                <option value="ALL">All Ops (BE/SB/DOM)</option>
                <option value="Export">Export (SB)</option>
                <option value="Import">Import (BE)</option>
                <option value="Domestic">Domestic (INV/E-Way)</option>
              </select>

              <select
                className="lr-filter-select"
                value={selectedAllocStatus}
                onChange={(e) => {
                  setSelectedAllocStatus(e.target.value);
                  setPage(1);
                }}
                title="Filter by Container Allocation Status"
              >
                <option value="ALL">All Alloc.</option>
                <option value="Pending">⏳ Pending Cont.</option>
                <option value="Allocated">✓ Allocated</option>
              </select>

              <select
                className="lr-filter-select"
                value={selectedContCategory}
                onChange={(e) => {
                  setSelectedContCategory(e.target.value);
                  setPage(1);
                }}
                title="Filter by Container Category (EX Empty / IMP Loaded)"
              >
                <option value="ALL">All EX / IMP</option>
                <option value="IMP">IMP (Loaded)</option>
                <option value="EX">EX (Empty)</option>
              </select>

              <select
                className="lr-filter-select"
                value={selectedLRCategory}
                onChange={(e) => {
                  setSelectedLRCategory(e.target.value);
                  setPage(1);
                }}
                title="Filter by LR Category (Standard / Shifter / Purchase / Hiring)"
              >
                <option value="ALL">All LR Types</option>
                <option value="Standard">Standard LR</option>
                <option value="Shifter LR">Shifter LR</option>
                <option value="Purchase LR">Purchase LR</option>
                <option value="Hiring LR">Hiring LR</option>
              </select>
              <FieldHelp text="Filter LRs by Financial Year, Operation Type (SB = Export, BE = Import, DOM = Domestic), Container Allocation, Category (EX = Empty, IMP = Loaded), and LR Type (Standard, Shifter, Purchase, Hiring)." />
            </div>
          </div>

          <div className="lr-toolbar-bottom">
            <div className="lr-status-pills">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`btn-filter-pill ${selectedStatus === f.value ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedStatus(f.value);
                    setPage(1);
                  }}
                >
                  {f.label}
                </button>
              ))}
              <FieldHelp text="Filter LRs by trip lifecycle stage: Created → Loaded → In Transit → Delivered → Closed (POD) or Cancelled." />
            </div>

            {(selectedStatus !== 'ALL' ||
              selectedFinYear !== 'ALL' ||
              selectedOpType !== 'ALL' ||
              selectedAllocStatus !== 'ALL' ||
              selectedContCategory !== 'ALL' ||
              selectedLRCategory !== 'ALL' ||
              searchTerm) && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedStatus('ALL');
                  setSelectedFinYear('ALL');
                  setSelectedOpType('ALL');
                  setSelectedAllocStatus('ALL');
                  setSelectedContCategory('ALL');
                  setSelectedLRCategory('ALL');
                  setPage(1);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #FED7AA',
                  background: '#FFF7ED',
                  color: '#EA580C',
                  fontSize: '0.75rem',
                  fontWeight: 750,
                  cursor: 'pointer'
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* ── 4. ENTERPRISE DATA TABLE (COLLISION-PROOF PRO LEVEL) ── */}
        <div className="lr-table-card">
          {error && (
            <div className="lr-error-banner" style={{ margin: '14px' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="lr-table-wrapper">
            <table className="lr-data-table">
              <thead>
                <tr>
                  <th className="lr-col-code">LR &amp; Booking <FieldHelp text="Unique LR serial number, revision tag, and linked Booking reference." /></th>
                  <th className="lr-col-customer">Customer &amp; Commercial <FieldHelp text="Account customer, Consignor (pickup), Consignee (delivery), and Billing Party." /></th>
                  <th className="lr-col-vehicle">Vehicle &amp; Driver <FieldHelp text="Assigned truck plate, trailer size, and driver contact details." /></th>
                  <th className="lr-col-container">Container &amp; Cargo <FieldHelp text="Container number, size/type, seal number, and cargo weight." /></th>
                  <th className="lr-col-route">Route &amp; Schedule <FieldHelp text="4-stage pickup/drop route, dispatch date, and transit status." /></th>
                  <th className="lr-col-freight">Freight &amp; Advances <FieldHelp text="Agreed truck freight, driver advance, diesel expense, and net balance." /></th>
                  <th className="lr-col-status text-center">Stage &amp; Audit <FieldHelp text="Current trip lifecycle stage (Created → Loaded → In Transit → Delivered → Closed)." /></th>
                  <th className="lr-col-actions text-center">Actions &amp; PDF <FieldHelp text="Inspect LR dossier, update trip stage, upload POD, edit, or download Company/Driver PDF." /></th>
                </tr>
              </thead>
              <tbody>
                {loading && lrs.length === 0 ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#94A3B8' }}>
                        Loading lorry receipts...
                      </td>
                    </tr>
                  ))
                ) : lrs.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '40px', textAlign: 'center' }}>
                      <FileText size={40} color="#CBD5E1" style={{ margin: '0 auto 10px auto', display: 'block' }} />
                      <h4 style={{ margin: '0 0 4px 0', color: '#0F172A' }}>No Lorry Receipts found</h4>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B' }}>
                        {debouncedSearch
                          ? `No records matching "${debouncedSearch}". Try another keyword.`
                          : 'No LRs recorded yet. Create or dispatch an LR from the Bookings page.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  lrs.map((lr) => {
                    const primaryContainer = lr.containers?.[0] || {};
                    const totalSurcharges =
                      (parseFloat(lr.detention_charge) || 0) +
                      (parseFloat(lr.extra_charge) || 0) +
                      (parseFloat(lr.loading_charge) || 0) +
                      (parseFloat(lr.handling_charge) || 0) +
                      (parseFloat(lr.washing_charge) || 0) +
                      (parseFloat(lr.weighment_charge) || 0) +
                      (parseFloat(lr.repair_charge) || 0) +
                      (parseFloat(lr.kb_amount) || 0);

                    const netBal = Number(
                      lr.balance_freight !== undefined && lr.balance_freight !== null
                        ? lr.balance_freight
                        : Number(lr.truck_freight || lr.freight_amount || 0) -
                          Number(lr.driver_advance || 0) -
                          Number(lr.diesel_amount || 0)
                    );

                    const isExpanded = expandedLrId === lr._id;
                    const isDownloadingCompany = downloadingId === `${lr._id}-COMPANY`;
                    const isDownloadingDriver = downloadingId === `${lr._id}-DRIVER`;

                    return (
                      <React.Fragment key={lr._id}>
                        <tr className="lr-table-row">
                          {/* 1. LR & Booking */}
                          <td className="lr-col-code">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">LR Reference</span>
                                <div
                                  className="lr-code-capsule is-clickable"
                                  onClick={() => setInspectLR(lr)}
                                  title="Click to view full LR dossier"
                                >
                                  <span className="lr-num-text font-mono font-bold">#{lr.lr_no}</span>
                                  {(lr.is_revised || (Number(lr.revision_count) || 0) > 0) && (
                                    <span
                                      className="font-mono"
                                      style={{ fontSize: '0.62rem', background: '#FEF3C7', color: '#B45309', border: '1px solid #FDE68A', borderRadius: '4px', padding: '1px 5px', fontWeight: 800 }}
                                      title={`Revised ${lr.revision_count || 1} time(s) — Click LR to inspect edit history`}
                                    >
                                      RE-{lr.revision_count || 1}
                                    </span>
                                  )}
                                  {lr.lr_entry_no && (
                                    <span
                                      className="font-mono"
                                      style={{ fontSize: '0.64rem', background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0', borderRadius: '4px', padding: '1px 5px', fontWeight: 800 }}
                                      title="LR Entry Number"
                                    >
                                      {lr.lr_entry_no}
                                    </span>
                                  )}
                                  {lr.dispatch_office_name && (
                                    <span
                                      className="font-mono"
                                      style={{ fontSize: '0.6rem', background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', borderRadius: '4px', padding: '1px 5px', fontWeight: 700 }}
                                      title={`Dispatch / Cash Office: ${lr.dispatch_office_name}`}
                                    >
                                      {lr.dispatch_office_name.replace(' Office', '')}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className="lr-btn-copy-mini"
                                    onClick={(e) => handleCopy(lr.lr_no, lr._id, e)}
                                    title="Copy LR Number"
                                  >
                                    {copiedId === lr._id ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                                  </button>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Linked Booking</span>
                                {lr.booking_no ? (
                                  <div
                                    className="lr-booking-badge font-mono"
                                    onClick={() => navigate('/bookings')}
                                    title={`View Linked Booking: ${lr.booking_no}`}
                                  >
                                    <Package size={10} />
                                    <span>{lr.booking_no}</span>
                                  </div>
                                ) : (
                                  <span className="lr-pro-muted font-mono">Direct LR</span>
                                )}
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Dates, Category &amp; FY</span>
                                <div className="lr-tag-cluster font-mono">
                                  <span className="lr-tag tag-slate" title="LR Issue Date">
                                    <Calendar size={10} style={{ display: 'inline', marginRight: '3px' }} />
                                    LR:{lr.lr_date
                                      ? new Date(lr.lr_date).toLocaleDateString('en-IN', {
                                          day: '2-digit',
                                          month: 'short'
                                        })
                                      : 'Recent'}
                                  </span>
                                  {lr.loading_date && (
                                    <span className="lr-tag tag-amber" title="Actual Loading Date">
                                      Load:{new Date(lr.loading_date).toLocaleDateString('en-IN', {
                                        day: '2-digit',
                                        month: 'short'
                                      })}
                                    </span>
                                  )}
                                  {lr.lr_category && lr.lr_category !== 'Standard' && (
                                    <span
                                      className="lr-tag"
                                      style={{ background: '#F3E8FF', color: '#7E22CE', border: '1px solid #D8B4FE', fontWeight: 700 }}
                                      title={`LR Category: ${lr.lr_category}`}
                                    >
                                      {lr.lr_category}
                                    </span>
                                  )}
                                  {lr.financial_year && (
                                    <span className="lr-tag tag-slate" title="Financial Year">
                                      FY:{lr.financial_year}
                                    </span>
                                  )}
                                  {lr.book_type && (
                                    <span className="lr-tag tag-blue" title="Book Type">
                                      {lr.book_type}
                                    </span>
                                  )}
                                  {lr.operation_type && (
                                    <span
                                      className={`lr-tag ${lr.operation_type === 'Import' ? 'tag-blue' : lr.operation_type === 'Domestic' ? 'tag-emerald' : 'tag-amber'}`}
                                      title={lr.operation_type === 'Import' ? 'Import (BE - Bill of Entry)' : lr.operation_type === 'Domestic' ? 'Domestic Movement' : 'Export (SB - Shipping Bill)'}
                                    >
                                      {lr.operation_type === 'Import' ? 'IMP • BE' : lr.operation_type === 'Domestic' ? 'DOM' : 'EXP • SB'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Customer & Commercial Parties */}
                          <td className="lr-col-customer">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Customer / Account</span>
                                <div className="lr-customer-row">
                                  <div className="lr-avatar">
                                    {getInitials(lr.customer_name || lr.customer?.name || lr.consignor)}
                                  </div>
                                  <span
                                    className="lr-customer-name font-bold truncate"
                                    title={lr.customer_name || lr.customer?.name || lr.consignor}
                                  >
                                    {lr.customer_name || lr.customer?.name || lr.consignor || 'Goyam Client'}
                                  </span>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Consignor &rarr; Consignee</span>
                                <div className="lr-parties-flow">
                                  <div className="lr-party-line truncate" title={`Shipper: ${lr.consignor || 'Origin CFS'}`}>
                                    <span className="party-role">From:</span>
                                    <span className="party-val">{lr.consignor || 'Origin CFS'}</span>
                                  </div>
                                  <div className="lr-party-line truncate" title={`Consignee: ${lr.consignee || 'Consignee Plant'}`}>
                                    <span className="party-role">To:</span>
                                    <span className="party-val">{lr.consignee || 'Consignee Plant'}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Billing &amp; Invoicing</span>
                                <div className="lr-tag-cluster">
                                  {Boolean(lr.billing_party_name) ? (
                                    <span className="lr-tag tag-purple font-mono" title={`Billing: ${lr.billing_party_name}`}>
                                      <span className="pro-tag-icon">💳</span>
                                      <span className="pro-tag-text">{lr.billing_party_name}</span>
                                    </span>
                                  ) : (
                                    <span className="lr-tag tag-slate font-mono">
                                      <span className="pro-tag-text">Bill: Direct</span>
                                    </span>
                                  )}
                                  {Boolean(lr.commercial_doc_no || lr.be_invoice_no) && (() => {
                                    const isImp = lr.operation_type === 'Import' || String(lr.book_type || '').toLowerCase().includes('import');
                                    const isDom = lr.operation_type === 'Domestic' || String(lr.book_type || '').toLowerCase().includes('domestic');
                                    const docPrefix = isImp ? 'BE' : isDom ? 'DOM' : 'SB';
                                    const docVal = lr.commercial_doc_no || lr.be_invoice_no;
                                    return (
                                      <span
                                        className="lr-tag tag-amber font-mono"
                                        title={`${isImp ? 'BE (Bill of Entry)' : isDom ? 'Domestic Inv / E-Way' : 'SB (Shipping Bill)'}: ${docVal}`}
                                      >
                                        <span className="pro-tag-text">{docPrefix}:{docVal}</span>
                                      </span>
                                    );
                                  })()}
                                  {Boolean(Number(lr.declared_value) > 0) && (
                                    <span className="lr-tag tag-emerald font-mono" title="Declared Value">
                                      <span className="pro-tag-text">₹{Number(lr.declared_value).toLocaleString('en-IN')}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 3. Vehicle & Driver */}
                          <td className="lr-col-vehicle">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Vehicle &amp; Size</span>
                                <div className="lr-vehicle-box">
                                  <div className="hsrp-plate font-mono">
                                    <span className="ind-strip">IND</span>
                                    <span className="reg-text">{lr.vehicle_number || 'UNASSIGNED'}</span>
                                  </div>
                                  <span className="truck-class-badge">
                                    {lr.truck_size || primaryContainer.container_size || '20 ft'}
                                  </span>
                                  {lr.kyc_incomplete && (
                                    <span
                                      style={{
                                        background: '#FEE2E2',
                                        border: '1px solid #FCA5A5',
                                        color: '#B91C1C',
                                        fontSize: '0.62rem',
                                        fontWeight: 850,
                                        padding: '1px 6px',
                                        borderRadius: '6px',
                                        whiteSpace: 'nowrap',
                                      }}
                                      title={(lr.kyc_missing_items || []).join(', ')}
                                    >
                                      ⚠ KYC Pending
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Fleet Classification</span>
                                <div className="lr-tag-cluster">
                                  <span
                                    className={`lr-fleet-pill ${
                                      lr.vehicle_type?.toLowerCase() === 'market' ? 'is-market' : 'is-own'
                                    }`}
                                  >
                                    {lr.vehicle_type?.toLowerCase() === 'market' ? 'Market' : 'Own Fleet'}
                                  </span>
                                  {lr.transporter_name && (
                                    <span className="lr-transporter-sub truncate" title={lr.transporter_name}>
                                      {lr.transporter_name}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Driver &amp; Contact</span>
                                <div className="lr-driver-block font-mono" title={`${lr.driver_name || 'Driver'} (${lr.driver_mobile || 'No Mobile'})`}>
                                  <div className="lr-driver-name truncate">
                                    <User size={10} className="lr-sub-icon" />
                                    <span>{lr.driver_name || 'Driver'}</span>
                                  </div>
                                  {lr.driver_mobile && (
                                    <a href={`tel:${lr.driver_mobile}`} className="lr-driver-phone truncate">
                                      ({lr.driver_mobile})
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 4. Container & Cargo */}
                          <td className="lr-col-container">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Container Plate</span>
                                {primaryContainer.container_no ? (
                                  <div className="container-badge-wrap font-mono">
                                    <Boxes size={11} />
                                    <span className="container-code truncate">{primaryContainer.container_no}</span>
                                    <span className="iso-badge" style={{ background: '#DCFCE7', color: '#15803D' }}>ALLOC</span>
                                  </div>
                                ) : (
                                  <span
                                    className="lr-tag tag-amber font-mono"
                                    style={{ width: 'fit-content', fontWeight: 800 }}
                                    title="Container number awaited — click Edit to allocate"
                                  >
                                    ⏳ Pending Alloc.
                                  </span>
                                )}
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Cat, Seal &amp; Specs</span>
                                <div className="cargo-meta-specs font-mono">
                                  {(() => {
                                    const cat = primaryContainer.container_category || lr.container_category || 'IMP';
                                    return (
                                      <span
                                        className={`lr-tag ${cat === 'EX' ? 'tag-slate' : 'tag-blue'}`}
                                        title={cat === 'EX' ? 'EX = Empty Container' : 'IMP = Loaded Container'}
                                      >
                                        {cat === 'EX' ? 'EX (Empty)' : 'IMP (Loaded)'}
                                      </span>
                                    );
                                  })()}
                                  {(primaryContainer.seal_no || lr.shipping_line_seal_no) && (
                                    <span
                                      className="seal-tag font-mono truncate"
                                      title={`Shipping Line Seal No: ${lr.shipping_line_seal_no || primaryContainer.seal_no}`}
                                    >
                                      🔒 SL:{lr.shipping_line_seal_no || primaryContainer.seal_no}
                                    </span>
                                  )}
                                  {(lr.e_seal_no || primaryContainer.e_seal_no) && (
                                    <span
                                      className="seal-tag font-mono truncate"
                                      style={{ background: '#F0FDF4', color: '#15803D', borderColor: '#BBF7D0' }}
                                      title={`Customs E-Seal No: ${lr.e_seal_no || primaryContainer.e_seal_no}`}
                                    >
                                      🔐 E:{lr.e_seal_no || primaryContainer.e_seal_no}
                                    </span>
                                  )}
                                  <span className="specs-pill">{primaryContainer.container_size || '20 ft'}</span>
                                  <span className="specs-pill">{primaryContainer.container_type || 'Dry'}</span>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Payload, Tare &amp; Cargo</span>
                                <div className="cargo-meta-specs font-mono">
                                  {(primaryContainer.payload_capacity > 0 || lr.payload_capacity > 0) && (
                                    <span className="specs-pill" title="Payload Capacity">
                                      Pay:{primaryContainer.payload_capacity || lr.payload_capacity}T
                                    </span>
                                  )}
                                  {(primaryContainer.tare_weight > 0 || lr.tare_weight > 0) && (
                                    <span className="specs-pill" title="Empty Tare Weight">
                                      Tare:{primaryContainer.tare_weight || lr.tare_weight}T
                                    </span>
                                  )}
                                  {primaryContainer.cargo_weight ? (
                                    <span className="specs-weight">{primaryContainer.cargo_weight}T</span>
                                  ) : lr.actual_weight ? (
                                    <span className="specs-weight">{lr.actual_weight}T</span>
                                  ) : (
                                    <span className="specs-pill">Std Wt</span>
                                  )}
                                  {(lr.particulars || lr.commodity) && (
                                    <span
                                      className="pro-cargo-pill truncate"
                                      title={lr.particulars || lr.commodity}
                                    >
                                      {lr.particulars || lr.commodity}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 5. Route & Schedule */}
                          <td className="lr-col-route">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">
                                  Transit Route ({Array.isArray(lr.pickup_locations) && lr.pickup_locations.length > 0 ? lr.pickup_locations.length : 1}P &rarr; {Array.isArray(lr.drop_locations) && lr.drop_locations.length > 0 ? lr.drop_locations.length : 1}D)
                                </span>
                                <div className="route-flow-box">
                                  <span
                                    className="route-stop origin"
                                    title={
                                      Array.isArray(lr.pickup_locations) && lr.pickup_locations.length > 0
                                        ? lr.pickup_locations.map(p => p.location).filter(Boolean).join(' + ')
                                        : lr.from_location
                                    }
                                  >
                                    {Array.isArray(lr.pickup_locations) && lr.pickup_locations.length > 1
                                      ? `${lr.pickup_locations[0].location} (+${lr.pickup_locations.length - 1})`
                                      : (lr.pickup_locations?.[0]?.location || lr.from_location || 'Origin')}
                                  </span>
                                  <ArrowRight size={11} className="route-arrow" />
                                  <span
                                    className="route-stop destination"
                                    title={
                                      Array.isArray(lr.drop_locations) && lr.drop_locations.length > 0
                                        ? lr.drop_locations.map(d => d.location).filter(Boolean).join(' -> ')
                                        : lr.to_location
                                    }
                                  >
                                    {Array.isArray(lr.drop_locations) && lr.drop_locations.length > 1
                                      ? `${lr.drop_locations[lr.drop_locations.length - 1].location} (+${lr.drop_locations.length - 1})`
                                      : (lr.drop_locations?.[0]?.location || lr.to_location || 'Destination')}
                                  </span>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Port &amp; POD</span>
                                {(lr.port || lr.pod) ? (
                                  <div className="lr-port-flow font-mono">
                                    <span className="truncate">{lr.port || 'Port'}</span>
                                    {lr.pod && (
                                      <>
                                        <span className="port-arrow">&rarr;</span>
                                        <strong className="pod-highlight truncate">{lr.pod}</strong>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <span className="lr-pro-muted font-mono">Direct Highway</span>
                                )}
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Schedule &amp; Distance</span>
                                <div className="schedule-meta-row font-mono">
                                  {lr.departure_date ? (
                                    <span className="dep-tag" title="Actual Departure Date">
                                      Dep: {new Date(lr.departure_date).toLocaleDateString('en-GB')}
                                    </span>
                                  ) : lr.planned_date ? (
                                    <span className="plan-tag" title="Planned Trip Date">
                                      Plan: {new Date(lr.planned_date).toLocaleDateString('en-GB')}
                                    </span>
                                  ) : (
                                    <span className="plan-tag">Recent</span>
                                  )}
                                  {(Number(lr.total_distance_km || lr.total_km) > 0) && (
                                    <span className="km-pill" title="Calculated Route Distance">
                                      {lr.total_distance_km || lr.total_km} KM
                                    </span>
                                  )}
                                  {Number(lr.toll_expense || lr.route_plan?.estimated_toll_inr) > 0 && (
                                    <span className="plan-tag" title="Estimated Highway Toll Charges">
                                      Toll:₹{(lr.toll_expense || lr.route_plan?.estimated_toll_inr).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 6. Freight & Advances */}
                          <td className="lr-col-freight">
                            <div className="lr-pro-cell">
                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Freight Agreement</span>
                                <div className="freight-amount-row font-mono">
                                  <span className="lbl">Freight:</span>
                                  <span className="val">
                                    ₹{Number(lr.truck_freight || lr.freight_amount || 0).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Advances &amp; Fuel</span>
                                <div className="adv-diesel-sub font-mono">
                                  <span>Adv: ₹{Number(lr.driver_advance || 0).toLocaleString('en-IN')}</span>
                                  <span className="dot-sep">•</span>
                                  <span>HSD: ₹{Number(lr.diesel_amount || 0).toLocaleString('en-IN')}</span>
                                </div>
                              </div>

                              <div className="lr-pro-block">
                                <span className="lr-pro-label">Net Balance</span>
                                <div className="lr-bal-surcharges font-mono">
                                  <div
                                    className={`net-bal-pill ${netBal >= 0 ? 'is-pos' : 'is-neg'}`}
                                    title="Net Balance Freight"
                                  >
                                    <span>Bal: ₹{netBal.toLocaleString('en-IN')}</span>
                                  </div>
                                  {totalSurcharges > 0 && (
                                    <span
                                      className="lr-tag tag-amber"
                                      title={`Total Surcharges: ₹${totalSurcharges}`}
                                    >
                                      +₹{totalSurcharges} Sur
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 7. Stage & Audit */}
                          <td className="lr-col-status text-center">
                            <div className="lr-pro-cell center-align">
                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Trip Stage</span>
                                <span
                                  className={`lr-status-badge status-${(lr.status || 'Created')
                                    .toLowerCase()
                                    .replace(/\s+/g, '-')}`}
                                >
                                  <span className="pulse-dot" />
                                  <span>{lr.status || 'Created'}</span>
                                </span>
                              </div>

                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Audit Slips</span>
                                <button
                                  type="button"
                                  className={`lr-slips-btn ${isExpanded ? 'active' : ''}`}
                                  onClick={() => setExpandedLrId(isExpanded ? null : lr._id)}
                                  title="Click to view 10 Audit Slips, 8 Surcharges & Fuel Vouchers"
                                >
                                  <Receipt size={12} />
                                  <span>10 Slips</span>
                                  {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                </button>
                              </div>

                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Fulfillment</span>
                                {lr.pod_document_url ? (
                                  <a
                                    href={
                                      lr.pod_document_url.startsWith('http')
                                        ? lr.pod_document_url
                                        : `${(import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/api\/v1\/?$/, '')}${lr.pod_document_url}`
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="pod-verified-link font-mono"
                                    title="Click to view verified Consignee POD"
                                  >
                                    <CheckCircle2 size={10} />
                                    <span>POD Verified</span>
                                  </a>
                                ) : (
                                  <span className="pod-pending-tag font-mono">Awaiting POD</span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 8. Actions & PDF (Zero Cut-Off Guaranteed) */}
                          <td className="lr-col-actions text-center">
                            <div className="lr-pro-cell center-align">
                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Record</span>
                                <div className="lr-actions-row-2">
                                  <button
                                    type="button"
                                    className="lr-suite-btn lr-btn-view"
                                    onClick={() => setInspectLR(lr)}
                                    title="Inspect full LR Dossier & Audit trail"
                                  >
                                    <Eye size={12} />
                                    <span>View</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="lr-suite-btn lr-btn-edit"
                                    onClick={() => setEditingLR(lr)}
                                    title="Edit this Lorry Receipt (Rates, Diesel, Surcharges)"
                                    disabled={lr.is_locked && user?.role !== 'ADMIN'}
                                  >
                                    <Edit3 size={11} />
                                    <span>Edit</span>
                                  </button>
                                </div>
                              </div>

                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Operations</span>
                                <div className="lr-actions-row-2">
                                  <button
                                    type="button"
                                    className="lr-suite-btn lr-btn-status"
                                    onClick={() => setStatusModalLR(lr)}
                                    title="Update Trip Stage"
                                  >
                                    <Clock size={11} />
                                    <span>Status</span>
                                  </button>
                                  <button
                                    type="button"
                                    className={`lr-suite-btn lr-btn-pod ${lr.pod_document_url ? 'is-done' : ''}`}
                                    onClick={() => setPodModalLR(lr)}
                                    title="Upload signed Consignee POD"
                                  >
                                    <UploadCloud size={11} />
                                    <span>{lr.pod_document_url ? 'Re-POD' : 'POD'}</span>
                                  </button>
                                </div>
                              </div>

                              <div className="lr-pro-block center-align">
                                <span className="lr-pro-label">Print PDF</span>
                                <div className="lr-actions-row-2">
                                  <button
                                    type="button"
                                    className="lr-suite-btn lr-btn-pdf-company"
                                    onClick={() => handleDownloadPDF(lr, 'COMPANY')}
                                    disabled={isDownloadingCompany}
                                    title="Download Company Copy PDF (includes Freight, Rates & Surcharges)"
                                  >
                                    <Download size={11} />
                                    <span>{isDownloadingCompany ? '...' : 'Company'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="lr-suite-btn lr-btn-pdf-driver"
                                    onClick={() => handleDownloadPDF(lr, 'DRIVER')}
                                    disabled={isDownloadingDriver}
                                    title="Download Driver Copy PDF (Commercial rates hidden, QR & routes)"
                                  >
                                    <Download size={11} />
                                    <span>{isDownloadingDriver ? '...' : 'Driver'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Inline Accordion Row: 10 Audit Slips, 8 Surcharges & Fuel Details */}
                        {isExpanded && (
                          <tr className="expanded-accordion-row">
                            <td colSpan={8}>
                              <div className="accordion-panel">
                                <div className="accordion-grid-3">
                                  {/* Card 1: 10 Audit Voucher Slips */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Receipt size={14} color="#EA580C" />
                                      <span>10 Audit Voucher Slips</span>
                                      <span className="pill-num">Audit Trail</span>
                                    </div>
                                    <div className="slips-grid-10">
                                      {[
                                        { label: 'G Adv Entry', val: lr.voucher_slips?.g_adv_e_no },
                                        { label: 'G Hand Entry', val: lr.voucher_slips?.g_hand_e_no },
                                        { label: 'Weigh Slip', val: lr.voucher_slips?.weigh_no },
                                        { label: 'KB Entry', val: lr.voucher_slips?.kb_e_no },
                                        { label: 'R Adv Vch', val: lr.voucher_slips?.r_adv_v_no },
                                        { label: 'L/U Entry', val: lr.voucher_slips?.l_u_e_no || lr.voucher_slips?.lu_e_no },
                                        { label: 'Washing Slip', val: lr.voucher_slips?.washing_e_no },
                                        { label: 'Repair Slip', val: lr.voucher_slips?.rep_e_no },
                                        { label: 'Diesel Slip', val: lr.voucher_slips?.diesel_e_no || lr.diesel_slip_no },
                                        { label: 'Hand Journal', val: lr.voucher_slips?.hand_j_no }
                                      ].map((slip, sIdx) => (
                                        <div key={sIdx} className="slip-tag-item">
                                          <span className="slip-tag-lbl">{slip.label}</span>
                                          <span className="slip-tag-val">{slip.val || '—'}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Card 2: 8 Trip Surcharges & Fuel Depot */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Fuel size={14} color="#EA580C" />
                                      <span>8 Operational Surcharges</span>
                                      <span className="pill-num">₹{totalSurcharges} Total</span>
                                    </div>
                                    <div className="surcharges-grid-8">
                                      {[
                                        { label: 'Detention', val: lr.detention_charge },
                                        { label: 'Extra Chg', val: lr.extra_charge },
                                        { label: 'Loading Chg', val: lr.loading_charge },
                                        { label: 'Handling', val: lr.handling_charge },
                                        { label: 'Washing', val: lr.washing_charge },
                                        { label: 'Weighment', val: lr.weighment_charge },
                                        { label: 'Repair Chg', val: lr.repair_charge },
                                        { label: 'KB Amount', val: lr.kb_amount }
                                      ].map((sc, scIdx) => (
                                        <div key={scIdx} className="surcharge-tag-item">
                                          <span className="surcharge-tag-lbl">{sc.label}</span>
                                          <span className="surcharge-tag-val">₹{parseFloat(sc.val) || 0}</span>
                                        </div>
                                      ))}
                                    </div>
                                    <div style={{ marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid #F1F5F9', fontSize: '0.73rem', color: '#64748B' }}>
                                      <div>
                                        <strong>Fuel Pump:</strong> {lr.fuel_pump || 'Standard Depot'} • <strong>Slip:</strong> #{lr.diesel_slip_no || '—'}
                                      </div>
                                      <div>
                                        <strong>Diesel:</strong> {lr.diesel_ltr || 0} Ltr @ ₹{lr.diesel_rate || 0}/L = ₹{lr.diesel_amount || 0}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Card 3: Commercial Invoicing & Charges Breakdown */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Building2 size={14} color="#EA580C" />
                                      <span>Billing Party &amp; Remarks</span>
                                      <span className="pill-num">Commercial</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.74rem' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Billing Party:</span>
                                        <strong style={{ color: '#0F172A' }}>{lr.billing_party_name || lr.customer_name || 'Direct Customer'}</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Company Ledger A/c:</span>
                                        <strong style={{ color: '#0F172A' }}>{lr.company_account || 'Main Operating A/c'}</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Driver License:</span>
                                        <strong style={{ color: '#0F172A', fontFamily: 'monospace' }}>{lr.driver_licence_number || 'DL-PENDING'}</strong>
                                      </div>
                                      <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '6px 8px', marginTop: '4px' }}>
                                        <span style={{ color: '#64748B', display: 'block', fontSize: '0.68rem', fontWeight: 700 }}>Trip Remarks:</span>
                                        <span style={{ color: '#334155', fontStyle: lr.remarks ? 'normal' : 'italic' }}>
                                          {lr.remarks || 'No en-route transit notes recorded.'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── 5. PAGINATION BAR ── */}
          <div className="lr-pagination-bar">
            <div>
              Showing <strong>{lrs.length}</strong> of <strong>{totalLrs}</strong> total lorry receipts
            </div>
            <div className="lr-page-btns">
              <button
                type="button"
                className="btn-nav-page"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              <span style={{ fontSize: '0.78rem', color: '#64748B' }}>
                Page <strong>{page}</strong> of <strong>{totalPages || 1}</strong>
              </span>
              <button
                type="button"
                className="btn-nav-page"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* ── STATUS TRANSITION MODAL ── */}
        <LRStatusModal
          isOpen={Boolean(statusModalLR)}
          lr={statusModalLR}
          onClose={() => setStatusModalLR(null)}
          onSuccess={loadLRs}
          onOpenPOD={(lr) => setPodModalLR(lr)}
        />

        {/* ── POD UPLOAD MODAL ── */}
        <PODUploadModal
          isOpen={Boolean(podModalLR)}
          lr={podModalLR}
          onClose={() => setPodModalLR(null)}
          onSuccess={loadLRs}
        />

        {/* ── CREATE & EDIT LR POPUP MODAL ── */}
        <CreateLRModal
          isOpen={isCreateModalOpen || Boolean(editingLR)}
          editingLR={editingLR}
          onClose={() => {
            setIsCreateModalOpen(false);
            setEditingLR(null);
          }}
          onLRCreated={() => {
            setIsCreateModalOpen(false);
            setEditingLR(null);
            loadLRs();
          }}
        />

        {/* ── LR FULL INSPECT DOSSIER MODAL ── */}
        <LRInspectModal
          isOpen={Boolean(inspectLR)}
          lr={inspectLR}
          onClose={() => setInspectLR(null)}
          onDownloadPDF={handleDownloadPDF}
        />
      </div>
    </AppLayout>
  );
};

export default LRListPage;
