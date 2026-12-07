import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  User,
  Plus,
  Search,
  RefreshCw,
  Phone,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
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
  Calendar,
  MapPin,
  Building2
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import driverService from '../../services/driver.service';
import vehicleService from '../../services/vehicle.service';
import { useAuth } from '../../context/AuthContext';
import DriverFormModal from './DriverFormModal';
import DriverDetailsDrawer from './DriverDetailsDrawer';
import VehicleDetailsDrawer from './VehicleDetailsDrawer';
import CreateLRModal from '../lrs/CreateLRModal';
import '../bookings/booking.css';
import './drivers.css';

export const DriversPage = () => {
  const { activeCompany } = useAuth();

  // Query & Pagination State
  const [drivers, setDrivers] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    available: 0,
    onTrip: 0,
    expiringSoon: 0,
    expired: 0,
    complianceAlerts: 0,
  });
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedCarrierType, setSelectedCarrierType] = useState('ALL');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'

  // UI States
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  // Modals & Drawers
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [driverToEdit, setDriverToEdit] = useState(null);
  const [drawerDriver, setDrawerDriver] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [linkedVehicleDrawer, setLinkedVehicleDrawer] = useState(null);
  const [isVehicleDrawerOpen, setIsVehicleDrawerOpen] = useState(false);
  const [isLRModalOpen, setIsLRModalOpen] = useState(false);

  const handleInspectVehicle = async (vehRef) => {
    const vehId = typeof vehRef === 'object' ? vehRef?._id : null;
    if (vehId) {
      try {
        const res = await vehicleService.getVehicleById(vehId);
        const veh = res?.data || res;
        if (veh) {
          setLinkedVehicleDrawer(veh);
          setIsVehicleDrawerOpen(true);
          return;
        }
      } catch (err) {
        if (typeof vehRef === 'object' && vehRef?.vehicle_number) {
          setLinkedVehicleDrawer(vehRef);
          setIsVehicleDrawerOpen(true);
        }
      }
    } else if (typeof vehRef === 'object' && vehRef?.vehicle_number) {
      setLinkedVehicleDrawer(vehRef);
      setIsVehicleDrawerOpen(true);
    }
  };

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
      const res = await driverService.getDriverStats();
      const data = res?.data || res;
      if (data) {
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load driver statistics:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Load Drivers List
  const loadDrivers = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page,
        limit,
      };

      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }

      if (selectedStatus !== 'ALL') {
        params.status = selectedStatus;
      }

      if (selectedCarrierType !== 'ALL') {
        params.carrier_type = selectedCarrierType;
      }

      const res = await driverService.getDrivers(params);
      const responseData = res?.data || res;
      const driverList = responseData?.data || (Array.isArray(responseData) ? responseData : []);

      setDrivers(driverList);
      const total =
        responseData?.meta?.pagination?.total ??
        responseData?.pagination?.total ??
        driverList.length;
      const pages =
        responseData?.meta?.pagination?.totalPages ??
        responseData?.pagination?.totalPages ??
        1;

      setTotalCount(total);
      setTotalPages(pages);
    } catch (err) {
      console.error('Failed to load drivers:', err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedStatus, selectedCarrierType]);

  // Initial Load & Stats Sync
  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  // Keyboard shortcut listener (F1 to open New Driver Modal)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setDriverToEdit(null);
        setIsFormModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Handle Copy text
  const handleCopyText = (text, type, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle Driver Active / Inactive
  const handleToggleStatus = async (driver, e) => {
    if (e) e.stopPropagation();
    const actionText = driver.isActive ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${actionText} driver "${driver.name}"?`)) {
      return;
    }

    try {
      await driverService.toggleDriverStatus(driver._id);
      loadDrivers();
      loadStats();
    } catch (err) {
      alert(`Failed to ${actionText} driver: ${err.message}`);
    }
  };

  // Inspect Drawer Handler
  const handleInspect = (driver) => {
    setDrawerDriver(driver);
    setIsDrawerOpen(true);
  };

  // Helper for Initials
  const getInitials = (name) => {
    if (!name) return 'DR';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // DL Expiry pill helper
  const getExpiryBadge = (expiryDateStr) => {
    if (!expiryDateStr) {
      return <span className="driver-expiry-pill valid">No Expiry Set</span>;
    }
    const expiry = new Date(expiryDateStr);
    const now = new Date();
    const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return (
        <span className="driver-expiry-pill expired" title={`Expired on ${expiry.toLocaleDateString('en-IN')}`}>
          <AlertTriangle size={11} />
          <span>Expired ({Math.abs(diffDays)}d)</span>
        </span>
      );
    }
    if (diffDays <= 30) {
      return (
        <span className="driver-expiry-pill expiring" title={`Expires on ${expiry.toLocaleDateString('en-IN')}`}>
          <AlertCircle size={11} />
          <span>Expires in {diffDays}d</span>
        </span>
      );
    }
    return (
      <span className="driver-expiry-pill valid" title={`Valid till ${expiry.toLocaleDateString('en-IN')}`}>
        <CheckCircle2 size={11} />
        <span>Valid ({diffDays}d)</span>
      </span>
    );
  };

  // Render HSRP Plate Helper
  const renderTruckPlate = (truckNo, vehRef = null) => {
    const resolvedPlate =
      (typeof vehRef === 'object' && vehRef?.vehicle_number) || truckNo;
    if (!resolvedPlate) {
      return (
        <span style={{ fontSize: '0.73rem', color: '#94A3B8', fontStyle: 'italic' }}>
          Unassigned Truck
        </span>
      );
    }
    const clickable = Boolean(typeof vehRef === 'object' ? vehRef?._id : vehRef);
    return (
      <div
        className="hsrp-plate"
        onClick={(e) => {
          if (!clickable) return;
          e.stopPropagation();
          handleInspectVehicle(vehRef);
        }}
        style={{ cursor: clickable ? 'pointer' : 'default' }}
        title={
          clickable
            ? `Click to inspect linked vehicle: ${resolvedPlate}`
            : `Assigned Vehicle: ${resolvedPlate}`
        }
      >
        <span className="ind-strip">IND</span>
        <span className="reg-text">{resolvedPlate.toUpperCase()}</span>
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="bookings-page-container drivers-page-container">
        {/* ── 1. PAGE HEADER (MATCHES BOOKINGS & LR) ── */}
        <div className="bookings-header-band drivers-header-wrap">
          <div className="drivers-header-left">
            <div className="drivers-header-icon-box">
              <ShieldCheck size={24} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span className="crumb-root">Operations</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-root">Fleet &amp; Pilots</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Drivers</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Drivers</h1>
                <span className="bookings-count-pill font-mono">
                  {totalCount} Total Pilots
                </span>
              </div>
              <p className="bookings-header-subtitle">
                Commercial Fleet Pilots &amp; Regulatory Licence Compliance &bull; Carrier:{' '}
                <strong>{activeCompany?.name || 'Goyam Logistics'}</strong>
              </p>
            </div>
          </div>

          <div className="header-actions-right">
            <button
              type="button"
              className="btn-refresh-bookings"
              onClick={() => {
                loadDrivers();
                loadStats();
              }}
              disabled={loading}
              title="Refresh drivers list"
            >
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={() => {
                setDriverToEdit(null);
                setIsFormModalOpen(true);
              }}
              title="Register New Driver (Press F1)"
            >
              <Plus size={16} />
              <span>New Driver</span>
              <kbd
                style={{
                  fontSize: '11px',
                  padding: '2px 6px',
                  background: 'rgba(255,255,255,0.25)',
                  borderRadius: '4px',
                }}
              >
                F1
              </kbd>
            </button>
          </div>
        </div>

        {/* ── 2. EXECUTIVE 4-METRIC KPI RIBBON (MATCHES BOOKINGS & LR) ── */}
        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange">
              <Users size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Fleet Drivers</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{stats.total}</h3>
                <span className="kpi-unit-tag">Pilots</span>
              </div>
              <span className="kpi-footer-sub">{stats.active} Active Profiles</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-emerald">
              <CheckCircle2 size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Available for Duty</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{stats.available}</h3>
                <span className="kpi-trend-pill pill-emerald">Ready for LR</span>
              </div>
              <span className="kpi-footer-sub">Immediate dispatch available</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue">
              <Truck size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Currently On Trip</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{stats.onTrip}</h3>
                <span className="kpi-trend-pill">Active Haul</span>
              </div>
              <span className="kpi-footer-sub">On active consignment route</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-amber">
              <AlertTriangle size={22} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Licence Compliance</span>
              <div className="kpi-num-row">
                <h3 className="kpi-main-num font-mono">{stats.complianceAlerts}</h3>
                <span className="kpi-trend-pill pill-amber">
                  {stats.expired > 0 ? `${stats.expired} Expired` : 'Alerts'}
                </span>
              </div>
              <span className="kpi-footer-sub">
                {stats.expiringSoon} Expiring soon &bull; {stats.expired} Expired
              </span>
            </div>
          </div>
        </div>

        {/* ── 3. FILTER & SEARCH TOOLBAR (APPLE-STYLE SEGMENTED PRO DOCK) ── */}
        <div className="bookings-toolbar-card drivers-toolbar-container">
          <div className="drivers-toolbar-main">
            <div className="search-input-wrapper drivers-search-wrapper">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="bookings-search-input"
                placeholder="Search by Driver ID (DRV-0001), Pilot Name, Mobile, Licence #, Truck #..."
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

            {/* Status Filter Pills */}
            <div className="status-filter-pills">
              <button
                type="button"
                className={`filter-pill-btn ${selectedStatus === 'ALL' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedStatus('ALL');
                  setPage(1);
                }}
              >
                All Drivers
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedStatus === 'AVAILABLE' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedStatus('AVAILABLE');
                  setPage(1);
                }}
              >
                <span className="filter-dot dot-available" />
                Available
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedStatus === 'ON_TRIP' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedStatus('ON_TRIP');
                  setPage(1);
                }}
              >
                <span className="filter-dot dot-ontrip" />
                On Trip
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedStatus === 'ON_LEAVE' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedStatus('ON_LEAVE');
                  setPage(1);
                }}
              >
                <span className="filter-dot dot-onleave" />
                On Leave
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedStatus === 'EXPIRING' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedStatus('EXPIRING');
                  setPage(1);
                }}
              >
                <AlertCircle size={12} className="filter-icon-amber" />
                DL Alerts
              </button>
            </div>

            {/* Fleet Ownership Filter */}
            <div className="status-filter-pills fleet-filter-pills">
              <button
                type="button"
                className={`filter-pill-btn ${selectedCarrierType === 'ALL' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCarrierType('ALL');
                  setPage(1);
                }}
              >
                All Fleet
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedCarrierType === 'OWN_FLEET' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCarrierType('OWN_FLEET');
                  setPage(1);
                }}
              >
                Own Fleet
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${selectedCarrierType === 'MARKET_ATTACHED' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCarrierType('MARKET_ATTACHED');
                  setPage(1);
                }}
              >
                Market
              </button>
            </div>
          </div>

          {/* Table / Grid Switcher */}
          <div className="drivers-view-toggles">
            <button
              type="button"
              className={`btn-view-toggle ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Table View"
            >
              <TableIcon size={14} />
              <span>Table</span>
            </button>
            <button
              type="button"
              className={`btn-view-toggle ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Cards View"
            >
              <LayoutGrid size={14} />
              <span>Cards</span>
            </button>
          </div>
        </div>

        {/* ── 4. ENTERPRISE DATA TABLE (SYNCHRONIZED 3-TIER GRID) ── */}
        {loading && drivers.length === 0 ? (
          <div
            style={{
              padding: '60px',
              textAlign: 'center',
              background: '#FFFFFF',
              borderRadius: '16px',
              border: '1px solid #E2E8F0',
            }}
          >
            <RefreshCw size={28} className="spin-icon" style={{ margin: '0 auto 10px', color: '#EA580C' }} />
            <p style={{ margin: 0, color: '#64748B', fontWeight: 600 }}>Loading commercial drivers roster...</p>
          </div>
        ) : drivers.length === 0 ? (
          <div
            style={{
              padding: '60px 20px',
              textAlign: 'center',
              background: '#FFFFFF',
              borderRadius: '16px',
              border: '1px solid #E2E8F0',
            }}
          >
            <User size={40} color="#CBD5E1" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ margin: '0 0 6px', color: '#0F172A' }}>No Drivers Found</h3>
            <p style={{ margin: '0 0 16px', color: '#64748B', fontSize: '0.84rem' }}>
              {searchTerm
                ? `No driver profiles match "${searchTerm}".`
                : 'No commercial drivers registered in the fleet yet.'}
            </p>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={() => {
                setDriverToEdit(null);
                setIsFormModalOpen(true);
              }}
              style={{ margin: '0 auto' }}
            >
              <Plus size={15} />
              <span>Register First Driver</span>
            </button>
          </div>
        ) : viewMode === 'table' ? (
          /* ── TABLE VIEW ── */
          <div className="bookings-table-card drivers-table-card">
            <div className="table-responsive-wrapper">
              <table className="bookings-data-table drivers-data-table">
                <thead>
                  <tr>
                    <th className="col-driver-pilot">Pilot &amp; Contact</th>
                    <th className="col-driver-licence">Licence &amp; Compliance</th>
                    <th className="col-driver-fleet">Fleet &amp; Assigned Truck</th>
                    <th className="col-driver-bank">Bank &amp; Advance Remittance</th>
                    <th className="col-driver-status text-center">Duty Status</th>
                    <th className="col-driver-actions text-center">Quick Dispatch &amp; Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map((driver) => {
                    return (
                      <tr key={driver._id} className="booking-table-row driver-table-row">
                        {/* 1. Pilot & Contact */}
                        <td className="col-driver-pilot">
                          <div className="driver-pilot-cell">
                            <div className="driver-pilot-primary">
                              <div className="pro-avatar">
                                {getInitials(driver.name)}
                              </div>
                              <div className="driver-pilot-info">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  {driver.driver_id && (
                                    <span
                                      className="font-mono"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopyText(driver.driver_id, 'id', e);
                                      }}
                                      style={{
                                        fontSize: '0.67rem',
                                        fontWeight: 850,
                                        padding: '1px 6px',
                                        borderRadius: '5px',
                                        background: '#FFF7ED',
                                        color: '#C2410C',
                                        border: '1px solid #FED7AA',
                                        cursor: 'pointer',
                                      }}
                                      title="Unique Driver ID (Click to copy)"
                                    >
                                      {driver.driver_id}
                                    </span>
                                  )}
                                  <span
                                    className="driver-name is-clickable"
                                    onClick={() => handleInspect(driver)}
                                    title="Click to view driver dossier"
                                  >
                                    {driver.name}
                                  </span>
                                </div>
                                <a
                                  href={`tel:${driver.mobile}`}
                                  className="driver-phone-link font-mono"
                                  title="Click to Call Pilot"
                                >
                                  <Phone size={11} className="driver-phone-icon" />
                                  <span>{driver.mobile}</span>
                                </a>
                                {Array.isArray(driver.mobile_numbers) &&
                                  driver.mobile_numbers
                                    .filter((m) => m?.number && m.number !== driver.mobile)
                                    .map((m, mIdx) => (
                                      <a
                                        key={`row-mob-${mIdx}`}
                                        href={`tel:${m.number}`}
                                        className="driver-phone-link font-mono"
                                        style={{ fontSize: '0.69rem', color: '#475569' }}
                                        title={`${m.label || 'Alternate'}: ${m.number}`}
                                      >
                                        <Phone size={10} />
                                        <span>
                                          {m.number}
                                          {m.label ? ` (${m.label})` : ''}
                                        </span>
                                      </a>
                                    ))}
                              </div>
                            </div>
                            <div className="driver-sub-badges">
                              {driver.blood_group && (
                                <span className="blood-group-chip font-mono" title="Blood Group">
                                  🩸 {driver.blood_group}
                                </span>
                              )}
                              {driver.joining_date && (
                                <span
                                  className="sos-chip font-mono"
                                  style={{ background: '#F0F9FF', color: '#0369A1', borderColor: '#BAE6FD' }}
                                  title="Driver Joining Date"
                                >
                                  Joined: {new Date(driver.joining_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </span>
                              )}
                              {driver.leaving_date && (
                                <span
                                  className="sos-chip font-mono"
                                  style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA' }}
                                  title="Driver Leaving Date"
                                >
                                  Left: {new Date(driver.leaving_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </span>
                              )}
                              {driver.emergency_contact ? (
                                <span className="sos-chip font-mono" title="Emergency Contact">
                                  SOS: {driver.emergency_contact}
                                </span>
                              ) : (
                                <span className="sos-chip muted">SOS: Not set</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Licence & Compliance */}
                        <td className="col-driver-licence">
                          <div className="driver-licence-cell">
                            <div className="driver-dl-row">
                              <span
                                className="driver-dl-number font-mono is-clickable"
                                onClick={() => handleInspect(driver)}
                                title="Click to view driver dossier"
                              >
                                {driver.licence_number}
                              </span>
                              <button
                                type="button"
                                className="btn-copy-chip"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyText(driver.licence_number, 'dl', e);
                                }}
                                title="Copy Licence Number"
                              >
                                {copiedId === driver.licence_number ? (
                                  <Check size={11} color="#16A34A" />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                            </div>
                            <div className="driver-validity-row">
                              {getExpiryBadge(driver.licence_expiry)}
                            </div>
                            <div className="driver-licence-tags">
                              <span className="licence-cat-chip font-mono">
                                CAT: {driver.licence_type || 'HMV'}
                              </span>
                              {driver.rto_issue_authority && (
                                <span className="licence-rto-chip font-mono">
                                  RTO: {driver.rto_issue_authority}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 3. Fleet & Vehicle */}
                        <td className="col-driver-fleet">
                          <div className="driver-fleet-cell">
                            <div className="driver-truck-row" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              {renderTruckPlate(driver.assigned_vehicle, driver.assigned_vehicle_id)}
                              {(driver.vehicle_assigned_from || driver.assigned_vehicle_id?.driver_assigned_from) && (
                                <span
                                  className="font-mono"
                                  style={{
                                    fontSize: '0.65rem',
                                    fontWeight: 800,
                                    color: '#15803D',
                                    background: '#F0FDF4',
                                    border: '1px solid #BBF7D0',
                                    padding: '1px 6px',
                                    borderRadius: '6px',
                                  }}
                                  title="Assigned on this truck since date"
                                >
                                  Since {new Date(driver.vehicle_assigned_from || driver.assigned_vehicle_id?.driver_assigned_from).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                                </span>
                              )}
                            </div>
                            <div className="driver-carrier-row" style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              <span
                                className={`carrier-type-chip ${
                                  driver.carrier_type === 'MARKET_ATTACHED' ? 'market' : 'own'
                                }`}
                              >
                                {driver.carrier_type === 'MARKET_ATTACHED' ? 'Market Attached' : 'Own Goyam Fleet'}
                              </span>
                              {(driver.owner_company?.code || driver.owner_company_name) && (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '0.66rem',
                                    fontWeight: 800,
                                    color: '#1D4ED8',
                                    background: '#EFF6FF',
                                    border: '1px solid #BFDBFE',
                                    borderRadius: '5px',
                                    padding: '1px 6px',
                                  }}
                                >
                                  <Building2 size={10} />
                                  <span>{driver.owner_company?.code || driver.owner_company_name}</span>
                                </span>
                              )}
                            </div>
                            <div className="driver-experience-text">
                              {driver.experience_years
                                ? `${driver.experience_years} Yrs Road Experience`
                                : 'Exp Not Recorded'}
                            </div>
                          </div>
                        </td>

                        {/* 4. Bank & Advance Remittance */}
                        <td className="col-driver-bank">
                          <div className="driver-bank-cell">
                            <div className="driver-upi-row">
                              {driver.upi_id ? (
                                <div
                                  className="upi-chip font-mono is-clickable"
                                  onClick={(e) => handleCopyText(driver.upi_id, 'upi', e)}
                                  title="Click to copy UPI ID"
                                >
                                  <CreditCard size={11} />
                                  <span className="upi-text">{driver.upi_id}</span>
                                  {copiedId === driver.upi_id ? (
                                    <Check size={10} color="#16A34A" />
                                  ) : (
                                    <Copy size={10} />
                                  )}
                                </div>
                              ) : (
                                <span className="bank-muted-text">UPI Not Configured</span>
                              )}
                            </div>
                            <div className="driver-bank-name">
                              {driver.bank_name ? (
                                <span>
                                  {driver.bank_name}{' '}
                                  {driver.bank_account_no
                                    ? `• A/c …${driver.bank_account_no.slice(-4)}`
                                    : ''}
                                </span>
                              ) : (
                                <span className="bank-muted-text">Bank Not Set</span>
                              )}
                            </div>
                            <div className="driver-ifsc-row" style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              {driver.bank_ifsc ? (
                                <span className="ifsc-chip font-mono">
                                  IFSC: {driver.bank_ifsc}
                                </span>
                              ) : (
                                <span className="bank-muted-text">IFSC Not Set</span>
                              )}
                              {Array.isArray(driver.bank_accounts) && driver.bank_accounts.length > 1 && (
                                <span
                                  className="font-mono"
                                  style={{
                                    fontSize: '0.64rem',
                                    fontWeight: 800,
                                    color: '#6D28D9',
                                    background: '#F5F3FF',
                                    border: '1px solid #DDD6FE',
                                    padding: '1px 6px',
                                    borderRadius: '5px',
                                  }}
                                  title={`${driver.bank_accounts.length} Bank Accounts configured`}
                                >
                                  +{driver.bank_accounts.length - 1} A/c
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 5. Duty Status */}
                        <td className="col-driver-status">
                          <div className="driver-duty-cell">
                            <span
                              className={`driver-status-badge ${(
                                driver.status || 'AVAILABLE'
                              ).toLowerCase().replace(/\s+/g, '-')}`}
                            >
                              <span className="status-dot-pulse" />
                              <span>{driver.status || 'AVAILABLE'}</span>
                            </span>
                            <span
                              className={`active-trips-chip ${
                                driver.status === 'ON_TRIP' ? 'on-trip' : ''
                              }`}
                            >
                              {driver.status === 'ON_TRIP' ? '1 Active Haul' : '0 Active LRs'}
                            </span>
                            <span
                              className={`kyc-chip ${
                                driver.aadhaar_number ? 'verified' : 'pending'
                              }`}
                            >
                              {driver.aadhaar_number ? '✓ KYC Verified' : 'KYC Pending'}
                            </span>
                          </div>
                        </td>

                        {/* 6. Quick Dispatch & Actions */}
                        <td className="col-driver-actions">
                          <div className="driver-actions-cell">
                            <button
                              type="button"
                              className="btn-action-dispatch"
                              onClick={() => setIsLRModalOpen(true)}
                              title="Create LR & Dispatch Driver"
                            >
                              <Truck size={13} />
                              <span>+ Create LR</span>
                            </button>
                            <div className="driver-row-action-tools">
                              <button
                                type="button"
                                className="btn-action-tool"
                                onClick={() => handleInspect(driver)}
                                title="Inspect Driver Dossier"
                              >
                                <Eye size={12} />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                className="btn-action-tool"
                                onClick={() => {
                                  setDriverToEdit(driver);
                                  setIsFormModalOpen(true);
                                }}
                                title="Edit Driver"
                              >
                                <Edit2 size={12} />
                                <span>Edit</span>
                              </button>
                            </div>
                            <button
                              type="button"
                              className={`btn-action-toggle ${
                                driver.isActive ? 'deactivate' : 'activate'
                              }`}
                              onClick={(e) => handleToggleStatus(driver, e)}
                              title={driver.isActive ? 'Deactivate Driver' : 'Activate Driver'}
                            >
                              {driver.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer (Inside Table Card, Matching Bookings & LR) */}
            {totalPages > 1 && (
              <div className="bookings-pagination-footer">
                <span className="pagination-info">
                  Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} Drivers)
                </span>
                <div className="pagination-controls">
                  <button
                    type="button"
                    className="btn-page-nav"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    className="btn-page-nav"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <span>Next</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ── GRID CARDS VIEW ── */
          <div className="drivers-card-grid">
            {drivers.map((driver) => {
              const isCopied = copiedId === driver.licence_number;
              return (
                <div key={driver._id} className="driver-id-card">
                  <div className="driver-id-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="pro-avatar" style={{ width: '36px', height: '36px', borderRadius: '10px', fontSize: '0.82rem' }}>
                        {getInitials(driver.name)}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {driver.driver_id && (
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 850,
                                padding: '1px 6px',
                                borderRadius: '5px',
                                background: '#FFF7ED',
                                color: '#C2410C',
                                border: '1px solid #FED7AA',
                              }}
                            >
                              {driver.driver_id}
                            </span>
                          )}
                          <h4
                            style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: '#0F172A', cursor: 'pointer' }}
                            onClick={() => handleInspect(driver)}
                          >
                            {driver.name}
                          </h4>
                        </div>
                        <a
                          href={`tel:${driver.mobile}`}
                          className="pro-tag tag-blue font-mono"
                          style={{ textDecoration: 'none', marginTop: '2px', display: 'inline-flex' }}
                        >
                          <Phone size={10} className="pro-tag-icon" />
                          <span>{driver.mobile}</span>
                        </a>
                        {Array.isArray(driver.mobile_numbers) &&
                          driver.mobile_numbers
                            .filter((m) => m?.number && m.number !== driver.mobile)
                            .map((m, mIdx) => (
                              <a
                                key={`card-mob-${mIdx}`}
                                href={`tel:${m.number}`}
                                className="pro-tag font-mono"
                                style={{
                                  textDecoration: 'none',
                                  marginTop: '3px',
                                  marginLeft: '4px',
                                  display: 'inline-flex',
                                  background: '#F1F5F9',
                                  color: '#334155',
                                }}
                                title={`${m.label || 'Alternate'}: ${m.number}`}
                              >
                                <Phone size={10} />
                                <span>{m.number}</span>
                              </a>
                            ))}
                      </div>
                    </div>
                    <span
                      className={`driver-status-badge ${(
                        driver.status || 'AVAILABLE'
                      ).toLowerCase().replace(/\s+/g, '-')}`}
                    >
                      <span className="status-dot-pulse" />
                      <span>{driver.status || 'AVAILABLE'}</span>
                    </span>
                  </div>

                  <div className="driver-id-card-meta">
                    <div className="driver-id-card-row">
                      <span style={{ color: '#64748B', fontWeight: 700 }}>Licence No:</span>
                      <div className="pro-code-capsule" style={{ margin: 0 }}>
                        <span className="pro-code-text font-mono font-bold">
                          {driver.licence_number}
                        </span>
                        <button
                          type="button"
                          className="btn-copy-mini"
                          onClick={(e) => handleCopyText(driver.licence_number, 'dl', e)}
                        >
                          {isCopied ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                        </button>
                      </div>
                    </div>

                    <div className="driver-id-card-row">
                      <span style={{ color: '#64748B', fontWeight: 700 }}>Validity:</span>
                      {getExpiryBadge(driver.licence_expiry)}
                    </div>

                    <div className="driver-id-card-row">
                      <span style={{ color: '#64748B', fontWeight: 700 }}>Assigned Truck:</span>
                      {renderTruckPlate(driver.assigned_vehicle, driver.assigned_vehicle_id)}
                    </div>

                    <div className="driver-id-card-row">
                      <span style={{ color: '#64748B', fontWeight: 700 }}>Joined:</span>
                      <span className="font-mono font-bold" style={{ color: '#0369A1', fontSize: '0.74rem' }}>
                        {driver.joining_date
                          ? new Date(driver.joining_date).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Not set'}
                      </span>
                    </div>

                    {driver.leaving_date && (
                      <div className="driver-id-card-row">
                        <span style={{ color: '#64748B', fontWeight: 700 }}>Left Date:</span>
                        <span className="font-mono font-bold" style={{ color: '#DC2626', fontSize: '0.74rem' }}>
                          {new Date(driver.leaving_date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    )}

                    <div className="driver-id-card-row">
                      <span style={{ color: '#64748B', fontWeight: 700 }}>Advance UPI:</span>
                      <span className="font-mono font-bold" style={{ color: '#7E22CE', fontSize: '0.74rem' }}>
                        {driver.upi_id || 'Not configured'}
                      </span>
                    </div>
                  </div>

                  <div className="driver-id-card-actions">
                    <button
                      type="button"
                      className="btn-card-inspect"
                      onClick={() => handleInspect(driver)}
                    >
                      <Eye size={13} />
                      <span>View Dossier</span>
                    </button>
                    <button
                      type="button"
                      className="btn-suite-btn btn-suite-edit"
                      onClick={() => {
                        setDriverToEdit(driver);
                        setIsFormModalOpen(true);
                      }}
                      title="Edit Driver"
                      style={{ padding: '7px 14px' }}
                    >
                      <Edit2 size={13} />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── 5. CREATE / EDIT MODAL ── */}
        <DriverFormModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          driverToEdit={driverToEdit}
          onSuccess={() => {
            loadDrivers();
            loadStats();
          }}
        />

        {/* ── 6. INSPECT SLIDE-OUT DRAWER ── */}
        <DriverDetailsDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          driver={drawerDriver}
          onEdit={(d) => {
            setDriverToEdit(d);
            setIsFormModalOpen(true);
          }}
          onInspectVehicle={(vehRef) => {
            setIsDrawerOpen(false);
            handleInspectVehicle(vehRef);
          }}
        />

        <VehicleDetailsDrawer
          isOpen={isVehicleDrawerOpen}
          onClose={() => setIsVehicleDrawerOpen(false)}
          vehicle={linkedVehicleDrawer}
          onInspectDriver={(drvRef) => {
            const drvId = typeof drvRef === 'object' ? drvRef?._id : drvRef;
            const found = drivers.find((d) => d._id === drvId);
            setIsVehicleDrawerOpen(false);
            if (found) {
              setDrawerDriver(found);
              setIsDrawerOpen(true);
            }
          }}
        />

        {/* ── 7. QUICK CREATE LR MODAL ── */}
        <CreateLRModal
          isOpen={isLRModalOpen}
          onClose={() => setIsLRModalOpen(false)}
          onLRCreated={() => {
            setIsLRModalOpen(false);
            loadDrivers();
            loadStats();
          }}
        />
      </div>
    </AppLayout>
  );
};

export default DriversPage;
