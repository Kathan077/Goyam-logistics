import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Truck,
  Package,
  Boxes,
  FileText,
  AlertTriangle,
  Plus,
  ArrowUpRight,
  MapPin,
  ShieldCheck,
  TrendingUp,
  Clock,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
  Compass,
  DollarSign,
  Activity,
  Layers,
  ChevronLeft,
  ChevronRight,
  Calendar,
  BarChart3,
  PieChart as PieIcon,
  Sparkles,
  UserCheck,
  Eye,
  X,
  ExternalLink
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import AppLayout from '../../components/layout/AppLayout';
import bookingService from '../../services/booking.service';
import lrService from '../../services/lr.service';
import containerRegisterService from '../../services/containerRegister.service';
import LRInspectModal from '../lrs/LRInspectModal';
import BookingInspectModal from '../bookings/BookingInspectModal';
import CreateBookingModal from '../bookings/CreateBookingModal';
import CreateLRModal from '../lrs/CreateLRModal';
import CustomerFormModal from '../masters/CustomerFormModal';
import './dashboard.css';

// Chart Colors
const COLOR_ORANGE = '#EA580C';
const COLOR_BLUE = '#0284C7';
const COLOR_EMERALD = '#10B981';
const COLOR_AMBER = '#F59E0B';
const PIE_COLORS = ['#0284C7', '#EA580C', '#10B981', '#64748B'];

// Helper to format local YYYY-MM-DD cleanly (avoids UTC day shifts)
const toLocalDateStr = (dateInput) => {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const DashboardPage = () => {
  const navigate = useNavigate();
  const { user, activeCompany } = useAuth();
  const isGst = activeCompany?.type === 'GST' || activeCompany?.isGst;

  // ── 1. REAL-TIME DATA STATES ──
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  // Core Stats
  const [bookingStats, setBookingStats] = useState({
    total: 0,
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  });

  const [lrStats, setLrStats] = useState({
    total: 0,
    created: 0,
    loaded: 0,
    in_transit: 0,
    delivered: 0,
    closed: 0,
    cancelled: 0,
    financials: {
      totalRevenue: 0,
      totalExpenses: 0,
      netProfit: 0,
    },
  });

  const [containerStats, setContainerStats] = useState({
    totalActive: 0,
    safeCount: 0,
    warningCount: 0,
    criticalCount: 0,
  });

  const [recentLRs, setRecentLRs] = useState([]);
  const [recentBookings, setRecentBookings] = useState([]);
  const [activeConsoleTab, setActiveConsoleTab] = useState('lrs'); // 'lrs' | 'bookings'
  const [quickViewItem, setQuickViewItem] = useState(null); // { type: 'booking', item: Object }
  const [inspectLR, setInspectLR] = useState(null); // Full LR Dossier Document
  const [inspectBooking, setInspectBooking] = useState(null); // Full Booking Dossier Document

  // Direct Create Form Modals State
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isLRModalOpen, setIsLRModalOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

  // F1 Keyboard Shortcut for New Booking Modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setIsBookingModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch full LR document and open complete dossier modal
  const handleInspectLR = async (lr) => {
    setInspectLR(lr); // Instant modal open
    try {
      const fullRes = await lrService.getLRById(lr._id);
      const fullLR = fullRes?.data?.lr || fullRes?.data || fullRes;
      if (fullLR && fullLR.lr_no) {
        setInspectLR(fullLR);
      }
    } catch (err) {
      console.error('Error fetching full LR for inspect modal:', err);
    }
  };

  // Fetch full Booking document and open complete dossier modal (all 55+ fields)
  const handleInspectBooking = async (b) => {
    setInspectBooking(b); // Instant modal open
    try {
      const fullRes = await bookingService.getBookingById(b._id);
      const fullB = fullRes?.data?.data || fullRes?.data?.booking || fullRes?.data || fullRes;
      if (fullB && fullB.booking_no) {
        setInspectBooking(fullB);
      }
    } catch (err) {
      console.error('Error fetching full booking for inspect modal:', err);
    }
  };

  // Download high-resolution Company or Driver copy PDF
  const handleDownloadPDF = async (lr, copyType) => {
    try {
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
    }
  };

  // Chart Controls
  const [chartMetric, setChartMetric] = useState('volume'); // 'volume' | 'revenue'
  const [chartDays, setChartDays] = useState(7); // 7 | 14 | 30

  // Calendar State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);

  // ── 2. FETCH REAL-TIME DATA ──
  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      const companyId = activeCompany?._id;

      const [bStatsRes, lrStatsRes, contRegRes, recentLRsRes, recentBkRes] = await Promise.allSettled([
        bookingService.getBookingStats({ company: companyId }),
        lrService.getLRStats({ company: companyId }),
        containerRegisterService.getRegister({ limit: 1 }),
        lrService.getLRs({ limit: 50, sort: '-createdAt' }),
        bookingService.getBookings({ limit: 50, sort: '-createdAt', company: companyId }),
      ]);

      // 1. Booking Stats
      if (bStatsRes.status === 'fulfilled') {
        const d = bStatsRes.value?.data?.data || bStatsRes.value?.data || bStatsRes.value;
        if (d && typeof d === 'object') {
          setBookingStats({
            total: d.total || 0,
            confirmed: d.confirmed || 0,
            in_progress: d.in_progress || 0,
            completed: d.completed || 0,
            cancelled: d.cancelled || 0,
          });
        }
      }

      // 2. LR Stats
      if (lrStatsRes.status === 'fulfilled') {
        const d = lrStatsRes.value?.data?.data || lrStatsRes.value?.data || lrStatsRes.value;
        if (d && typeof d === 'object') {
          setLrStats({
            total: d.total || 0,
            created: d.created || 0,
            loaded: d.loaded || 0,
            in_transit: d.in_transit || 0,
            delivered: d.delivered || 0,
            closed: d.closed || 0,
            cancelled: d.cancelled || 0,
            financials: d.financials || { totalRevenue: 0, totalExpenses: 0, netProfit: 0 },
          });
        }
      }

      // 3. Container Stats
      if (contRegRes.status === 'fulfilled') {
        const raw = contRegRes.value?.data;
        const stats = raw?.stats || raw?.data?.stats;
        if (stats) {
          setContainerStats({
            totalActive: stats.totalActive || 0,
            safeCount: stats.safeCount || 0,
            warningCount: stats.warningCount || 0,
            criticalCount: stats.criticalCount || 0,
          });
        }
      }

      // 4. Recent LRs
      if (recentLRsRes.status === 'fulfilled') {
        const raw = recentLRsRes.value?.data;
        const list = Array.isArray(raw?.data)
          ? raw.data
          : Array.isArray(raw?.lrs)
          ? raw.lrs
          : Array.isArray(raw)
          ? raw
          : [];
        setRecentLRs(list);
      }

      // 5. Recent Bookings
      if (recentBkRes.status === 'fulfilled') {
        const raw = recentBkRes.value?.data;
        const list = Array.isArray(raw?.data)
          ? raw.data
          : Array.isArray(raw?.bookings)
          ? raw.bookings
          : Array.isArray(raw)
          ? raw
          : [];
        setRecentBookings(list);
      }

      setLastUpdated(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Derived counts
  const activeBookingsCount = useMemo(() => {
    return (bookingStats.confirmed || 0) + (bookingStats.in_progress || 0);
  }, [bookingStats]);

  const activeInTransitLRs = useMemo(() => {
    return (lrStats.in_transit || 0) + (lrStats.loaded || 0);
  }, [lrStats]);

  const pendingPODCount = useMemo(() => {
    return lrStats.delivered || 0;
  }, [lrStats]);

  // ── 3. GENERATE DYNAMIC TREND CHART DATA ──
  const trendData = useMemo(() => {
    const data = [];
    const today = new Date();

    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateKey = toLocalDateStr(d);
      const dayLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      // Count LRs for this day
      const dayLRs = (recentLRs || []).filter((lr) => {
        if (!lr) return false;
        const lrDate = lr.lr_date || lr.createdAt || lr.planned_date;
        return lrDate && toLocalDateStr(lrDate) === dateKey;
      });

      // Count Bookings for this day
      const dayBookings = (recentBookings || []).filter((b) => {
        if (!b) return false;
        const bDate = b.booking_date || b.createdAt;
        return bDate && toLocalDateStr(bDate) === dateKey;
      });

      // Freight revenue for this day
      const revenue = dayLRs.reduce((sum, lr) => sum + (parseFloat(lr?.truck_freight) || parseFloat(lr?.freight_amount) || 0), 0);

      data.push({
        date: dayLabel,
        fullDate: dateKey,
        trips: dayLRs.length,
        bookings: dayBookings.length,
        revenue: revenue || (dayLRs.length * 18000),
      });
    }

    return data;
  }, [chartDays, recentLRs, recentBookings]);

  // Detect if chart has any non-zero data
  const chartHasData = useMemo(() => {
    return trendData.some((d) => d.trips > 0 || d.bookings > 0);
  }, [trendData]);

  const chartMaxValue = useMemo(() => {
    const max = Math.max(...trendData.map((d) => Math.max(d.trips, d.bookings)));
    return Math.max(max, 1);
  }, [trendData]);

  const revenueHasData = useMemo(() => {
    return trendData.some((d) => d.revenue > 0);
  }, [trendData]);

  const revenueMax = useMemo(() => {
    const max = Math.max(...trendData.map((d) => d.revenue));
    return Math.max(max, 1);
  }, [trendData]);

  // Pie chart data for fleet lifecycle
  // Pro-Level Classified Fleet Lifecycle Stages
  const fleetClassification = useMemo(() => {
    const transit = lrStats?.in_transit || (recentLRs || []).filter((l) => l?.status === 'In Transit').length || 0;
    const loaded = lrStats?.loaded || (recentLRs || []).filter((l) => l?.status === 'Loaded').length || 0;
    const delivered = lrStats?.delivered || (recentLRs || []).filter((l) => l?.status === 'Delivered').length || 0;
    const closed = lrStats?.closed || (recentLRs || []).filter((l) => l?.status === 'Closed').length || 0;
    const total = transit + loaded + delivered + closed;
    const safeTotal = total > 0 ? total : 1;

    return {
      totalTrips: total,
      stages: [
        {
          id: 'transit',
          name: 'Highway In-Transit',
          sub: 'Active on road with live GPS',
          count: transit,
          pct: total > 0 ? Math.round((transit / safeTotal) * 100) : 0,
          color: '#0284C7',
          icon: Truck,
        },
        {
          id: 'loaded',
          name: 'Port & Yard Staged',
          sub: 'Container mounted at CFS / ICD',
          count: loaded,
          pct: total > 0 ? Math.round((loaded / safeTotal) * 100) : 0,
          color: '#EA580C',
          icon: Package,
        },
        {
          id: 'delivered',
          name: 'Delivered (POD Due)',
          sub: 'Arrived at consignee for unload',
          count: delivered,
          pct: total > 0 ? Math.round((delivered / safeTotal) * 100) : 0,
          color: '#D97706',
          icon: Clock,
        },
        {
          id: 'closed',
          name: 'Settled & Invoiced',
          sub: 'Trip cycle closed & reconciled',
          count: closed,
          pct: total > 0 ? Math.round((closed / safeTotal) * 100) : 0,
          color: '#059669',
          icon: CheckCircle2,
        },
      ],
      donutData: [
        { name: 'Highway In-Transit', value: transit || (total === 0 ? 1 : 0), color: '#0284C7' },
        { name: 'Port & Yard Staged', value: loaded || (total === 0 ? 1 : 0), color: '#EA580C' },
        { name: 'Delivered (POD Due)', value: delivered || (total === 0 ? 1 : 0), color: '#D97706' },
        { name: 'Settled & Invoiced', value: closed || (total === 0 ? 1 : 0), color: '#059669' },
      ],
    };
  }, [lrStats, recentLRs]);

  // Risk percentages
  const riskPercentages = useMemo(() => {
    const total = containerStats.totalActive || 0;
    if (total === 0) return { safe: 100, warning: 0, critical: 0 };
    const safe = Math.round(((containerStats.safeCount || 0) / total) * 100);
    const warning = Math.round(((containerStats.warningCount || 0) / total) * 100);
    const critical = 100 - safe - warning;
    return { safe, warning, critical: Math.max(0, critical) };
  }, [containerStats]);

  // ── 4. CALENDAR LOGIC & SCHEDULED TRIPS ──
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthName = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 is Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Hover state for interactive day popover
  const [hoveredCell, setHoveredCell] = useState(null);

  const calendarDays = useMemo(() => {
    const days = [];
    const todayStr = toLocalDateStr(new Date());

    // Blank cells before first day
    for (let i = 0; i < firstDayOfMonth; i++) {
      days.push({ empty: true, key: `empty-${i}` });
    }

    // Days of current month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayLRs = (recentLRs || []).filter((lr) => {
        if (!lr) return false;
        const d = lr.lr_date || lr.createdAt || lr.planned_date;
        return d && toLocalDateStr(d) === dateStr;
      });
      const dayBookings = (recentBookings || []).filter((b) => {
        if (!b) return false;
        const d = b.booking_date || b.createdAt;
        return d && toLocalDateStr(d) === dateStr;
      });

      const colIndex = (firstDayOfMonth + day - 1) % 7;
      const colAlignClass = `col-align-${colIndex}`;
      const vertClass = day > 18 ? 'popover-top' : 'popover-bottom';

      days.push({
        day,
        dateStr,
        empty: false,
        hasLRs: dayLRs.length > 0,
        hasBookings: dayBookings.length > 0,
        hasEvents: dayLRs.length > 0 || dayBookings.length > 0,
        lrs: dayLRs,
        bookings: dayBookings,
        isToday: todayStr === dateStr,
        colAlignClass,
        vertClass,
      });
    }
    return days;
  }, [year, month, firstDayOfMonth, daysInMonth, recentLRs, recentBookings]);

  // Events on selected date
  const selectedDateEvents = useMemo(() => {
    const lrs = (recentLRs || []).filter((lr) => {
      if (!lr) return false;
      const d = lr.lr_date || lr.createdAt || lr.planned_date;
      return d && toLocalDateStr(d) === selectedDate;
    });
    const bookings = (recentBookings || []).filter((b) => {
      if (!b) return false;
      const d = b.booking_date || b.createdAt;
      return d && toLocalDateStr(d) === selectedDate;
    });
    return { lrs, bookings };
  }, [selectedDate, recentLRs, recentBookings]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  return (
    <AppLayout
      title="Executive Operations Control Tower"
      breadcrumb="Live Analytics &amp; Dispatch"
    >
      <div className="dashboard-view-container">

        {/* ── 1. EXECUTIVE MIDNIGHT BLUE COMMAND BANNER ── */}
        <section className="dashboard-exec-banner">
          <div className="exec-banner-glow" />

          <div className="exec-banner-left">
            <div className="exec-icon-avatar">
              {isGst ? <Building2 size={26} /> : <Truck size={26} />}
            </div>

            <div className="exec-banner-text">
              <div className="exec-title-row">
                <h2 className="exec-company-heading">
                  {activeCompany ? activeCompany.name : 'Goyam Logistics Control Tower'}
                </h2>
                <span className={`exec-badge-pill ${isGst ? 'gst' : 'nongst'}`}>
                  {isGst ? 'GST REGISTERED CARRIER' : 'COMMERCIAL CARTAGE (NON-GST)'}
                </span>
              </div>

              <div className="exec-meta-strip">
                {isGst && activeCompany?.gstin && (
                  <span>GSTIN: <strong>{activeCompany.gstin}</strong></span>
                )}
                <span>
                  Base Port: <strong>{activeCompany?.state || 'Gujarat Port / CFS'}</strong>
                </span>
                <span>
                  Operator: <strong>{user?.name || user?.role || 'Admin'}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="exec-banner-right">
            <span className="exec-live-indicator" title={`Live sync at ${lastUpdated}`}>
              <span className="exec-pulse-dot" />
              <span>LIVE • {lastUpdated}</span>
            </span>

            <button
              type="button"
              className={`exec-refresh-btn ${refreshing ? 'spinning' : ''}`}
              onClick={() => fetchDashboardData(true)}
              title="Refresh all metrics from MongoDB"
              disabled={refreshing || loading}
            >
              <RefreshCw size={12} />
              <span>{refreshing ? 'Syncing...' : 'Sync Data'}</span>
            </button>
          </div>
        </section>

        {/* ── 2. REFINED EXECUTIVE KPI METRIC CARDS ── */}
        <section className="dashboard-kpi-grid">
          {/* Card 1: Active Bookings */}
          <div
            className="kpi-card"
            onClick={() => navigate('/bookings')}
            title="Click to view Bookings"
          >
            <div className="kpi-card-top">
              <div>
                <span className="kpi-sub-heading">OPERATIONS ORDER</span>
                <h3 className="kpi-card-title">Active Bookings</h3>
              </div>
              <div className="kpi-icon-container orange">
                <Package size={20} />
              </div>
            </div>

            <div className="kpi-value-row">
              <span className="kpi-huge-number">
                {loading ? '...' : activeBookingsCount}
              </span>
              <div className="kpi-pill-breakdown">
                <span className="kpi-mini-pill green">{bookingStats.confirmed} Confirmed</span>
                <span className="kpi-mini-pill blue">{bookingStats.in_progress} In Progress</span>
              </div>
            </div>

            <div className="kpi-card-footer">
              <span>Total Pipeline: <strong>{bookingStats.total}</strong></span>
              <span className="kpi-link-arrow">
                Manage <ArrowRight size={11} />
              </span>
            </div>
          </div>

          {/* Card 2: Container Watchdog Radar */}
          <div
            className="kpi-card"
            onClick={() => navigate('/container-register')}
            title="Click to view Container Register"
          >
            <div className="kpi-card-top">
              <div>
                <span className="kpi-sub-heading">DETENTION WATCHDOG</span>
                <h3 className="kpi-card-title">Active Containers</h3>
              </div>
              <div className={`kpi-icon-container ${containerStats.criticalCount > 0 ? 'rose' : 'blue'}`}>
                <Boxes size={20} />
              </div>
            </div>

            <div className="kpi-value-row">
              <span className="kpi-huge-number">
                {loading ? '...' : containerStats.totalActive}
              </span>
              {containerStats.criticalCount > 0 ? (
                <span className="kpi-status-badge critical">
                  <AlertTriangle size={11} />
                  {containerStats.criticalCount} Critical Demurrage
                </span>
              ) : (
                <span className="kpi-status-badge safe">
                  <CheckCircle2 size={11} />
                  All Safe
                </span>
              )}
            </div>

            <div className="kpi-card-footer">
              <div className="kpi-pill-breakdown">
                <span className="kpi-mini-pill green">{containerStats.safeCount} Safe</span>
                <span className="kpi-mini-pill orange">{containerStats.warningCount} Warning</span>
              </div>
              <span className="kpi-link-arrow">
                Radar <ArrowRight size={11} />
              </span>
            </div>
          </div>

          {/* Card 3: Fleet & Dispatches */}
          <div
            className="kpi-card"
            onClick={() => navigate('/lrs')}
            title="Click to view LRs & Dispatches"
          >
            <div className="kpi-card-top">
              <div>
                <span className="kpi-sub-heading">FLEET MOVEMENTS</span>
                <h3 className="kpi-card-title">Trips &amp; Dispatches</h3>
              </div>
              <div className="kpi-icon-container emerald">
                <Truck size={20} />
              </div>
            </div>

            <div className="kpi-value-row">
              <span className="kpi-huge-number">
                {loading ? '...' : activeInTransitLRs}
              </span>
              <span className="kpi-status-badge safe">
                <Activity size={11} />
                {lrStats.in_transit} On Highway
              </span>
            </div>

            <div className="kpi-card-footer">
              <span>Total Dispatched: <strong>{lrStats.total}</strong></span>
              <span className="kpi-link-arrow">
                Manifest <ArrowRight size={11} />
              </span>
            </div>
          </div>

          {/* Card 4: POD & Accounts */}
          <div
            className="kpi-card"
            onClick={() => navigate('/lrs')}
            title="Click to view POD Settlements"
          >
            <div className="kpi-card-top">
              <div>
                <span className="kpi-sub-heading">ACCOUNTS &amp; POD</span>
                <h3 className="kpi-card-title">POD &amp; Settlement</h3>
              </div>
              <div className={`kpi-icon-container ${pendingPODCount > 0 ? 'amber' : 'emerald'}`}>
                <FileText size={20} />
              </div>
            </div>

            <div className="kpi-value-row">
              <span className="kpi-huge-number">
                {loading ? '...' : pendingPODCount}
              </span>
              <span className={`kpi-status-badge ${pendingPODCount > 0 ? 'warning' : 'safe'}`}>
                {pendingPODCount > 0 ? 'PODs Pending' : 'All Settled'}
              </span>
            </div>

            <div className="kpi-card-footer">
              <span>Closed / Settled: <strong>{lrStats.closed}</strong></span>
              <span className="kpi-link-arrow">
                Audit <ArrowRight size={11} />
              </span>
            </div>
          </div>
        </section>

        {/* ── 3. OPERATIONAL COMMAND SHORTCUTS ── */}
        <section className="dashboard-action-deck">
          <div className="action-deck-title">
            <Clock size={14} color="#EA580C" />
            <span>Fast Commands:</span>
          </div>

          <div className="action-deck-buttons">
            <button
              type="button"
              className="btn-deck-action primary"
              onClick={() => setIsBookingModalOpen(true)}
              title="Create New Customer Booking (Press F1)"
            >
              <Plus size={14} />
              <span>New Booking (F1)</span>
            </button>

            <button
              type="button"
              className="btn-deck-action secondary"
              onClick={() => setIsLRModalOpen(true)}
              title="Create & Dispatch New Lorry Receipt / Bilty"
            >
              <Plus size={14} />
              <span>Dispatch LR / Bilty</span>
            </button>

            <button
              type="button"
              className="btn-deck-action secondary"
              onClick={() => navigate('/container-register')}
              title="View Container Retention & Detention Watchdog"
            >
              <Boxes size={14} />
              <span>Container Register</span>
            </button>

            {containerStats.criticalCount > 0 && (
              <button
                type="button"
                className="btn-deck-action critical-alert"
                onClick={() => navigate('/container-register')}
              >
                <AlertTriangle size={14} />
                <span>{containerStats.criticalCount} Critical Detention Units!</span>
              </button>
            )}

            <button
              type="button"
              className="btn-deck-action secondary"
              onClick={() => setIsCustomerModalOpen(true)}
              title="Register New Customer into Customer Master"
            >
              <UserCheck size={14} />
              <span>Customer </span>
            </button>
          </div>
        </section>


        {/* ── 5. MAIN TWO-COLUMN SPLIT: FEED TABS + INTERACTIVE CALENDAR ── */}
        <section className="dashboard-content-split">

          {/* ── LEFT: OPERATIONS FEED TABS ── */}
          <div className="dashboard-table-card">
            <div className="console-tabs-header">
              <div className="console-tab-buttons">
                <button
                  type="button"
                  className={`console-tab-btn ${activeConsoleTab === 'lrs' ? 'active' : ''}`}
                  onClick={() => setActiveConsoleTab('lrs')}
                >
                  <Truck size={14} />
                  <span>Recent Fleet Trips (LR)</span>
                  <span className="console-tab-count">{recentLRs.length}</span>
                </button>

                <button
                  type="button"
                  className={`console-tab-btn ${activeConsoleTab === 'bookings' ? 'active' : ''}`}
                  onClick={() => setActiveConsoleTab('bookings')}
                >
                  <Package size={14} />
                  <span>Recent Bookings</span>
                  <span className="console-tab-count">{recentBookings.length}</span>
                </button>
              </div>

              <button
                type="button"
                className="console-header-action"
                onClick={() => navigate(activeConsoleTab === 'lrs' ? '/lrs' : '/bookings')}
              >
                <span>View Full Log</span>
                <ArrowUpRight size={13} />
              </button>
            </div>

            <div className="ops-table-container">
              {activeConsoleTab === 'lrs' ? (
                recentLRs.length > 0 ? (
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th style={{ width: '16%' }}>LR No.</th>
                        <th style={{ width: '18%' }}>Truck &amp; Driver</th>
                        <th style={{ width: '19%' }}>Shipper / Customer</th>
                        <th style={{ width: '18%' }}>Route</th>
                        <th style={{ width: '10%' }} className="col-center">Container</th>
                        <th style={{ width: '9%' }} className="col-center">Status</th>
                        <th style={{ width: '10%' }} className="col-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentLRs.slice(0, 7).map((lr) => {
                        const contNo = lr.containers?.[0]?.container_no || lr.container_no || '—';
                        return (
                          <tr key={lr._id}>
                            <td>
                              <span className="table-id-pill">
                                <FileText size={11} color="#EA580C" />
                                {lr.lr_no}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <span className="table-vehicle-pill">
                                  <Truck size={11} />
                                  {lr.vehicle_number || 'UNASSIGNED'}
                                </span>
                                <span className="table-customer-sub">
                                  {lr.driver_name || 'Driver unassigned'}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className="table-customer-name" title={lr.customer_name || lr.customer?.name}>
                                {lr.customer_name || lr.customer?.name || 'Customer'}
                              </span>
                              <span className="table-customer-sub">
                                {lr.booking_no ? `Ref: ${lr.booking_no}` : 'Direct Movement'}
                              </span>
                            </td>
                            <td>
                              <span className="table-route-box" title={`${lr.from_location || 'Port'} ➔ ${lr.to_location || 'CFS'}`}>
                                <span className="route-text-clip">{lr.from_location || 'Port'} ➔ {lr.to_location || 'CFS'}</span>
                              </span>
                            </td>
                            <td className="col-center">
                              {contNo !== '—' ? (
                                <span className="table-container-code">{contNo}</span>
                              ) : (
                                <span style={{ color: '#94A3B8', fontSize: '0.74rem' }}>None</span>
                              )}
                            </td>
                            <td className="col-center">
                              <span
                                className={`status-chip ${
                                  lr.status === 'In Transit'
                                    ? 'transit'
                                    : lr.status === 'Delivered'
                                    ? 'delivered'
                                    : lr.status === 'Loaded'
                                    ? 'loaded'
                                    : lr.status === 'Closed'
                                    ? 'closed'
                                    : 'created'
                                }`}
                              >
                                {lr.status || 'Created'}
                              </span>
                            </td>
                            <td className="col-center">
                              <button
                                type="button"
                                className="btn-table-view"
                                onClick={() => handleInspectLR(lr)}
                                title="View Complete LR Dossier"
                              >
                                <Eye size={12} />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ padding: '36px', textAlign: 'center', color: '#64748B' }}>
                    <Truck size={28} color="#94A3B8" />
                    <p style={{ marginTop: '8px', fontSize: '0.84rem' }}>No recent trip dispatches recorded.</p>
                  </div>
                )
              ) : (
                recentBookings.length > 0 ? (
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th style={{ width: '16%' }}>Booking ID</th>
                        <th style={{ width: '20%' }}>Customer</th>
                        <th style={{ width: '17%' }}>Shipping Line</th>
                        <th style={{ width: '18%' }}>Route</th>
                        <th style={{ width: '10%' }} className="col-center">Units</th>
                        <th style={{ width: '9%' }} className="col-center">Status</th>
                        <th style={{ width: '10%' }} className="col-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentBookings.slice(0, 7).map((b) => (
                        <tr key={b._id}>
                          <td>
                            <span className="table-id-pill">
                              <Package size={11} color="#0284C7" />
                              {b.booking_no}
                            </span>
                          </td>
                          <td>
                            <span className="table-customer-name" title={b.customer?.name || b.customer_name}>
                              {b.customer?.name || b.customer_name || 'Customer'}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600, color: '#334155', fontSize: '0.78rem' }}>
                              {b.shipping_line?.name || b.shipping_line_name || 'Cartage'}
                            </span>
                          </td>
                          <td>
                            <span className="table-route-box" title={`${b.pickup_location || 'Port'} ➔ ${b.destination || 'Plant'}`}>
                              <span className="route-text-clip">{b.pickup_location || 'Port'} ➔ {b.destination || 'Plant'}</span>
                            </span>
                          </td>
                          <td className="col-center">
                            <span className="table-container-code">
                              {b.containers_total || (b.container_no ? 1 : 0)} Units
                            </span>
                          </td>
                          <td className="col-center">
                            <span
                              className={`status-chip ${
                                b.status === 'In Progress'
                                  ? 'transit'
                                  : b.status === 'Completed'
                                  ? 'delivered'
                                  : b.status === 'Confirmed'
                                  ? 'loaded'
                                  : 'pending'
                              }`}
                            >
                              {b.status || 'Draft'}
                            </span>
                          </td>
                          <td className="col-center">
                            <button
                              type="button"
                              className="btn-table-view"
                              onClick={() => handleInspectBooking(b)}
                              title="View Complete Booking Dossier"
                            >
                              <Eye size={12} />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ padding: '36px', textAlign: 'center', color: '#64748B' }}>
                    <Package size={28} color="#94A3B8" />
                    <p style={{ marginTop: '8px', fontSize: '0.84rem' }}>No customer bookings recorded.</p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* ── RIGHT: INTERACTIVE OPERATIONAL DISPATCH CALENDAR ── */}
          <div className="dashboard-side-stack">

            {/* Calendar Card */}
            <div className="calendar-card">
              <div className="calendar-header">
                <div className="calendar-title-box">
                  <Calendar size={16} color="#EA580C" />
                  <span className="calendar-month-text">{monthName}</span>
                </div>

                <div className="calendar-nav-buttons">
                  <button
                    type="button"
                    className="calendar-nav-btn"
                    onClick={handlePrevMonth}
                    title="Previous month"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="calendar-nav-btn"
                    onClick={handleNextMonth}
                    title="Next month"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              {/* Day Labels */}
              <div className="calendar-grid">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                  <span key={d} className="calendar-day-label">{d}</span>
                ))}

                {/* Day Cells */}
                {calendarDays.map((c) => {
                  if (c.empty) {
                    return <div key={c.key} className="calendar-cell empty" />;
                  }
                  const isSelected = selectedDate === c.dateStr;
                  const isHovered = hoveredCell?.dateStr === c.dateStr;

                  return (
                    <div
                      key={c.dateStr}
                      className={`calendar-cell ${c.isToday ? 'today' : ''} ${
                        isSelected ? 'selected' : ''
                      } ${c.hasEvents ? 'has-events' : ''}`}
                      onClick={() => setSelectedDate(c.dateStr)}
                      onMouseEnter={() => setHoveredCell(c)}
                      onMouseLeave={() => setHoveredCell(null)}
                      title=""
                    >
                      <span>{c.day}</span>

                      {/* Precise Indicators: Only for dates with actual data */}
                      {c.hasEvents && (
                        <div className="calendar-cell-dots">
                          {c.hasLRs && <span className="cal-dot dot-lr" />}
                          {c.hasBookings && <span className="cal-dot dot-booking" />}
                        </div>
                      )}

                      {/* Pro-Level Hover Popover */}
                      {isHovered && (
                        <div className={`cal-hover-popover ${c.vertClass} ${c.colAlignClass}`}>
                          <div className="cal-popover-header">
                            <span className="cal-popover-date">
                              {new Date(c.dateStr + 'T00:00:00').toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                            {c.hasEvents ? (
                              <span className="cal-popover-live-badge">Activity</span>
                            ) : (
                              <span className="cal-popover-idle-badge">No Moves</span>
                            )}
                          </div>

                          {c.hasEvents ? (
                            <div className="cal-popover-body">
                              {c.hasLRs && (
                                <div className="cal-popover-section">
                                  <div className="cal-popover-sec-title">
                                    <Truck size={11} color="#0284C7" />
                                    <span>{c.lrs.length} Fleet {c.lrs.length === 1 ? 'Trip' : 'Trips'}</span>
                                  </div>
                                  {c.lrs.slice(0, 2).map((lr) => (
                                    <div key={lr._id} className="cal-popover-item">
                                      <span className="cal-popover-item-id">{lr.lr_no}</span>
                                      <span className="cal-popover-item-sub">
                                        {lr.vehicle_number || 'Truck'} • {lr.from_location || 'Origin'} ➔ {lr.to_location || 'CFS'}
                                      </span>
                                    </div>
                                  ))}
                                  {c.lrs.length > 2 && (
                                    <span className="cal-popover-more">+{c.lrs.length - 2} more trips</span>
                                  )}
                                </div>
                              )}

                              {c.hasBookings && (
                                <div className="cal-popover-section">
                                  <div className="cal-popover-sec-title">
                                    <Package size={11} color="#EA580C" />
                                    <span>{c.bookings.length} {c.bookings.length === 1 ? 'Booking' : 'Bookings'}</span>
                                  </div>
                                  {c.bookings.slice(0, 2).map((b) => (
                                    <div key={b._id} className="cal-popover-item">
                                      <span className="cal-popover-item-id booking">{b.booking_no}</span>
                                      <span className="cal-popover-item-sub">
                                        {b.customer?.name || b.customer_name || 'Customer'}
                                      </span>
                                    </div>
                                  ))}
                                  {c.bookings.length > 2 && (
                                    <span className="cal-popover-more">+{c.bookings.length - 2} more bookings</span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="cal-popover-empty">
                              <span>No scheduled trips or bookings</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Selected Date Comprehensive Dispatch & Booking List */}
              <div className="calendar-selected-events">
                <div className="selected-events-title">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={13} color="#EA580C" />
                    <span>
                      {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}:
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {selectedDateEvents.lrs.length > 0 && (
                      <span className="sched-count-pill lr">
                        {selectedDateEvents.lrs.length} {selectedDateEvents.lrs.length === 1 ? 'Trip' : 'Trips'}
                      </span>
                    )}
                    {selectedDateEvents.bookings.length > 0 && (
                      <span className="sched-count-pill booking">
                        {selectedDateEvents.bookings.length} {selectedDateEvents.bookings.length === 1 ? 'Booking' : 'Bookings'}
                      </span>
                    )}
                    {selectedDateEvents.lrs.length === 0 && selectedDateEvents.bookings.length === 0 && (
                      <span className="sched-count-pill empty">0 Events</span>
                    )}
                  </div>
                </div>

                {/* 1. Fleet Trips List */}
                {selectedDateEvents.lrs.length > 0 && (
                  <div className="sched-group">
                    <div className="sched-group-header">
                      <Truck size={12} color="#0284C7" />
                      <span>Fleet Dispatches ({selectedDateEvents.lrs.length})</span>
                    </div>
                    <div className="sched-items-list">
                      {selectedDateEvents.lrs.slice(0, 4).map((lr) => (
                        <div
                          key={lr._id}
                          className="selected-event-item"
                          onClick={() => handleInspectLR(lr)}
                          title="Click to view full LR Dossier"
                        >
                          <div className="selected-event-meta">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span className="selected-event-lr">{lr.lr_no}</span>
                              <span className="selected-event-vehicle">{lr.vehicle_number || 'UNASSIGNED'}</span>
                            </div>
                            <span className="selected-event-route">
                              {lr.from_location || 'Origin'} ➔ {lr.to_location || 'CFS'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              className={`status-chip ${
                                lr.status === 'In Transit'
                                  ? 'transit'
                                  : lr.status === 'Delivered'
                                  ? 'delivered'
                                  : lr.status === 'Loaded'
                                  ? 'loaded'
                                  : lr.status === 'Closed'
                                  ? 'closed'
                                  : 'created'
                              }`}
                            >
                              {lr.status || 'Created'}
                            </span>
                            <button
                              type="button"
                              className="btn-sched-eye"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectLR(lr);
                              }}
                              title="Inspect LR Dossier"
                            >
                              <Eye size={11} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Bookings List */}
                {selectedDateEvents.bookings.length > 0 && (
                  <div className="sched-group">
                    <div className="sched-group-header">
                      <Package size={12} color="#EA580C" />
                      <span>Bookings ({selectedDateEvents.bookings.length})</span>
                    </div>
                    <div className="sched-items-list">
                      {selectedDateEvents.bookings.slice(0, 4).map((b) => (
                        <div
                          key={b._id}
                          className="selected-event-item"
                          onClick={() => handleInspectBooking(b)}
                          title="Click to view full Booking Dossier"
                        >
                          <div className="selected-event-meta">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span className="selected-event-lr booking">{b.booking_no}</span>
                              <span className="selected-event-vehicle">
                                {b.customer?.name || b.customer_name || 'Customer'}
                              </span>
                            </div>
                            <span className="selected-event-route">
                              {b.pickup_location || 'Port'} ➔ {b.destination || 'Plant'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              className={`status-chip ${
                                b.status === 'In Progress'
                                  ? 'transit'
                                  : b.status === 'Completed'
                                  ? 'delivered'
                                  : b.status === 'Confirmed'
                                  ? 'loaded'
                                  : 'pending'
                              }`}
                            >
                              {b.status || 'Draft'}
                            </span>
                            <button
                              type="button"
                              className="btn-sched-eye"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectBooking(b);
                              }}
                              title="Inspect Booking Dossier"
                            >
                              <Eye size={11} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Empty State if no movements */}
                {selectedDateEvents.lrs.length === 0 && selectedDateEvents.bookings.length === 0 && (
                  <div className="sched-empty-box">
                    <Calendar size={22} color="#CBD5E1" />
                    <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', fontWeight: 600 }}>
                      No dispatches or bookings on this date.
                    </p>
                    <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
                      Click a dot-marked date on the calendar to view events.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Detention Risk Mini Radar */}
            <div className="dashboard-side-card">
              <div className="side-card-header">
                <h3 className="side-card-title">
                  <ShieldAlert size={16} color="#EA580C" />
                  <span>Detention Radar</span>
                </h3>
                <span style={{ fontSize: '0.70rem', color: '#64748B', fontWeight: 800 }}>
                  {containerStats.totalActive} UNITS
                </span>
              </div>

              <div className="risk-multi-bar">
                <div className="risk-segment safe" style={{ width: `${riskPercentages.safe}%` }} />
                <div className="risk-segment warning" style={{ width: `${riskPercentages.warning}%` }} />
                <div className="risk-segment critical" style={{ width: `${riskPercentages.critical}%` }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div className="risk-legend-row">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="legend-dot safe" />
                    <span>Safe Window (&gt;5 Days)</span>
                  </span>
                  <strong>{containerStats.safeCount}</strong>
                </div>

                <div className="risk-legend-row">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="legend-dot warning" />
                    <span>Warning (3-5 Days)</span>
                  </span>
                  <strong>{containerStats.warningCount}</strong>
                </div>

                <div className="risk-legend-row">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="legend-dot critical" />
                    <span style={{ color: containerStats.criticalCount > 0 ? '#DC2626' : 'inherit' }}>
                      Critical Demurrage (≤2 Days)
                    </span>
                  </span>
                  <strong style={{ color: containerStats.criticalCount > 0 ? '#DC2626' : 'inherit' }}>
                    {containerStats.criticalCount}
                  </strong>
                </div>
              </div>
            </div>

          </div>
        </section>
        
        {/* ── 4. DEDICATED VISUAL ANALYTICS & CHARTS SUITE (GRAPHS & TRENDS) ── */}
        <section className="dashboard-analytics-grid">
          {/* Main Area Chart: Dispatch & Volume Trends */}
          <div className="analytics-card">
            <div className="analytics-card-header">
              <div className="analytics-card-title-group">
                <h3 className="analytics-card-title">
                  <BarChart3 size={18} color="#EA580C" />
                  <span>
                    {chartMetric === 'volume'
                      ? 'Dispatch & Booking Activity Trends'
                      : 'Freight Billing & Realization (₹)'}
                  </span>
                </h3>
                <p className="analytics-card-subtitle">
                  {chartMetric === 'volume'
                    ? 'Daily trip dispatches vs customer booking intake'
                    : 'Estimated daily freight value generated across fleet movements'}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div className="analytics-toggle-group">
                  <button
                    type="button"
                    className={`analytics-toggle-btn ${chartMetric === 'volume' ? 'active' : ''}`}
                    onClick={() => setChartMetric('volume')}
                  >
                    Volume
                  </button>
                  <button
                    type="button"
                    className={`analytics-toggle-btn ${chartMetric === 'revenue' ? 'active' : ''}`}
                    onClick={() => setChartMetric('revenue')}
                  >
                    Revenue
                  </button>
                </div>

                <div className="analytics-toggle-group">
                  <button
                    type="button"
                    className={`analytics-toggle-btn ${chartDays === 7 ? 'active' : ''}`}
                    onClick={() => setChartDays(7)}
                  >
                    7D
                  </button>
                  <button
                    type="button"
                    className={`analytics-toggle-btn ${chartDays === 14 ? 'active' : ''}`}
                    onClick={() => setChartDays(14)}
                  >
                    14D
                  </button>
                  <button
                    type="button"
                    className={`analytics-toggle-btn ${chartDays === 30 ? 'active' : ''}`}
                    onClick={() => setChartDays(30)}
                  >
                    30D
                  </button>
                </div>
              </div>
            </div>

            <div className="chart-wrapper" style={{ position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'volume' ? (
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTrips" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COLOR_ORANGE} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={COLOR_ORANGE} stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorBookings" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COLOR_BLUE} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={COLOR_BLUE} stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                    />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      domain={[0, chartHasData ? chartMaxValue + 1 : 5]}
                      tickCount={chartHasData ? undefined : 6}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="custom-chart-tooltip">
                              <span className="tooltip-date">{data.date}</span>
                              <div className="tooltip-item">
                                <span style={{ color: '#F97316' }}>• Trips Dispatched:</span>
                                <strong>{data.trips}</strong>
                              </div>
                              <div className="tooltip-item">
                                <span style={{ color: '#38BDF8' }}>• Bookings Created:</span>
                                <strong>{data.bookings}</strong>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="trips"
                      stroke={COLOR_ORANGE}
                      strokeWidth={2.4}
                      fillOpacity={1}
                      fill="url(#colorTrips)"
                      name="Trips Dispatched"
                    />
                    <Area
                      type="monotone"
                      dataKey="bookings"
                      stroke={COLOR_BLUE}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorBookings)"
                      name="Bookings"
                    />
                  </AreaChart>
                ) : (
                  <BarChart data={trendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                    />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`}
                      domain={[0, revenueHasData ? revenueMax * 1.2 : 100000]}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="custom-chart-tooltip">
                              <span className="tooltip-date">{data.date}</span>
                              <div className="tooltip-item">
                                <span style={{ color: '#10B981' }}>• Freight Billed:</span>
                                <strong>₹ {data.revenue.toLocaleString('en-IN')}</strong>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="revenue"
                      fill={COLOR_EMERALD}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={40}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>

              {/* No-data overlay when chart is empty */}
              {((chartMetric === 'volume' && !chartHasData) || (chartMetric === 'revenue' && !revenueHasData)) && (
                <div className="chart-no-data-overlay">
                  <BarChart3 size={26} color="#CBD5E1" />
                  <span className="chart-no-data-text">No activity in selected period</span>
                  <span className="chart-no-data-sub">Create LRs or Bookings to see trends populate here</span>
                </div>
              )}
            </div>
          </div>

          {/* Pro-Level Donut Chart: Fleet Lifecycle Mix & Classification */}
          <div className="fleet-mix-card">
            <div className="fleet-mix-header">
              <div className="analytics-card-title-group">
                <h3 className="analytics-card-title">
                  <PieIcon size={17} color="#0284C7" />
                  <span>Fleet Lifecycle Mix</span>
                </h3>
                <p className="analytics-card-subtitle">Real-time dispatch stage classification</p>
              </div>
              <span className="fleet-radar-chip" title="GPS and Trip Status Synchronized">
                <span className="live-gps-dot" />
                <span>Live Radar</span>
              </span>
            </div>

            {/* Donut with Center Metric Overlay */}
            <div className="donut-viz-wrapper">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={fleetClassification.donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={72}
                    paddingAngle={4}
                    cornerRadius={5}
                    dataKey="value"
                  >
                    {fleetClassification.donutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    allowEscapeViewBox={{ x: true, y: true }}
                    wrapperStyle={{ zIndex: 9999, pointerEvents: 'none' }}
                    isAnimationActive={false}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0];
                        const total = fleetClassification.totalTrips || 1;
                        const pct = Math.round((d.value / total) * 100);
                        return (
                          <div className="donut-floating-tooltip">
                            <div className="d-tooltip-row">
                              <span
                                className="d-tooltip-dot"
                                style={{ background: d.payload.color, boxShadow: `0 0 8px ${d.payload.color}` }}
                              />
                              <span className="d-tooltip-name">{d.name}</span>
                            </div>
                            <div className="d-tooltip-val-row">
                              <span className="d-tooltip-num">{d.value}</span>
                              <span className="d-tooltip-unit">{d.value === 1 ? 'Trip' : 'Trips'}</span>
                              <span className="d-tooltip-pct">({pct}%)</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              {/* Center Total Count Overlay */}
              <div className="donut-center-badge">
                <span className="donut-center-val">
                  {fleetClassification.totalTrips || recentLRs.length || lrStats.total || 0}
                </span>
                <span className="donut-center-label">ACTIVE TRIPS</span>
              </div>
            </div>

            {/* Classified Fleet Stage Tiles */}
            <div className="fleet-classification-container">
              {fleetClassification.stages.map((st) => {
                const Icon = st.icon;
                return (
                  <div key={st.id} className="fleet-stage-tile">
                    <div className="stage-left-block">
                      <div className={`stage-icon-circle ${st.id}`}>
                        <Icon size={14} />
                      </div>
                      <div className="stage-text-block">
                        <div className="stage-name-row">
                          <span className="stage-name-text">{st.name}</span>
                        </div>
                        <span className="stage-sub-text">{st.sub}</span>
                        <div className="stage-mini-progress">
                          <div
                            className={`stage-mini-fill ${st.id}`}
                            style={{ width: `${st.pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <span className={`stage-count-pill ${st.id}`}>
                      {st.count} ({st.pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

      </div>

      {/* ── 6. LIVE OPERATIONS QUICK VIEW MODAL POPUP ── */}
      {quickViewItem && (
        <div className="quick-view-modal-backdrop" onClick={() => setQuickViewItem(null)}>
          <div className="quick-view-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="qv-header">
              <div className="qv-header-left">
                <div className={`qv-icon-circle ${quickViewItem.type}`}>
                  {quickViewItem.type === 'lr' ? <Truck size={18} /> : <Package size={18} />}
                </div>
                <div>
                  <div className="qv-title-row">
                    <h3 className="qv-title">
                      {quickViewItem.type === 'lr' ? 'LR Dispatch Summary' : 'Booking Summary'}
                    </h3>
                    <span className="qv-id-badge">
                      {quickViewItem.type === 'lr' ? quickViewItem.item.lr_no : quickViewItem.item.booking_no}
                    </span>
                  </div>
                  <span className="qv-subtitle">Live Operations Record • MongoDB Synced</span>
                </div>
              </div>

              <div className="qv-header-right">
                <span
                  className={`status-chip ${
                    quickViewItem.item.status === 'In Transit' || quickViewItem.item.status === 'In Progress'
                      ? 'transit'
                      : quickViewItem.item.status === 'Delivered' || quickViewItem.item.status === 'Completed'
                      ? 'delivered'
                      : quickViewItem.item.status === 'Loaded' || quickViewItem.item.status === 'Confirmed'
                      ? 'loaded'
                      : 'created'
                  }`}
                >
                  {quickViewItem.item.status || 'Active'}
                </span>
                <button
                  type="button"
                  className="qv-close-btn"
                  onClick={() => setQuickViewItem(null)}
                  title="Close Modal (Esc)"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="qv-body">
              {quickViewItem.type === 'lr' ? (
                <div className="qv-grid">
                  <div className="qv-field">
                    <span className="qv-label">LR Number</span>
                    <strong className="qv-value font-mono">{quickViewItem.item.lr_no}</strong>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Booking Reference</span>
                    <span className="qv-value font-mono">{quickViewItem.item.booking_no || 'Direct Movement'}</span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Customer / Shipper</span>
                    <span className="qv-value font-semibold">
                      {quickViewItem.item.customer_name || quickViewItem.item.customer?.name || '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Consignee</span>
                    <span className="qv-value">
                      {quickViewItem.item.consignee_name || quickViewItem.item.consignee || '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Assigned Vehicle</span>
                    <span className="qv-value font-mono">
                      {quickViewItem.item.vehicle_number || 'UNASSIGNED'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Driver Details</span>
                    <span className="qv-value">
                      {quickViewItem.item.driver_name || 'Driver unassigned'}
                      {quickViewItem.item.driver_phone ? ` (${quickViewItem.item.driver_phone})` : ''}
                    </span>
                  </div>
                  <div className="qv-field full-width">
                    <span className="qv-label">Origin & Destination Route</span>
                    <span className="qv-value qv-route-val">
                      <MapPin size={13} color="#EA580C" />
                      <strong>{quickViewItem.item.from_location || 'Port'}</strong> ➔{' '}
                      <strong>{quickViewItem.item.to_location || 'CFS / Factory'}</strong>
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Container Unit</span>
                    <span className="qv-value font-mono qv-highlight-box">
                      {quickViewItem.item.containers?.[0]?.container_no || quickViewItem.item.container_no || 'None'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Customs Seal No</span>
                    <span className="qv-value font-mono">
                      {quickViewItem.item.containers?.[0]?.seal_no || quickViewItem.item.seal_no || '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Dispatch Date</span>
                    <span className="qv-value">
                      {quickViewItem.item.lr_date || quickViewItem.item.createdAt
                        ? new Date(quickViewItem.item.lr_date || quickViewItem.item.createdAt).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Freight Value</span>
                    <strong className="qv-value qv-money-val">
                      {quickViewItem.item.total_freight
                        ? `₹ ${quickViewItem.item.total_freight.toLocaleString('en-IN')}`
                        : '₹ —'}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="qv-grid">
                  <div className="qv-field">
                    <span className="qv-label">Booking Number</span>
                    <strong className="qv-value font-mono">{quickViewItem.item.booking_no}</strong>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Customer</span>
                    <span className="qv-value font-semibold">
                      {quickViewItem.item.customer?.name || quickViewItem.item.customer_name || '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Shipping Line</span>
                    <span className="qv-value">
                      {quickViewItem.item.shipping_line?.name || quickViewItem.item.shipping_line_name || 'Cartage'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Total Units</span>
                    <span className="qv-value font-mono qv-highlight-box">
                      {quickViewItem.item.containers_total || (quickViewItem.item.container_no ? 1 : 0)} Containers
                    </span>
                  </div>
                  <div className="qv-field full-width">
                    <span className="qv-label">Booking Corridor</span>
                    <span className="qv-value qv-route-val">
                      <MapPin size={13} color="#0284C7" />
                      <strong>{quickViewItem.item.pickup_location || 'Port'}</strong> ➔{' '}
                      <strong>{quickViewItem.item.destination || 'Plant / CFS'}</strong>
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Commodity</span>
                    <span className="qv-value">
                      {quickViewItem.item.commodity || quickViewItem.item.cargo_type || 'General Cargo'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Rate / Unit</span>
                    <strong className="qv-value qv-money-val">
                      {quickViewItem.item.rate_per_unit
                        ? `₹ ${quickViewItem.item.rate_per_unit.toLocaleString('en-IN')}`
                        : '₹ —'}
                    </strong>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Booking Intake Date</span>
                    <span className="qv-value">
                      {quickViewItem.item.booking_date || quickViewItem.item.createdAt
                        ? new Date(quickViewItem.item.booking_date || quickViewItem.item.createdAt).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </span>
                  </div>
                  <div className="qv-field">
                    <span className="qv-label">Current Status</span>
                    <span className="qv-value">{quickViewItem.item.status || 'Draft'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="qv-footer">
              <button
                type="button"
                className="btn-qv-close"
                onClick={() => setQuickViewItem(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-qv-action"
                onClick={() => {
                  const path = quickViewItem.type === 'lr' ? '/lrs' : '/bookings';
                  setQuickViewItem(null);
                  navigate(path);
                }}
              >
                <span>Open in Operations Log</span>
                <ExternalLink size={13} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. FULL LR DOSSIER INSPECTION MODAL (ALL COMMERCIAL, TRUCK, CONTAINERS, 10 VOUCHER SLIPS, FINANCIAL LEDGER, SURCHARGES & PDF) ── */}
      <LRInspectModal
        isOpen={Boolean(inspectLR)}
        lr={inspectLR}
        onClose={() => setInspectLR(null)}
        onDownloadPDF={handleDownloadPDF}
      />

      {/* ── 8. FULL TRANSPORT ERP BOOKING DOSSIER MODAL (ALL 55+ FIELDS, SLIPS, SURCHARGES, TABS & PRINT) ── */}
      <BookingInspectModal
        isOpen={Boolean(inspectBooking)}
        booking={inspectBooking}
        onClose={() => setInspectBooking(null)}
        activeCompany={activeCompany}
        onEdit={(b) => {
          setInspectBooking(null);
          navigate('/bookings');
        }}
      />

      {/* ── 9. CREATE BOOKING POPUP MODAL (DIRECT FROM DASHBOARD) ── */}
      <CreateBookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onBookingCreated={() => {
          setIsBookingModalOpen(false);
          fetchDashboardData(true);
        }}
      />

      {/* ── 10. CREATE LR / BILTY DISPATCH MODAL (DIRECT FROM DASHBOARD) ── */}
      <CreateLRModal
        isOpen={isLRModalOpen}
        onClose={() => setIsLRModalOpen(false)}
        onLRCreated={() => {
          setIsLRModalOpen(false);
          fetchDashboardData(true);
        }}
      />

      {/* ── 11. CUSTOMER CREATION POPUP MODAL (DIRECT FROM DASHBOARD) ── */}
      {isCustomerModalOpen && (
        <CustomerFormModal
          isOpen={isCustomerModalOpen}
          onClose={() => setIsCustomerModalOpen(false)}
          onSuccess={() => {
            setIsCustomerModalOpen(false);
            fetchDashboardData(true);
          }}
        />
      )}
    </AppLayout>
  );
};

export default DashboardPage;
