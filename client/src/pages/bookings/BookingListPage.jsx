import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Copy,
  Check,
  Calendar,
  Clock,
  ArrowRight,
  Ship,
  FileText,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Building2,
  Boxes,
  MapPin,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  Truck,
  User,
  Receipt,
  ChevronDown,
  ChevronUp,
  Printer,
  X,
  Eye,
  Fuel,
  Hash,
  Edit3,
  Phone
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import bookingService from '../../services/booking.service';
import lrService from '../../services/lr.service';
import { useAuth } from '../../context/AuthContext';
import CreateBookingModal from './CreateBookingModal';
import PendingContainersModal from './PendingContainersModal';
import CreateLRModal from '../lrs/CreateLRModal';
import { TransportSlipModal } from './BookingInspectModal';
import { getFinancialYearOptions } from '../../utils/financialYear';
import './booking.css';

export const BookingListPage = () => {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();

  // State
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedFinYear, setSelectedFinYear] = useState('ALL');
  const [selectedOpType, setSelectedOpType] = useState('ALL');
  const [selectedValidity, setSelectedValidity] = useState('ALL');
  const [selectedAllocStatus, setSelectedAllocStatus] = useState('ALL');
  const [selectedContCategory, setSelectedContCategory] = useState('ALL');

  // Pagination State
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [totalBookings, setTotalBookings] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statsData, setStatsData] = useState({
    total: 0,
    draft: 0,
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
    totalContainers: 0,
    assignedContainers: 0,
    pendingContainers: 0,
  });

  // Interaction State
  const [copiedId, setCopiedId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [targetBookingForLR, setTargetBookingForLR] = useState(null);
  const [isLRModalOpen, setIsLRModalOpen] = useState(false);
  const [selectedBookingForLR, setSelectedBookingForLR] = useState(null);
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [inspectBooking, setInspectBooking] = useState(null);
  const [pendingModalBooking, setPendingModalBooking] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);

  const handleConfirmBooking = async (bookingId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    try {
      setConfirmingId(bookingId);
      await bookingService.confirmBooking(bookingId);
      await loadBookings();
      loadStats();
    } catch (err) {
      console.error('Error confirming booking:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to confirm booking.');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingBooking(null);
    setTargetBookingForLR(null);
    setIsModalOpen(true);
  };

  const handleEditBooking = (booking, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setTargetBookingForLR(null);
    setEditingBooking(booking);
    setIsModalOpen(true);
  };

  const handleOpenAddLR = (booking, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedBookingForLR(booking);
    setIsLRModalOpen(true);
  };

  const handleDownloadLRPDF = async (lr, copyType = 'COMPANY') => {
    try {
      const res = await lrService.downloadPdf(lr._id, copyType);
      const blob = new Blob([res.data || res], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${lr.lr_no || 'LR'}_${copyType}_COPY.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error downloading LR PDF from booking list:', err);
      alert('Could not download LR PDF. Please try again.');
    }
  };

  // Debounce search input (300ms) to ensure zero UI lag
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1); // Reset to page 1 on new search
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Global F1 Keyboard Shortcut to Open New Booking & LR modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F1') {
        e.preventDefault();
        handleOpenCreateModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleOpenPending = (e) => {
      if (e.detail) setPendingModalBooking(e.detail);
    };
    window.addEventListener('open-pending-modal', handleOpenPending);
    return () => window.removeEventListener('open-pending-modal', handleOpenPending);
  }, []);

  // Load Bookings from MongoDB
  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        financial_year: selectedFinYear === 'ALL' ? undefined : selectedFinYear,
        operation_type: selectedOpType === 'ALL' ? undefined : selectedOpType,
        validity: selectedValidity === 'ALL' ? undefined : selectedValidity,
        allocation_status: selectedAllocStatus === 'ALL' ? undefined : selectedAllocStatus,
        container_category: selectedContCategory === 'ALL' ? undefined : selectedContCategory,
        search: debouncedSearch.trim() || undefined,
        company: activeCompany?._id,
      };

      const res = await bookingService.getBookings(params);

      // Support ApiResponse { data: [...], meta: { pagination: { total, totalPages } } }
      const bookingList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.bookings)
        ? res.data.bookings
        : Array.isArray(res?.bookings)
        ? res.bookings
        : Array.isArray(res)
        ? res
        : [];

      const total =
        res?.meta?.pagination?.total ??
        res?.data?.total ??
        res?.total ??
        bookingList.length;

      const totalPages =
        res?.meta?.pagination?.totalPages ??
        res?.data?.totalPages ??
        res?.totalPages ??
        (Math.ceil(total / limit) || 1);

      setBookings(bookingList);
      setTotalBookings(total);
      setTotalPages(totalPages);
    } catch (err) {
      console.error('Failed to load bookings:', err);
      setError(err.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [page, limit, selectedStatus, selectedFinYear, selectedOpType, selectedValidity, selectedAllocStatus, selectedContCategory, debouncedSearch, activeCompany?._id]);

  const loadStats = useCallback(async () => {
    try {
      const res = await bookingService.getBookingStats({
        company: activeCompany?._id,
      });
      if (res?.data) {
        setStatsData(res.data);
      }
    } catch (err) {
      console.error('Failed to load booking stats:', err);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadBookings();
    loadStats();
  }, [loadBookings, loadStats]);

  const handleCopyBookingNo = (bookingNo, e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(bookingNo);
    setCopiedId(bookingNo);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleBookingCreated = (targetB, andCreateLR) => {
    loadBookings();
    loadStats();
    if (andCreateLR && targetB?._id) {
      setSelectedBookingForLR(targetB);
      setIsLRModalOpen(true);
    }
  };

  // Helper for customer initials
  const getInitials = (name) => {
    if (!name || typeof name !== 'string') return 'BK';
    const clean = name.trim();
    if (!clean) return 'BK';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase() || 'BK';
    }
    return clean.slice(0, 2).toUpperCase() || 'BK';
  };

  // Helper for clean, non-colliding date & time
  const formatCutoff = (dt) => {
    if (!dt) return { date: 'TBD', time: 'No Cutoff' };
    const d = new Date(dt);
    if (isNaN(d.getTime())) return { date: 'TBD', time: 'No Cutoff' };
    return {
      date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    };
  };

  // Helper to consolidate container lines with identical size & type (prevents excessive vertical stacking)
  const getConsolidatedContainerLines = (lines) => {
    if (!Array.isArray(lines) || lines.length === 0) return [];
    const map = new Map();
    lines.forEach((line) => {
      const size = (line.container_size || '20 ft').trim();
      const type = (line.container_type || '').trim();
      const key = `${size}__${type}`;
      const qty = Number(line.quantity) || 1;
      if (map.has(key)) {
        map.get(key).quantity += qty;
      } else {
        map.set(key, { container_size: size, container_type: type, quantity: qty });
      }
    });
    return Array.from(map.values());
  };

  // KPI ribbon metrics loaded from MongoDB company-isolated stats aggregation
  const kpiStats = useMemo(() => {
    return {
      total: statsData.total ?? totalBookings,
      totalContainers: statsData.totalContainers ?? 0,
      pendingContainers: statsData.pendingContainers ?? 0,
      draftCount: statsData.draft ?? 0,
      confirmedCount: (statsData.confirmed ?? 0) + (statsData.in_progress ?? 0)
    };
  }, [statsData, totalBookings]);

  const statusFilters = [
    { label: 'All Bookings', value: 'ALL' },
    { label: 'Confirmed', value: 'Confirmed' },
    { label: 'In Progress', value: 'In Progress' },
    { label: 'Completed', value: 'Completed' },
    { label: 'Draft', value: 'Draft' },
    { label: 'Cancelled', value: 'Cancelled' }
  ];

  return (
    <AppLayout
      title="Booking & LR Management"
      breadcrumb="Operations / Booking & LR Dispatch"
    >
      <div className="bookings-page-shell">
        {/* ── TOP ACTION HEADER BAR (PRO LEVEL CARD) ── */}
        <div className="bookings-action-header">
          <div className="header-meta-left">
            <div className="bookings-header-icon-box">
              <Package size={24} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span className="crumb-root">Operations</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Bookings</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Bookings</h1>
                <span className="bookings-count-pill font-mono">
                  {totalBookings} Total Entries
                </span>
              </div>
              <p className="bookings-header-subtitle">
                Customer Orders &amp; Shipping Line Allocations &bull; Carrier: <strong>{activeCompany?.name || 'All Operating Carriers'}</strong> {activeCompany ? (activeCompany.type === 'GST' || activeCompany.isGst ? '(GST Registered)' : '(Non-GST Entity)') : ''}
              </p>
            </div>
          </div>

          <div className="header-actions-right">
            <button
              type="button"
              className="btn-refresh-bookings"
              onClick={() => {
                loadBookings();
                loadStats();
              }}
              disabled={loading}
              title="Refresh bookings and LR list"
            >
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={handleOpenCreateModal}
              title="Create New Booking (Press F1)"
            >
              <Plus size={16} />
              <span>New Booking</span>
              <kbd className="console-kbd-mini ml-1" style={{ fontSize: '11px', padding: '2px 6px', background: 'rgba(255,255,255,0.25)', borderRadius: '4px' }}>F1</kbd>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              style={{
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.28)'
              }}
              onClick={() => {
                setSelectedBookingForLR(null);
                setIsLRModalOpen(true);
              }}
              title="Open Dedicated LR & Vehicle Dispatch Popup Console"
            >
              <Truck size={16} />
              <span>Dispatch LR</span>
            </button>
          </div>
        </div>

        {/* ── EXECUTIVE KPI METRIC RIBBON ── */}
        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange">
              <Package size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Bookings</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{kpiStats.total}</h3>
                <span className="kpi-trend-pill">Live Records</span>
              </div>
              <span className="kpi-footer-sub">Operating Company Records</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue">
              <Boxes size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Containers Booked</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{kpiStats.totalContainers}</h3>
                <span className="kpi-unit-tag">TEU Total</span>
              </div>
              <span className="kpi-footer-sub">Across active manifests</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-amber">
              <Clock size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Draft Stage</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{kpiStats.draftCount}</h3>
                <span className="kpi-trend-pill pill-amber">Awaiting LR</span>
              </div>
              <span className="kpi-footer-sub">{kpiStats.pendingContainers} Containers to assign</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-emerald">
              <CheckCircle2 size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Confirmed & Active</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{kpiStats.confirmedCount}</h3>
                <span className="kpi-trend-pill pill-emerald">Active Haul</span>
              </div>
              <span className="kpi-footer-sub">Ready for yard dispatch</span>
            </div>
          </div>
        </div>

        {/* ── FILTER & SEARCH TOOLBAR (PRO 2-ROW SEGMENTED DOCK) ── */}
        <div className="bookings-toolbar-card">
          <div className="toolbar-top-row">
            <div className="search-input-wrapper">
              <Search size={17} className="search-icon" />
              <input
                type="text"
                className="bookings-search-input"
                placeholder="Search by Booking #, Entry #, LR #, Truck #, Container #, Customer, Destination..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="btn-clear-search"
                  onClick={() => setSearchTerm('')}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="toolbar-filters-group">
              <select
                className="toolbar-select font-mono"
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
                className="toolbar-select"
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
                className="toolbar-select"
                value={selectedValidity}
                onChange={(e) => {
                  setSelectedValidity(e.target.value);
                  setPage(1);
                }}
                title="Filter by Booking Validation Date Status"
              >
                <option value="ALL">All Validity</option>
                <option value="valid">✓ Valid Only</option>
                <option value="expired">⚠ Expired Only</option>
              </select>

              <select
                className="toolbar-select"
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
                className="toolbar-select"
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
            </div>
          </div>

          <div className="toolbar-bottom-row">
            <div className="status-filter-pills">
              {statusFilters.map((sf) => (
                <button
                  key={sf.value}
                  type="button"
                  className={`filter-pill-btn ${selectedStatus === sf.value ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedStatus(sf.value);
                    setPage(1);
                  }}
                >
                  {sf.label}
                </button>
              ))}
            </div>

            {(selectedStatus !== 'ALL' ||
              selectedFinYear !== 'ALL' ||
              selectedOpType !== 'ALL' ||
              selectedValidity !== 'ALL' ||
              selectedAllocStatus !== 'ALL' ||
              selectedContCategory !== 'ALL' ||
              searchTerm) && (
              <button
                type="button"
                className="btn-reset-filters"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedStatus('ALL');
                  setSelectedFinYear('ALL');
                  setSelectedOpType('ALL');
                  setSelectedValidity('ALL');
                  setSelectedAllocStatus('ALL');
                  setSelectedContCategory('ALL');
                  setPage(1);
                }}
              >
                <X size={13} /> Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* ── DATA TABLE SECTION (GOD-LEVEL LUXURY FINISH) ── */}
        <div className="bookings-table-card">
          {error && (
            <div className="table-error-banner">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button type="button" onClick={loadBookings} className="btn-retry">Retry</button>
            </div>
          )}

          <div className="table-responsive-wrapper">
            <table className="bookings-data-table">
              <thead>
                <tr>
                  <th className="col-booking-no">Booking &amp; Ref</th>
                  <th className="col-customer">Parties &amp; Billing</th>
                  <th className="col-shipping">Shipping Line &amp; Vessel</th>
                  <th className="col-route">Route &amp; Cargo</th>
                  <th className="col-containers">Containers Order</th>
                  <th className="col-status text-center">Stage &amp; Slips</th>
                  <th className="col-actions text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && bookings.length === 0 ? (
                  // Shimmer Skeleton Rows
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx} className="skeleton-row">
                      <td colSpan={7}>
                        <div className="skeleton-line" />
                      </td>
                    </tr>
                  ))
                ) : bookings.length === 0 ? (
                  // Empty State
                  <tr>
                    <td colSpan={7} className="table-empty-cell">
                      <div className="empty-state-card">
                        <div className="empty-icon-wrap">
                          <Package size={36} />
                        </div>
                        <h3 className="empty-title">No bookings found</h3>
                        <p className="empty-desc">
                          {debouncedSearch
                            ? `No records matching "${debouncedSearch}". Try a different keyword.`
                            : 'No bookings recorded for this operating company yet.'}
                        </p>
                        <button
                          type="button"
                          className="btn-empty-action"
                          onClick={() => setIsModalOpen(true)}
                        >
                          <Plus size={16} />
                          <span>Create First Booking</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  bookings.map((booking) => {
                    const counters = booking.counters || { total: 0, assigned: 0, pending: 0 };
                    const isCopied = copiedId === booking.booking_no;
                    const cutoff = formatCutoff(booking.cutoff_datetime);
                    const isExpanded = expandedBookingId === booking._id;

                    return (
                      <React.Fragment key={booking._id}>
                        <tr className="booking-table-row">
                          {/* 1. Booking No & Classification */}
                          <td className="col-booking-no">
                            <div className="pro-table-cell">
                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Booking Ref</span>
                                <div
                                  className="pro-code-capsule is-clickable"
                                  onClick={() => setInspectBooking(booking)}
                                  title="Click to view all booking info"
                                >
                                  <span className="pro-code-text font-mono font-bold">
                                    {booking.booking_no}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-copy-mini"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyBookingNo(booking.booking_no, e);
                                    }}
                                    title="Copy Booking Number"
                                  >
                                    {isCopied ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                                  </button>
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Entry &amp; Booking Date</span>
                                <div className="pro-date-val" title="System Entry Date">
                                  <Calendar size={11} className="sub-icon" />
                                  <span>
                                    Entry:{' '}
                                    {(booking.entry_date || booking.createdAt || booking.booking_date)
                                      ? new Date(booking.entry_date || booking.createdAt || booking.booking_date).toLocaleDateString('en-IN', {
                                          day: '2-digit',
                                          month: 'short',
                                          year: 'numeric'
                                        })
                                      : 'Recent'}
                                  </span>
                                </div>
                                {booking.booking_date && (
                                  <div className="pro-date-val" style={{ fontSize: '0.68rem', color: '#475569' }} title="Shipping Line Booking Date">
                                    <span>
                                      Line Dt:{' '}
                                      {new Date(booking.booking_date).toLocaleDateString('en-IN', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric'
                                      })}
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Classification</span>
                                <div className="pro-tag-cluster font-mono">
                                  {booking.financial_year && (
                                    <span className="pro-tag tag-slate" title="Financial Year">
                                      FY:{booking.financial_year}
                                    </span>
                                  )}
                                  {booking.entry_no && (
                                    <span className="pro-tag tag-slate" title="Entry Number">
                                      #{booking.entry_no}
                                    </span>
                                  )}
                                  {booking.job_no && (
                                    <span className="pro-tag tag-amber" title="Job Number">
                                      JOB:{booking.job_no}
                                    </span>
                                  )}
                                  {booking.book_type && (
                                    <span className="pro-tag tag-blue" title="Book Type">
                                      {booking.book_type}
                                    </span>
                                  )}
                                  {booking.operation_type && (
                                    <span
                                      className={`pro-tag ${booking.operation_type === 'Import' ? 'tag-blue' : booking.operation_type === 'Domestic' ? 'tag-emerald' : 'tag-amber'}`}
                                      title={booking.operation_type === 'Import' ? 'Import Operation (BE)' : booking.operation_type === 'Domestic' ? 'Domestic Operation' : 'Export Operation (SB)'}
                                    >
                                      {booking.operation_type === 'Import' ? 'IMP • BE' : booking.operation_type === 'Domestic' ? 'DOM' : 'EXP • SB'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Customer & Commercial Parties */}
                          <td className="col-customer">
                            <div className="pro-table-cell">
                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Customer / Account</span>
                                <div className="pro-customer-row">
                                  <div className="pro-avatar">
                                    {getInitials(booking.customer?.name || booking.consignor)}
                                  </div>
                                  <span
                                    className="pro-customer-name font-bold"
                                    title={booking.customer?.name || booking.consignor}
                                  >
                                    {booking.customer?.name || booking.consignor}
                                  </span>
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Consignor &rarr; Consignee</span>
                                <div className="pro-parties-flow">
                                  {booking.consignor && (
                                    <div className="pro-party-line" title={`Shipper: ${booking.consignor}`}>
                                      <span className="party-role">From:</span>
                                      <span className="party-val">{booking.consignor}</span>
                                    </div>
                                  )}
                                  {booking.consignee && (
                                    <div className="pro-party-line" title={`Consignee: ${booking.consignee}`}>
                                      <span className="party-role">To:</span>
                                      <span className="party-val">
                                        {booking.consignee === (booking.customer?.name)
                                          ? 'Same as Customer'
                                          : booking.consignee.replace(booking.customer?.name || '', '').trim().replace(/^\(|\)$/g, '') || booking.consignee}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Billing &amp; Invoicing</span>
                                <div className="pro-tag-cluster">
                                  {Boolean(booking.billing_party_name || booking.company_account) && (
                                    <span className="pro-tag tag-purple font-mono" title={`Billing: ${booking.billing_party_name || 'Direct'} ${booking.company_account ? `(${booking.company_account})` : ''}`}>
                                      <span className="pro-tag-icon">💳</span>
                                      <span className="pro-tag-text">
                                        {booking.billing_party_name && booking.billing_party_name !== (booking.customer?.name)
                                          ? `Bill: ${booking.billing_party_name}`
                                          : 'Bill: Direct'}
                                      </span>
                                    </span>
                                  )}
                                  {Boolean(booking.commercial_doc_no || booking.be_invoice_no) && (() => {
                                    const isImportOp = booking.operation_type === 'Import' || String(booking.book_type || '').toLowerCase().includes('import');
                                    const isDomOp = booking.operation_type === 'Domestic' || String(booking.book_type || '').toLowerCase().includes('domestic');
                                    const docPrefix = isImportOp ? 'BE' : isDomOp ? 'DOM' : 'SB';
                                    const docVal = booking.commercial_doc_no || booking.be_invoice_no;
                                    return (
                                      <span
                                        className="pro-tag tag-amber font-mono"
                                        title={`${isImportOp ? 'Bill of Entry (BE)' : isDomOp ? 'Domestic Invoice / E-Way' : 'Shipping Bill (SB)'}: ${docVal}`}
                                      >
                                        <span className="pro-tag-text">
                                          {docVal.startsWith('BE') || docVal.startsWith('SB') ? docVal : `${docPrefix}: ${docVal}`}
                                        </span>
                                      </span>
                                    );
                                  })()}
                                  {Boolean(Number(booking.declared_value) > 0) && (
                                    <span className="pro-tag tag-emerald font-mono" title="Declared Value">
                                      <span className="pro-tag-text">
                                        ₹{Number(booking.declared_value).toLocaleString('en-IN')}
                                      </span>
                                    </span>
                                  )}
                                  {!booking.billing_party_name && !booking.company_account && !booking.be_invoice_no && !(Number(booking.declared_value) > 0) && (
                                    <span className="pro-cell-muted">Standard Direct</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 3. Shipping Line, Vessel & Cutoff */}
                          <td className="col-shipping">
                            <div className="pro-table-cell">
                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Shipping Line &amp; Ref</span>
                                <div className="pro-carrier-line">
                                  <Ship size={12} className="carrier-icon" />
                                  <span className="carrier-name">{booking.shipping_line?.name || 'Line Carrier'}</span>
                                </div>
                                <div className="pro-ref-tag font-mono" title={booking.shipping_line_booking_ref_no}>
                                  <span className="ref-k">REF:</span>
                                  <span className="ref-v">{booking.shipping_line_booking_ref_no || '—'}</span>
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Vessel &amp; Voyage</span>
                                {(booking.vessel_name || booking.voyage_no) ? (
                                  <div className="pro-vessel-row">
                                    <span className="pro-vessel-name">{booking.vessel_name || 'Vessel TBA'}</span>
                                    {booking.voyage_no && (
                                      <span className="pro-voyage-tag font-mono">V.{booking.voyage_no.replace(/^[Vv]\.?/, '')}</span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="pro-cell-muted">—</span>
                                )}
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Ports &amp; Cutoff</span>
                                {(booking.port || booking.pod) && (
                                  <div className="pro-port-flow">
                                    <span>{booking.port || 'Port'}</span>
                                    {booking.pod && (
                                      <>
                                        <span className="port-arrow">&rarr;</span>
                                        <span className="pod-highlight">{booking.pod}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                                {cutoff.date && (
                                  <div className="pro-cutoff-pill" title={`Cutoff: ${cutoff.date} ${cutoff.time || ''}`}>
                                    <Clock size={11} className="cutoff-icon" />
                                    <span>Cutoff: <strong>{cutoff.date}</strong></span>
                                  </div>
                                )}
                                {booking.booking_validation_date && (() => {
                                  const valDate = new Date(booking.booking_validation_date);
                                  const endOfVal = new Date(valDate);
                                  endOfVal.setHours(23, 59, 59, 999);
                                  const isExpired = endOfVal.getTime() < Date.now();
                                  const fmt = valDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                                  return (
                                    <div
                                      className="font-mono"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        fontSize: '0.67rem',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '5px',
                                        marginTop: '3px',
                                        background: isExpired ? '#FEF2F2' : '#ECFDF5',
                                        color: isExpired ? '#DC2626' : '#059669',
                                        border: `1px solid ${isExpired ? '#FECACA' : '#A7F3D0'}`,
                                      }}
                                      title={`Booking Validation Date: ${fmt} (${isExpired ? 'Expired' : 'Valid'})`}
                                    >
                                      <span>{isExpired ? '⚠ Expired:' : '✓ Valid till'} {fmt}</span>
                                    </div>
                                  );
                                })()}
                                {(booking.shipping_line_seal_no || booking.seal_no) && (
                                  <div className="pro-tag tag-slate font-mono" style={{ marginTop: '3px', width: 'fit-content' }} title="Shipping Line Seal Number">
                                    🔒 SL Seal: {booking.shipping_line_seal_no || booking.seal_no}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 4. Route & Cargo */}
                          <td className="col-route">
                            <div className="pro-table-cell">
                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Transit Route</span>
                                <div className="pro-route-flow">
                                  <span className="route-from" title={booking.pickup_location || booking.from_location}>
                                    {booking.pickup_location || booking.from_location || 'Origin'}
                                  </span>
                                  <ArrowRight size={11} className="route-arrow" />
                                  <span className="route-to" title={booking.destination}>
                                    {booking.destination || 'Destination'}
                                  </span>
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Plant Loading (Via)</span>
                                {(booking.loading_location || booking.to_location) ? (
                                  <div className="pro-via-pill" title={booking.loading_location || booking.to_location}>
                                    <MapPin size={11} className="via-pin-icon" />
                                    <span>Via: {booking.loading_location || booking.to_location}</span>
                                  </div>
                                ) : (
                                  <span className="pro-cell-muted">—</span>
                                )}
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Commodity &amp; Notes</span>
                                {(booking.commodity || booking.particulars) ? (
                                  <div className="pro-cargo-pill" title={`Cargo: ${booking.commodity || booking.particulars}`}>
                                    <Package size={11} className="pro-cargo-icon" />
                                    <span className="pro-cargo-text">{booking.commodity || booking.particulars}</span>
                                  </div>
                                ) : (
                                  <span className="pro-cell-muted">—</span>
                                )}
                                {booking.remarks && (
                                  <span className="pro-remarks-sub" title={booking.remarks}>
                                    Note: {booking.remarks}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 5. Containers Order & Fulfillment */}
                          <td className="col-containers">
                            <div className="pro-table-cell">
                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Containers Ordered</span>
                                <div className="pro-container-chips">
                                  {(() => {
                                    const consolidated = getConsolidatedContainerLines(booking.container_lines);
                                    if (consolidated.length > 0) {
                                      return consolidated.map((line, lIdx) => (
                                        <span
                                          key={lIdx}
                                          className={`pro-container-chip ${line.container_size?.includes('40') ? 'chip-40ft' : 'chip-20ft'}`}
                                          title={`${line.quantity} × ${line.container_size} ${line.container_type || ''}`}
                                        >
                                          <strong>{line.quantity}×</strong> {line.container_size} {line.container_type ? `(${line.container_type})` : ''}
                                        </span>
                                      ));
                                    }
                                    if (booking.truck_size || booking.container_size) {
                                      return (
                                        <span className="pro-container-chip chip-20ft">
                                          <strong>1×</strong> {booking.truck_size || booking.container_size}
                                        </span>
                                      );
                                    }
                                    return <span className="pro-container-chip chip-slate">No containers</span>;
                                  })()}
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">LR Fulfillment Progress</span>
                                <div
                                  className="pro-fulfillment-card is-clickable"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPendingModalBooking(booking);
                                  }}
                                  title="Click to view container fulfillment & pending breakdown"
                                >
                                  <div className="fulfillment-meta">
                                    <span className="fulfillment-stat">
                                      Assigned: <strong>{counters.assigned}</strong>/{counters.total}
                                    </span>
                                    {counters.pending > 0 ? (
                                      <span className="fulfillment-pending-pill font-mono">
                                        {counters.pending} Pending
                                      </span>
                                    ) : (
                                      <span className="fulfillment-done-pill font-mono">
                                        ✓ Complete
                                      </span>
                                    )}
                                  </div>
                                  <div className="fulfillment-track">
                                    <div
                                      className={`fulfillment-fill ${counters.assigned === counters.total && counters.total > 0 ? 'is-full' : ''}`}
                                      style={{
                                        width: `${counters.total > 0 ? (counters.assigned / counters.total) * 100 : 0}%`
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="pro-cell-block">
                                <span className="pro-cell-label">Cargo Weight &amp; Pkgs</span>
                                <div className="pro-cargo-weight-val">
                                  <span className="pro-tag tag-slate font-mono" title="Total Cargo / Gross Weight">
                                    {booking.total_gross_weight
                                      ? `${Number(booking.total_gross_weight).toLocaleString('en-IN')} MT`
                                      : 'Weight: Per Box'}
                                  </span>
                                  {booking.total_packages && (
                                    <span className="pro-tag tag-blue font-mono" title="Total Packages">
                                      {booking.total_packages} Pkgs
                                    </span>
                                  )}
                                </div>
                                <div className="pro-tag-cluster mt-1 font-mono">
                                  <span
                                    className={`pro-tag ${booking.container_no || booking.container_allocation_status === 'Allocated' ? 'tag-emerald' : 'tag-amber'}`}
                                    title="Container Number Allocation Status"
                                  >
                                    {booking.container_no ? `✓ ${booking.container_no}` : '⏳ Alloc: Pending'}
                                  </span>
                                  <span
                                    className={`pro-tag ${(booking.container_category || 'IMP') === 'EX' ? 'tag-slate' : 'tag-blue'}`}
                                    title={booking.container_category === 'EX' ? 'EX = Empty Container' : 'IMP = Loaded Container'}
                                  >
                                    {(booking.container_category || 'IMP') === 'EX' ? 'EX (Empty)' : 'IMP (Loaded)'}
                                  </span>
                                  {(Number(booking.payload_capacity) > 0 || Number(booking.tare_weight) > 0) && (
                                    <span className="pro-tag tag-slate" title="Payload Capacity / Tare Weight">
                                      {booking.payload_capacity ? `Pay:${booking.payload_capacity}T` : ''}{booking.payload_capacity && booking.tare_weight ? ' • ' : ''}{booking.tare_weight ? `Tare:${booking.tare_weight}T` : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 6. Stage & Slips */}
                          <td className="col-status text-center">
                            <div className="pro-table-cell center-align">
                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Stage</span>
                                <span className={`booking-status-badge status-${(booking.status || 'Draft').toLowerCase().replace(/\s+/g, '-')}`}>
                                  <span className="status-dot" />
                                  <span>{booking.status || 'Draft'}</span>
                                </span>
                              </div>

                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Linked Dispatches</span>
                                <button
                                  type="button"
                                  className={`slips-badge-btn ${Array.isArray(booking.lrs) && booking.lrs.length > 0 ? 'has-lrs' : ''}`}
                                  onClick={() => setExpandedBookingId(isExpanded ? null : booking._id)}
                                  title="Click to view all Dispatched LRs, Voucher Slips & Surcharges"
                                >
                                  <Receipt size={12} />
                                  <span>
                                    {Array.isArray(booking.lrs) && booking.lrs.length > 0
                                      ? `${booking.lrs.length} ${booking.lrs.length === 1 ? 'LR' : 'LRs'}`
                                      : '0 LRs'}
                                  </span>
                                  {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                </button>
                              </div>

                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Audit / Date</span>
                                <span className="pro-tag tag-slate font-mono" title={`Created by ${booking.created_by?.name || 'Administrator'} on ${booking.createdAt ? new Date(booking.createdAt).toLocaleDateString('en-IN') : 'Recent'}`}>
                                  {booking.createdAt ? new Date(booking.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Logged'}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* 7. Actions */}
                          <td className="col-actions text-center">
                            <div className="pro-table-cell center-align">
                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Quick Dispatch</span>
                                <div className={`pro-actions-tier1 ${booking.status === 'Draft' ? 'has-confirm' : 'single-cta'}`}>
                                  {booking.status === 'Draft' && (
                                    <button
                                      type="button"
                                      className="btn-suite-btn btn-suite-confirm"
                                      onClick={(e) => handleConfirmBooking(booking._id, e)}
                                      disabled={confirmingId === booking._id}
                                      title="Confirm Booking (Enables official dispatch)"
                                    >
                                      <span>{confirmingId === booking._id ? '...' : 'Confirm'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={`btn-suite-btn btn-suite-add-lr ${booking.status === 'Draft' ? 'half' : 'full'}`}
                                    onClick={(e) => handleOpenAddLR(booking, e)}
                                    title="Dispatch Truck / Add LR for this Booking"
                                  >
                                    <span>{booking.status === 'Draft' ? '+ Add LR' : 'Dispatch'}</span>
                                  </button>
                                </div>
                              </div>

                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Record Tools</span>
                                <div className="pro-actions-tier2">
                                  <button
                                    type="button"
                                    className="btn-suite-btn btn-suite-view"
                                    onClick={() => setInspectBooking(booking)}
                                    title="View & Inspect All Booking Details"
                                  >
                                    <span>View</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-suite-btn btn-suite-edit"
                                    onClick={(e) => handleEditBooking(booking, e)}
                                    title="Edit this transport booking"
                                  >
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-suite-btn btn-suite-slip"
                                    onClick={() => setInspectBooking(booking)}
                                    title="View & Print Transport Docket Slip"
                                  >
                                    <span>Slip</span>
                                  </button>
                                </div>
                              </div>

                              <div className="pro-cell-block center-align">
                                <span className="pro-cell-label">Dispatch Status</span>
                                <span className={`pro-dispatch-pill ${Array.isArray(booking.lrs) && booking.lrs.length > 0 ? 'is-active' : 'is-pending'}`}>
                                  <span className="dispatch-dot" />
                                  <span>{Array.isArray(booking.lrs) && booking.lrs.length > 0 ? `${booking.lrs.length} Dispatched` : 'Awaiting Truck'}</span>
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Inline Accordion Row: Multi-LR Trips, 10 Slips & 8 Surcharges & Pump Details */}
                        {isExpanded && (
                          <tr className="expanded-accordion-row">
                            <td colSpan={7}>
                              <div className="accordion-panel">
                                {/* ── Linked Lorry Receipts (Multi-LR Trips Table) ── */}
                                <div className="accordion-lrs-section">
                                  <div className="accordion-lrs-header">
                                    <div className="lrs-header-title">
                                      <FileText size={16} color="#EA580C" />
                                      <span>Dispatched Lorry Receipts ({booking.lrs?.length || 0} LRs)</span>
                                      <span className="lrs-assigned-badge">
                                        Total Order: {booking.container_lines?.reduce((s, l) => s + (Number(l.quantity) || 0), 0) || 1} Containers
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="btn-add-lr-quick"
                                      onClick={(e) => handleOpenAddLR(booking, e)}
                                      title="Dispatch another truck / Create new LR for this booking"
                                    >
                                      <Plus size={13} />
                                      <span>+ Dispatch Next Truck (Add LR)</span>
                                    </button>
                                  </div>

                                  {booking.lrs && booking.lrs.length > 0 ? (
                                    <div className="accordion-lrs-table-wrap">
                                      <table className="accordion-lrs-table">
                                        <thead>
                                          <tr>
                                            <th>LR No</th>
                                            <th>Loading Date</th>
                                            <th>Truck No</th>
                                            <th>Driver</th>
                                            <th>Container No</th>
                                            <th>Size / Type</th>
                                            <th>Freight</th>
                                            <th>Adv / Fuel</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {booking.lrs.map((lr, idx) => (
                                            <tr key={lr._id || idx}>
                                              <td className="font-mono font-bold text-orange">#{lr.lr_no}</td>
                                              <td>{lr.lr_date ? new Date(lr.lr_date).toLocaleDateString('en-GB') : '—'}</td>
                                              <td className="font-mono font-bold">{lr.vehicle_number || '—'}</td>
                                              <td>{lr.driver_name || '—'} {lr.driver_mobile ? `(${lr.driver_mobile})` : ''}</td>
                                              <td className="font-mono">{lr.containers?.[0]?.container_no || '—'}</td>
                                              <td>{lr.containers?.[0]?.container_size || '20 ft'} {lr.containers?.[0]?.container_type || 'Dry'}</td>
                                              <td className="font-mono font-bold">₹{(lr.truck_freight || lr.freight_amount || 0).toLocaleString('en-IN')}</td>
                                              <td className="font-mono">Adv: ₹{(lr.driver_advance || 0).toLocaleString('en-IN')} • HSD: ₹{(lr.diesel_amount || 0).toLocaleString('en-IN')}</td>
                                              <td>
                                                <span className={`lr-status-pill status-${(lr.status || 'Created').toLowerCase()}`}>
                                                  {lr.status || 'Created'}
                                                </span>
                                              </td>
                                              <td>
                                                <button
                                                  type="button"
                                                  className="btn-lr-mini-print"
                                                  onClick={() => handleDownloadLRPDF(lr, 'COMPANY')}
                                                  title="Download & Print LR Bilty PDF"
                                                >
                                                  <Printer size={12} />
                                                  <span>Print</span>
                                                </button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="accordion-lrs-empty">
                                      <p>No LRs have been dispatched for this booking yet.</p>
                                      <button
                                        type="button"
                                        className="btn-add-lr-quick"
                                        onClick={(e) => handleOpenAddLR(booking, e)}
                                      >
                                        <Plus size={13} />
                                        <span>Dispatch First Truck (Create LR)</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <div className="accordion-grid-3">
                                  {/* Card 1: 10 Audit Voucher Slips */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Receipt size={13} />
                                      <span>10 Audit Voucher Slips</span>
                                      <span className="pill-num">Audit Trail</span>
                                    </div>
                                    <div className="slips-grid-10">
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">G Adv Entry</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.g_adv_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">G Hand Entry</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.g_hand_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">Weigh Slip</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.weigh_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">KB Entry</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.kb_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">R Adv Vch</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.r_adv_v_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">L/U Entry</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.lu_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">Washing Slip</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.washing_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">Repair Slip</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.rep_e_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">Diesel Slip</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.diesel_e_no || booking.diesel_slip_no || '—'}</span>
                                      </div>
                                      <div className="slip-tag-item">
                                        <span className="slip-tag-lbl">Hand Journal</span>
                                        <span className="slip-tag-val">{booking.voucher_slips?.hand_j_no || '—'}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Card 2: 8 Trip Surcharges */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Fuel size={13} />
                                      <span>8 Operational Surcharges</span>
                                      <span className="pill-num">Extra Levies</span>
                                    </div>
                                    <div className="surcharges-grid-8">
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Detention</span>
                                        <span className="surcharge-tag-val">₹{booking.detention_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Extra Chg</span>
                                        <span className="surcharge-tag-val">₹{booking.extra_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Loading Chg</span>
                                        <span className="surcharge-tag-val">₹{booking.loading_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Handling Chg</span>
                                        <span className="surcharge-tag-val">₹{booking.handling_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Washing Chg</span>
                                        <span className="surcharge-tag-val">₹{booking.washing_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Weighment</span>
                                        <span className="surcharge-tag-val">₹{booking.weighment_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">Repair Chg</span>
                                        <span className="surcharge-tag-val">₹{booking.repair_charge || 0}</span>
                                      </div>
                                      <div className="surcharge-tag-item">
                                        <span className="surcharge-tag-lbl">KB Amount</span>
                                        <span className="surcharge-tag-val">₹{booking.kb_amount || 0}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Card 3: Pump, Dates & Value Details */}
                                  <div className="accordion-card-box">
                                    <div className="acc-box-title">
                                      <Boxes size={13} />
                                      <span>Fuel Depot & Cargo Details</span>
                                      <span className="pill-num">Operations</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.74rem' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Fuel Pump:</span>
                                        <strong style={{ color: '#0F172A' }}>{booking.fuel_pump || 'Standard Depot'}</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Diesel Rate:</span>
                                        <strong style={{ color: '#0F172A' }}>₹{booking.diesel_rate || 92} / Litre</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Sailing Date:</span>
                                        <strong style={{ color: '#0F172A' }}>{booking.sailing_date ? new Date(booking.sailing_date).toLocaleDateString('en-IN') : 'TBD'}</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '3px' }}>
                                        <span style={{ color: '#64748B' }}>Declared Cargo Value:</span>
                                        <strong style={{ color: '#0F172A' }}>₹{booking.declared_value ? Number(booking.declared_value).toLocaleString('en-IN') : 'N/A'}</strong>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ color: '#64748B' }}>Bill Party:</span>
                                        <strong style={{ color: '#0F172A' }}>{booking.billing_party_name || 'Standard Account'}</strong>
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

          {/* ── TABLE PAGINATION CONTROLS ── */}
          <div className="bookings-pagination-footer">
            <div className="pagination-info">
              Showing <strong>{bookings.length}</strong> of <strong>{totalBookings}</strong> total bookings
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

        {/* ── CREATE / EDIT BOOKING MODAL ── */}
        <CreateBookingModal
          isOpen={isModalOpen}
          editingBooking={editingBooking}
          targetBookingForLR={targetBookingForLR}
          onClose={() => {
            setIsModalOpen(false);
            setEditingBooking(null);
            setTargetBookingForLR(null);
          }}
          onBookingCreated={handleBookingCreated}
        />

        {/* ── PRINTABLE TRANSPORT DOCKET SLIP MODAL ── */}
        {/* ── PRINTABLE TRANSPORT DOCKET SLIP / SEEN INSPECTOR MODAL ── */}
        <TransportSlipModal
          isOpen={Boolean(inspectBooking)}
          booking={inspectBooking}
          onClose={() => setInspectBooking(null)}
          activeCompany={activeCompany}
          onConfirm={handleConfirmBooking}
          onEdit={(b) => {
            setInspectBooking(null);
            handleEditBooking(b);
          }}
        />

        {/* ── PENDING CONTAINERS DISPATCH ALERT POP-UP ── */}
        <PendingContainersModal
          isOpen={Boolean(pendingModalBooking)}
          booking={pendingModalBooking}
          onClose={() => setPendingModalBooking(null)}
          onDispatchNext={(b) => {
            handleOpenAddLR(b);
          }}
        />

        {/* ── CREATE LR POPUP MODAL ── */}
        <CreateLRModal
          isOpen={isLRModalOpen}
          initialBookingId={selectedBookingForLR?._id}
          onClose={() => {
            setIsLRModalOpen(false);
            setSelectedBookingForLR(null);
          }}
          onLRCreated={() => {
            setIsLRModalOpen(false);
            setSelectedBookingForLR(null);
            loadBookings();
          }}
        />
      </div>
    </AppLayout>
  );
};
export default BookingListPage;

