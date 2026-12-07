import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  Plus,
  Search,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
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
  Layers,
  Power,
  User,
  Building2
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import vehicleService from '../../services/vehicle.service';
import driverService from '../../services/driver.service';
import { useAuth } from '../../context/AuthContext';
import VehicleFormModal from './VehicleFormModal';
import VehicleDetailsDrawer from './VehicleDetailsDrawer';
import DriverDetailsDrawer from './DriverDetailsDrawer';
import CustomerDetailsDrawer from './CustomerDetailsDrawer';
import CreateLRModal from '../lrs/CreateLRModal';
import './vehicles.css';

export const VehiclesPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canEdit = isAdmin || user?.role === 'OPERATIONS_EXECUTIVE';

  // State: Vehicles & Stats
  const [vehicles, setVehicles] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    own: 0,
    market: 0,
    active: 0,
    size20: 0,
    size40: 0,
    expiringSoon: 0,
    expired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination & Filtering
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedType, setSelectedType] = useState('ALL'); // ALL, Own, Market
  const [selectedSize, setSelectedSize] = useState('ALL'); // ALL, 20 ft, 40 ft
  const [selectedCompliance, setSelectedCompliance] = useState('ALL'); // ALL, expiring_soon, expired
  const [selectedStatus, setSelectedStatus] = useState('ALL'); // ALL, true, false
  const [viewMode, setViewMode] = useState('table'); // table | grid

  // Modals & UI Controls
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [vehicleToEdit, setVehicleToEdit] = useState(null);
  const [drawerVehicle, setDrawerVehicle] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [linkedDriverDrawer, setLinkedDriverDrawer] = useState(null);
  const [isDriverDrawerOpen, setIsDriverDrawerOpen] = useState(false);
  const [linkedCustomerId, setLinkedCustomerId] = useState(null);
  const [isCustomerDrawerOpen, setIsCustomerDrawerOpen] = useState(false);
  const [isLRModalOpen, setIsLRModalOpen] = useState(false);

  const handleInspectOwnerCustomer = (ownerRef) => {
    const custId = typeof ownerRef === 'object' ? ownerRef?._id : ownerRef;
    if (!custId) return;
    setLinkedCustomerId(custId);
    setIsCustomerDrawerOpen(true);
  };

  const handleInspectDriver = async (drvRef) => {
    const drvId = typeof drvRef === 'object' ? drvRef?._id : drvRef;
    if (!drvId) return;
    try {
      const res = await driverService.getDriverById(drvId);
      const drv = res?.data || res;
      if (drv) {
        setLinkedDriverDrawer(drv);
        setIsDriverDrawerOpen(true);
      }
    } catch (err) {
      if (typeof drvRef === 'object' && drvRef?.name) {
        setLinkedDriverDrawer(drvRef);
        setIsDriverDrawerOpen(true);
      }
    }
  };
  const [copiedId, setCopiedId] = useState(null);

  // Debounce search input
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
      const res = await vehicleService.getVehicleStats();
      const data = res?.data || res;
      if (data) {
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load vehicle statistics:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Load Vehicles List
  const loadVehicles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        type: selectedType !== 'ALL' ? selectedType : undefined,
        truck_size: selectedSize !== 'ALL' ? selectedSize : undefined,
        compliance: selectedCompliance !== 'ALL' ? selectedCompliance : undefined,
        isActive: selectedStatus !== 'ALL' ? selectedStatus : undefined,
      };

      const res = await vehicleService.getVehicles(params);
      const vehicleList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : Array.isArray(res?.data?.vehicles)
        ? res.data.vehicles
        : [];

      setVehicles(vehicleList);

      const pagination = res?.meta?.pagination || res?.pagination;
      setTotalPages(pagination?.totalPages || Math.ceil((pagination?.total || vehicleList.length) / limit) || 1);
      setTotalCount(pagination?.total ?? vehicleList.length);
    } catch (err) {
      console.error('Failed to load vehicles:', err);
      setError('Unable to load vehicles list. Please check your network connection.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedType, selectedSize, selectedCompliance, selectedStatus]);

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Copy Plate Number helper
  const handleCopyPlate = (plateNumber, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(plateNumber);
    setCopiedId(plateNumber);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Toggle Active/Inactive
  const handleToggleStatus = async (vehicle, e) => {
    if (e) e.stopPropagation();
    const action = vehicle.isActive ? 'deactivate / ground' : 're-activate';
    if (!window.confirm(`Are you sure you want to ${action} vehicle ${vehicle.vehicle_number}?`)) {
      return;
    }

    try {
      await vehicleService.toggleVehicleStatus(vehicle._id);
      loadVehicles();
      loadStats();
    } catch (err) {
      console.error('Toggle status error:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to update vehicle status.');
    }
  };

  // Document status pill & exact date calculator ("Title ke neeche Date")
  const renderDocCell = (date) => {
    if (!date) {
      return (
        <div className="doc-cell-stack">
          <span className="doc-pill empty">Not Recorded</span>
          <span className="doc-cell-sub">Date Pending</span>
        </div>
      );
    }
    const expiry = new Date(date);
    const diff = Math.ceil((expiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

    const day = String(expiry.getDate()).padStart(2, '0');
    const month = String(expiry.getMonth() + 1).padStart(2, '0');
    const year = expiry.getFullYear();
    const formattedDate = `${day}/${month}/${year}`;

    let pillClass = 'valid';
    let pillText = `${diff}d left`;

    if (diff < 0) {
      pillClass = 'expired';
      pillText = `Expired ${Math.abs(diff)}d`;
    } else if (diff <= 30) {
      pillClass = 'expiring';
      pillText = `${diff}d Left ⚠️`;
    }

    return (
      <div className="doc-cell-stack">
        <span className={`doc-pill ${pillClass}`}>{pillText}</span>
        <span className="doc-cell-sub">{formattedDate}</span>
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="vehicles-page-container">
        {/* ── 1. Header ── */}
        <div className="vehicles-header-wrap">
          <div className="vehicles-header-left">
            <div className="vehicles-header-icon-box">
              <Truck size={28} />
            </div>
            <div>
              <div className="vehicles-header-breadcrumb">
                <span>Directory & Fleet</span>
                <span className="crumb-sep">/</span>
                <span className="vehicles-header-badge">Fleet Master</span>
              </div>
              <div className="vehicles-header-title-row">
                <h1 className="vehicles-header-title">Vehicles & Fleet Roster</h1>
                <span className="vehicles-header-badge">
                  {totalCount} Total Registered
                </span>
              </div>
              <p className="vehicles-header-subtitle">
                Central control tower for Own Fleet, Market attached trailers, and RTO document compliance
              </p>
            </div>
          </div>

          <div className="vehicles-header-actions">
            <button
              type="button"
              className="btn-vehicle-action"
              onClick={() => {
                loadVehicles();
                loadStats();
              }}
              title="Refresh Fleet Data"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>

            {/* View Mode Toggle */}
            <div style={{ display: 'flex', background: '#F1F5F9', padding: '3px', borderRadius: '10px' }}>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                style={{
                  border: 'none',
                  background: viewMode === 'table' ? '#FFFFFF' : 'transparent',
                  padding: '6px 10px',
                  borderRadius: '7px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  color: viewMode === 'table' ? '#0F172A' : '#64748B',
                }}
                title="Table View"
              >
                <TableIcon size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                style={{
                  border: 'none',
                  background: viewMode === 'grid' ? '#FFFFFF' : 'transparent',
                  padding: '6px 10px',
                  borderRadius: '7px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  color: viewMode === 'grid' ? '#0F172A' : '#64748B',
                }}
                title="Card Grid View"
              >
                <LayoutGrid size={16} />
              </button>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setVehicleToEdit(null);
                  setIsFormModalOpen(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 18px',
                  background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '12px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)',
                }}
              >
                <Plus size={18} />
                <span>Add Vehicle</span>
              </button>
            )}
          </div>
        </div>

        {/* ── 2. KPI Cards (Dusky Light Responsive 6-Grid) ── */}
        <div className="vehicles-kpi-grid">
          <div
            className={`vehicles-kpi-card kpi-total ${selectedType === 'ALL' && selectedSize === 'ALL' && selectedCompliance === 'ALL' && selectedStatus === 'ALL' && !searchTerm ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedType('ALL');
              setSelectedSize('ALL');
              setSelectedCompliance('ALL');
              setSelectedStatus('ALL');
              setSearchTerm('');
              setPage(1);
            }}
            title="Click to reset filters and view All Fleet"
          >
            <div className="vehicles-kpi-icon icon-orange">
              <Truck size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">Total Fleet</span>
              <span className="vehicles-kpi-num">{stats.total}</span>
              <span className="vehicles-kpi-desc">{stats.active} Active Trucks</span>
            </div>
          </div>

          <div
            className={`vehicles-kpi-card kpi-own ${selectedType === 'Own' ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedType((prev) => (prev === 'Own' ? 'ALL' : 'Own'));
              setPage(1);
            }}
            title="Click to filter Own Goyam Fleet"
          >
            <div className="vehicles-kpi-icon icon-blue">
              <ShieldCheck size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">Own Goyam Fleet</span>
              <span className="vehicles-kpi-num">{stats.own}</span>
              <span className="vehicles-kpi-desc">Dedicated In-house Fleet</span>
            </div>
          </div>

          <div
            className={`vehicles-kpi-card kpi-market ${selectedType === 'Market' ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedType((prev) => (prev === 'Market' ? 'ALL' : 'Market'));
              setPage(1);
            }}
            title="Click to filter Market Attached Trucks"
          >
            <div className="vehicles-kpi-icon icon-purple">
              <Layers size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">Market Attached</span>
              <span className="vehicles-kpi-num">{stats.market}</span>
              <span className="vehicles-kpi-desc">Third-Party Transporters</span>
            </div>
          </div>

          <div
            className={`vehicles-kpi-card kpi-heavy ${selectedSize === '40 ft' ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedSize((prev) => (prev === '40 ft' ? 'ALL' : '40 ft'));
              setPage(1);
            }}
            title="Click to filter 40 FT Heavy Capacity Trucks"
          >
            <div className="vehicles-kpi-icon icon-green">
              <Truck size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">40 FT Heavy Capacity</span>
              <span className="vehicles-kpi-num">{stats.size40}</span>
              <span className="vehicles-kpi-desc">{stats.size20} Vehicles of 20 FT</span>
            </div>
          </div>

          <div
            className={`vehicles-kpi-card kpi-warning ${selectedCompliance === 'expiring_soon' ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedCompliance((prev) => (prev === 'expiring_soon' ? 'ALL' : 'expiring_soon'));
              setPage(1);
            }}
            title="Click to filter Documents Expiring in 30 Days"
          >
            <div className="vehicles-kpi-icon icon-amber">
              <AlertTriangle size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">Expiring Soon</span>
              <span className="vehicles-kpi-num" style={{ color: '#D97706' }}>{stats.expiringSoon}</span>
              <span className="vehicles-kpi-desc">Docs &lt; 30 Days (Filter)</span>
            </div>
          </div>

          <div
            className={`vehicles-kpi-card kpi-danger ${selectedCompliance === 'expired' ? 'active-kpi' : ''}`}
            onClick={() => {
              setSelectedCompliance((prev) => (prev === 'expired' ? 'ALL' : 'expired'));
              setPage(1);
            }}
            title="Click to filter Expired / Grounded Vehicles"
          >
            <div className="vehicles-kpi-icon icon-red">
              <AlertCircle size={22} />
            </div>
            <div className="vehicles-kpi-content">
              <span className="vehicles-kpi-caption">Expired / Grounded</span>
              <span className="vehicles-kpi-num" style={{ color: '#DC2626' }}>{stats.expired}</span>
              <span className="vehicles-kpi-desc">RTO Penalty Risk (Filter)</span>
            </div>
          </div>
        </div>

        {/* ── 3. Filters & Search Bar ── */}
        <div className="vehicles-filter-bar">
          <div className="vehicles-search-box">
            <Search size={16} color="#94A3B8" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Vehicle Number, Transporter Name..."
              className="vehicles-search-input"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="vehicles-filters-group">
            {/* Ownership Filter */}
            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setPage(1);
              }}
              className="vehicles-select"
            >
              <option value="ALL">All Ownerships</option>
              <option value="Own">Own Fleet</option>
              <option value="Market">Market / Hired</option>
            </select>

            {/* Truck Size Filter */}
            <select
              value={selectedSize}
              onChange={(e) => {
                setSelectedSize(e.target.value);
                setPage(1);
              }}
              className="vehicles-select"
            >
              <option value="ALL">All Bed Sizes</option>
              <option value="40 ft">40 ft (Heavy Trailer)</option>
              <option value="20 ft">20 ft (Standard Bed)</option>
            </select>

            {/* Compliance Filter */}
            <select
              value={selectedCompliance}
              onChange={(e) => {
                setSelectedCompliance(e.target.value);
                setPage(1);
              }}
              className="vehicles-select"
            >
              <option value="ALL">All Document States</option>
              <option value="expiring_soon">Expiring in 30 Days ⚠️</option>
              <option value="expired">Expired Documents 🛑</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="vehicles-select"
            >
              <option value="ALL">All Statuses</option>
              <option value="true">Active Trucks</option>
              <option value="false">Grounded / Inactive</option>
            </select>
          </div>
        </div>

        {/* ── 4. Main Content (Table / Grid View) ── */}
        {loading ? (
          <div
            style={{
              padding: '60px 0',
              textAlign: 'center',
              color: '#64748B',
              background: '#FFFFFF',
              borderRadius: '20px',
              border: '1px solid #E2E8F0',
            }}
          >
            <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 12px', color: '#EA580C' }} />
            <p style={{ margin: 0, fontWeight: 700 }}>Loading Fleet Vehicles...</p>
          </div>
        ) : error ? (
          <div
            style={{
              padding: '40px 20px',
              textAlign: 'center',
              color: '#991B1B',
              background: '#FEF2F2',
              borderRadius: '20px',
              border: '1px solid #FECACA',
            }}
          >
            <AlertCircle size={32} style={{ margin: '0 auto 10px' }} />
            <p style={{ margin: 0, fontWeight: 700 }}>{error}</p>
          </div>
        ) : vehicles.length === 0 ? (
          <div
            style={{
              padding: '60px 20px',
              textAlign: 'center',
              color: '#64748B',
              background: '#FFFFFF',
              borderRadius: '20px',
              border: '1px solid #E2E8F0',
            }}
          >
            <Truck size={40} color="#CBD5E1" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ margin: '0 0 6px', color: '#0F172A' }}>No Vehicles Found</h3>
            <p style={{ margin: 0, fontSize: '0.84rem' }}>
              {searchTerm || selectedType !== 'ALL' || selectedSize !== 'ALL'
                ? 'No vehicles match your active search and filter criteria.'
                : 'No vehicles registered yet. Click "Add Vehicle" above to register your first truck.'}
            </p>
          </div>
        ) : viewMode === 'table' ? (
          /* Table View — Title-Over-Data Architecture */
          <div className="vehicles-table-wrap">
            <table className="vehicles-table">
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>
                    <div className="th-content">
                      <span className="th-title">Vehicle & Bed</span>
                      <span className="th-sub">Plate • Capacity</span>
                    </div>
                  </th>
                  <th style={{ width: '22%' }}>
                    <div className="th-content">
                      <span className="th-title">Transporter & Fleet</span>
                      <span className="th-sub">Carrier • Ownership</span>
                    </div>
                  </th>
                  <th style={{ width: '10.5%' }}>
                    <div className="th-content">
                      <span className="th-title">Insurance</span>
                      <span className="th-sub">Policy Validity</span>
                    </div>
                  </th>
                  <th style={{ width: '10.5%' }}>
                    <div className="th-content">
                      <span className="th-title">Fitness Cert</span>
                      <span className="th-sub">RTO Inspection</span>
                    </div>
                  </th>
                  <th style={{ width: '10.5%' }}>
                    <div className="th-content">
                      <span className="th-title">Permit</span>
                      <span className="th-sub">Nat / State Route</span>
                    </div>
                  </th>
                  <th style={{ width: '9%' }}>
                    <div className="th-content">
                      <span className="th-title">PUC Check</span>
                      <span className="th-sub">Pollution Cert</span>
                    </div>
                  </th>
                  <th style={{ width: '9%' }}>
                    <div className="th-content">
                      <span className="th-title">Road Tax</span>
                      <span className="th-sub">MV Tax Expiry</span>
                    </div>
                  </th>
                  <th style={{ width: '7%' }}>
                    <div className="th-content">
                      <span className="th-title">Status</span>
                      <span className="th-sub">Dispatch</span>
                    </div>
                  </th>
                  <th style={{ width: '9%', textAlign: 'right' }}>
                    <div className="th-content" style={{ alignItems: 'flex-end' }}>
                      <span className="th-title">Actions</span>
                      <span className="th-sub">Controls</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr
                    key={v._id}
                    className="vehicle-table-row"
                    onClick={() => {
                      setDrawerVehicle(v);
                      setIsDrawerOpen(true);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Vehicle & Specs */}
                    <td>
                      <div className="vehicle-meta-stack">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="hsrp-plate">
                            <span className="hsrp-ind">IND</span>
                            <span className="hsrp-num">{v.vehicle_number}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyPlate(v.vehicle_number, e)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: '#94A3B8',
                              padding: '2px',
                            }}
                            title="Copy number"
                          >
                            {copiedId === v.vehicle_number ? (
                              <Check size={14} color="#16A34A" />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className={`badge-truck-size ${v.truck_size === '40 ft' ? 'size-40' : 'size-20'}`}>
                            {v.truck_size}
                          </span>
                          <span className="vehicle-cell-sub">
                            {v.truck_size === '40 ft' ? '1x40ft or 2x20ft' : 'Single 20ft Bed'}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Transporter, Company Ownership & Linked Driver */}
                    <td>
                      <div className="vehicle-meta-stack">
                        <span className="vehicle-carrier-name">
                          {v.owner_company_name ||
                            (v.type === 'Market'
                              ? v.owner_customer?.name ||
                                v.owner_customer_name ||
                                v.transporter_name ||
                                'Market Attached Carrier'
                              : 'Goyam Dedicated Fleet')}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {v.owner_company_code ? (
                            <span className="company-owner-pill font-mono">
                              <Building2 size={11} />
                              <span>{v.owner_company_code}</span>
                            </span>
                          ) : (
                            <span className={`badge-fleet-type ${v.type === 'Own' ? 'own' : 'market'}`} style={{ width: 'fit-content' }}>
                              {v.type === 'Own' ? 'Own Fleet' : 'Market Hired'}
                            </span>
                          )}
                          {(v.owner_customer?._id || v.owner_customer) && (
                            <button
                              type="button"
                              className="linked-partner-chip"
                              style={{ background: '#EFF6FF', borderColor: '#BFDBFE', color: '#1D4ED8' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectOwnerCustomer(v.owner_customer);
                              }}
                              title="View Owner / Transporter in Customer Master"
                            >
                              <Building2 size={11} />
                              <span>Owner</span>
                              <span style={{ opacity: 0.8, fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '2px', borderLeft: '1px solid #93C5FD', paddingLeft: '5px' }}>
                                <Eye size={10} /> View
                              </span>
                            </button>
                          )}
                          {(v.assigned_driver || v.assigned_driver_name) && (
                            <button
                              type="button"
                              className="linked-partner-chip"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectDriver(v.assigned_driver);
                              }}
                              title="View full Driver KYC, Joining Date, Bank Details & Print PDF"
                            >
                              <User size={11} />
                              {v.assigned_driver?.driver_id && (
                                <span className="font-mono" style={{ fontSize: '0.64rem', color: '#9A3412' }}>
                                  {v.assigned_driver.driver_id}
                                </span>
                              )}
                              <span>{v.assigned_driver?.name || v.assigned_driver_name}</span>
                              {v.driver_assigned_from && (
                                <span className="font-mono" style={{ fontSize: '0.64rem', color: '#9A3412' }}>
                                  ({new Date(v.driver_assigned_from).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})
                                </span>
                              )}
                              <span style={{ opacity: 0.75, fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '2px', borderLeft: '1px solid #FDBA74', paddingLeft: '5px' }}>
                                <Eye size={10} /> View
                              </span>
                            </button>
                          )}
                          {Array.isArray(v.driver_history) && v.driver_history.length > 1 && (
                            <span
                              className="font-mono"
                              style={{ fontSize: '0.65rem', fontWeight: 800, color: '#475569', background: '#F1F5F9', padding: '2px 6px', borderRadius: '6px' }}
                              title="Click row to see all past drivers & From->To dates"
                            >
                              History ({v.driver_history.length})
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* 4 Compliance Columns with Title-over-Date */}
                    <td>{renderDocCell(v.insurance_expiry)}</td>
                    <td>{renderDocCell(v.fitness_expiry)}</td>
                    <td>{renderDocCell(v.permit_expiry)}</td>
                    <td>{renderDocCell(v.puc_expiry)}</td>
                    <td>{renderDocCell(v.tax_expiry)}</td>

                    {/* Active Status */}
                    <td>
                      <div className="doc-cell-stack">
                        <span className={`status-pill-badge ${v.isActive ? 'active' : 'inactive'}`}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: v.isActive ? '#16A34A' : '#94A3B8' }} />
                          {v.isActive ? 'Active' : 'Grounded'}
                        </span>
                        <span className="doc-cell-sub" style={{ fontSize: '0.68rem' }}>
                          {v.isActive ? 'Ready for Trip' : 'Dispatch Blocked'}
                        </span>
                      </div>
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div className="vehicles-actions-cell" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn-vehicle-action action-view"
                          onClick={() => {
                            setDrawerVehicle(v);
                            setIsDrawerOpen(true);
                          }}
                          title="Inspect Details"
                        >
                          <Eye size={14} />
                        </button>

                        {canEdit && (
                          <button
                            type="button"
                            className="btn-vehicle-action action-edit"
                            onClick={() => {
                              setVehicleToEdit(v);
                              setIsFormModalOpen(true);
                            }}
                            title="Edit Vehicle"
                          >
                            <Edit2 size={14} />
                          </button>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            className={`btn-vehicle-action ${v.isActive ? 'action-status-off' : ''}`}
                            onClick={(e) => handleToggleStatus(v, e)}
                            title={v.isActive ? 'Deactivate Vehicle' : 'Reactivate Vehicle'}
                          >
                            <Power size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Cards Grid View */
          <div className="vehicles-cards-grid">
            {vehicles.map((v) => (
              <div
                key={v._id}
                className="vehicle-pro-card"
                onClick={() => {
                  setDrawerVehicle(v);
                  setIsDrawerOpen(true);
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="vehicle-card-top">
                  <span className="hsrp-plate">
                    <span className="hsrp-ind">IND</span>
                    <span className="hsrp-num">{v.vehicle_number}</span>
                  </span>

                  <span className={`badge-truck-size ${v.truck_size === '40 ft' ? 'size-40' : 'size-20'}`}>
                    {v.truck_size}
                  </span>
                </div>

                <div className="vehicle-card-specs" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {v.owner_company_name ? (
                    <span className="company-owner-pill">
                      <Building2 size={11} />
                      <span>
                        {v.owner_company_name}
                        {v.owner_company_code ? ` (${v.owner_company_code})` : ''}
                      </span>
                    </span>
                  ) : (
                    <span className={`badge-fleet-type ${v.type === 'Own' ? 'own' : 'market'}`}>
                      {v.type === 'Own' ? 'Own Goyam Fleet' : `Market • ${v.transporter_name || 'Carrier'}`}
                    </span>
                  )}

                  {(v.assigned_driver || v.assigned_driver_name) && (
                    <button
                      type="button"
                      className="linked-partner-chip"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleInspectDriver(v.assigned_driver);
                      }}
                      title="View full Driver KYC, Joining Date, Bank Details & Print PDF"
                    >
                      <User size={11} />
                      {v.assigned_driver?.driver_id && (
                        <span className="font-mono" style={{ fontSize: '0.64rem', color: '#9A3412' }}>
                          {v.assigned_driver.driver_id}
                        </span>
                      )}
                      <span>{v.assigned_driver?.name || v.assigned_driver_name}</span>
                      {v.driver_assigned_from && (
                        <span className="font-mono" style={{ fontSize: '0.64rem', color: '#9A3412' }}>
                          ({new Date(v.driver_assigned_from).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})
                        </span>
                      )}
                      <span style={{ opacity: 0.75, fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '2px', borderLeft: '1px solid #FDBA74', paddingLeft: '5px' }}>
                        <Eye size={10} /> View
                      </span>
                    </button>
                  )}
                </div>

                {/* Compliance Box */}
                <div className="vehicle-card-docs">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 700 }}>Insurance:</span>
                    {renderDocCell(v.insurance_expiry)}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 700 }}>Fitness:</span>
                    {renderDocCell(v.fitness_expiry)}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 700 }}>Permit:</span>
                    {renderDocCell(v.permit_expiry)}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 700 }}>PUC:</span>
                    {renderDocCell(v.puc_expiry)}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 700 }}>Road Tax:</span>
                    {renderDocCell(v.tax_expiry)}
                  </div>
                </div>

                <div className="vehicle-card-actions" onClick={(e) => e.stopPropagation()}>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 750,
                      color: v.isActive ? '#16A34A' : '#94A3B8',
                    }}
                  >
                    ● {v.isActive ? 'Active in Service' : 'Grounded'}
                  </span>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn-vehicle-action action-view"
                      onClick={() => {
                        setDrawerVehicle(v);
                        setIsDrawerOpen(true);
                      }}
                      title="Inspect"
                    >
                      <Eye size={15} />
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn-vehicle-action action-edit"
                        onClick={() => {
                          setVehicleToEdit(v);
                          setIsFormModalOpen(true);
                        }}
                        title="Edit"
                      >
                        <Edit2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── 5. Pagination Controls ── */}
        {!loading && vehicles.length > 0 && (
          <div
            style={{
              marginTop: '22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '16px',
              padding: '12px 20px',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 600 }}>
              Showing {vehicles.length} of {totalCount} vehicles (Page {page} of {totalPages})
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-vehicle-action"
                style={{ width: 'auto', padding: '6px 12px', fontSize: '0.78rem', gap: '4px' }}
              >
                <ChevronLeft size={16} />
                <span>Prev</span>
              </button>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-vehicle-action"
                style={{ width: 'auto', padding: '6px 12px', fontSize: '0.78rem', gap: '4px' }}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ── 6. Modals & Drawers ── */}
        <VehicleFormModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          onSuccess={() => {
            loadVehicles();
            loadStats();
          }}
          vehicleToEdit={vehicleToEdit}
        />

        <VehicleDetailsDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          vehicle={drawerVehicle}
          onEdit={(v) => {
            setVehicleToEdit(v);
            setIsFormModalOpen(true);
          }}
          onCreateLR={(v) => {
            setIsLRModalOpen(true);
          }}
          onInspectDriver={(drvRef) => {
            setIsDrawerOpen(false);
            handleInspectDriver(drvRef);
          }}
          onInspectOwner={(ownerRef) => {
            setIsDrawerOpen(false);
            handleInspectOwnerCustomer(ownerRef);
          }}
        />

        <CustomerDetailsDrawer
          isOpen={isCustomerDrawerOpen}
          onClose={() => setIsCustomerDrawerOpen(false)}
          customerId={linkedCustomerId}
        />

        <DriverDetailsDrawer
          isOpen={isDriverDrawerOpen}
          onClose={() => setIsDriverDrawerOpen(false)}
          driver={linkedDriverDrawer}
          onInspectVehicle={async (vehRef) => {
            const vid = typeof vehRef === 'object' ? vehRef?._id : vehRef;
            setIsDriverDrawerOpen(false);
            if (!vid) return;
            try {
              const res = await vehicleService.getVehicleById(vid);
              const fullVeh = res?.data || res;
              if (fullVeh) {
                setDrawerVehicle(fullVeh);
                setIsDrawerOpen(true);
                return;
              }
            } catch {
              const found = vehicles.find((item) => item._id === vid);
              if (found) {
                setDrawerVehicle(found);
                setIsDrawerOpen(true);
              }
            }
          }}
        />

        <CreateLRModal
          isOpen={isLRModalOpen}
          onClose={() => setIsLRModalOpen(false)}
          onLRCreated={() => {
            setIsLRModalOpen(false);
            loadVehicles();
          }}
        />
      </div>
    </AppLayout>
  );
};

export default VehiclesPage;

