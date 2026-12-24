import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  ArrowRight,
  Copy
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { locationService, distanceService } from '../../services/master.service';
import customerService from '../../services/customer.service';
import lrService from '../../services/lr.service';
import SelectWithOther from '../../components/common/SelectWithOther';
import RouteMovementFields from '../../components/common/RouteMovementFields';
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
  yards: [],
  has_pd_account: false,
  pd_opening_balance: '0',
  pd_low_alert_threshold: '10000',
  isActive: true,
};

const EMPTY_DISTANCE_FORM = {
  route_name: '',
  route_code: '',
  operation_type: 'Export',
  customer: '',
  empty_start_location: '',
  empty_container_pickup_location: '',
  loaded_pickup_location: '',
  loaded_container_drop_location: '',
  pickup_locations: [
    { location: '', address: '', notes: 'Empty Start' },
    { location: '', address: '', notes: 'Empty Container Pickup' },
  ],
  drop_locations: [
    { location: '', address: '', notes: 'Loaded Pickup' },
    { location: '', address: '', notes: 'Loaded Container Drop' },
  ],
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
    routeLocation.search.includes('tab=locations') ? 'locations' : 'distances'
  );

  // Locations state
  const [locations, setLocations] = useState([]);
  const [allLocationsForDropdown, setAllLocationsForDropdown] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [locLoading, setLocLoading] = useState(true);
  const [locSearch, setLocSearch] = useState('');
  const [locTypeFilter, setLocTypeFilter] = useState('ALL');
  const [locActiveFilter, setLocActiveFilter] = useState('ALL');

  // Distances / 4-Stage Routes state
  const [distances, setDistances] = useState([]);
  const [distLoading, setDistLoading] = useState(true);
  const [distSearch, setDistSearch] = useState('');
  const [distOpFilter, setDistOpFilter] = useState('ALL');
  const [distActiveFilter, setDistActiveFilter] = useState('ALL');

  // Banner / Modal state
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'location' | 'distance' | null
  const [editingId, setEditingId] = useState(null);
  const [locationForm, setLocationForm] = useState(EMPTY_LOCATION_FORM);
  const [distanceForm, setDistanceForm] = useState(EMPTY_DISTANCE_FORM);
  const [saving, setSaving] = useState(false);
  const [pdLedgerModal, setPdLedgerModal] = useState({ open: false, yard: null, transactions: [], loading: false });
  const [pdTopUpForm, setPdTopUpForm] = useState({ amount: '', payment_ref: '', remarks: '' });
  const [pdSaving, setPdSaving] = useState(false);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [routeCalcHint, setRouteCalcHint] = useState('');
  const [seedingHubs, setSeedingHubs] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState({ loading: false, text: '', error: false });
  const latestPinRef = useRef('');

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
        limit: 300,
        search: distSearch.trim() || undefined,
        operation_type: distOpFilter !== 'ALL' ? distOpFilter : undefined,
        isActive: distActiveFilter !== 'ALL' ? distActiveFilter : undefined,
      });
      setDistances(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load route corridors.');
    } finally {
      setDistLoading(false);
    }
  }, [distSearch, distOpFilter, distActiveFilter]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  useEffect(() => {
    loadDistances();
  }, [loadDistances]);

  useEffect(() => {
    locationService
      .getLocations({ isActive: true, limit: 300 })
      .then((res) => setAllLocationsForDropdown(Array.isArray(res?.data) ? res.data : []))
      .catch(() => {});
    customerService
      .getCustomers({ company: activeCompany?._id, limit: 500 })
      .then((res) => {
        const list = res?.data?.customers || res?.data || [];
        setCustomers(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
  }, [activeCompany?._id]);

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
      latestPinRef.current = '';
      setPincodeStatus({ loading: false, text: '', error: false });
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
    latestPinRef.current = String(loc.pincode || '').trim();
    setPincodeStatus({ loading: false, text: '', error: false });
    setLocationForm({
      name: loc.name || '',
      city: loc.city || '',
      type: loc.type || 'port',
      state: loc.state || '',
      address: loc.address || '',
      pincode: loc.pincode || '',
      yards: Array.isArray(loc.yards) ? loc.yards.map((y) => ({ ...y })) : [],
      has_pd_account: Boolean(loc.has_pd_account),
      pd_opening_balance: String(loc.pd_opening_balance ?? 0),
      pd_low_alert_threshold: String(loc.pd_low_alert_threshold ?? 10000),
      isActive: loc.isActive !== false,
    });
    setModalMode('location');
  };

  const openYardPDLedger = async (loc) => {
    setPdLedgerModal({ open: true, yard: loc, transactions: [], loading: true });
    setPdTopUpForm({ amount: '', payment_ref: '', remarks: '' });
    try {
      const res = await locationService.getLocationPDLedger(loc._id);
      const data = res?.data || res;
      setPdLedgerModal({
        open: true,
        yard: data?.yard || loc,
        transactions: Array.isArray(data?.transactions) ? data.transactions : [],
        loading: false,
      });
    } catch {
      setPdLedgerModal((p) => ({ ...p, loading: false }));
    }
  };

  const handleSavePDTopUp = async (e) => {
    e.preventDefault();
    const amt = parseFloat(pdTopUpForm.amount) || 0;
    if (amt <= 0 || !pdLedgerModal.yard?._id) return;
    try {
      setPdSaving(true);
      await locationService.topUpLocationPD(pdLedgerModal.yard._id, {
        amount: amt,
        payment_ref: pdTopUpForm.payment_ref.trim(),
        remarks: pdTopUpForm.remarks.trim() || 'Yard PD Deposit',
      });
      await openYardPDLedger(pdLedgerModal.yard);
      loadLocations();
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to record PD deposit.');
    } finally {
      setPdSaving(false);
    }
  };

  const openEditDistance = (dist, duplicate = false) => {
    setErrorMsg('');
    setRouteCalcHint('');
    setEditingId(duplicate ? null : dist._id);
    const s1 = dist.empty_start_location || dist.pickup_locations?.[0]?.location || dist.from_location || '';
    const s2 = dist.empty_container_pickup_location || dist.pickup_locations?.[1]?.location || s1;
    const s3 = dist.loaded_pickup_location || dist.drop_locations?.[0]?.location || dist.from_location || '';
    const s4 = dist.loaded_container_drop_location || dist.drop_locations?.[1]?.location || dist.to_location || '';
    const extraP = Array.isArray(dist.pickup_locations) ? dist.pickup_locations.slice(2) : [];
    const extraD = Array.isArray(dist.drop_locations) ? dist.drop_locations.slice(2) : [];

    setDistanceForm({
      route_name: duplicate ? `${dist.route_name || `${s1} -> ${s4}`} (Copy)` : dist.route_name || '',
      route_code: duplicate ? '' : dist.route_code || '',
      operation_type: dist.operation_type || 'Export',
      customer: typeof dist.customer === 'object' ? dist.customer?._id || '' : dist.customer || '',
      empty_start_location: s1,
      empty_container_pickup_location: s2,
      loaded_pickup_location: s3,
      loaded_container_drop_location: s4,
      pickup_locations: [
        { location: s1, address: dist.pickup_locations?.[0]?.address || '', notes: 'Empty Start' },
        { location: s2, address: dist.pickup_locations?.[1]?.address || '', notes: 'Empty Container Pickup' },
        ...extraP,
      ],
      drop_locations: [
        { location: s3, address: dist.drop_locations?.[0]?.address || '', notes: 'Loaded Pickup' },
        { location: s4, address: dist.drop_locations?.[1]?.address || '', notes: 'Loaded Container Drop' },
        ...extraD,
      ],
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
        yards: (Array.isArray(locationForm.yards) ? locationForm.yards : [])
          .filter((y) => y && String(y.yard_name || '').trim())
          .map((y) => ({
            yard_name: String(y.yard_name || '').trim(),
            yard_code: String(y.yard_code || '').trim().toUpperCase(),
            address: String(y.address || '').trim(),
            contact_person: String(y.contact_person || '').trim(),
            contact_no: String(y.contact_no || '').trim(),
            isActive: y.isActive !== false,
          })),
        has_pd_account: Boolean(locationForm.has_pd_account),
        pd_opening_balance: parseFloat(locationForm.pd_opening_balance) || 0,
        pd_low_alert_threshold: parseFloat(locationForm.pd_low_alert_threshold) || 10000,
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
      locationService
        .getLocations({ isActive: true, limit: 300 })
        .then((res) => setAllLocationsForDropdown(Array.isArray(res?.data) ? res.data : []))
        .catch(() => {});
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
      const distKm = Number(distanceForm.distance_km || 0);
      const tollAmt = Number(distanceForm.toll_charges || 0);
      const durHours =
        distanceForm.estimated_duration_hours === ''
          ? null
          : Number(distanceForm.estimated_duration_hours);

      const s1 = String(distanceForm.empty_start_location || distanceForm.pickup_locations?.[0]?.location || '').trim();
      const s2 = String(distanceForm.empty_container_pickup_location || distanceForm.pickup_locations?.[1]?.location || '').trim();
      const s3 = String(distanceForm.loaded_pickup_location || distanceForm.drop_locations?.[0]?.location || '').trim();
      const s4 = String(distanceForm.loaded_container_drop_location || distanceForm.drop_locations?.[1]?.location || '').trim();

      const fromLoc = String(distanceForm.from_location || '').trim() || (distanceForm.operation_type === 'Import' ? s3 || s4 : s1 || s2);
      const toLoc = String(distanceForm.to_location || '').trim() || (distanceForm.operation_type === 'Import' ? s2 || s1 : s4 || s3);

      const payload = {
        route_name: distanceForm.route_name.trim(),
        route_code: distanceForm.route_code.trim().toUpperCase(),
        operation_type: distanceForm.operation_type || 'Export',
        customer: distanceForm.customer || null,
        empty_start_location: s1,
        empty_container_pickup_location: s2,
        loaded_pickup_location: s3,
        loaded_container_drop_location: s4,
        pickup_locations: distanceForm.pickup_locations || [],
        drop_locations: distanceForm.drop_locations || [],
        from_location: fromLoc,
        to_location: toLoc,
        distance_km: Number.isFinite(distKm) ? distKm : 0,
        toll_charges: Number.isFinite(tollAmt) ? tollAmt : 0,
        estimated_duration_hours: Number.isFinite(durHours) ? durHours : null,
        isActive: distanceForm.isActive,
      };
      if (editingId) {
        await distanceService.updateDistance(editingId, payload);
        setSuccessMsg(`4-Stage Route "${payload.route_name || `${fromLoc} -> ${toLoc}`}" updated.`);
      } else {
        await distanceService.createDistance(payload);
        setSuccessMsg(`4-Stage Route "${payload.route_name || `${fromLoc} -> ${toLoc}`}" saved to Master.`);
      }
      setModalMode(null);
      loadDistances();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Failed to save route corridor.');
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

  const handleSeedStandardHubs = async () => {
    try {
      setSeedingHubs(true);
      setErrorMsg('');
      const res = await locationService.seedStandardHubs();
      const payload = res?.data || res;
      const inserted = payload?.insertedCount ?? 0;
      const skipped = payload?.skippedCount ?? 0;
      const totalStandard = payload?.totalStandard ?? inserted + skipped;
      setSuccessMsg(
        `Seeded ${inserted} standard Ports & India Hubs (${skipped} already existed out of ${totalStandard}).`
      );
      await loadLocations();
      locationService
        .getLocations({ isActive: true, limit: 300 })
        .then((r) => setAllLocationsForDropdown(Array.isArray(r?.data) ? r.data : []))
        .catch(() => {});
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Failed to seed standard ports & hubs.');
    } finally {
      setSeedingHubs(false);
    }
  };

  const handlePincodeChange = async (rawValue) => {
    const cleanPin = String(rawValue || '').replace(/\D/g, '').slice(0, 6);
    latestPinRef.current = cleanPin;
    setLocationForm((prev) => ({ ...prev, pincode: cleanPin }));

    if (cleanPin.length !== 6) {
      setPincodeStatus({ loading: false, text: '', error: false });
      return;
    }

    setPincodeStatus({ loading: true, text: 'Looking up India Post...', error: false });
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
      if (!response.ok) throw new Error('Lookup unavailable');
      const data = await response.json();
      if (latestPinRef.current !== cleanPin) return;

      const entry = Array.isArray(data) ? data[0] : null;
      const po = entry?.Status === 'Success' && Array.isArray(entry?.PostOffice) ? entry.PostOffice[0] : null;
      if (!po) {
        setPincodeStatus({ loading: false, text: 'Pincode not found in India Post; fill manually.', error: true });
        return;
      }

      const detectedCity = (po.District || po.Block || po.Name || '').trim();
      const detectedState = (po.State || '').trim();
      setLocationForm((prev) => ({
        ...prev,
        city: detectedCity || prev.city,
        state: detectedState || prev.state,
      }));
      setPincodeStatus({
        loading: false,
        text: `Auto-filled: ${[detectedCity, detectedState].filter(Boolean).join(', ')}`,
        error: false,
      });
    } catch {
      if (latestPinRef.current !== cleanPin) return;
      setPincodeStatus({ loading: false, text: 'Offline / API unavailable; fill City & State manually.', error: true });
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
                <span className="bc-current">Routes &amp; Locations</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">4-Stage Route Corridors &amp; Location Master</h1>
                <span className="bookings-count-pill">
                  {activeTab === 'distances'
                    ? `${distances.length} Routes`
                    : `${locations.length} Locations`}
                </span>
              </div>
              <p className="bookings-header-subtitle">
                Pre-disclose 4-stage container routes for Booking &amp; LR dropdowns + Port/Yard Terminals •{' '}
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
                <span>{activeTab === 'locations' ? 'Add Location' : 'Add 4-Stage Route'}</span>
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
              className={`filter-pill-btn ${activeTab === 'distances' ? 'active' : ''}`}
              onClick={() => setActiveTab('distances')}
            >
              4-Stage Route Corridors &amp; Tolls ({distances.length})
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeTab === 'locations' ? 'active' : ''}`}
              onClick={() => setActiveTab('locations')}
            >
              Locations, Ports &amp; Yards ({locations.length})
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
              {canEdit && (
                <button
                  type="button"
                  className="btn-refresh-bookings"
                  onClick={handleSeedStandardHubs}
                  disabled={seedingHubs}
                  title="Bulk add Indian Ports, ICD/CFS, Gujarat/MH GIDCs & major World POD ports"
                  style={{ whiteSpace: 'nowrap' }}
                >
                  <Navigation size={14} />
                  <span>{seedingHubs ? 'Seeding...' : 'Seed Ports & India Hubs'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="toolbar-top-row" style={{ flexWrap: 'wrap' }}>
              <div className="search-input-wrapper" style={{ flex: '1 1 260px' }}>
                <Search size={15} className="search-icon" />
                <input
                  type="text"
                  className="bookings-search-input"
                  placeholder="Search route name, code, customer, or any stage location..."
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
                />
              </div>
              <select
                className="ops-filter-select"
                value={distOpFilter}
                onChange={(e) => setDistOpFilter(e.target.value)}
              >
                <option value="ALL">All Operations</option>
                <option value="Export">Export</option>
                <option value="Import">Import</option>
                <option value="Domestic">Domestic</option>
              </select>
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
                    <th>PD Account Balance</th>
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
                          {loc.has_pd_account ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                className="font-mono"
                                style={{
                                  fontWeight: 800,
                                  fontSize: '12px',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  background:
                                    (loc.pd_current_balance || 0) <= (loc.pd_low_alert_threshold || 10000)
                                      ? '#FEE2E2'
                                      : '#DCFCE7',
                                  color:
                                    (loc.pd_current_balance || 0) <= (loc.pd_low_alert_threshold || 10000)
                                      ? '#B91C1C'
                                      : '#15803D',
                                }}
                              >
                                ₹{(loc.pd_current_balance || 0).toLocaleString('en-IN')}
                              </span>
                              <button
                                type="button"
                                className="ops-action-btn is-primary"
                                style={{ fontSize: '11px', padding: '2px 6px' }}
                                onClick={() => openYardPDLedger(loc)}
                                title="View Yard PD Passbook & Top-Up Deposit"
                              >
                                Passbook / +PD
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="ops-action-btn"
                              style={{ fontSize: '11px', padding: '2px 6px' }}
                              onClick={() => openYardPDLedger(loc)}
                              title="Enable PD Account with a deposit"
                            >
                              + Enable PD
                            </button>
                          )}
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
                    <th>Route Corridor &amp; Tag</th>
                    <th>4-Stage Container Movement Flow</th>
                    <th>Distance &amp; Toll Matrix</th>
                    <th>Status</th>
                    {canEdit && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {distLoading ? (
                    <tr>
                      <td colSpan={canEdit ? 5 : 4} style={{ textAlign: 'center', padding: '32px' }}>
                        Loading 4-stage route corridors...
                      </td>
                    </tr>
                  ) : distances.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 5 : 4} style={{ textAlign: 'center', padding: '32px' }}>
                        No 4-stage route corridors configured yet. Click &ldquo;+ Add 4-Stage Route&rdquo; to pre-disclose routes for Booking &amp; LR dropdowns.
                      </td>
                    </tr>
                  ) : (
                    distances.map((d) => {
                      const isImp = String(d.operation_type || '').toLowerCase() === 'import';
                      const s1 = d.empty_start_location || d.from_location || '';
                      const s2 = d.empty_container_pickup_location || '';
                      const s3 = d.loaded_pickup_location || '';
                      const s4 = d.loaded_container_drop_location || d.to_location || '';
                      const flowStops = (
                        isImp
                          ? [s3, s4, s1, s2]
                          : [s1, s2, s3, s4]
                      )
                        .map((x) => String(x || '').trim())
                        .filter(Boolean);
                      const extraCount =
                        Math.max(0, (d.pickup_locations?.length || 0) - 2) +
                        Math.max(0, (d.drop_locations?.length || 0) - 2);

                      return (
                        <tr key={d._id}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span
                                  className={`ops-status-pill ${
                                    isImp ? 'is-amber' : 'is-blue'
                                  }`}
                                >
                                  {d.operation_type || 'Export'}
                                </span>
                                {d.route_code && (
                                  <span
                                    className="font-mono"
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      background: '#F1F5F9',
                                      color: '#334155',
                                      padding: '2px 6px',
                                      borderRadius: '5px',
                                    }}
                                  >
                                    {d.route_code}
                                  </span>
                                )}
                              </div>
                              <strong style={{ color: '#0F172A' }}>
                                {d.route_name || `${d.from_location} -> ${d.to_location}`}
                              </strong>
                              {(d.customer?.name || d.customer_name) && (
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#0369A1' }}>
                                  Client: {d.customer?.name || d.customer_name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                              {flowStops.length > 0 ? (
                                flowStops.map((stop, sIdx) => (
                                  <React.Fragment key={sIdx}>
                                    <span
                                      style={{
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                        background: '#F8FAFC',
                                        border: '1px solid #E2E8F0',
                                        borderRadius: '6px',
                                        padding: '2px 7px',
                                        color: '#1E293B',
                                      }}
                                    >
                                      {sIdx + 1}. {stop}
                                    </span>
                                    {sIdx < flowStops.length - 1 && (
                                      <ArrowRight size={11} color="#EA580C" />
                                    )}
                                  </React.Fragment>
                                ))
                              ) : (
                                <span>
                                  {d.from_location} → {d.to_location}
                                </span>
                              )}
                              {extraCount > 0 && (
                                <span
                                  style={{
                                    fontSize: '10.5px',
                                    fontWeight: 800,
                                    color: '#6366F1',
                                    background: '#EEF2FF',
                                    padding: '2px 6px',
                                    borderRadius: '99px',
                                  }}
                                >
                                  +{extraCount} stops
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12.5px' }}>
                              <strong>{Number(d.distance_km || 0).toLocaleString('en-IN')} km</strong>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#475569' }}>
                                <IndianRupee size={11} />
                                {Number(d.toll_charges || 0).toLocaleString('en-IN')} toll
                                {d.estimated_duration_hours != null ? ` • ${d.estimated_duration_hours} hrs` : ''}
                              </span>
                            </div>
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
                                  title="Edit 4-Stage Route"
                                  onClick={() => openEditDistance(d, false)}
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="ops-action-btn"
                                  title="Duplicate Route"
                                  onClick={() => openEditDistance(d, true)}
                                >
                                  <Copy size={14} />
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
                      );
                    })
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
                      <label className="ops-label">Pincode (6-digit auto-fills City &amp; State)</label>
                      <input
                        className="ops-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={locationForm.pincode}
                        onChange={(e) => handlePincodeChange(e.target.value)}
                        placeholder="e.g. 370421"
                      />
                      {pincodeStatus.text && (
                        <div
                          style={{
                            marginTop: '4px',
                            fontSize: '11px',
                            color: pincodeStatus.error ? '#B45309' : pincodeStatus.loading ? '#0369A1' : '#047857',
                          }}
                        >
                          {pincodeStatus.text}
                        </div>
                      )}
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
                    <div style={{ gridColumn: '1 / -1', background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontWeight: 800, fontSize: '13px', color: '#0F172A' }}>
                          Yards Under This Location ({(locationForm.yards || []).length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLocationForm((prev) => ({
                              ...prev,
                              yards: [
                                ...(Array.isArray(prev.yards) ? prev.yards : []),
                                { yard_name: '', yard_code: '', address: '', contact_person: '', contact_no: '', isActive: true },
                              ],
                            }))
                          }
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            border: '1px solid #FDBA74',
                            background: '#FFF7ED',
                            color: '#C2410C',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={13} /> Add Yard
                        </button>
                      </div>
                      {Array.isArray(locationForm.yards) && locationForm.yards.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {locationForm.yards.map((y, yIdx) => (
                            <div
                              key={`yard-${yIdx}`}
                              style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.7fr 1.3fr 0.9fr auto', gap: '6px', alignItems: 'center' }}
                            >
                              <input
                                className="ops-input"
                                type="text"
                                placeholder="Yard Name *"
                                value={y.yard_name || ''}
                                onChange={(e) => {
                                  const next = [...locationForm.yards];
                                  next[yIdx] = { ...next[yIdx], yard_name: e.target.value };
                                  setLocationForm((prev) => ({ ...prev, yards: next }));
                                }}
                              />
                              <input
                                className="ops-input font-mono"
                                type="text"
                                placeholder="Code"
                                value={y.yard_code || ''}
                                onChange={(e) => {
                                  const next = [...locationForm.yards];
                                  next[yIdx] = { ...next[yIdx], yard_code: e.target.value.toUpperCase() };
                                  setLocationForm((prev) => ({ ...prev, yards: next }));
                                }}
                              />
                              <input
                                className="ops-input"
                                type="text"
                                placeholder="Yard Address / Gate"
                                value={y.address || ''}
                                onChange={(e) => {
                                  const next = [...locationForm.yards];
                                  next[yIdx] = { ...next[yIdx], address: e.target.value };
                                  setLocationForm((prev) => ({ ...prev, yards: next }));
                                }}
                              />
                              <input
                                className="ops-input"
                                type="text"
                                placeholder="Contact / Phone"
                                value={y.contact_no || ''}
                                onChange={(e) => {
                                  const next = [...locationForm.yards];
                                  next[yIdx] = { ...next[yIdx], contact_no: e.target.value };
                                  setLocationForm((prev) => ({ ...prev, yards: next }));
                                }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setLocationForm((prev) => ({
                                    ...prev,
                                    yards: (prev.yards || []).filter((_, i) => i !== yIdx),
                                  }))
                                }
                                style={{
                                  background: '#FEF2F2',
                                  border: '1px solid #FECACA',
                                  color: '#DC2626',
                                  borderRadius: '6px',
                                  padding: '6px',
                                  cursor: 'pointer',
                                }}
                                title="Remove Yard"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '12px', color: '#64748B', fontStyle: 'italic' }}>
                          No yards added under this location yet. Click "+ Add Yard" to add yards for dropdown selection.
                        </div>
                      )}
                    </div>
                    <div style={{ gridColumn: '1 / -1', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', padding: '10px 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'center' }}>
                      <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#166534', cursor: 'pointer', fontSize: '13px' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(locationForm.has_pd_account)}
                          onChange={(e) => setLocationForm({ ...locationForm, has_pd_account: e.target.checked })}
                        />
                        <span>Enable Prepaid Deposit (PD Account) for this Yard / CFS</span>
                      </label>
                      {locationForm.has_pd_account && (
                        <>
                          <div>
                            <label className="ops-label">Opening PD Balance (₹)</label>
                            <input
                              className="ops-input font-mono"
                              type="number"
                              value={locationForm.pd_opening_balance}
                              onChange={(e) => setLocationForm({ ...locationForm, pd_opening_balance: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="ops-label">Low Balance Alert Threshold (₹)</label>
                            <input
                              className="ops-input font-mono"
                              type="number"
                              value={locationForm.pd_low_alert_threshold}
                              onChange={(e) => setLocationForm({ ...locationForm, pd_low_alert_threshold: e.target.value })}
                            />
                          </div>
                        </>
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
              style={{ maxWidth: '880px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ops-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="ops-modal-icon">
                    <Route size={18} />
                  </div>
                  <div>
                    <h3 className="ops-modal-title">
                      {editingId ? 'Edit 4-Stage Route Corridor' : 'Add 4-Stage Route Corridor Master'}
                    </h3>
                    <p className="ops-modal-subtitle">
                      Pre-configure all 4 container movement stages once — select directly via Dropdown in Booking &amp; LR
                    </p>
                  </div>
                </div>
                <button type="button" className="ops-modal-close" onClick={() => setModalMode(null)}>
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleSaveDistance}>
                <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div
                    className="ops-section-box"
                    style={{ display: 'grid', gridTemplateColumns: '1.6fr 0.8fr 0.8fr 1.2fr', gap: '12px' }}
                  >
                    <div>
                      <label className="ops-label">Route / Lane Name (Auto-fills if blank)</label>
                      <input
                        className="ops-input"
                        type="text"
                        value={distanceForm.route_name}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, route_name: e.target.value })
                        }
                        placeholder="e.g. Sanand -> Khodiyar -> Hazira -> JNPT"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Route Code</label>
                      <input
                        className="ops-input font-mono"
                        type="text"
                        value={distanceForm.route_code}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, route_code: e.target.value.toUpperCase() })
                        }
                        placeholder="RTE-001"
                      />
                    </div>
                    <div>
                      <label className="ops-label">Operation *</label>
                      <select
                        className="ops-select"
                        value={distanceForm.operation_type}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, operation_type: e.target.value })
                        }
                      >
                        <option value="Export">Export</option>
                        <option value="Import">Import</option>
                        <option value="Domestic">Domestic</option>
                        <option value="All">All (Universal)</option>
                      </select>
                    </div>
                    <div>
                      <label className="ops-label">Client / Account (Optional)</label>
                      <select
                        className="ops-select"
                        value={distanceForm.customer}
                        onChange={(e) =>
                          setDistanceForm({ ...distanceForm, customer: e.target.value })
                        }
                      >
                        <option value="">-- Universal (All Customers) --</option>
                        {customers.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}{c.city ? ` (${c.city})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Full 4-Stage Container Route Widget */}
                  <RouteMovementFields
                    formData={distanceForm}
                    setFormData={setDistanceForm}
                    inputClass="ops-input"
                    labelClass="ops-label"
                    showMasterPresetBar={false}
                    allowQuickSaveRoute={false}
                    locationsList={allLocationsForDropdown}
                  />

                  <div
                    className="ops-section-box"
                    style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '12px', alignItems: 'end' }}
                  >
                    <div>
                      <label className="ops-label">Distance (KM)</label>
                      <input
                        className="ops-input"
                        type="number"
                        step="0.1"
                        min="0"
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
                    <button
                      type="button"
                      className="ops-btn-secondary"
                      onClick={handleAutoCalculateDistance}
                      disabled={calculatingRoute}
                      style={{ height: '38px' }}
                    >
                      <Navigation size={14} />
                      <span>{calculatingRoute ? 'Calculating...' : 'Auto-Calc KM'}</span>
                    </button>
                    {routeCalcHint && (
                      <div style={{ gridColumn: '1 / -1', fontSize: '12px', fontWeight: 700, color: '#047857' }}>
                        {routeCalcHint}
                      </div>
                    )}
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
                    {saving ? 'Saving...' : editingId ? 'Update 4-Stage Route' : 'Save 4-Stage Route'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {pdLedgerModal.open && (
          <div className="ops-modal-overlay" onClick={() => setPdLedgerModal({ open: false, yard: null, transactions: [], loading: false })}>
            <div className="ops-modal-card" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
              <div className="ops-modal-header">
                <div>
                  <h3 className="ops-modal-title">Yard PD Passbook — {pdLedgerModal.yard?.name}</h3>
                  <p className="ops-modal-subtitle">
                    Current PD Balance:{' '}
                    <strong className="font-mono" style={{ color: '#15803D' }}>
                      ₹{(pdLedgerModal.yard?.pd_current_balance || 0).toLocaleString('en-IN')}
                    </strong>
                  </p>
                </div>
                <button type="button" className="ops-modal-close" onClick={() => setPdLedgerModal({ open: false, yard: null, transactions: [], loading: false })}>
                  <X size={18} />
                </button>
              </div>
              <div className="ops-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {canEdit && (
                  <form onSubmit={handleSavePDTopUp} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr auto', gap: '8px', alignItems: 'end', background: '#F8FAFC', padding: '10px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                    <div>
                      <label className="ops-label">Deposit Amount (₹) *</label>
                      <input type="number" className="ops-input font-mono font-bold" required min="1" value={pdTopUpForm.amount} onChange={e => setPdTopUpForm({ ...pdTopUpForm, amount: e.target.value })} placeholder="100000" />
                    </div>
                    <div>
                      <label className="ops-label">UTR / Payment Ref</label>
                      <input type="text" className="ops-input font-mono" value={pdTopUpForm.payment_ref} onChange={e => setPdTopUpForm({ ...pdTopUpForm, payment_ref: e.target.value })} placeholder="NEFT/UTR" />
                    </div>
                    <div>
                      <label className="ops-label">Remarks</label>
                      <input type="text" className="ops-input" value={pdTopUpForm.remarks} onChange={e => setPdTopUpForm({ ...pdTopUpForm, remarks: e.target.value })} placeholder="Advance PD deposit" />
                    </div>
                    <button type="submit" className="ops-btn-primary" disabled={pdSaving}>
                      {pdSaving ? 'Saving...' : '+ Add Deposit'}
                    </button>
                  </form>
                )}
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  <table className="bookings-data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>LR # / Ref</th>
                        <th>Charge / Description</th>
                        <th style={{ textAlign: 'right' }}>Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pdLedgerModal.loading ? (
                        <tr><td colSpan={5} style={{ textAlign: 'center', padding: '20px' }}>Loading passbook...</td></tr>
                      ) : pdLedgerModal.transactions.length === 0 ? (
                        <tr><td colSpan={5} style={{ textAlign: 'center', padding: '20px' }}>No PD deposits or LR deductions recorded yet.</td></tr>
                      ) : (
                        pdLedgerModal.transactions.map((t) => (
                          <tr key={t._id}>
                            <td>{t.txn_date ? new Date(t.txn_date).toLocaleDateString('en-IN') : '—'}</td>
                            <td>
                              <span className={`ops-status-pill ${t.txn_type === 'CREDIT' ? 'is-green' : 'is-amber'}`}>
                                {t.txn_type === 'CREDIT' ? 'DEPOSIT (+)' : 'LR DEBIT (-)'}
                              </span>
                            </td>
                            <td className="font-mono font-bold">{t.lr_no ? `LR #${t.lr_no}` : (t.payment_ref || 'Top-Up')}</td>
                            <td>{t.charge_label || t.remarks || '—'} {t.vehicle_number ? `(${t.vehicle_number})` : ''}</td>
                            <td className="font-mono font-bold" style={{ textAlign: 'right', color: t.txn_type === 'CREDIT' ? '#15803D' : '#B91C1C' }}>
                              {t.txn_type === 'CREDIT' ? '+' : '-'}₹{(t.amount || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default LocationsPage;
