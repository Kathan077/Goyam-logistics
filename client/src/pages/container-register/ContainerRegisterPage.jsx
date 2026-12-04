import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  Truck,
  Ship,
  FileText,
  User,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Download,
  Printer,
  X,
  PackageCheck,
  Check,
  Copy,
  Eye,
  MessageSquare,
  ArrowUpDown,
  Trash2,
  Layers,
  Phone
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import containerRegisterService from '../../services/containerRegister.service';
import { useAuth } from '../../context/AuthContext';
import SelectWithOther from '../../components/common/SelectWithOther';
import ContainerDetailModal from './ContainerDetailModal';
import GatePassSlipModal from './GatePassSlipModal';
import './containerRegister.css';

export const ContainerRegisterPage = () => {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();

  // State
  const [containers, setContainers] = useState([]);
  const [stats, setStats] = useState({
    totalActive: 0,
    safeCount: 0,
    warningCount: 0,
    criticalCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters, Search & Sorting
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedRisk, setSelectedRisk] = useState('all'); // all, safe, warning, critical
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedLine, setSelectedLine] = useState('all');
  const [sortBy, setSortBy] = useState('risk_desc'); // risk_desc, days_desc, date_desc, cont_asc

  // Multi-Selection State for Bulk Operations
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals State
  const [detailModalTarget, setDetailModalTarget] = useState(null);
  const [gatePassModalTarget, setGatePassModalTarget] = useState(null);
  const [releaseModalTarget, setReleaseModalTarget] = useState(null); // single object or 'bulk'
  const [releaseReason, setReleaseReason] = useState('Empty handed back to Line Yard');
  const [gateOutDate, setGateOutDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [releasing, setReleasing] = useState(false);
  const [copiedContNo, setCopiedContNo] = useState(null);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load container register
  const loadRegister = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        risk: selectedRisk !== 'all' ? selectedRisk : undefined,
        size: selectedSize !== 'all' ? selectedSize : undefined,
      };

      const res = await containerRegisterService.getRegister(params);
      const containerList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : Array.isArray(res?.data?.containers)
        ? res.data.containers
        : [];

      setContainers(containerList);

      const pagination = res?.meta?.pagination || res?.pagination;
      setTotalPages(pagination?.totalPages || 1);
      setTotalCount(pagination?.total ?? containerList.length);

      const statsData = res?.meta?.stats || res?.stats;
      if (statsData) {
        setStats(statsData);
      } else {
        setStats({
          totalActive: containerList.length,
          safeCount: containerList.filter((c) => c.risk_status === 'safe').length,
          warningCount: containerList.filter((c) => c.risk_status === 'warning').length,
          criticalCount: containerList.filter((c) => c.risk_status === 'critical').length,
        });
      }
    } catch (err) {
      console.error('Failed to load container register:', err);
      setError('Unable to load container register. Please check your network or server connection.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedRisk, selectedSize]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister]);

  // Extract unique shipping lines for filter dropdown
  const uniqueShippingLines = useMemo(() => {
    const set = new Set();
    containers.forEach((c) => {
      const name = c.booking?.shipping_line?.name;
      if (name) set.add(name);
    });
    return Array.from(set);
  }, [containers]);

  // Filtered & Sorted Containers List on Client
  const processedContainers = useMemo(() => {
    let list = [...containers];

    // Shipping Line Filter
    if (selectedLine !== 'all') {
      list = list.filter((c) => c.booking?.shipping_line?.name === selectedLine);
    }

    // Sort
    list.sort((a, b) => {
      if (sortBy === 'risk_desc') {
        const remainingA = a.days_remaining !== undefined ? a.days_remaining : (a.retention_days || 30) - (a.days_elapsed || 0);
        const remainingB = b.days_remaining !== undefined ? b.days_remaining : (b.retention_days || 30) - (b.days_elapsed || 0);
        return remainingA - remainingB; // lowest days remaining first (most critical)
      }
      if (sortBy === 'days_desc') {
        return (b.days_elapsed || 0) - (a.days_elapsed || 0);
      }
      if (sortBy === 'date_desc') {
        return new Date(b.effective_date || 0) - new Date(a.effective_date || 0);
      }
      if (sortBy === 'cont_asc') {
        return (a.container_no || '').localeCompare(b.container_no || '');
      }
      return 0;
    });

    return list;
  }, [containers, selectedLine, sortBy]);

  // Handle Multi-Selection
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(processedContainers.map((c) => c._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Copy Container Number
  const handleCopyContNo = (e, contNo) => {
    e.stopPropagation();
    navigator.clipboard.writeText(contNo);
    setCopiedContNo(contNo);
    setTimeout(() => setCopiedContNo(null), 1800);
  };

  // WhatsApp Alert Generator
  const handleQuickWhatsAppAlert = (e, container) => {
    e.stopPropagation();
    const daysElapsed = container.days_elapsed || 0;
    const retentionDays = container.retention_days || 30;
    const daysRemaining = container.days_remaining !== undefined ? container.days_remaining : Math.max(0, retentionDays - daysElapsed);
    const lineName = container.booking?.shipping_line?.name || 'Line Carrier';
    const riskStatus = container.risk_status || (daysElapsed >= 25 ? 'critical' : daysElapsed >= 16 ? 'warning' : 'safe');

    const msg = `*GOYAM LOGISTICS - CONTAINER RETENTION NOTICE*
---------------------------------------
*Container No:* ${container.container_no}
*Shipping Line:* ${lineName}
*Linked LR:* ${container.lr_no} | *Booking:* ${container.booking_no}
*Days in Yard/Transit:* ${daysElapsed} of ${retentionDays} Free Days
*Free Days Remaining:* ${daysRemaining} days left
*Status:* ${riskStatus === 'critical' ? '🔴 DETENTION CRITICAL RISK' : riskStatus === 'warning' ? '🟡 APPROACHING DEADLINE' : '🟢 WITHIN FREE WINDOW'}

Kindly prioritize cargo discharge or empty return to avoid line demurrage penalties.
Thank you,
Goyam Logistics Operations`;

    const encoded = encodeURIComponent(msg);
    const driverPhone = container.lr?.driver_mobile ? container.lr.driver_mobile.replace(/[^0-9]/g, '') : '';
    const url = driverPhone ? `https://wa.me/${driverPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
  };

  // Handle Container Release (Single or Bulk)
  const handleConfirmRelease = async (e) => {
    e.preventDefault();
    try {
      setReleasing(true);

      if (releaseModalTarget === 'bulk') {
        // Bulk Release
        await Promise.all(
          selectedIds.map((id) =>
            containerRegisterService.releaseContainer(
              id,
              `${releaseReason} (Gate Out Date: ${gateOutDate})`
            )
          )
        );
        setSelectedIds([]);
      } else if (releaseModalTarget?._id) {
        // Single Release
        await containerRegisterService.releaseContainer(
          releaseModalTarget._id,
          `${releaseReason} (Gate Out Date: ${gateOutDate})`
        );
      }

      setReleaseModalTarget(null);
      await loadRegister();
    } catch (err) {
      console.error('Failed to release container:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to release container.');
    } finally {
      setReleasing(false);
    }
  };

  // Export to CSV
  const handleExportCSV = (listToExport = containers) => {
    if (listToExport.length === 0) {
      alert('No containers available to export.');
      return;
    }

    const headers = [
      'Container No',
      'Size',
      'Booking No',
      'LR No',
      'Shipping Line',
      'Vehicle Number',
      'Driver Name',
      'Driver Mobile',
      'In Date',
      'Days Elapsed',
      'Days Remaining',
      'Retention Days',
      'Risk Status',
    ];

    const rows = listToExport.map((c) => [
      `"${c.container_no || ''}"`,
      `"${c.lr?.truck_size || c.lr?.container_lines?.[0]?.container_size || '20 ft'}"`,
      `"${c.booking_no || ''}"`,
      `"${c.lr_no || ''}"`,
      `"${c.booking?.shipping_line?.name || ''}"`,
      `"${c.lr?.vehicle_number || ''}"`,
      `"${c.lr?.driver_name || ''}"`,
      `"${c.lr?.driver_mobile || ''}"`,
      `"${c.effective_date ? new Date(c.effective_date).toISOString().split('T')[0] : ''}"`,
      c.days_elapsed || 0,
      c.days_remaining || 0,
      c.retention_days || 30,
      `"${c.risk_status || 'safe'}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Container_Register_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AppLayout>
      <div className="container-register-page">
        {/* ── 1. PAGE HEADER ── */}
        <div className="cr-page-header">
          <div className="cr-header-left">
            <div className="cr-header-icon">
              <Boxes size={26} strokeWidth={2.4} />
            </div>
            <div className="cr-title-area">
              <h1 className="cr-page-title">Container Tracking &amp; 30-Day Retention Register</h1>
              <p className="cr-page-subtitle">
                <span>Active Yard Inventory &bull; Demurrage Prevention Engine &bull; Duplicate Prevention Rule 6.3</span>
              </p>
            </div>
          </div>

          <div className="cr-header-actions">
            <button
              type="button"
              className="cr-btn-refresh"
              onClick={loadRegister}
              disabled={loading}
              title="Refresh Container Register"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              className="cr-btn-print-summary"
              onClick={() => window.print()}
              title="Print Active Yard Stock Summary"
            >
              <Printer size={14} />
              <span>Print Yard Stock</span>
            </button>

            <button
              type="button"
              className="cr-btn-export"
              onClick={() => handleExportCSV(processedContainers)}
              title="Export visible containers to CSV"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* ── 2. CRITICAL DETENTION WARNING BANNER ── */}
        {stats.criticalCount > 0 && (
          <div className="cr-critical-banner">
            <div className="cr-critical-left">
              <ShieldAlert size={24} className="cr-critical-icon" />
              <div>
                <div className="cr-critical-title">
                  ⚠️ URGENT: {stats.criticalCount} Container(s) Exceeded 25 Days Retention Window!
                </div>
                <div className="cr-critical-sub">
                  These containers have been held for more than 25 days in yard/transit. Shipping line detention charges will apply after 30 days. Prioritize discharge or empty return immediately.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="cr-critical-btn"
              onClick={() => setSelectedRisk('critical')}
            >
              View {stats.criticalCount} Critical Units
            </button>
          </div>
        )}

        {/* ── 3. 4 INTERACTIVE KPI METRIC CARDS ── */}
        <div className="cr-kpi-grid">
          <div
            className={`cr-kpi-card kpi-total ${selectedRisk === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedRisk('all')}
            title="Click to view all active containers"
          >
            <div className="cr-kpi-info">
              <div className="cr-kpi-label">Active Containers</div>
              <div className="cr-kpi-value font-mono">{stats.totalActive}</div>
              <div className="cr-kpi-sub">Tracked across all Bookings &amp; LRs</div>
            </div>
            <div className="cr-kpi-icon-wrap">
              <Boxes size={22} />
            </div>
          </div>

          <div
            className={`cr-kpi-card kpi-safe ${selectedRisk === 'safe' ? 'active' : ''}`}
            onClick={() => setSelectedRisk(selectedRisk === 'safe' ? 'all' : 'safe')}
            title="Click to filter Safe Zone (<15 Days)"
          >
            <div className="cr-kpi-info">
              <div className="cr-kpi-label">Safe Zone (&lt;15 Days)</div>
              <div className="cr-kpi-value font-mono" style={{ color: '#059669' }}>
                {stats.safeCount}
              </div>
              <div className="cr-kpi-sub">Within standard free days window</div>
            </div>
            <div className="cr-kpi-icon-wrap">
              <CheckCircle2 size={22} />
            </div>
          </div>

          <div
            className={`cr-kpi-card kpi-warning ${selectedRisk === 'warning' ? 'active' : ''}`}
            onClick={() => setSelectedRisk(selectedRisk === 'warning' ? 'all' : 'warning')}
            title="Click to filter Caution (16-25 Days)"
          >
            <div className="cr-kpi-info">
              <div className="cr-kpi-label">Caution (16-25 Days)</div>
              <div className="cr-kpi-value font-mono" style={{ color: '#D97706' }}>
                {stats.warningCount}
              </div>
              <div className="cr-kpi-sub">Approaching line cutoff threshold</div>
            </div>
            <div className="cr-kpi-icon-wrap">
              <Clock size={22} />
            </div>
          </div>

          <div
            className={`cr-kpi-card kpi-critical ${selectedRisk === 'critical' ? 'active' : ''}`}
            onClick={() => setSelectedRisk(selectedRisk === 'critical' ? 'all' : 'critical')}
            title="Click to filter Detention Risk (>25 Days)"
          >
            <div className="cr-kpi-info">
              <div className="cr-kpi-label">Detention Risk (&gt;25 Days)</div>
              <div className="cr-kpi-value font-mono" style={{ color: '#DC2626' }}>
                {stats.criticalCount}
              </div>
              <div className="cr-kpi-sub">High risk of demurrage penalties</div>
            </div>
            <div className="cr-kpi-icon-wrap">
              <AlertTriangle size={22} />
            </div>
          </div>
        </div>

        {/* ── 4. FILTER, SEARCH & SORT DOCK ── */}
        <div className="cr-filter-dock">
          {/* Search Box */}
          <div className="cr-search-box">
            <Search size={15} color="#64748B" />
            <input
              type="text"
              placeholder="Search Container No, LR #, Booking #, Driver, Vehicle..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                <X size={14} color="#94A3B8" />
              </button>
            )}
          </div>

          {/* Risk Filter Tabs */}
          <div className="cr-filter-tabs">
            <button
              type="button"
              className={`cr-tab-btn ${selectedRisk === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedRisk('all')}
            >
              <span>All Active</span>
              <span className="font-mono">({stats.totalActive})</span>
            </button>
            <button
              type="button"
              className={`cr-tab-btn tab-safe ${selectedRisk === 'safe' ? 'active' : ''}`}
              onClick={() => setSelectedRisk('safe')}
            >
              <span>🟢 Safe (&lt;15d)</span>
              <span className="font-mono">({stats.safeCount})</span>
            </button>
            <button
              type="button"
              className={`cr-tab-btn tab-warning ${selectedRisk === 'warning' ? 'active' : ''}`}
              onClick={() => setSelectedRisk('warning')}
            >
              <span>🟡 Caution (16-25d)</span>
              <span className="font-mono">({stats.warningCount})</span>
            </button>
            <button
              type="button"
              className={`cr-tab-btn tab-critical ${selectedRisk === 'critical' ? 'active' : ''}`}
              onClick={() => setSelectedRisk('critical')}
            >
              <span>🔴 Risk (&gt;25d)</span>
              <span className="font-mono">({stats.criticalCount})</span>
            </button>
          </div>

          {/* Dropdown Filters & Sorting */}
          <div className="cr-filter-dropdowns">
            {/* Shipping Line Dropdown */}
            {uniqueShippingLines.length > 0 && (
              <select
                className="cr-select"
                value={selectedLine}
                onChange={(e) => setSelectedLine(e.target.value)}
              >
                <option value="all">All Shipping Lines</option>
                {uniqueShippingLines.map((line) => (
                  <option key={line} value={line}>
                    {line}
                  </option>
                ))}
              </select>
            )}

            {/* Size Dropdown */}
            <select
              className="cr-select"
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
            >
              <option value="all">All Sizes</option>
              <option value="20 ft">20 FT Containers</option>
              <option value="40 ft">40 FT Containers</option>
            </select>

            {/* Sort Dropdown */}
            <select
              className="cr-select font-mono"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="risk_desc">Sort: Urgent Countdown First</option>
              <option value="days_desc">Sort: Highest Days in Yard</option>
              <option value="date_desc">Sort: In-Date (Newest First)</option>
              <option value="cont_asc">Sort: Container No (A-Z)</option>
            </select>
          </div>
        </div>

        {/* ── 5. BULK ACTIONS FLOATING DOCK (When 1+ Selected) ── */}
        {selectedIds.length > 0 && (
          <div className="cr-bulk-dock">
            <div className="cr-bulk-left">
              <span className="cr-bulk-count-badge font-mono">
                {selectedIds.length} Container{selectedIds.length > 1 ? 's' : ''} Selected
              </span>
              <span style={{ fontSize: '0.80rem', color: '#CBD5E1' }}>
                Batch operation ready across yard stock
              </span>
            </div>

            <div className="cr-bulk-actions">
              <button
                type="button"
                className="cr-btn-bulk-export"
                onClick={() => {
                  const selectedList = processedContainers.filter((c) => selectedIds.includes(c._id));
                  handleExportCSV(selectedList);
                }}
              >
                <Download size={13} />
                <span>Export Selected</span>
              </button>

              <button
                type="button"
                className="cr-btn-bulk-gateout"
                onClick={() => {
                  setReleaseModalTarget('bulk');
                  setReleaseReason('Bulk Empty returned to Shipping Line Depot');
                }}
              >
                <PackageCheck size={14} />
                <span>Bulk Gate Out ({selectedIds.length})</span>
              </button>

              <button
                type="button"
                className="cr-btn-bulk-clear"
                onClick={() => setSelectedIds([])}
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* ── 6. DATA TABLE / REGISTER ── */}
        <div className="cr-table-card">
          {loading ? (
            /* Modern Shimmer Skeleton Loader */
            <div style={{ padding: '8px 0' }}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="cr-skeleton-row">
                  <div className="cr-skeleton-box" style={{ width: '20px' }} />
                  <div className="cr-skeleton-box" style={{ width: '130px' }} />
                  <div className="cr-skeleton-box" style={{ width: '110px' }} />
                  <div className="cr-skeleton-box" style={{ width: '160px' }} />
                  <div className="cr-skeleton-box" style={{ width: '140px' }} />
                  <div className="cr-skeleton-box" style={{ width: '100px' }} />
                  <div className="cr-skeleton-box" style={{ width: '170px' }} />
                  <div className="cr-skeleton-box" style={{ width: '80px' }} />
                </div>
              ))}
            </div>
          ) : error ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#DC2626' }}>
              <AlertTriangle size={32} style={{ margin: '0 auto 8px' }} />
              <div>{error}</div>
            </div>
          ) : processedContainers.length === 0 ? (
            <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748B' }}>
              <Boxes size={48} color="#CBD5E1" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ margin: '0 0 6px 0', color: '#0F172A', fontWeight: 800 }}>
                No Containers Found
              </h3>
              <p style={{ margin: '0 auto 16px', maxWidth: '440px', fontSize: '0.84rem' }}>
                {searchTerm || selectedRisk !== 'all' || selectedLine !== 'all'
                  ? 'No active containers matched your current filter and search criteria.'
                  : 'Active containers appear here automatically whenever an LR (Lorry Receipt) is dispatched with a container number.'}
              </p>
              <button
                type="button"
                className="cr-btn-export"
                onClick={() => navigate('/bookings')}
              >
                Go to Bookings &amp; Create LR
              </button>
            </div>
          ) : (
            <table className="cr-table">
              <colgroup>
                <col className="cr-col-check" />
                <col className="cr-col-cont" />
                <col className="cr-col-trips" />
                <col className="cr-col-carrier" />
                <col className="cr-col-fleet" />
                <col className="cr-col-indate" />
                <col className="cr-col-retention" />
                <col className="cr-col-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th className="cr-col-check">
                    <input
                      type="checkbox"
                      checked={
                        processedContainers.length > 0 &&
                        processedContainers.every((c) => selectedIds.includes(c._id))
                      }
                      onChange={handleSelectAll}
                      title="Select / Deselect all visible containers"
                      style={{ cursor: 'pointer' }}
                    />
                  </th>
                  <th className="cr-col-cont">Container No &amp; Specs</th>
                  <th className="cr-col-trips">Linked Trips</th>
                  <th className="cr-col-carrier">Shipping Line &amp; Route</th>
                  <th className="cr-col-fleet">Fleet &amp; Driver</th>
                  <th className="cr-col-indate">In Date</th>
                  <th className="cr-col-retention">30-Day Retention Countdown</th>
                  <th className="cr-col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {processedContainers.map((entry) => {
                  const size =
                    entry.lr?.truck_size ||
                    entry.lr?.container_lines?.[0]?.container_size ||
                    '20 ft';
                  const type =
                    entry.lr?.container_lines?.[0]?.container_type || 'Dry';
                  const inDateStr = entry.effective_date
                    ? new Date(entry.effective_date).toLocaleDateString('en-GB')
                    : '—';

                  const riskClass = entry.risk_status || 'safe';
                  const isSelected = selectedIds.includes(entry._id);

                  // Relative age text
                  const daysElapsed = entry.days_elapsed || 0;
                  const relativeAgeStr =
                    daysElapsed === 0
                      ? 'Today'
                      : daysElapsed === 1
                      ? 'Yesterday'
                      : `${daysElapsed}d ago`;

                  return (
                    <tr key={entry._id} className={isSelected ? 'row-selected' : ''}>
                      {/* Checkbox */}
                      <td className="cr-col-check">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(entry._id)}
                          style={{ cursor: 'pointer' }}
                        />
                      </td>

                      {/* 1. Container No & Specs */}
                      <td className="cr-col-cont">
                        <div className="cr-cell-container">
                          <div className="cr-cont-no-row">
                            <span
                              className="cr-cont-no font-mono"
                              onClick={() => setDetailModalTarget(entry)}
                              title="Click to open Container 360° Inspector"
                            >
                              {entry.container_no}
                            </span>
                            <button
                              type="button"
                              className="cr-btn-copy-mini"
                              onClick={(e) => handleCopyContNo(e, entry.container_no)}
                              title="Copy Container Number"
                            >
                              {copiedContNo === entry.container_no ? (
                                <Check size={12} color="#059669" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                          <div className="cr-cont-chips">
                            <span
                              className={`cr-chip ${
                                size === '40 ft' ? 'chip-size-40' : 'chip-size-20'
                              }`}
                            >
                              {size}
                            </span>
                            <span className="cr-chip chip-type">{type}</span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Linked Trips */}
                      <td className="cr-col-trips">
                        <div className="cr-cell-trips font-mono">
                          <span
                            className="cr-booking-link"
                            onClick={() => navigate('/bookings')}
                            title="Open Booking"
                          >
                            <FileText size={10} />
                            <span>{entry.booking_no}</span>
                          </span>
                          <span
                            className="cr-lr-link"
                            onClick={() => navigate(`/lrs?search=${entry.lr_no}`)}
                            title="Open LR Bilty"
                          >
                            <Truck size={10} />
                            <span>LR:{entry.lr_no}</span>
                          </span>
                        </div>
                      </td>

                      {/* 3. Shipping Line & Route */}
                      <td className="cr-col-carrier">
                        <div className="cr-cell-carrier">
                          <div className="cr-carrier-name">
                            <Ship size={12} color="#059669" />
                            <span>{entry.booking?.shipping_line?.name || 'Line Carrier'}</span>
                          </div>
                          <div className="cr-carrier-sub">
                            <span>
                              {entry.booking?.customer?.name ||
                                entry.booking?.consignor ||
                                'Consignor'}
                            </span>
                            {entry.booking?.port && <span> &bull; {entry.booking?.port}</span>}
                          </div>
                        </div>
                      </td>

                      {/* 4. Fleet & Driver */}
                      <td className="cr-col-fleet">
                        <div className="cr-cell-fleet">
                          {entry.lr?.vehicle_number ? (
                            <div className="cr-hsrp-plate font-mono">
                              <span className="cr-hsrp-blue-band">IND</span>
                              <span>{entry.lr.vehicle_number}</span>
                            </div>
                          ) : (
                            <span style={{ color: '#94A3B8', fontSize: '0.74rem' }}>Unassigned</span>
                          )}
                          {entry.lr?.driver_name && (
                            <div className="cr-driver-sub">
                              <User size={10} color="#64748B" />
                              <span>{entry.lr.driver_name}</span>
                              {entry.lr?.driver_mobile && (
                                <span className="font-mono">({entry.lr.driver_mobile})</span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 5. In Date */}
                      <td className="cr-col-indate">
                        <div className="cr-cell-indate font-mono">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', color: '#334155' }}>
                            <Calendar size={11} color="#64748B" />
                            <span>{inDateStr}</span>
                          </div>
                          <span className="cr-indate-badge">{relativeAgeStr}</span>
                        </div>
                      </td>

                      {/* 6. 30-Day Retention Countdown Widget */}
                      <td className="cr-col-retention">
                        <div className="cr-retention-widget font-mono">
                          <div className="cr-retention-top">
                            <span className="cr-day-count">
                              Day {entry.days_elapsed || 0} / {entry.retention_days || 30}
                            </span>
                            <span className={`cr-days-left-badge badge-${riskClass}`}>
                              <span className="cr-pulse-dot" />
                              <span>
                                {entry.days_remaining > 0
                                  ? `${entry.days_remaining}d Left`
                                  : 'Detention!'}
                              </span>
                            </span>
                          </div>
                          <div className="cr-retention-track">
                            <div
                              className={`cr-retention-fill fill-${riskClass}`}
                              style={{ width: `${entry.percent_used || 0}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 7. Pro Row Actions */}
                      <td className="cr-col-actions">
                        <div className="cr-actions-cell" style={{ justifyContent: 'center' }}>
                          {/* 1. Inspect 360 Modal */}
                          <button
                            type="button"
                            className="cr-btn-action-inspect"
                            onClick={() => setDetailModalTarget(entry)}
                            title="Inspect Container 360°"
                          >
                            <Eye size={13} strokeWidth={2.4} />
                          </button>

                          {/* 2. WhatsApp Retention Notice */}
                          <button
                            type="button"
                            className="cr-btn-action-wa"
                            onClick={(e) => handleQuickWhatsAppAlert(e, entry)}
                            title="Send Retention Notice via WhatsApp"
                          >
                            <MessageSquare size={13} strokeWidth={2.4} />
                          </button>

                          {/* 3. Print EIR Gate Slip */}
                          <button
                            type="button"
                            className="cr-btn-action-print"
                            onClick={() => setGatePassModalTarget(entry)}
                            title="Print Yard Gate Pass / EIR Slip"
                          >
                            <Printer size={13} />
                          </button>

                          {/* 4. Gate Out Button */}
                          <button
                            type="button"
                            className="cr-btn-release"
                            onClick={() => {
                              setReleaseModalTarget(entry);
                              setReleaseReason('Empty returned to Shipping Line Yard');
                            }}
                            title="Gate Out / Release this container from register"
                          >
                            <PackageCheck size={12} strokeWidth={2.4} />
                            <span>Gate Out</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* ── 7. PAGINATION FOOTER ── */}
          {processedContainers.length > 0 && (
            <div className="cr-pagination-dock font-mono">
              <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                Showing <strong>{processedContainers.length}</strong> of{' '}
                <strong>{totalCount}</strong> containers
              </span>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="cr-btn-refresh"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '4px 10px' }}
                >
                  Prev
                </button>
                <span style={{ fontSize: '0.78rem', color: '#0F172A', fontWeight: 800 }}>
                  Page {page} of {totalPages || 1}
                </span>
                <button
                  type="button"
                  className="cr-btn-refresh"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '4px 10px' }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── 8. CONTAINER 360° DETAIL MODAL ── */}
        <ContainerDetailModal
          isOpen={Boolean(detailModalTarget)}
          container={detailModalTarget}
          onClose={() => setDetailModalTarget(null)}
          onGateOut={(cont) => {
            setDetailModalTarget(null);
            setReleaseModalTarget(cont);
            setReleaseReason('Empty returned to Shipping Line Yard');
          }}
          onPrintPass={(cont) => {
            setDetailModalTarget(null);
            setGatePassModalTarget(cont);
          }}
        />

        {/* ── 9. GATE PASS / EIR PRINT SLIP MODAL ── */}
        <GatePassSlipModal
          isOpen={Boolean(gatePassModalTarget)}
          container={gatePassModalTarget}
          onClose={() => setGatePassModalTarget(null)}
        />

        {/* ── 10. MANUAL RELEASE / GATE-OUT MODAL (Single or Bulk) ── */}
        {Boolean(releaseModalTarget) && (
          <div className="cr-modal-overlay" onClick={() => setReleaseModalTarget(null)}>
            <div className="cr-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="cr-modal-header">
                <h3 className="cr-modal-title">
                  {releaseModalTarget === 'bulk'
                    ? `Confirm Bulk Gate Out (${selectedIds.length} Containers)`
                    : 'Confirm Container Gate Out / Release'}
                </h3>
                <button
                  type="button"
                  onClick={() => setReleaseModalTarget(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <X size={18} color="#64748B" />
                </button>
              </div>

              <form onSubmit={handleConfirmRelease}>
                <div className="cr-modal-body">
                  {releaseModalTarget === 'bulk' ? (
                    <div
                      style={{
                        background: '#F0FDF4',
                        border: '1px solid #BBF7D0',
                        borderRadius: '8px',
                        padding: '12px 14px',
                        marginBottom: '16px',
                      }}
                    >
                      <div style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 800 }}>
                        BULK BATCH DISCHARGE
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#15803D', marginTop: '3px' }}>
                        You are releasing <strong>{selectedIds.length}</strong> selected containers simultaneously.
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        padding: '12px 14px',
                        marginBottom: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>
                          CONTAINER NO
                        </div>
                        <div
                          className="font-mono"
                          style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0F172A' }}
                        >
                          {releaseModalTarget?.container_no}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>
                          LINKED LR #
                        </div>
                        <div
                          className="font-mono"
                          style={{ fontSize: '0.88rem', fontWeight: 800, color: '#1D4ED8' }}
                        >
                          {releaseModalTarget?.lr_no}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="cr-modal-field">
                    <label>Gate Out Date &amp; Time:</label>
                    <input
                      type="date"
                      value={gateOutDate}
                      onChange={(e) => setGateOutDate(e.target.value)}
                      required
                    />
                  </div>

                  <div className="cr-modal-field">
                    <label>Gate Out / Release Reason:</label>
                    <SelectWithOther
                      value={releaseReason}
                      onChange={(e) => setReleaseReason(e.target.value)}
                      inputPlaceholder="Type release reason manually..."
                    >
                      <option value="Empty handed back to Line Yard">
                        Empty handed back to Line Yard
                      </option>
                      <option value="Discharged at Final Factory / Consignee">
                        Discharged at Final Factory / Consignee
                      </option>
                      <option value="Port Terminal In-Gated & Cleared">
                        Port Terminal In-Gated &amp; Cleared
                      </option>
                      <option value="Direct Line Interchange / ICD Return">
                        Direct Line Interchange / ICD Return
                      </option>
                      <option value="Manual Yard Stock Adjustment">
                        Manual Yard Stock Adjustment
                      </option>
                    </SelectWithOther>
                  </div>

                  <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '10px 0 0' }}>
                    Releasing this container will remove it from the active 30-day retention countdown and release the duplicate block so it can be re-allocated in future bookings.
                  </p>
                </div>

                <div className="cr-modal-footer">
                  <button
                    type="button"
                    className="cr-modal-cancel"
                    onClick={() => setReleaseModalTarget(null)}
                    disabled={releasing}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="cr-modal-submit-release"
                    disabled={releasing}
                  >
                    {releasing ? 'Releasing...' : 'Confirm Gate Out'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default ContainerRegisterPage;
