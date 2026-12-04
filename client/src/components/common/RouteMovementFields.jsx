import React from 'react';
import { MapPin, Plus, Trash2, ArrowRight } from 'lucide-react';

/**
 * Shared 4-Stage Container Movement UI Widget (Booking + LR)
 * - Export: Empty Location FIRST (Stage 1 & 2) -> Loaded Drop SECOND (Stage 3 & 4)
 * - Import: Loaded Drop FIRST (Stage 1 & 2)   -> Empty Pickup / Return SECOND (Stage 3 & 4)
 */
export const RouteMovementFields = ({
  formData,
  setFormData,
  inputClass = 'form-input',
  labelClass = 'form-label',
}) => {
  const isImport = String(formData.operation_type || '').toLowerCase() === 'import';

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
      };
    });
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
        </label>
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <div>
          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#0369A1', marginBottom: '3px' }}>
            {isImport ? '3. Empty Pickup Location (After Unload)' : '1. Empty Start / Dispatch Location'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '6px' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={emptyStartVal}
              onChange={(e) => rebuildAndSet({ s1: e.target.value })}
              placeholder={isImport ? 'e.g. Sanand Factory' : 'e.g. Sanand'}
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
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '6px' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={emptyPickupVal}
              onChange={(e) => rebuildAndSet({ s2: e.target.value })}
              placeholder={isImport ? 'e.g. ICD Khodiyar Empty Yard' : 'e.g. ICD Khodiyar / Empty Yard'}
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
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr auto', gap: '6px', alignItems: 'center' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={stop.location}
              onChange={(e) => handleExtraChange('empty', idx, 'location', e.target.value)}
              placeholder={`Extra Empty Stop ${idx + 1}`}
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
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '6px' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={loadedPickupVal}
              onChange={(e) => rebuildAndSet({ s3: e.target.value })}
              placeholder={isImport ? 'e.g. Mundra Port CFS' : 'e.g. Sanand Factory'}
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
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '6px' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={loadedDropVal}
              onChange={(e) => rebuildAndSet({ s4: e.target.value })}
              placeholder={isImport ? 'e.g. Sanand Factory' : 'e.g. ICD Khodiyar / Mundra Port'}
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
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr auto', gap: '6px', alignItems: 'center' }}>
            <input
              type="text"
              className={`${inputClass} font-bold`}
              value={stop.location}
              onChange={(e) => handleExtraChange('loaded', idx, 'location', e.target.value)}
              placeholder={`Extra Loaded Stop ${idx + 1}`}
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
    </div>
  );
};

export default RouteMovementFields;
