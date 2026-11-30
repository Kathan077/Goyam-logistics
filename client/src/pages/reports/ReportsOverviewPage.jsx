import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  Calendar,
  Truck,
  Users,
  Ship,
  Clock,
  FileWarning,
  Archive,
  IndianRupee,
  FileText,
  Container,
  TrendingUp,
  RotateCcw,
  CheckCircle2,
  X,
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import reportService from '../../services/report.service';
import '../bookings/booking.css';
import '../opsModules.css';
import './reports.css';

const REPORT_TABS = [
  { key: 'bookings', label: 'Bookings Register', icon: FileText, financial: false },
  { key: 'lrs', label: 'LR Register', icon: Container, financial: false },
  { key: 'vehicles', label: 'Vehicle Utilization', icon: Truck, financial: false },
  { key: 'drivers', label: 'Driver Performance', icon: Users, financial: false },
  { key: 'shipping-lines', label: 'Shipping Line Volume', icon: Ship, financial: false },
  { key: 'cutoffs', label: 'Approaching Cutoffs', icon: Clock, financial: false },
  { key: 'pending-pods', label: 'Pending PODs', icon: FileWarning, financial: false },
  { key: 'container-retention', label: 'Retention & Purge', icon: Archive, financial: false },
  { key: 'customers', label: 'Customer Revenue', icon: TrendingUp, financial: true },
  { key: 'pnl', label: 'Trip P&L Statement', icon: IndianRupee, financial: true },
];

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStatusPillClass = (status = '') => {
  const s = String(status).toLowerCase();
  if (['completed', 'delivered', 'closed'].includes(s)) return 'is-green';
  if (['in progress', 'in transit', 'loaded'].includes(s)) return 'is-blue';
  if (['confirmed', 'allocated'].includes(s)) return 'is-purple';
  if (['cancelled'].includes(s)) return 'is-red';
  return 'is-amber';
};

const downloadCSV = (filename, headers, rows) => {
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export const ReportsOverviewPage = () => {
  const { user, activeCompany } = useAuth();
  const canViewFinancials = ['ADMIN', 'ACCOUNTS'].includes(user?.role);

  const visibleTabs = useMemo(
    () => REPORT_TABS.filter((t) => !t.financial || canViewFinancials),
    [canViewFinancials]
  );

  const [activeReport, setActiveReport] = useState('bookings');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [reportData, setReportData] = useState(null);

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [lrCategory, setLrCategory] = useState('');
  const [containerCategory, setContainerCategory] = useState('');
  const [operationType, setOperationType] = useState('');
  const [cutoffHours, setCutoffHours] = useState('48');

  const hasActiveFilters = Boolean(
    fromDate || toDate || lrCategory || containerCategory || operationType
  );

  const clearFilters = () => {
    setFromDate('');
    setToDate('');
    setLrCategory('');
    setContainerCategory('');
    setOperationType('');
  };

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const dateParams = {
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      };

      let res;
      switch (activeReport) {
        case 'bookings':
          res = await reportService.getBookingRegister(dateParams);
          break;
        case 'lrs':
          res = await reportService.getLRRegister({
            ...dateParams,
            lr_category: lrCategory || undefined,
            container_category: containerCategory || undefined,
            operation_type: operationType || undefined,
          });
          break;
        case 'vehicles':
          res = await reportService.getVehicleUtilization(dateParams);
          break;
        case 'drivers':
          res = await reportService.getDriverPerformance(dateParams);
          break;
        case 'shipping-lines':
          res = await reportService.getShippingLineVolume();
          break;
        case 'cutoffs':
          res = await reportService.getApproachingCutoffs({ hours: cutoffHours });
          break;
        case 'pending-pods':
          res = await reportService.getPendingPODs();
          break;
        case 'container-retention':
          res = await reportService.getContainerRetention();
          break;
        case 'customers':
          res = await reportService.getCustomerRevenue(dateParams);
          break;
        case 'pnl':
          res = await reportService.getProfitAndLoss(dateParams);
          break;
        default:
          res = { data: [] };
      }

      setReportData(res?.data ?? null);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate report.');
      setReportData(null);
    } finally {
      setLoading(false);
    }
  }, [activeReport, fromDate, toDate, lrCategory, containerCategory, operationType, cutoffHours]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const rowsArray = useMemo(() => {
    if (!reportData) return [];
    if (Array.isArray(reportData)) return reportData;
    if (activeReport === 'container-retention') return reportData.activeContainers || [];
    if (activeReport === 'pnl') return reportData.records || [];
    return [];
  }, [reportData, activeReport]);

  // Dynamic 4-card KPI Summary for the currently active report
  const kpiCards = useMemo(() => {
    if (activeReport === 'pnl' && reportData?.totals) {
      const t = reportData.totals;
      return [
        {
          caption: 'Total Gross Freight',
          val: formatCurrency(t.totalFreight),
          sub: `${rowsArray.length} active LRs`,
          icon: IndianRupee,
          tone: 'icon-blue',
        },
        {
          caption: 'Total Operating Cost',
          val: formatCurrency(t.totalExpenses),
          sub: 'Fuel, Toll, Hire, Misc',
          icon: Truck,
          tone: 'icon-amber',
        },
        {
          caption: 'Net Operating Profit',
          val: formatCurrency(t.netProfit),
          sub: `Margin ${Number(t.marginPercent || 0).toFixed(1)}%`,
          icon: TrendingUp,
          tone: 'icon-emerald',
        },
        {
          caption: 'Avg Profit / Trip',
          val: formatCurrency(rowsArray.length ? (t.netProfit || 0) / rowsArray.length : 0),
          sub: 'Per LR yield',
          icon: BarChart3,
          tone: 'icon-orange',
        },
      ];
    }

    if (activeReport === 'bookings') {
      const totalCont = rowsArray.reduce((a, r) => a + (Number(r.totalQuantity) || 0), 0);
      const assignedCont = rowsArray.reduce((a, r) => a + (Number(r.totalAssigned) || 0), 0);
      const completed = rowsArray.filter((r) => r.status === 'Completed').length;
      const inProgress = rowsArray.filter((r) => r.status === 'In Progress').length;
      return [
        {
          caption: 'Total Bookings',
          val: rowsArray.length,
          sub: `${inProgress} in transit`,
          icon: FileText,
          tone: 'icon-orange',
        },
        {
          caption: 'Total Containers',
          val: totalCont,
          sub: `${assignedCont} dispatched`,
          icon: Container,
          tone: 'icon-blue',
        },
        {
          caption: 'Completed Bookings',
          val: completed,
          sub: 'All containers closed',
          icon: CheckCircle2,
          tone: 'icon-emerald',
        },
        {
          caption: 'Pending Assignment',
          val: Math.max(0, totalCont - assignedCont),
          sub: 'Awaiting LR dispatch',
          icon: Clock,
          tone: 'icon-amber',
        },
      ];
    }

    if (activeReport === 'lrs') {
      const totalKm = rowsArray.reduce((a, r) => a + (Number(r.total_distance_km) || 0), 0);
      const totalToll = rowsArray.reduce((a, r) => a + (Number(r.toll_expense) || 0), 0);
      const delivered = rowsArray.filter((r) => ['Delivered', 'Closed'].includes(r.status)).length;
      return [
        {
          caption: 'Total LRs',
          val: rowsArray.length,
          sub: 'Filtered dispatches',
          icon: FileText,
          tone: 'icon-orange',
        },
        {
          caption: 'Delivered / Closed',
          val: delivered,
          sub: 'Completed journeys',
          icon: CheckCircle2,
          tone: 'icon-emerald',
        },
        {
          caption: 'Total Corridor KM',
          val: `${Math.round(totalKm).toLocaleString('en-IN')} km`,
          sub: 'Combined route distance',
          icon: Truck,
          tone: 'icon-blue',
        },
        {
          caption: 'Total Toll Spend',
          val: formatCurrency(totalToll),
          sub: 'Logged toll charges',
          icon: IndianRupee,
          tone: 'icon-amber',
        },
      ];
    }

    if (activeReport === 'shipping-lines') {
      const tot20 = rowsArray.reduce((a, r) => a + (Number(r.size20Count) || 0), 0);
      const tot40 = rowsArray.reduce((a, r) => a + (Number(r.size40Count) || 0), 0);
      const pending = rowsArray.reduce((a, r) => a + (Number(r.pendingAllocationCount) || 0), 0);
      const total = rowsArray.reduce((a, r) => a + (Number(r.totalContainers) || 0), 0);
      return [
        { caption: 'Shipping Lines', val: rowsArray.length, sub: 'Active carriers', icon: Ship, tone: 'icon-orange' },
        { caption: 'Total Containers', val: total, sub: `${tot20}x 20ft • ${tot40}x 40ft`, icon: Container, tone: 'icon-blue' },
        { caption: 'Allocated Ready', val: Math.max(0, total - pending), sub: 'Container # assigned', icon: CheckCircle2, tone: 'icon-emerald' },
        { caption: 'Pending Allocation', val: pending, sub: 'Container # awaited', icon: Clock, tone: 'icon-amber' },
      ];
    }

    return [
      {
        caption: 'Active Report Records',
        val: rowsArray.length,
        sub: REPORT_TABS.find((t) => t.key === activeReport)?.label || 'Report',
        icon: BarChart3,
        tone: 'icon-orange',
      },
      {
        caption: 'Active Company Scope',
        val: activeCompany?.code || 'ALL',
        sub: activeCompany?.name || 'All Companies',
        icon: Ship,
        tone: 'icon-blue',
      },
    ];
  }, [activeReport, reportData, rowsArray, activeCompany]);

  const handleExportCSV = () => {
    if (!rowsArray.length) return;
    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `goyam_${activeReport}_report_${timestamp}.csv`;

    switch (activeReport) {
      case 'bookings':
        return downloadCSV(
          filename,
          [
            'Booking #',
            'Date',
            'FY',
            'Customer',
            'Shipping Line',
            'Booking Ref',
            'Ops / Commercial Doc',
            'Line Seal',
            'Validity Date',
            'Destination',
            'Assigned / Total',
            'Status',
          ],
          rowsArray.map((r) => [
            r.booking_no,
            formatDate(r.booking_date),
            r.financial_year || '',
            r.customerName || r.customer_name,
            r.shippingLineName || r.shipping_line_name,
            r.shipping_line_booking_ref_no,
            `${r.operation_type || ''} ${r.commercial_doc_type || ''} ${r.commercial_doc_no || ''}`.trim(),
            r.shipping_line_seal_no || '',
            formatDate(r.booking_validation_date),
            r.destination,
            `${r.totalAssigned ?? 0}/${r.totalQuantity ?? 0}`,
            r.status,
          ])
        );
      case 'lrs':
        return downloadCSV(
          filename,
          [
            'LR #',
            'LR Date',
            'Loading Date',
            'FY',
            'Category',
            'EX/IMP',
            'Ops / Doc',
            'Line Seal',
            'E-Seal',
            'Payload / Tare (MT)',
            'Booking #',
            'Customer',
            'Vehicle',
            'Route',
            'Distance (KM)',
            'Toll (INR)',
            'Status',
          ],
          rowsArray.map((r) => [
            r.lr_no,
            formatDate(r.lr_date),
            formatDate(r.loading_date),
            r.financial_year || '',
            r.lr_category || 'Standard',
            r.container_category || '',
            `${r.operation_type || ''} ${r.commercial_doc_type || ''} ${r.commercial_doc_no || ''}`.trim(),
            r.shipping_line_seal_no || '',
            r.e_seal_no || '',
            `${r.payload_capacity ?? 0}/${r.tare_weight ?? 0}`,
            r.booking_no || 'Direct',
            r.customer_name || r.customer?.name,
            r.vehicle_number,
            `${r.from_location || ''} -> ${r.to_location || ''}`,
            r.total_distance_km || 0,
            r.toll_expense || 0,
            r.status,
          ])
        );
      case 'vehicles':
        return downloadCSV(
          filename,
          ['Vehicle #', 'Type', 'Size', 'Trips', 'Distance (KM)', 'Freight (INR)', 'Expenses (INR)', 'Net Profit (INR)'],
          rowsArray.map((r) => [
            r._id,
            r.vehicle_type,
            r.truck_size,
            r.tripCount,
            r.totalDistanceKm,
            r.totalFreight,
            r.totalExpenses,
            r.netProfit,
          ])
        );
      case 'drivers':
        return downloadCSV(
          filename,
          ['Driver Name', 'Mobile', 'Licence #', 'Trips', 'Distance (KM)', 'Delivered', 'Completion %'],
          rowsArray.map((r) => [
            r.driverName,
            r.driver_mobile,
            r.driver_licence_number,
            r.tripCount,
            r.totalDistanceKm,
            r.deliveredCount,
            `${Number(r.completionRate || 0).toFixed(1)}%`,
          ])
        );
      case 'shipping-lines':
        return downloadCSV(
          filename,
          ['Shipping Line', '20ft Count', '40ft Count', 'EX (Empty)', 'IMP (Loaded)', 'Pending Alloc', 'Total Containers'],
          rowsArray.map((r) => [
            r.shippingLineName,
            r.size20Count,
            r.size40Count,
            r.exEmptyCount,
            r.impLoadedCount,
            r.pendingAllocationCount,
            r.totalContainers,
          ])
        );
      case 'cutoffs':
        return downloadCSV(
          filename,
          ['Booking #', 'Customer', 'Shipping Line', 'Cutoff Date', 'Hours Remaining', 'Pending / Total', 'Status'],
          rowsArray.map((r) => [
            r.booking_no,
            r.customer_name,
            r.shipping_line_name,
            formatDate(r.cutoff_datetime),
            r.hoursRemaining,
            `${r.pendingContainers}/${r.totalContainers}`,
            r.status,
          ])
        );
      case 'pending-pods':
        return downloadCSV(
          filename,
          ['LR #', 'Booking #', 'Customer', 'Vehicle #', 'Driver', 'Delivery Date', 'Days Pending', 'Status'],
          rowsArray.map((r) => [
            r.lr_no,
            r.booking_no,
            r.customer_name,
            r.vehicle_number,
            r.driver_name,
            formatDate(r.delivery_date),
            r.daysElapsed,
            r.status,
          ])
        );
      case 'container-retention':
        return downloadCSV(
          filename,
          ['Container #', 'LR #', 'Booking #', 'Effective Date', 'Removal Date', 'Days Left', 'Trip Status'],
          rowsArray.map((r) => [
            r.container_no,
            r.lr_no,
            r.booking_no,
            formatDate(r.effective_date),
            formatDate(r.removal_date),
            r.daysRemaining,
            r.tripStatus,
          ])
        );
      case 'customers':
        return downloadCSV(
          filename,
          ['Customer', 'Total LRs', 'Containers', 'Freight (INR)', 'Expenses (INR)', 'Net Profit (INR)', 'Margin %'],
          rowsArray.map((r) => [
            r.customerName,
            r.totalLRs,
            r.containerCount,
            r.totalFreight,
            r.totalExpenses,
            r.netProfit,
            `${Number(r.profitMargin || 0).toFixed(1)}%`,
          ])
        );
      case 'pnl':
        return downloadCSV(
          filename,
          ['LR #', 'Date', 'Customer', 'Vehicle', 'Freight (INR)', 'Total Expenses (INR)', 'Net Profit (INR)'],
          rowsArray.map((r) => [
            r.lr_no,
            formatDate(r.lr_date),
            r.customer_name,
            r.vehicle_number,
            r.freight_amount,
            r.totalExpenses,
            r.netProfit,
          ])
        );
      default:
        return null;
    }
  };

  return (
    <AppLayout>
      <div className="bookings-page-shell">
        <div className="bookings-action-header reports-action-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div className="bookings-header-icon-box">
              <BarChart3 size={22} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span>Analytics</span>
                <span className="bc-sep">/</span>
                <span className="bc-current">MIS & ERP Reports</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Operational & Financial Reports</h1>
                <span className="bookings-count-pill">{rowsArray.length} Records</span>
              </div>
              <p className="bookings-header-subtitle">
                Company-isolated register & profitability reports •{' '}
                <strong>{activeCompany?.name || 'All Companies'}</strong>
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button type="button" className="btn-refresh-bookings" onClick={fetchReport} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={handleExportCSV}
              disabled={rowsArray.length === 0}
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="bookings-kpi-ribbon">
          {kpiCards.map((card, idx) => {
            const IconComp = card.icon;
            return (
              <div className="bookings-kpi-card" key={idx}>
                <div className={`kpi-icon-pill ${card.tone}`}>
                  <IconComp size={20} />
                </div>
                <div className="kpi-content">
                  <span className="kpi-caption">{card.caption}</span>
                  <div className="kpi-num-row">
                    <span className="kpi-main-num">{card.val}</span>
                  </div>
                  <span className="kpi-footer-sub">{card.sub}</span>
                </div>
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div className="ops-error-banner" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#DC2626' }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="bookings-toolbar-card">
          <div className="reports-nav-grid">
            {visibleTabs.map((t) => {
              const TabIcon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  className={`reports-nav-tab ${activeReport === t.key ? 'active' : ''}`}
                  onClick={() => setActiveReport(t.key)}
                >
                  <TabIcon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="reports-filter-strip">
            <div className="reports-filter-controls">
              {['bookings', 'lrs', 'vehicles', 'drivers', 'customers', 'pnl'].includes(
                activeReport
              ) && (
                <>
                  <label className="reports-date-chip">
                    <Calendar size={14} color="#EA580C" />
                    <span className="reports-date-label">From</span>
                    <input
                      type="date"
                      className="reports-date-input"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                    />
                  </label>
                  <label className="reports-date-chip">
                    <Calendar size={14} color="#EA580C" />
                    <span className="reports-date-label">To</span>
                    <input
                      type="date"
                      className="reports-date-input"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                    />
                  </label>
                </>
              )}

              {activeReport === 'lrs' && (
                <>
                  <select
                    className="reports-select-clean"
                    value={lrCategory}
                    onChange={(e) => setLrCategory(e.target.value)}
                  >
                    <option value="">All LR Categories</option>
                    <option value="Standard">Standard</option>
                    <option value="Shifter LR">Shifter LR</option>
                    <option value="Purchase LR">Purchase LR</option>
                    <option value="Hiring LR">Hiring LR</option>
                  </select>
                  <select
                    className="reports-select-clean"
                    value={containerCategory}
                    onChange={(e) => setContainerCategory(e.target.value)}
                  >
                    <option value="">All EX / IMP</option>
                    <option value="EX">EX (Empty)</option>
                    <option value="IMP">IMP (Loaded)</option>
                  </select>
                  <select
                    className="reports-select-clean"
                    value={operationType}
                    onChange={(e) => setOperationType(e.target.value)}
                  >
                    <option value="">All Operations (Import / Export)</option>
                    <option value="Import">Import (BE)</option>
                    <option value="Export">Export (SB)</option>
                  </select>
                </>
              )}

              {activeReport === 'cutoffs' && (
                <select
                  className="reports-select-clean"
                  value={cutoffHours}
                  onChange={(e) => setCutoffHours(e.target.value)}
                >
                  <option value="24">Next 24 Hours</option>
                  <option value="48">Next 48 Hours</option>
                  <option value="72">Next 72 Hours</option>
                  <option value="168">Next 7 Days</option>
                </select>
              )}

              {hasActiveFilters && (
                <button type="button" className="reports-clear-btn" onClick={clearFilters}>
                  <RotateCcw size={13} />
                  <span>Clear Filters</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bookings-table-card">
          <div className="table-responsive-wrapper">
            {loading ? (
              <div className="rep-empty-state">
                <div className="rep-empty-icon">
                  <RefreshCw size={20} className="animate-spin" />
                </div>
                <strong style={{ color: '#0F172A' }}>Generating report...</strong>
                <span style={{ fontSize: '0.80rem' }}>Fetching records for {activeCompany?.name || 'workspace'}</span>
              </div>
            ) : rowsArray.length === 0 ? (
              <div className="rep-empty-state">
                <div className="rep-empty-icon">
                  <BarChart3 size={20} />
                </div>
                <strong style={{ color: '#0F172A' }}>No records found</strong>
                <span style={{ fontSize: '0.80rem' }}>Try adjusting date range or report filters above.</span>
              </div>
            ) : (
              <>
                {activeReport === 'bookings' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Booking # / FY</th>
                        <th>Date & Validity</th>
                        <th>Customer</th>
                        <th>Shipping Line & Ref</th>
                        <th>Ops / Doc (BE/SB)</th>
                        <th>Destination</th>
                        <th>Containers</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td>
                            <div className="rep-doc-id">{r.booking_no}</div>
                            {r.financial_year && <span className="rep-fy-tag">FY {r.financial_year}</span>}
                          </td>
                          <td>
                            <div className="rep-num" style={{ fontWeight: 600 }}>{formatDate(r.booking_date)}</div>
                            {r.booking_validation_date && (
                              <div className="rep-sub-meta">Valid till {formatDate(r.booking_validation_date)}</div>
                            )}
                          </td>
                          <td style={{ fontWeight: 600, color: '#0F172A' }}>
                            {r.customerName || r.customer_name || '—'}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: '#1E293B' }}>
                              {r.shippingLineName || r.shipping_line_name || '—'}
                            </div>
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                              {r.shipping_line_booking_ref_no && (
                                <span className="rep-ref-badge">{r.shipping_line_booking_ref_no}</span>
                              )}
                              {r.shipping_line_seal_no && (
                                <span className="rep-ref-badge">Seal: {r.shipping_line_seal_no}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            {r.commercial_doc_type || r.operation_type ? (
                              <span className="ops-status-pill is-purple">
                                {`${r.operation_type || ''} ${r.commercial_doc_type || ''} ${
                                  r.commercial_doc_no || ''
                                }`.trim()}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ fontWeight: 500 }}>{r.destination || '—'}</td>
                          <td>
                            <span className="rep-ratio-pill">
                              {r.totalAssigned ?? 0} / {r.totalQuantity ?? 0}
                            </span>
                          </td>
                          <td>
                            <span className={`ops-status-pill ${getStatusPillClass(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'lrs' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>LR # / FY</th>
                        <th>LR & Loading Date</th>
                        <th>Category, EX/IMP & Seals</th>
                        <th>Booking #</th>
                        <th>Customer & Vehicle</th>
                        <th>Corridor & Route KM</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r) => (
                        <tr key={r._id}>
                          <td>
                            <div className="rep-doc-id">{r.lr_no}</div>
                            {r.financial_year && <span className="rep-fy-tag">FY {r.financial_year}</span>}
                          </td>
                          <td>
                            <div className="rep-num" style={{ fontWeight: 600 }}>LR: {formatDate(r.lr_date)}</div>
                            <div className="rep-sub-meta">Load: {formatDate(r.loading_date)}</div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
                              <span className="ops-status-pill is-blue">
                                {r.lr_category || 'Standard'}
                              </span>
                              {r.container_category && (
                                <span className="ops-status-pill is-amber">{r.container_category}</span>
                              )}
                              {r.operation_type && (
                                <span className="rep-fy-tag" style={{ marginTop: 0 }}>{r.operation_type}</span>
                              )}
                            </div>
                            {(r.e_seal_no || r.shipping_line_seal_no || r.payload_capacity || r.tare_weight) && (
                              <div className="rep-sub-meta">
                                {r.e_seal_no ? `E-Seal: ${r.e_seal_no} ` : ''}
                                {r.shipping_line_seal_no ? `Line Seal: ${r.shipping_line_seal_no} ` : ''}
                                {(r.payload_capacity || r.tare_weight)
                                  ? `• Pay ${r.payload_capacity || 0}T / Tare ${r.tare_weight || 0}T`
                                  : ''}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="rep-ref-badge">{r.booking_no || 'Direct'}</span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: '#0F172A' }}>
                              {r.customer_name || r.customer?.name || '—'}
                            </div>
                            <div className="rep-sub-meta">{r.vehicle_number || '—'}</div>
                          </td>
                          <td>
                            <div className="rep-corridor">
                              <span>{r.from_location || '—'}</span>
                              <span className="rep-corridor-arrow">→</span>
                              <span>{r.to_location || '—'}</span>
                            </div>
                            {r.total_distance_km > 0 && (
                              <div className="rep-sub-meta">
                                {r.total_distance_km} km • Toll {formatCurrency(r.toll_expense || 0)}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`ops-status-pill ${getStatusPillClass(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'vehicles' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Vehicle #</th>
                        <th>Type & Size</th>
                        <th>Total Trips</th>
                        <th>Distance (KM)</th>
                        <th>Gross Freight</th>
                        <th>Expenses</th>
                        <th>Net Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td><span className="rep-doc-id">{r._id || 'Unassigned'}</span></td>
                          <td>{r.vehicle_type || '—'} {r.truck_size ? `(${r.truck_size})` : ''}</td>
                          <td className="rep-num">{r.tripCount ?? 0}</td>
                          <td className="rep-num">{Number(r.totalDistanceKm || 0).toLocaleString('en-IN')} km</td>
                          <td className="rep-num">{formatCurrency(r.totalFreight)}</td>
                          <td className="rep-num">{formatCurrency(r.totalExpenses)}</td>
                          <td className="rep-num" style={{ color: Number(r.netProfit) >= 0 ? '#047857' : '#B91C1C' }}>
                            {formatCurrency(r.netProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'drivers' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Driver Name</th>
                        <th>Mobile & Licence</th>
                        <th>Total Trips</th>
                        <th>Distance (KM)</th>
                        <th>Delivered Trips</th>
                        <th>Advances Paid</th>
                        <th>Completion %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td style={{ fontWeight: 700, color: '#0F172A' }}>{r.driverName || '—'}</td>
                          <td>
                            <div>{r.driver_mobile || '—'}</div>
                            {r.driver_licence_number && <span className="rep-ref-badge">{r.driver_licence_number}</span>}
                          </td>
                          <td className="rep-num">{r.tripCount ?? 0}</td>
                          <td className="rep-num">{Number(r.totalDistanceKm || 0).toLocaleString('en-IN')} km</td>
                          <td className="rep-num">{r.deliveredCount ?? 0}</td>
                          <td className="rep-num">{formatCurrency(r.totalAdvances)}</td>
                          <td>
                            <span className="ops-status-pill is-green">
                              {Number(r.completionRate || 0).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'shipping-lines' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Shipping Line</th>
                        <th>20ft</th>
                        <th>40ft</th>
                        <th>EX (Empty)</th>
                        <th>IMP (Loaded)</th>
                        <th>Pending Alloc</th>
                        <th>Total Containers</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td style={{ fontWeight: 700, color: '#0F172A' }}>
                            {r.shippingLineName || 'Direct / Unspecified'}
                          </td>
                          <td className="rep-num">{r.size20Count ?? 0}</td>
                          <td className="rep-num">{r.size40Count ?? 0}</td>
                          <td className="rep-num">{r.exEmptyCount ?? 0}</td>
                          <td className="rep-num">{r.impLoadedCount ?? 0}</td>
                          <td className="rep-num" style={{ color: '#B45309' }}>{r.pendingAllocationCount ?? 0}</td>
                          <td><span className="rep-ratio-pill">{r.totalContainers ?? 0}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'cutoffs' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Booking #</th>
                        <th>Customer</th>
                        <th>Shipping Line</th>
                        <th>Vessel Cutoff</th>
                        <th>Hours Remaining</th>
                        <th>Pending / Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td><span className="rep-doc-id">{r.booking_no}</span></td>
                          <td style={{ fontWeight: 600 }}>{r.customer_name || '—'}</td>
                          <td>{r.shipping_line_name || '—'}</td>
                          <td className="rep-num">{formatDate(r.cutoff_datetime)}</td>
                          <td>
                            <span className="ops-status-pill is-amber">
                              <Clock size={12} /> {r.hoursRemaining} hrs
                            </span>
                          </td>
                          <td>
                            <span className="rep-ratio-pill">
                              {r.pendingContainers ?? 0} / {r.totalContainers ?? 0}
                            </span>
                          </td>
                          <td>
                            <span className={`ops-status-pill ${getStatusPillClass(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'pending-pods' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>LR #</th>
                        <th>Booking #</th>
                        <th>Customer</th>
                        <th>Vehicle & Driver</th>
                        <th>Delivery Date</th>
                        <th>Days Elapsed</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r) => (
                        <tr key={r._id}>
                          <td><span className="rep-doc-id">{r.lr_no}</span></td>
                          <td><span className="rep-ref-badge">{r.booking_no || 'Direct'}</span></td>
                          <td style={{ fontWeight: 600 }}>{r.customer_name || '—'}</td>
                          <td>
                            <div>{r.vehicle_number || '—'}</div>
                            <div className="rep-sub-meta">{r.driver_name || '—'}</div>
                          </td>
                          <td className="rep-num">{formatDate(r.delivery_date)}</td>
                          <td>
                            <span className="ops-status-pill is-amber">
                              <FileWarning size={12} /> {r.daysElapsed} days
                            </span>
                          </td>
                          <td>
                            <span className={`ops-status-pill ${getStatusPillClass(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'container-retention' && (
                  <>
                    <table className="bookings-data-table">
                      <thead>
                        <tr>
                          <th>Container #</th>
                          <th>LR #</th>
                          <th>Booking #</th>
                          <th>Effective Date</th>
                          <th>Removal Date</th>
                          <th>Days Remaining</th>
                          <th>Trip Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rowsArray.map((r) => (
                          <tr key={r._id}>
                            <td><span className="rep-doc-id">{r.container_no}</span></td>
                            <td><span className="rep-ref-badge">{r.lr_no}</span></td>
                            <td><span className="rep-ref-badge">{r.booking_no || 'Direct'}</span></td>
                            <td className="rep-num">{formatDate(r.effective_date)}</td>
                            <td className="rep-num">{formatDate(r.removal_date)}</td>
                            <td className="rep-num">{r.daysRemaining} days ({r.retention_days}d policy)</td>
                            <td>
                              <span className={`ops-status-pill ${getStatusPillClass(r.tripStatus)}`}>
                                {r.tripStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {Array.isArray(reportData?.recentPurges) && reportData.recentPurges.length > 0 && (
                      <div style={{ padding: '16px 20px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                        <h4 style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 800, color: '#0F172A' }}>
                          <Archive size={14} style={{ verticalAlign: 'middle', marginRight: '6px', color: '#6D28D9' }} />
                          Recent Purge Executions
                        </h4>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {reportData.recentPurges.map((p, idx) => (
                            <span key={p._id || idx} className="ops-status-pill is-purple">
                              {formatDate(p.run_date)} — Purged {p.purged_count ?? 0} containers
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeReport === 'customers' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Total LRs</th>
                        <th>Containers</th>
                        <th>Freight Revenue</th>
                        <th>Expenses</th>
                        <th>Net Profit</th>
                        <th>Margin %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td style={{ fontWeight: 700, color: '#0F172A' }}>{r.customerName || '—'}</td>
                          <td className="rep-num">{r.totalLRs ?? 0}</td>
                          <td className="rep-num">{r.containerCount ?? 0}</td>
                          <td className="rep-num">{formatCurrency(r.totalFreight)}</td>
                          <td className="rep-num">{formatCurrency(r.totalExpenses)}</td>
                          <td className="rep-num" style={{ color: Number(r.netProfit) >= 0 ? '#047857' : '#B91C1C' }}>
                            {formatCurrency(r.netProfit)}
                          </td>
                          <td>
                            <span className="ops-status-pill is-green">
                              {Number(r.profitMargin || 0).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'pnl' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>LR #</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Vehicle #</th>
                        <th>Freight (₹)</th>
                        <th>Expenses (₹)</th>
                        <th>Net Profit (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td><span className="rep-doc-id">{r.lr_no}</span></td>
                          <td className="rep-num">{formatDate(r.lr_date)}</td>
                          <td style={{ fontWeight: 600 }}>{r.customer_name || '—'}</td>
                          <td><span className="rep-ref-badge">{r.vehicle_number || '—'}</span></td>
                          <td className="rep-num">{formatCurrency(r.freight_amount)}</td>
                          <td className="rep-num">{formatCurrency(r.totalExpenses)}</td>
                          <td
                            className="rep-num"
                            style={{ color: Number(r.netProfit) >= 0 ? '#047857' : '#B91C1C' }}
                          >
                            {formatCurrency(r.netProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default ReportsOverviewPage;
