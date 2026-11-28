import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  Calendar,
  Truck,
  Clock,
  FileWarning,
  Archive,
  IndianRupee,
  X,
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import reportService from '../../services/report.service';
import '../bookings/booking.css';
import '../opsModules.css';

const REPORT_TABS = [
  { key: 'bookings', label: 'Bookings Register', financial: false },
  { key: 'lrs', label: 'LR Register', financial: false },
  { key: 'vehicles', label: 'Vehicle Utilization', financial: false },
  { key: 'drivers', label: 'Driver Performance', financial: false },
  { key: 'shipping-lines', label: 'Shipping Line Volume', financial: false },
  { key: 'cutoffs', label: 'Approaching Cutoffs', financial: false },
  { key: 'pending-pods', label: 'Pending PODs', financial: false },
  { key: 'container-retention', label: 'Container Retention & Purge', financial: false },
  { key: 'customers', label: 'Customer Revenue', financial: true },
  { key: 'pnl', label: 'Trip P&L Statement', financial: true },
];

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN');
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

  const handleExportCSV = () => {
    if (!rowsArray.length) return;
    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `goyam_${activeReport}_report_${timestamp}.csv`;

    switch (activeReport) {
      case 'bookings':
        return downloadCSV(
          filename,
          ['Booking #', 'Date', 'Customer', 'Shipping Line', 'Booking Ref', 'Destination', 'Assigned / Total', 'Status'],
          rowsArray.map((r) => [
            r.booking_no,
            formatDate(r.booking_date),
            r.customerName || r.customer_name,
            r.shippingLineName || r.shipping_line_name,
            r.shipping_line_booking_ref_no,
            r.destination,
            `${r.totalAssigned ?? 0}/${r.totalQuantity ?? 0}`,
            r.status,
          ])
        );
      case 'lrs':
        return downloadCSV(
          filename,
          ['LR #', 'Date', 'Category', 'EX/IMP', 'Ops', 'Booking #', 'Customer', 'Vehicle', 'Route', 'Status'],
          rowsArray.map((r) => [
            r.lr_no,
            formatDate(r.lr_date),
            r.lr_category,
            r.container_category,
            r.operation_type,
            r.booking_no || 'Direct',
            r.customer_name || r.customer?.name,
            r.vehicle_number,
            `${r.from_location || ''} -> ${r.to_location || ''}`,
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
        <div className="bookings-action-header">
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
            <button type="button" className="btn-refresh-bookings" onClick={fetchReport}>
              <RefreshCw size={15} />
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

        {activeReport === 'pnl' && reportData?.totals && (
          <div className="bookings-kpi-ribbon">
            <div className="bookings-kpi-card">
              <div className="kpi-icon-pill icon-blue">
                <IndianRupee size={20} />
              </div>
              <div className="kpi-content">
                <span className="kpi-caption">Total Gross Freight</span>
                <div className="kpi-num-row">
                  <span className="kpi-main-num">
                    {formatCurrency(reportData.totals.totalFreight)}
                  </span>
                </div>
                <span className="kpi-footer-sub">Active LR billing</span>
              </div>
            </div>

            <div className="bookings-kpi-card">
              <div className="kpi-icon-pill icon-amber">
                <Truck size={20} />
              </div>
              <div className="kpi-content">
                <span className="kpi-caption">Total Operating Cost</span>
                <div className="kpi-num-row">
                  <span className="kpi-main-num">
                    {formatCurrency(reportData.totals.totalExpenses)}
                  </span>
                </div>
                <span className="kpi-footer-sub">Fuel, Toll, Hire, Misc</span>
              </div>
            </div>

            <div className="bookings-kpi-card">
              <div className="kpi-icon-pill icon-emerald">
                <BarChart3 size={20} />
              </div>
              <div className="kpi-content">
                <span className="kpi-caption">Net Operating Profit</span>
                <div className="kpi-num-row">
                  <span className="kpi-main-num">
                    {formatCurrency(reportData.totals.netProfit)}
                  </span>
                </div>
                <span className="kpi-footer-sub">
                  Margin: {Number(reportData.totals.marginPercent || 0).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>
        )}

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
          <div className="status-filter-pills" style={{ marginBottom: '12px', flexWrap: 'wrap' }}>
            {visibleTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`filter-pill-btn ${activeReport === t.key ? 'active' : ''}`}
                onClick={() => setActiveReport(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="toolbar-top-row" style={{ flexWrap: 'wrap', gap: '10px' }}>
            {['bookings', 'lrs', 'vehicles', 'drivers', 'customers', 'pnl'].includes(
              activeReport
            ) && (
              <>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={14} color="#64748b" />
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>From:</span>
                  <input
                    type="date"
                    className="ops-filter-select"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>To:</span>
                  <input
                    type="date"
                    className="ops-filter-select"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
              </>
            )}

            {activeReport === 'lrs' && (
              <>
                <select
                  className="ops-filter-select"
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
                  className="ops-filter-select"
                  value={containerCategory}
                  onChange={(e) => setContainerCategory(e.target.value)}
                >
                  <option value="">All EX / IMP</option>
                  <option value="EX">EX (Empty)</option>
                  <option value="IMP">IMP (Loaded)</option>
                </select>
                <select
                  className="ops-filter-select"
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
                className="ops-filter-select"
                value={cutoffHours}
                onChange={(e) => setCutoffHours(e.target.value)}
              >
                <option value="24">Next 24 Hours</option>
                <option value="48">Next 48 Hours</option>
                <option value="72">Next 72 Hours</option>
                <option value="168">Next 7 Days</option>
              </select>
            )}
          </div>
        </div>

        <div className="bookings-table-card">
          <div className="table-responsive-wrapper">
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                Generating report...
              </div>
            ) : rowsArray.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                No records found for this report & filter selection.
              </div>
            ) : (
              <>
                {activeReport === 'bookings' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Booking #</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Shipping Line / Ref</th>
                        <th>Destination</th>
                        <th>Containers</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r, i) => (
                        <tr key={r._id || i}>
                          <td><strong>{r.booking_no}</strong></td>
                          <td>{formatDate(r.booking_date)}</td>
                          <td>{r.customerName || r.customer_name || '—'}</td>
                          <td>
                            {r.shippingLineName || r.shipping_line_name || '—'}
                            {r.shipping_line_booking_ref_no ? ` (${r.shipping_line_booking_ref_no})` : ''}
                          </td>
                          <td>{r.destination || '—'}</td>
                          <td>{r.totalAssigned ?? 0} / {r.totalQuantity ?? 0}</td>
                          <td><span className="ops-status-pill is-blue">{r.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeReport === 'lrs' && (
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>LR #</th>
                        <th>Date</th>
                        <th>Category & Ops</th>
                        <th>Booking #</th>
                        <th>Customer</th>
                        <th>Vehicle</th>
                        <th>Corridor</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsArray.map((r) => (
                        <tr key={r._id}>
                          <td><strong>{r.lr_no}</strong></td>
                          <td>{formatDate(r.lr_date)}</td>
                          <td>
                            <span className="ops-status-pill is-blue">
                              {r.lr_category || 'Standard'}
                            </span>{' '}
                            {r.container_category ? (
                              <span className="ops-status-pill is-amber">{r.container_category}</span>
                            ) : null}{' '}
                            {r.operation_type || ''}
                          </td>
                          <td>{r.booking_no || 'Direct'}</td>
                          <td>{r.customer_name || r.customer?.name || '—'}</td>
                          <td>{r.vehicle_number || '—'}</td>
                          <td>{r.from_location || '—'} → {r.to_location || '—'}</td>
                          <td><span className="ops-status-pill is-green">{r.status}</span></td>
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
                          <td><strong>{r._id || 'Unassigned'}</strong></td>
                          <td>{r.vehicle_type || '—'} {r.truck_size ? `(${r.truck_size})` : ''}</td>
                          <td>{r.tripCount ?? 0}</td>
                          <td>{Number(r.totalDistanceKm || 0).toLocaleString('en-IN')} km</td>
                          <td>{formatCurrency(r.totalFreight)}</td>
                          <td>{formatCurrency(r.totalExpenses)}</td>
                          <td><strong>{formatCurrency(r.netProfit)}</strong></td>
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
                          <td><strong>{r.driverName || '—'}</strong></td>
                          <td>{r.driver_mobile || '—'} • {r.driver_licence_number || '—'}</td>
                          <td>{r.tripCount ?? 0}</td>
                          <td>{Number(r.totalDistanceKm || 0).toLocaleString('en-IN')} km</td>
                          <td>{r.deliveredCount ?? 0}</td>
                          <td>{formatCurrency(r.totalAdvances)}</td>
                          <td><strong>{Number(r.completionRate || 0).toFixed(1)}%</strong></td>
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
                          <td><strong>{r.shippingLineName || 'Direct / Unspecified'}</strong></td>
                          <td>{r.size20Count ?? 0}</td>
                          <td>{r.size40Count ?? 0}</td>
                          <td>{r.exEmptyCount ?? 0}</td>
                          <td>{r.impLoadedCount ?? 0}</td>
                          <td>{r.pendingAllocationCount ?? 0}</td>
                          <td><strong>{r.totalContainers ?? 0}</strong></td>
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
                          <td><strong>{r.booking_no}</strong></td>
                          <td>{r.customer_name || '—'}</td>
                          <td>{r.shipping_line_name || '—'}</td>
                          <td>{formatDate(r.cutoff_datetime)}</td>
                          <td>
                            <span className="ops-status-pill is-amber">
                              <Clock size={12} /> {r.hoursRemaining} hrs
                            </span>
                          </td>
                          <td>{r.pendingContainers ?? 0} / {r.totalContainers ?? 0}</td>
                          <td>{r.status}</td>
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
                          <td><strong>{r.lr_no}</strong></td>
                          <td>{r.booking_no || 'Direct'}</td>
                          <td>{r.customer_name || '—'}</td>
                          <td>{r.vehicle_number || '—'} • {r.driver_name || '—'}</td>
                          <td>{formatDate(r.delivery_date)}</td>
                          <td>
                            <span className="ops-status-pill is-amber">
                              <FileWarning size={12} /> {r.daysElapsed} days
                            </span>
                          </td>
                          <td>{r.status}</td>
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
                            <td><strong>{r.container_no}</strong></td>
                            <td>{r.lr_no}</td>
                            <td>{r.booking_no || 'Direct'}</td>
                            <td>{formatDate(r.effective_date)}</td>
                            <td>{formatDate(r.removal_date)}</td>
                            <td>{r.daysRemaining} days ({r.retention_days}d policy)</td>
                            <td><span className="ops-status-pill is-blue">{r.tripStatus}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {Array.isArray(reportData?.recentPurges) && reportData.recentPurges.length > 0 && (
                      <div style={{ padding: '16px', borderTop: '1px solid #e2e8f0' }}>
                        <h4 style={{ margin: '0 0 8px', fontSize: '14px', color: '#0f172a' }}>
                          <Archive size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                          Recent Purge Executions
                        </h4>
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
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
                          <td><strong>{r.customerName || '—'}</strong></td>
                          <td>{r.totalLRs ?? 0}</td>
                          <td>{r.containerCount ?? 0}</td>
                          <td>{formatCurrency(r.totalFreight)}</td>
                          <td>{formatCurrency(r.totalExpenses)}</td>
                          <td><strong>{formatCurrency(r.netProfit)}</strong></td>
                          <td>{Number(r.profitMargin || 0).toFixed(1)}%</td>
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
                          <td><strong>{r.lr_no}</strong></td>
                          <td>{formatDate(r.lr_date)}</td>
                          <td>{r.customer_name || '—'}</td>
                          <td>{r.vehicle_number || '—'}</td>
                          <td>{formatCurrency(r.freight_amount)}</td>
                          <td>{formatCurrency(r.totalExpenses)}</td>
                          <td>
                            <strong style={{ color: Number(r.netProfit) >= 0 ? '#15803d' : '#b91c1c' }}>
                              {formatCurrency(r.netProfit)}
                            </strong>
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
