import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  MapPin,
  Route,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Power,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Clock,
  IndianRupee,
  X,
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { locationService, distanceService } from '../../services/master.service';
import lrService from '../../services/lr.service';
import SelectWithOther from '../../components/common/SelectWithOther';
import '../bookings/booking.css';
import '../opsModules.css';

const LOCATION_TYPES = [
  { value: 'port', label: 'Port Terminal' },
  { value: 'ICD', label: 'ICD (Inland Container Depot)' },
  { value: 'CFS', label: 'CFS (Container Freight Station)' },
  { value: 'yard', label: 'Container Yard' },
  { value: 'factory', label: 'Factory / Plant' },
];

const EMPTY_LOCATION_FORM = {
  name: '',
  city: '',
  type: 'port',
  state: '',
  address: '',
  pincode: '',
  isActive: true,
};

const EMPTY_DISTANCE_FORM = {
  from_location: '',
  to_location: '',
  distance_km: '',
  toll_charges: '0',
  estimated_duration_hours: '',
  isActive: true,
};

export const LocationsPage = () => {
  const { user, activeCompany } = useAuth();
  const routeLocation = useLocation();
  const canEdit = user?.role !== 'VIEWER';

  const [activeTab, setActiveTab] = useState(
    routeLocation.pathname.includes('/distances') ? 'distances' : 'locations'
  );

  // Locations state
  const [locations, setLocations] = useState([]);
  const [locLoading, setLocLoading] = useState(true);
  const [locSearch, setLocSearch] = useState('');
  const [locTypeFilter, setLocTypeFilter] = useState('ALL');
  const [locActiveFilter, setLocActiveFilter] = useState('ALL');

  // Distances state
  const [distances, setDistances] = useState([]);
  const [distLoading, setDistLoading] = useState(true);
  const [distSearch, setDistSearch] = useState('');
  const [distActiveFilter, setDistActiveFilter] = useState('ALL');

  // Banner / Modal state
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'location' | 'distance' | null
  const [editingId, setEditingId] = useState(null);
  const [locationForm, setLocationForm] = useState(EMPTY_LOCATION_FORM);
  const [distanceForm, setDistanceForm] = useState(EMPTY_DISTANCE_FORM);
  const [saving, setSaving] = useState(false);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [routeCalcHint, setRouteCalcHint] = useState('');

  useEffect(() => {
    if (routeLocation.pathname.includes('/distances')) {
      setActiveTab('distances');
    }
  }, [routeLocation.pathname]);

  const loadLocations = useCallback(async () => {
    try {
      setLocLoading(true);
      const res = await locationService.getLocations({
        limit: 200,
        search: locSearch.trim() || undefined,
        type: locTypeFilter !== 'ALL' ? locTypeFilter : undefined,
        isActive: locActiveFilter !== 'ALL' ? locActiveFilter : undefined,
      });
      setLocations(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load locations.');
    } finally {
      setLocLoading(false);
    }
  }, [locSearch, locTypeFilter, locActiveFilter]);

  const loadDistances = useCallback(async () => {
    try {
      setDistLoading(true);
      const res = await distanceService.getDistances({
        limit: 200,
        search: distSearch.trim() || undefined,
        isActive: distActiveFilter !== 'ALL' ? distActiveFilter : undefined,
      });
      setDistances(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load standard distances.');
    } finally {
      setDistLoading(false);
    }
  }, [distSearch, distActiveFilter]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  useEffect(() => {
    loadDistances();
  }, [loadDistances]);

  const kpis = useMemo(() => {
    const activeLocs = locations.filter((l) => l.isActive).length;
    const portsAndIcds = locations.filter((l) => ['port', 'ICD', 'CFS'].includes(l.type)).length;
    const activeRoutes = distances.filter((d) => d.isActive).length;
    const avgKm =
      distances.length > 0
        ? Math.round(distances.reduce((acc, d) => acc + (Number(d.distance_km) || 0), 0) / distances.length)
        : 0;
    return {
      totalLocs: locations.length,
      activeLocs,
      portsAndIcds,
      totalRoutes: distances.length,
      activeRoutes,
      avgKm,
    };
  }, [locations, distances]);

  const openCreateModal = () => {
    setErrorMsg('');
    setEditingId(null);
    if (activeTab === 'locations') {
      setLocationForm(EMPTY_LOCATION_FORM);
      setModalMode('location');
    } else {
      setDistanceForm(EMPTY_DISTANCE_FORM);
      setModalMode('distance');
    }
  };

  const openEditLocation = (loc) => {
    setErrorMsg('');
    setEditingId(loc._id);
    setLocationForm({
      name: loc.name || '',
      city: loc.city || '',
      type: loc.type || 'port',
      state: loc.state || '',
      address: loc.address || '',
      pincode: loc.pincode || '',
      isActive: loc.isActive !== false,
    });
    setModalMode('location');
  };

  const openEditDistance = (dist) => {
    setErrorMsg('');
    setEditingId(dist._id);
    setDistanceForm({
      from_location: dist.from_location || '',
      to_location: dist.to_location || '',
      distance_km: dist.distance_km != null ? String(dist.distance_km) : '',
      toll_charges: dist.toll_charges != null ? String(dist.toll_charges) : '0',
      estimated_duration_hours:
        dist.estimated_duration_hours != null ? String(dist.estimated_duration_hours) : '',
      isActive: dist.isActive !== false,
    });
    setModalMode('distance');
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg('');
      const payload = {
        name: locationForm.name.trim(),
        city: locationForm.city.trim(),
        type: locationForm.type,
        state: locationForm.state.trim(),
        address: locationForm.address.trim(),
        pincode: locationForm.pincode.trim(),
        isActive: locationForm.isActive,
      };
      if (editingId) {
        await locationService.updateLocation(editingId, payload);
        setSuccessMsg(`Location "${payload.name}" updated.`);
      } else {
        await locationService.createLocation(payload);
        setSuccessMsg(`Location "${payload.name}" added.`);
      }
      setModalMode(null);
      loadLocations();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save location.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDistance = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg('');
      const distKm = Number(distanceForm.distance_km);
      const tollAmt = Number(distanceForm.toll_charges || 0);
      const durHours =
        distanceForm.estimated_duration_hours === ''
          ? null
          : Number(distanceForm.estimated_duration_hours);

      const payload = {
        from_location: distanceForm.from_location.trim(),
        to_location: distanceForm.to_location.trim(),
        distance_km: Number.isFinite(distKm) ? distKm : 0,
        toll_charges: Number.isFinite(tollAmt) ? tollAmt : 0,
        estimated_duration_hours: Number.isFinite(durHours) ? durHours : null,
        isActive: distanceForm.isActive,
      };
      if (editingId) {
        await distanceService.updateDistance(editingId, payload);
        setSuccessMsg(`Route "${payload.from_location} -> ${payload.to_location}" updated.`);
      } else {
        await distanceService.createDistance(payload);
        setSuccessMsg(`Route "${payload.from_location} -> ${payload.to_location}" added.`);
      }
      setModalMode(null);
      loadDistances();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save distance route.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLocation = async (loc) => {
    try {
      setErrorMsg('');
      await locationService.toggleLocationStatus(loc._id);
      setSuccessMsg(`Location "${loc.name}" status updated.`);
      loadLocations();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to toggle location status.');
    }
  };

  const handleToggleDistance = async (dist) => {
    try {
      setErrorMsg('');
      await distanceService.toggleDistanceStatus(dist._id);
      setSuccessMsg(`Route "${dist.from_location} -> ${dist.to_location}" status updated.`);
      loadDistances();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to toggle route status.');
    }
  };

  const handleAutoCalculateDistance = async () => {
    const origin = distanceForm.from_location.trim();
    const destination = distanceForm.to_location.trim();
    if (!origin || !destination) {
      setErrorMsg('Enter both From Origin Location and To Destination Location to calculate.');
      return;
    }
    try {
      setCalculatingRoute(true);
      setErrorMsg('');
      setRouteCalcHint('');
      const res = await lrService.calculateRoute({ origin, destination });
      const data = res?.data || res;
      const shortest = data?.recommended_route || data?.routes?.[0];
      if (!shortest) {
        setErrorMsg('Could not fetch route estimate.');
        return;
      }
      const hrsMatch = String(shortest.total_duration_text || '').match(/(\d+)\s*hr(?:\s*(\d+)\s*min)?/i);
      const minsMatch = String(shortest.total_duration_text || '').match(/^(\d+)\s*min/i);
      let estHours = '';
      if (hrsMatch) {
        estHours = String(
          Math.round((Number(hrsMatch[1] || 0) + Number(hrsMatch[2] || 0) / 60) * 10) / 10
        );
      } else if (minsMatch) {
        estHours = String(Math.round((Number(minsMatch[1] || 0) / 60) * 10) / 10);
      }
      setDistanceForm((prev) => ({
        ...prev,
        distance_km: String(shortest.total_distance_km || prev.distance_km || ''),
        toll_charges: String(shortest.estimated_toll_inr ?? prev.toll_charges ?? '0'),
        estimated_duration_hours: estHours || prev.estimated_duration_hours,
      }));
      setRouteCalcHint(
        `${data.provider || 'ROUTE_API'}: ${shortest.total_distance_km} km, Toll ₹${shortest.estimated_toll_inr} (${shortest.toll_plaza_count ?? 0} plazas)`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to calculate distance.');
    } finally {
      setCalculatingRoute(false);
    }
  };

  return (
    <AppLayout>
      <div className="bookings-page-shell">
        <div className="bookings-action-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div className="bookings-header-icon-box">
              <MapPin size={22} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span>Masters</span>
                <span className="bc-sep">/</span>
                <span className="bc-current">Locations & Distances</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Locations, Ports & Distance Matrix</h1>
                <span className="bookings-count-pill">
                  {activeTab === 'locations'
                    ? `${locations.length} Locations`
                    : `${distances.length} Routes`}
                </span>
              </div>
              <p className="bookings-header-subtitle">
                Ports, ICD/CFS terminals, factories, yards & standard route tolls •{' '}
                <strong>{activeCompany?.name || 'All Companies'}</strong>
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="btn-refresh-bookings"
              onClick={() => (activeTab === 'locations' ? loadLocations() : loadDistances())}
            >
              <RefreshCw size={15} />
              <span>Refresh</span>
            </button>
            {canEdit && (
              <button type="button" className="btn-primary-new-booking" onClick={openCreateModal}>
                <Plus size={16} />
                <span>{activeTab === 'locations' ? 'Add Location' : 'Add Route Distance'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange">
              <MapPin size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Registered Locations</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">{kpis.totalLocs}</span>
              </div>
              <span className="kpi-footer-sub">{kpis.activeLocs} active terminals</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue">
              <Navigation size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Ports / ICD / CFS</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">{kpis.portsAndIcds}</span>
              </div>
              <span className="kpi-footer-sub">Container hubs</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-emerald">
              <Route size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Standard Route Matrix</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">{kpis.totalRoutes}</span>
              </div>
              <span className="kpi-footer-sub">{kpis.activeRoutes} active lanes</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-amber">
              <Clock size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Avg Corridor Distance</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">{kpis.avgKm} km</span>
              </div>
              <span className="kpi-footer-sub">Pre-configured tolls</span>
            </div>
          </div>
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

        {successMsg && (
          <div
            className="ops-error-banner"
            style={{
              background: '#ECFDF5',
              borderColor: '#A7F3D0',
              color: '#047857',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#047857' }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="bookings-toolbar-card">
          <div className="status-filter-pills" style={{ marginBottom: '12px' }}>
            <button
              type="button"
              className={`filter-pill-btn ${activeTab === 'locations' ? 'active' : ''}`}
              onClick={() => setActiveTab('locations')}
            >
              Locations & Terminals ({locations.length})
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeTab === 'distances' ? 'active' : ''}`}
              onClick={() => setActiveTab('distances')}
            >
              Standard Distance & Toll Matrix ({distances.length})
            </button>
          </div>

          {activeTab === 'locations' ? (
            <div className="toolbar-top-row" style={{ flexWrap: 'wrap' }}>
              <div className="search-input-wrapper" style={{ flex: '1 1 260px' }}>
                <Search size={15} className="search-icon" />
                <input
                  type="text"
                  className="bookings-search-input"
                  placeholder="Search location name, city, state, pincode..."
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                />
              </div>
              <select
                className="ops-filter-select"
                value={locTypeFilter}
                onChange={(e) => setLocTypeFilter(e.target.value)}
              >
                <option value="ALL">All Types</option>
                {LOCATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                className="ops-filter-select"
                value={locActiveFilter}
                onChange={(e) => setLocActiveFilter(e.target.value)}
              >
                <option value="ALL">All Status</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
              </select>
            </div>
          ) : (
            <div className="toolbar-top-row" style={{ flexWrap: 'wrap' }}>
              <div className="search-input-wrapper" style={{ flex: '1 1 260px' }}>
                <Search size={15} className="search-icon" />
                <input
                  type="text"
                  className="bookings-search-input"
                  placeholder="Search origin or destination corridor..."
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
                />
              </div>
              <select
                className="ops-filter-select"
                value={distActiveFilter}
                onChange={(e) => setDistActiveFilter(e.target.value)}
              >
                <option value="ALL">All Status</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
              </select>
            </div>
          )}
        </div>

        <div className="bookings-table-card">
          <div className="table-responsive-wrapper">
            {activeTab === 'locations' ? (
              <table className="bookings-data-table">
                <thead>
                  <tr>
                    <th>Location Name</th>
                    <th>City & State</th>
                    <th>Terminal Type</th>
                    <th>Address / Pincode</th>
                    <th>Status</th>
                    {canEdit && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {locLoading ? (
                    <tr>
                      <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '32px' }}>
                        Loading locations...
                      </td>
                    </tr>
                  ) : locations.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '32px' }}>
                        No locations found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    locations.map((loc) => (
                      <tr key={loc._id}>
                        <td>
                          <strong>{loc.name}</strong>
                        </td>
                        <td>
                          {loc.city}
                          {loc.state ? `, ${loc.state}` : ''}
                        </td>
                        <td>
                          <span className="ops-status-pill is-blue">{loc.type}</span>
                        </td>
                        <td>
                          <div style={{ fontSize: '12px', color: '#475569' }}>
                            {loc.address || '—'}
                            {loc.pincode ? ` (${loc.pincode})` : ''}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`ops-status-pill ${
                              loc.isActive !== false ? 'is-green' : 'is-red'
                            }`}
                          >
                            {loc.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {canEdit && (
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                className="ops-action-btn is-primary"
                                title="Edit Location"
                                onClick={() => openEditLocation(loc)}
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                className="ops-action-btn is-danger"
                                title={loc.isActive !== false ? 'Deactivate' : 'Activate'}
                                onClick={() => handleToggleLocation(loc)}
                              >
                                <Power size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="bookings-data-table">
                <thead>
                  <tr>
                    <th>From Origin</th>
                    <th>To Destination</th>
                    <th>Distance (KM)</th>
                    <th>Standard Toll (₹)</th>
                    <th>Est. Transit (Hrs)</th>
                    <th>Status</th>
                    {canEdit && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {distLoading ? (
                    <tr>
                      <td colSpan={canEdit ? 7 : 6} style={{ textAlign: 'center', padding: '32px' }}>
                        Loading distance routes...
                      </td>
                    </tr>
                  ) : distances.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 7 : 6} style={{ textAlign: 'center', padding: '32px' }}>
                        No distance routes configured yet.
                      </td>
                    </tr>
                  ) : (
                    distances.map((d) => (
                      <tr key={d._id}>
                        <td>
                          <strong>{d.from_location}</strong>
                        </td>
                        <td>
                          <strong>{d.to_location}</strong>
                        </td>
                        <td>{Number(d.distance_km || 0).toLocaleString('en-IN')} km</td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                            <IndianRupee size={12} />
                            {Number(d.toll_charges || 0).toLocaleString('en-IN')}
                          </span>
                        </td>
                        <td>
                          {d.estimated_duration_hours != null ? `${d.estimated_duration_hours} hrs` : '—'}
                        </td>
                        <td>
                          <span
                            className={`ops-status-pill ${
                              d.isActive !== false ? 'is-green' : 'is-red'
                            }`}
                          >
                            {d.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {canEdit && (
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                className="ops-action-btn is-primary"
                                title="Edit Route"
                                onClick={() => openEditDistance(d)}
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                className="ops-action-btn is-danger"
                                title={d.isActive !== false ? 'Deactivate' : 'Activate'}
                                onClick={() => handleToggleDistance(d)}
                              >
                                <Power size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {modalMode === 'location' && (
          <div className="ops-modal-overlay" onClick={() => setModalMode(null)}>
            <div
              className="ops-modal-card"
              style={{ maxWidth: '640px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ops-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="ops-modal-icon">
                    <MapPin size={18} />
                  </div>
                  <div>
                    <h3 className="ops-modal-title">
                      {editingId ? 'Edit Location' : 'Add New Location / Terminal'}
                    </h3>
                    <p className="ops-modal-subtitle">
                      Port terminals, ICDs, CFS stations, yards & plants
                    </p>
                  </div>
                </div>
                <button type="button" className="ops-modal-close" onClick={() => setModalMode(null)}>
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleSaveLocation}>
                <div className="ops-modal-body">
                  <div
                    className="ops-section-box"
                    style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}
                  >
                    <div>
                      <label className="ops-label">Location / Port Name *</label>
                      <input
                        className="ops-input"
                        required
                        type="text"
                        value={locationForm.name}
                        onChange={(e) => setLocationForm({ ...locationForm, name: e.target.value })}
                        placeholder="e.g. Mundra ICTT Terminal"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Terminal Type *</label>
                      <SelectWithOther
                        className="ops-select"
                        value={locationForm.type}
                        onChange={(e) => setLocationForm({ ...locationForm, type: e.target.value })}
                        inputPlaceholder="e.g. Warehouse / Weighbridge"
                        required
                      >
                        {LOCATION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </SelectWithOther>
                    </div>
                    <div>
                      <label className="ops-label">City *</label>
                      <input
                        className="ops-input"
                        required
                        type="text"
                        value={locationForm.city}
                        onChange={(e) => setLocationForm({ ...locationForm, city: e.target.value })}
                        placeholder="e.g. Mundra"
                      />
                    </div>
                    <div>
                      <label className="ops-label">State</label>
                      <input
                        className="ops-input"
                        type="text"
                        value={locationForm.state}
                        onChange={(e) => setLocationForm({ ...locationForm, state: e.target.value })}
                        placeholder="e.g. Gujarat"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Pincode</label>
                      <input
                        className="ops-input"
                        type="text"
                        value={locationForm.pincode}
                        onChange={(e) =>
                          setLocationForm({ ...locationForm, pincode: e.target.value })
                        }
                        placeholder="e.g. 370421"
                      />
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label className="ops-label">Full Address</label>
                      <input
                        className="ops-input"
                        type="text"
                        value={locationForm.address}
                        onChange={(e) =>
                          setLocationForm({ ...locationForm, address: e.target.value })
                        }
                        placeholder="Terminal gate, highway corridor, landmark..."
                      />
                    </div>
                  </div>
                </div>
                <div className="ops-modal-footer">
                  <button
                    type="button"
                    className="ops-btn-secondary"
                    onClick={() => setModalMode(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="ops-btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : editingId ? 'Update Location' : 'Save Location'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {modalMode === 'distance' && (
          <div className="ops-modal-overlay" onClick={() => setModalMode(null)}>
            <div
              className="ops-modal-card"
              style={{ maxWidth: '640px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ops-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="ops-modal-icon">
                    <Route size={18} />
                  </div>
                  <div>
                    <h3 className="ops-modal-title">
                      {editingId ? 'Edit Distance Route' : 'Add Standard Distance & Toll'}
                    </h3>
                    <p className="ops-modal-subtitle">
                      Default corridor KM & estimated toll charges
                    </p>
                  </div>
                </div>
                <button type="button" className="ops-modal-close" onClick={() => setModalMode(null)}>
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleSaveDistance}>
                <div className="ops-modal-body">
                  <div
                    className="ops-section-box"
                    style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}
                  >
                    <div>
                      <label className="ops-label">From Origin Location *</label>
                      <input
                        className="ops-input"
                        required
                        type="text"
                        value={distanceForm.from_location}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, from_location: e.target.value })
                        }
                        placeholder="e.g. Sanand"
                      />
                    </div>
                    <div>
                      <label className="ops-label">To Destination Location *</label>
                      <input
                        className="ops-input"
                        required
                        type="text"
                        value={distanceForm.to_location}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, to_location: e.target.value })
                        }
                        placeholder="e.g. Mundra Port"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Distance (KM) *</label>
                      <input
                        className="ops-input"
                        required
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={distanceForm.distance_km}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, distance_km: e.target.value })
                        }
                        placeholder="e.g. 310"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Toll Charges (₹)</label>
                      <input
                        className="ops-input"
                        type="number"
                        step="1"
                        min="0"
                        value={distanceForm.toll_charges}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, toll_charges: e.target.value })
                        }
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Est. Duration (Hours)</label>
                      <input
                        className="ops-input"
                        type="number"
                        step="0.5"
                        min="0"
                        value={distanceForm.estimated_duration_hours}
                        onChange={(e) =>
                          setDistanceForm({
                            ...distanceForm,
                            estimated_duration_hours: e.target.value,
                          })
                        }
                        placeholder="e.g. 6.5"
                      />
                    </div>
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap',
                        paddingTop: '4px',
                      }}
                    >
                      <button
                        type="button"
                        className="ops-btn-secondary"
                        onClick={handleAutoCalculateDistance}
                        disabled={calculatingRoute}
                      >
                        <Navigation size={14} />
                        <span>
                          {calculatingRoute ? 'Calculating...' : 'Auto-Calculate KM & Toll'}
                        </span>
                      </button>
                      {routeCalcHint && (
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#047857' }}>
                          {routeCalcHint}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="ops-modal-footer">
                  <button
                    type="button"
                    className="ops-btn-secondary"
                    onClick={() => setModalMode(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="ops-btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : editingId ? 'Update Route' : 'Save Route'}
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

export default LocationsPage;
