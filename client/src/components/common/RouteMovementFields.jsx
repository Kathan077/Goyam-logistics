import React, { useState, useEffect, useMemo } from 'react';
import { MapPin, Plus, Trash2, ArrowRight, Route, BookmarkPlus, CheckCircle2 } from 'lucide-react';
import { locationService, distanceService } from '../../services/master.service';
import SelectWithOther from './SelectWithOther';
import FieldHelp from './FieldHelp';
import QuickAddMasterButton from './QuickAddMasterButton';
import PortQuickModal from '../../pages/masters/PortQuickModal';

/**
 * Shared 4-Stage Container Movement UI Widget (Booking + LR + Route Master Modal)
 * - Allows picking a pre-disclosed 4-stage Route Corridor from Master (fills all 4 stages + landmarks + distance/toll).
 * - Each stage uses LocationMaster-backed SelectWithOther dropdowns with custom fallback.
 * - Export: Empty Location FIRST (Stage 1 & 2) -> Loaded Drop SECOND (Stage 3 & 4)
 * - Import: Loaded Drop FIRST (Stage 1 & 2)   -> Empty Pickup / Return SECOND (Stage 3 & 4)
 */
export const RouteMovementFields = ({
  formData,
  setFormData,
  inputClass = 'form-input',
  labelClass = 'form-label',
  showMasterPresetBar = true,
  allowQuickSaveRoute = true,
  locationsList = null,
  routesList = null,
  onApplyMasterRoute = null,
}) => {
  const [isQuickLocationOpen, setIsQuickLocationOpen] = useState(false);
  const isImport = String(formData.operation_type || '').toLowerCase() === 'import';

  const [fetchedLocations, setFetchedLocations] = useState([]);
  const [fetchedRoutes, setFetchedRoutes] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState(formData.selected_route_id || '');
  const [savingPresetMode, setSavingPresetMode] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetSaving, setPresetSaving] = useState(false);
  const [presetMsg, setPresetMsg] = useState('');

  useEffect(() => {
    setSelectedPresetId(formData.selected_route_id || '');
  }, [formData.selected_route_id]);

  useEffect(() => {
    let cancelled = false;
    if (!Array.isArray(locationsList)) {
      locationService
        .getLocations({ isActive: true, limit: 300 })
        .then((res) => {
          if (!cancelled) {
            setFetchedLocations(Array.isArray(res?.data) ? res.data : []);
          }
        })
        .catch(() => {});
    }
    if (showMasterPresetBar && !Array.isArray(routesList)) {
      distanceService
        .getDistances({ isActive: true, limit: 300 })
        .then((res) => {
          if (!cancelled) {
            setFetchedRoutes(Array.isArray(res?.data) ? res.data : []);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [locationsList, routesList, showMasterPresetBar]);

  const effectiveLocations = Array.isArray(locationsList) ? locationsList : fetchedLocations;
  const effectiveRoutes = Array.isArray(routesList) ? routesList : fetchedRoutes;

  const locationOptions = useMemo(() => {
    const seen = new Set();
    const opts = [{ value: '', label: '-- Select Location / Terminal --' }];
    for (const loc of effectiveLocations) {
      const name = String(loc?.name || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        const meta = [loc.city, loc.type].filter(Boolean).join(' • ');
        opts.push({
          value: name,
          label: meta ? `${name} (${meta})` : name,
        });
      }
      if (Array.isArray(loc?.yards)) {
        for (const y of loc.yards) {
          const yName = String(y?.yard_name || '').trim();
          if (!yName || y?.isActive === false || seen.has(yName.toLowerCase())) continue;
          seen.add(yName.toLowerCase());
          opts.push({
            value: yName,
            label: `${yName} (${name || loc.city || 'Yard'})`,
          });
        }
      }
    }
    return opts;
  }, [effectiveLocations]);

  const locationAddressMap = useMemo(() => {
    const m = new Map();
    for (const loc of effectiveLocations) {
      if (loc?.name && loc?.address) {
        m.set(String(loc.name).trim().toLowerCase(), loc.address);
      }
      if (Array.isArray(loc?.yards)) {
        for (const y of loc.yards) {
          if (y?.yard_name && (y?.address || loc?.address)) {
            m.set(String(y.yard_name).trim().toLowerCase(), y.address || loc.address);
          }
        }
      }
    }
    return m;
  }, [effectiveLocations]);

  const sortedRoutes = useMemo(() => {
    const curOp = String(formData.operation_type || 'Export').toLowerCase();
    const curCust = String(formData.customer?._id || formData.customer || '');
    const matching = [];
    const others = [];
    for (const r of effectiveRoutes) {
      const rOp = String(r.operation_type || 'Export').toLowerCase();
      const opMatches = rOp === curOp || rOp === 'all';
      const custMatches = curCust && String(r.customer?._id || r.customer || '') === curCust;
      if (custMatches || opMatches) {
        matching.push({ ...r, _custMatch: custMatches });
      } else {
        others.push(r);
      }
    }
    matching.sort((a, b) => (b._custMatch ? 1 : 0) - (a._custMatch ? 1 : 0));
    return { matching, others };
  }, [effectiveRoutes, formData.operation_type, formData.customer]);

  const pickups = Array.isArray(formData.pickup_locations) ? formData.pickup_locations : [];
  const drops = Array.isArray(formData.drop_locations) ? formData.drop_locations : [];

  const emptyStartVal = formData.empty_start_location ?? pickups[0]?.location ?? '';
  const emptyPickupVal = formData.empty_container_pickup_location ?? pickups[1]?.location ?? '';
  const loadedPickupVal = formData.loaded_pickup_location ?? drops[0]?.location ?? '';
  const loadedDropVal = formData.loaded_container_drop_location ?? drops[1]?.location ?? '';

  const extraEmpty = pickups.slice(2);
  const extraLoaded = drops.slice(2);

  const rebuildAndSet = (overrides = {}) => {
    setFormData((prev) => {
      const pArr = Array.isArray(prev.pickup_locations) ? [...prev.pickup_locations] : [];
      const dArr = Array.isArray(prev.drop_locations) ? [...prev.drop_locations] : [];
      const opImport = String(prev.operation_type || '').toLowerCase() === 'import';

      const s1 = overrides.s1 !== undefined ? overrides.s1 : (prev.empty_start_location ?? pArr[0]?.location ?? '');
      const s2 = overrides.s2 !== undefined ? overrides.s2 : (prev.empty_container_pickup_location ?? pArr[1]?.location ?? '');
      const s3 = overrides.s3 !== undefined ? overrides.s3 : (prev.loaded_pickup_location ?? dArr[0]?.location ?? '');
      const s4 = overrides.s4 !== undefined ? overrides.s4 : (prev.loaded_container_drop_location ?? dArr[1]?.location ?? '');

      const s1Addr = overrides.s1Addr !== undefined ? overrides.s1Addr : (pArr[0]?.address || '');
      const s2Addr = overrides.s2Addr !== undefined ? overrides.s2Addr : (pArr[1]?.address || '');
      const s3Addr = overrides.s3Addr !== undefined ? overrides.s3Addr : (dArr[0]?.address || '');
      const s4Addr = overrides.s4Addr !== undefined ? overrides.s4Addr : (dArr[1]?.address || '');

      const nextExtraEmpty = overrides.extraEmpty !== undefined ? overrides.extraEmpty : pArr.slice(2);
      const nextExtraLoaded = overrides.extraLoaded !== undefined ? overrides.extraLoaded : dArr.slice(2);

      const nextPickups = [
        { location: s1, address: s1Addr, notes: 'Empty Start' },
        { location: s2, address: s2Addr, notes: 'Empty Container Pickup' },
        ...nextExtraEmpty,
      ];
      const nextDrops = [
        { location: s3, address: s3Addr, notes: 'Loaded Pickup' },
        { location: s4, address: s4Addr, notes: 'Loaded Container Drop' },
        ...nextExtraLoaded,
      ];

      const lastEmpty =
        [s2, s1, ...nextExtraEmpty.map((x) => x.location)].map((v) => String(v || '').trim()).filter(Boolean).pop() || '';
      const lastDrop =
        [s4, s3, ...nextExtraLoaded.map((x) => x.location)].map((v) => String(v || '').trim()).filter(Boolean).pop() || '';

      return {
        ...prev,
        ...(overrides.selected_route_id !== undefined ? { selected_route_id: overrides.selected_route_id } : {}),
        ...(overrides.selected_route_name !== undefined ? { selected_route_name: overrides.selected_route_name } : {}),
        empty_start_location: s1,
        empty_container_pickup_location: s2,
        loaded_pickup_location: s3,
        loaded_container_drop_location: s4,
        pickup_locations: nextPickups,
        drop_locations: nextDrops,
        pickup_location: opImport ? String(s3 || '').trim() : String(s2 || s1 || '').trim(),
        loading_location: opImport ? String(s4 || '').trim() : String(s3 || '').trim(),
        destination: opImport ? (lastEmpty || lastDrop) : (lastDrop || String(s4 || '').trim()),
        from_location: opImport ? String(s3 || s4 || '').trim() : String(s1 || s2 || '').trim(),
        to_location: opImport ? (lastEmpty || lastDrop) : (lastDrop || String(s3 || '').trim()),
        ...(overrides.distance_km > 0 ? { total_distance_km: overrides.distance_km } : {}),
        ...(overrides.toll_charges > 0 ? { toll_expense: overrides.toll_charges } : {}),
        ...(overrides.distance_km > 0 || overrides.toll_charges > 0
          ? {
              route_plan: {
                ...(prev.route_plan || {}),
                ...(overrides.distance_km > 0 ? { total_distance_km: overrides.distance_km } : {}),
                ...(overrides.toll_charges > 0 ? { estimated_toll_inr: overrides.toll_charges } : {}),
                is_manual_override: false,
              },
            }
          : {}),
      };
    });
  };

  const handleStageSelect = (stageKey, addrKey, currentAddr, val) => {
    const clean = String(val || '');
    const lookupAddr = locationAddressMap.get(clean.trim().toLowerCase()) || '';
    const overrides = { [stageKey]: clean };
    if (!String(currentAddr || '').trim() && lookupAddr) {
      overrides[addrKey] = lookupAddr;
    }
    rebuildAndSet(overrides);
  };

  const handlePresetDropdownChange = (e) => {
    const id = e.target.value;
    setSelectedPresetId(id);
    if (!id) {
      rebuildAndSet({ selected_route_id: '', selected_route_name: '' });
      return;
    }
    const route = effectiveRoutes.find((r) => r._id === id);
    if (!route) return;

    const rPickups = Array.isArray(route.pickup_locations) ? route.pickup_locations : [];
    const rDrops = Array.isArray(route.drop_locations) ? route.drop_locations : [];

    const s1 = route.empty_start_location || rPickups[0]?.location || route.from_location || '';
    const s2 = route.empty_container_pickup_location || rPickups[1]?.location || s1;
    const s3 = route.loaded_pickup_location || rDrops[0]?.location || route.from_location || '';
    const s4 = route.loaded_container_drop_location || rDrops[1]?.location || route.to_location || '';

    rebuildAndSet({
      selected_route_id: route._id,
      selected_route_name: route.route_name || `${route.from_location} -> ${route.to_location}`,
      s1,
      s2,
      s3,
      s4,
      s1Addr: rPickups[0]?.address || locationAddressMap.get(s1.trim().toLowerCase()) || '',
      s2Addr: rPickups[1]?.address || locationAddressMap.get(s2.trim().toLowerCase()) || '',
      s3Addr: rDrops[0]?.address || locationAddressMap.get(s3.trim().toLowerCase()) || '',
      s4Addr: rDrops[1]?.address || locationAddressMap.get(s4.trim().toLowerCase()) || '',
      extraEmpty: rPickups.slice(2),
      extraLoaded: rDrops.slice(2),
      distance_km: Number(route.distance_km) || 0,
      toll_charges: Number(route.toll_charges) || 0,
    });

    if (typeof onApplyMasterRoute === 'function') {
      onApplyMasterRoute(route);
    }
  };

  const handleOpenQuickSave = () => {
    const stops = [emptyStartVal, emptyPickupVal, loadedPickupVal, loadedDropVal]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    setPresetNameInput(stops.join(' -> '));
    setSavingPresetMode(true);
    setPresetMsg('');
  };

  const handleConfirmQuickSavePreset = async () => {
    const filledCount = [emptyStartVal, emptyPickupVal, loadedPickupVal, loadedDropVal]
      .filter((s) => String(s || '').trim().length >= 2).length;
    if (filledCount < 2) {
      setPresetMsg('Enter at least 2 route locations before saving to Master.');
      return;
    }
    try {
      setPresetSaving(true);
      setPresetMsg('');
      const payload = {
        route_name: presetNameInput.trim(),
        operation_type: ['Export', 'Import', 'Domestic', 'All'].includes(formData.operation_type)
          ? formData.operation_type
          : 'Export',
        customer: formData.customer?._id || formData.customer || null,
        empty_start_location: emptyStartVal,
        empty_container_pickup_location: emptyPickupVal,
        loaded_pickup_location: loadedPickupVal,
        loaded_container_drop_location: loadedDropVal,
        pickup_locations: pickups,
        drop_locations: drops,
        distance_km: Number(formData.total_distance_km) || 0,
        toll_charges: Number(formData.route_plan?.estimated_toll_inr || formData.toll_expense || 0),
        isActive: true,
      };
      const res = await distanceService.createDistance(payload);
      const created = res?.data || res;
      if (created?._id) {
        setFetchedRoutes((prev) => [created, ...prev]);
        setSelectedPresetId(created._id);
        rebuildAndSet({
          selected_route_id: created._id,
          selected_route_name: created.route_name,
        });
        setSavingPresetMode(false);
        setPresetMsg(`Saved "${created.route_name}" to Route Master!`);
        setTimeout(() => setPresetMsg(''), 3500);
      }
    } catch (err) {
      setPresetMsg(err?.response?.data?.message || err.message || 'Could not save route preset.');
    } finally {
      setPresetSaving(false);
    }
  };

  const handleAddExtra = (side) => {
    if (side === 'empty') {
      rebuildAndSet({ extraEmpty: [...extraEmpty, { location: '', address: '', notes: '' }] });
    } else {
      rebuildAndSet({ extraLoaded: [...extraLoaded, { location: '', address: '', notes: '' }] });
    }
  };

  const handleExtraChange = (side, idx, key, val) => {
    const base = side === 'empty' ? [...extraEmpty] : [...extraLoaded];
    base[idx] = { ...base[idx], [key]: val };
    if (side === 'empty') rebuildAndSet({ extraEmpty: base });
    else rebuildAndSet({ extraLoaded: base });
  };

  const handleRemoveExtra = (side, idx) => {
    const base = (side === 'empty' ? extraEmpty : extraLoaded).filter((_, i) => i !== idx);
    if (side === 'empty') rebuildAndSet({ extraEmpty: base });
    else rebuildAndSet({ extraLoaded: base });
  };

  const formatRouteOptionLabel = (r) => {
    const baseName = r.route_name || `${r.from_location} -> ${r.to_location}`;
    const dist = Number(r.distance_km) > 0 ? ` • ${r.distance_km} km` : '';
    const toll = Number(r.toll_charges) > 0 ? ` / Toll ₹${r.toll_charges}` : '';
    const cust = r.customer?.name || r.customer_name ? ` [${r.customer?.name || r.customer_name}]` : '';
    const op = r.operation_type ? `(${r.operation_type}) ` : '';
    return `${op}${baseName}${dist}${toll}${cust}`;
  };

  const emptyCard = (
    <div
      key="empty-card"
      style={{
        background: '#F0F9FF',
        border: '1px solid #BAE6FD',
        borderRadius: '10px',
        padding: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <label className={labelClass} style={{ margin: 0, color: '#0369A1', fontWeight: 800, fontSize: '0.73rem' }}>
          <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
          {isImport ? 'EMPTY LOCATION / RETURN (STAGE 3 & 4)' : 'EMPTY LOCATION (STAGE 1 & 2)'} <span className="req">*</span>
          <FieldHelp
            title="Empty Container Stages"
            text={
              isImport
                ? 'Stages 3 & 4: Where the container is unloaded and the empty yard where it is returned.'
                : 'Stages 1 & 2: Starting dispatch point and the yard where the empty container is picked up.'
            }
          />
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <QuickAddMasterButton
            onClick={() => setIsQuickLocationOpen(true)}
            label="Master"
            title="Add New Location / Yard / Port to Master"
          />
          <button
            type="button"
            onClick={() => handleAddExtra('empty')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              fontSize: '0.71rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: '1px solid #0284C7',
              background: '#FFFFFF',
              color: '#0284C7',
              cursor: 'pointer',
            }}
          >
            <Plus size={12} /> Add
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <div>
          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#0369A1', marginBottom: '3px' }}>
            {isImport ? '3. Unload Location' : '1. Empty Start / Dispatch Location'}
            <FieldHelp
              title={isImport ? 'Unload Location' : 'Empty Start Location'}
              text={isImport ? 'Factory/warehouse where the loaded import container is unloaded.' : 'Starting point where the empty truck begins its trip.'}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '6px' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={emptyStartVal}
              options={locationOptions}
              onChange={(e) => handleStageSelect('s1', 's1Addr', pickups[0]?.address, e.target.value)}
              inputPlaceholder={isImport ? 'e.g. Sanand Factory' : 'e.g. Sanand'}
              required
            />
            <input
              type="text"
              className={inputClass}
              value={pickups[0]?.address || ''}
              onChange={(e) => rebuildAndSet({ s1Addr: e.target.value })}
              placeholder="Landmark / Notes"
            />
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#0369A1', marginBottom: '3px' }}>
            {isImport ? '4. Empty Container Drop / Yard Return' : '2. Empty Container Pickup Location'}
            <FieldHelp
              title={isImport ? 'Empty Yard Return' : 'Empty Container Pickup'}
              text={isImport ? 'Empty depot/yard where the empty container is returned after unloading.' : 'Yard/depot where the empty container is picked up for stuffing.'}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '6px' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={emptyPickupVal}
              options={locationOptions}
              onChange={(e) => handleStageSelect('s2', 's2Addr', pickups[1]?.address, e.target.value)}
              inputPlaceholder={isImport ? 'e.g. ICD Khodiyar Empty Yard' : 'e.g. ICD Khodiyar / Empty Yard'}
              required
            />
            <input
              type="text"
              className={inputClass}
              value={pickups[1]?.address || ''}
              onChange={(e) => rebuildAndSet({ s2Addr: e.target.value })}
              placeholder="Yard Gate / Notes"
            />
          </div>
        </div>

        {extraEmpty.map((stop, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr auto', gap: '6px', alignItems: 'center' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={stop.location}
              options={locationOptions}
              onChange={(e) => handleExtraChange('empty', idx, 'location', e.target.value)}
              inputPlaceholder={`Extra Empty Stop ${idx + 1}`}
            />
            <input
              type="text"
              className={inputClass}
              value={stop.address || ''}
              onChange={(e) => handleExtraChange('empty', idx, 'address', e.target.value)}
              placeholder="Area / Notes"
            />
            <button
              type="button"
              onClick={() => handleRemoveExtra('empty', idx)}
              style={{
                border: '1px solid #FECACA',
                background: '#FEF2F2',
                color: '#DC2626',
                borderRadius: '6px',
                padding: '6px',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const loadedCard = (
    <div
      key="loaded-card"
      style={{
        background: '#FFF7ED',
        border: '1px solid #FED7AA',
        borderRadius: '10px',
        padding: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <label className={labelClass} style={{ margin: 0, color: '#C2410C', fontWeight: 800, fontSize: '0.73rem' }}>
          <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
          {isImport ? 'LOADED DROP (STAGE 1 & 2 — PORT TO FACTORY)' : 'LOADED DROP (STAGE 3 & 4)'} <span className="req">*</span>
          <FieldHelp
            title="Loaded Container Stages"
            text={isImport ? 'Stages 1 & 2: Port/ICD where loaded container is picked up and factory where it is delivered.' : 'Stages 3 & 4: Factory where cargo is stuffed and final Port/ICD gate-in drop.'}
          />
        </label>
        <button
          type="button"
          onClick={() => handleAddExtra('loaded')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            fontSize: '0.71rem',
            fontWeight: 700,
            borderRadius: '6px',
            border: '1px solid #EA580C',
            background: '#FFFFFF',
            color: '#EA580C',
            cursor: 'pointer',
          }}
        >
          <Plus size={12} /> Add
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <div>
          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#C2410C', marginBottom: '3px' }}>
            {isImport ? '1. Loaded Container Pickup (Port / ICD)' : '3. Loaded Pickup Location (Stuffing / Factory)'}
            <FieldHelp
              title={isImport ? 'Loaded Port Pickup' : 'Stuffing / Factory Pickup'}
              text={isImport ? 'Port/ICD terminal where the loaded import container is picked up.' : 'Factory/plant where the empty container is stuffed with export cargo.'}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '6px' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={loadedPickupVal}
              options={locationOptions}
              onChange={(e) => handleStageSelect('s3', 's3Addr', drops[0]?.address, e.target.value)}
              inputPlaceholder={isImport ? 'e.g. Mundra Port CFS' : 'e.g. Sanand Factory'}
              required
            />
            <input
              type="text"
              className={inputClass}
              value={drops[0]?.address || ''}
              onChange={(e) => rebuildAndSet({ s3Addr: e.target.value })}
              placeholder={isImport ? 'Port Gate / Notes' : 'Plant Gate / Notes'}
            />
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#C2410C', marginBottom: '3px' }}>
            {isImport ? '2. Loaded Drop / Unload Location (Factory)' : '4. Loaded Container Drop Location (Final Port / ICD)'}
            <FieldHelp
              title={isImport ? 'Factory Delivery' : 'Final Port / ICD Drop'}
              text={isImport ? 'Customer factory/warehouse where the loaded container is delivered.' : 'Final sea port or ICD terminal where the loaded container is gated in.'}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '6px' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={loadedDropVal}
              options={locationOptions}
              onChange={(e) => handleStageSelect('s4', 's4Addr', drops[1]?.address, e.target.value)}
              inputPlaceholder={isImport ? 'e.g. Sanand Factory' : 'e.g. ICD Khodiyar / Mundra Port'}
              required
            />
            <input
              type="text"
              className={inputClass}
              value={drops[1]?.address || ''}
              onChange={(e) => rebuildAndSet({ s4Addr: e.target.value })}
              placeholder="Terminal / Notes"
            />
          </div>
        </div>

        {extraLoaded.map((stop, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr auto', gap: '6px', alignItems: 'center' }}>
            <SelectWithOther
              className={`${inputClass} font-bold`}
              value={stop.location}
              options={locationOptions}
              onChange={(e) => handleExtraChange('loaded', idx, 'location', e.target.value)}
              inputPlaceholder={`Extra Loaded Stop ${idx + 1}`}
            />
            <input
              type="text"
              className={inputClass}
              value={stop.address || ''}
              onChange={(e) => handleExtraChange('loaded', idx, 'address', e.target.value)}
              placeholder="Area / Notes"
            />
            <button
              type="button"
              onClick={() => handleRemoveExtra('loaded', idx)}
              style={{
                border: '1px solid #FECACA',
                background: '#FEF2F2',
                color: '#DC2626',
                borderRadius: '6px',
                padding: '6px',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const routePreview = (
    isImport
      ? [
          loadedPickupVal,
          loadedDropVal,
          ...extraLoaded.map((e) => e.location),
          emptyStartVal,
          emptyPickupVal,
          ...extraEmpty.map((e) => e.location),
        ]
      : [
          emptyStartVal,
          emptyPickupVal,
          ...extraEmpty.map((e) => e.location),
          loadedPickupVal,
          loadedDropVal,
          ...extraLoaded.map((e) => e.location),
        ]
  )
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {showMasterPresetBar && (
        <div
          style={{
            background: '#EEF2FF',
            border: '1px solid #C7D2FE',
            borderRadius: '10px',
            padding: '9px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <label
              className={labelClass}
              style={{ margin: 0, color: '#3730A3', fontWeight: 850, fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Route size={14} color="#4F46E5" />
              <span>Quick Pick 4-Stage Route from Route Master (Auto-fills all 4 stages) <FieldHelp title="Route Master Preset" text="Select a pre-saved 4-stage route to auto-fill all 4 stops, landmarks, distance, and toll charges." /></span>
            </label>
            {presetMsg && (
              <span style={{ fontSize: '0.72rem', fontWeight: 750, color: '#047857', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={12} /> {presetMsg}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className={inputClass}
              style={{ flex: 1, minWidth: '240px', background: '#FFFFFF', fontWeight: 700 }}
              value={selectedPresetId}
              onChange={handlePresetDropdownChange}
            >
              <option value="">-- Select Pre-Configured 4-Stage Route from Master ({effectiveRoutes.length}) --</option>
              {sortedRoutes.matching.length > 0 && (
                <optgroup label={`Recommended (${formData.operation_type || 'Export'})`}>
                  {sortedRoutes.matching.map((r) => (
                    <option key={r._id} value={r._id}>
                      {formatRouteOptionLabel(r)}
                    </option>
                  ))}
                </optgroup>
              )}
              {sortedRoutes.others.length > 0 && (
                <optgroup label="Other Master Routes">
                  {sortedRoutes.others.map((r) => (
                    <option key={r._id} value={r._id}>
                      {formatRouteOptionLabel(r)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {allowQuickSaveRoute && (
              <button
                type="button"
                onClick={handleOpenQuickSave}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 11px',
                  borderRadius: '8px',
                  border: '1px solid #A5B4FC',
                  background: '#FFFFFF',
                  color: '#4338CA',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                title="Save current 4-stage route to Master for dropdown reuse"
              >
                <BookmarkPlus size={13} />
                <span>Save to Master</span>
              </button>
            )}
          </div>

          {savingPresetMode && (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', paddingTop: '2px' }}>
              <input
                type="text"
                className={inputClass}
                style={{ flex: 1, minWidth: '220px', background: '#FFFFFF' }}
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder="Enter Route Name (e.g. Sanand -> Khodiyar -> Hazira -> JNPT)"
              />
              <button
                type="button"
                onClick={handleConfirmQuickSavePreset}
                disabled={presetSaving}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#4F46E5',
                  color: '#FFFFFF',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {presetSaving ? 'Saving...' : 'Confirm Save'}
              </button>
              <button
                type="button"
                onClick={() => setSavingPresetMode(false)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  background: '#FFFFFF',
                  color: '#475569',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '10px',
        }}
      >
        {isImport ? (
          <>
            {loadedCard}
            {emptyCard}
          </>
        ) : (
          <>
            {emptyCard}
            {loadedCard}
          </>
        )}
      </div>

      {routePreview.length >= 2 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
            padding: '6px 10px',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            fontSize: '0.72rem',
            fontWeight: 700,
            color: '#334155',
          }}
        >
          <span style={{ color: '#64748B', textTransform: 'uppercase', fontSize: '0.66rem', marginRight: '2px' }}>
            {isImport ? 'Import Route Flow:' : 'Export Route Flow:'}
          </span>
          {routePreview.map((stop, idx) => (
            <React.Fragment key={idx}>
              <span
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '2px 7px',
                  color: '#0F172A',
                }}
              >
                {idx + 1}. {stop}
              </span>
              {idx < routePreview.length - 1 && <ArrowRight size={12} color="#EA580C" />}
            </React.Fragment>
          ))}
        </div>
      )}

      {isQuickLocationOpen && (
        <PortQuickModal
          isOpen={isQuickLocationOpen}
          isNested
          defaultTargetLabel="Location / Yard / Port"
          onClose={() => setIsQuickLocationOpen(false)}
          onSuccess={(created) => {
            const loc = created?.data || created;
            if (loc?.name) {
              setLocations((prev) => [loc, ...prev.filter((item) => item._id !== loc._id)]);
            }
            setIsQuickLocationOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default RouteMovementFields;
