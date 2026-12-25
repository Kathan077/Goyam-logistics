import React, { useState, useEffect } from 'react';
import { MapPin, RefreshCw } from 'lucide-react';
import lrService from '../../services/lr.service';
import FieldHelp from './FieldHelp';

/**
 * Shared Google Maps / OSRM Multi-Segment Route, Shortest Path & Toll Estimator
 * Used in both Booking and LR creation modals.
 */
export const RouteEstimatorWidget = ({
  formData,
  setFormData,
  resetTrigger = 0,
  inputClass = 'form-input',
  labelClass = 'form-label',
  appliedTargetLabel = 'Distance & Toll',
}) => {
  const [intermediateStopsText, setIntermediateStopsText] = useState('');
  const [routeCalcLoading, setRouteCalcLoading] = useState(false);
  const [routeCalcError, setRouteCalcError] = useState(null);
  const [routeCalcResult, setRouteCalcResult] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);

  useEffect(() => {
    setRouteCalcResult(null);
    setRouteCalcError(null);
    setIntermediateStopsText('');
    setSelectedRouteIdx(0);
  }, [resetTrigger]);

  const handleApplyRouteOption = (routeOpt, calcAt) => {
    if (!routeOpt) return;
    const planPayload = {
      ...routeOpt,
      calculated_at: calcAt || new Date().toISOString(),
    };
    const derivedViaStops =
      Array.isArray(routeOpt.segments) && routeOpt.segments.length > 1
        ? routeOpt.segments.slice(0, -1).map((seg, i) => ({
            location: seg.to,
            distance_km: Number(seg.distance_km) || 0,
            sequence: i + 1,
          }))
        : [];

    setFormData((prev) => ({
      ...prev,
      total_distance_km: String(routeOpt.total_distance_km || 0),
      toll_expense: String(routeOpt.estimated_toll_inr || 0),
      route_plan: planPayload,
      via_stops: derivedViaStops,
    }));
  };

  const handleCalculateRoute = async () => {
    setRouteCalcError(null);
    const pickups = (formData.pickup_locations || []).map((p) => p?.location?.trim()).filter(Boolean);
    const drops = (formData.drop_locations || []).map((d) => d?.location?.trim()).filter(Boolean);
    const isImport = String(formData.operation_type || '').toLowerCase() === 'import';

    const rawChain = (
      isImport
        ? [
            formData.loaded_pickup_location?.trim(),
            formData.loaded_container_drop_location?.trim(),
            ...drops.slice(2),
            formData.empty_start_location?.trim(),
            formData.empty_container_pickup_location?.trim(),
            ...pickups.slice(2),
          ]
        : [
            formData.empty_start_location?.trim(),
            formData.empty_container_pickup_location?.trim(),
            ...pickups.slice(2),
            formData.loaded_pickup_location?.trim(),
            formData.loaded_container_drop_location?.trim(),
            ...drops.slice(2),
          ]
    ).filter(Boolean);

    const fallbackChain = (isImport ? [...drops, ...pickups] : [...pickups, ...drops]).filter(Boolean);
    const seq = (rawChain.length >= 2 ? rawChain : fallbackChain).reduce((acc, stop) => {
      if (acc.length === 0 || acc[acc.length - 1].toLowerCase() !== stop.toLowerCase()) {
        acc.push(stop);
      }
      return acc;
    }, []);

    const origin = seq[0] || formData.from_location?.trim();
    const destination = seq[seq.length - 1] || formData.to_location?.trim();

    if (!origin || !destination) {
      setRouteCalcError('Enter at least Empty Start/Pickup and Loaded Drop locations before calculating route.');
      return;
    }

    const extraPickupDrops = [
      ...seq.slice(1, -1),
      ...intermediateStopsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ];

    try {
      setRouteCalcLoading(true);
      const res = await lrService.calculateRoute({
        origin,
        destination,
        intermediates: extraPickupDrops,
      });
      const data = res?.data || res;
      setRouteCalcResult(data);
      setSelectedRouteIdx(0);
      if (data?.routes?.[0]) {
        handleApplyRouteOption(data.routes[0], data.calculated_at);
      }
    } catch (err) {
      setRouteCalcError(err?.response?.data?.message || err?.message || 'Failed to calculate route & tolls.');
    } finally {
      setRouteCalcLoading(false);
    }
  };

  return (
    <div style={{ marginTop: '10px', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 12px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#1E3A8A', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <MapPin size={14} />
          <span>Route Distance, Shortest Path &amp; Toll Estimator (Google Maps) <FieldHelp title="Route & Toll Estimator" text="Automatically calculates shortest road distance (KM) and highway toll charges across all 4 stages." /></span>
        </div>
        <button
          type="button"
          onClick={handleCalculateRoute}
          disabled={routeCalcLoading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 12px',
            borderRadius: '7px',
            border: 'none',
            background: '#1D4ED8',
            color: '#FFFFFF',
            fontSize: '0.74rem',
            fontWeight: 700,
            cursor: routeCalcLoading ? 'wait' : 'pointer',
          }}
        >
          <RefreshCw size={12} className={routeCalcLoading ? 'spin-icon' : ''} />
          <span>{routeCalcLoading ? 'Calculating...' : 'Calculate Route & Tolls'}</span>
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '8px', alignItems: 'end' }}>
        <div className="form-field-group">
          <label className={labelClass}><span>Intermediate Stops (Comma-separated, Optional) <FieldHelp title="Intermediate Stops" text="Optional towns/highways to pass through (e.g. Changodar, Bagodara) for accurate distance." /></span></label>
          <input
            type="text"
            className={inputClass}
            value={intermediateStopsText}
            onChange={(e) => setIntermediateStopsText(e.target.value)}
            placeholder="e.g. Changodar, Bagodara, Samakhiyali"
          />
        </div>
        <div className="form-field-group">
          <label className={labelClass}><span>Total Route KM <FieldHelp title="Total Route KM" text="Total estimated road distance in kilometres (auto-filled or entered manually)." /></span></label>
          <input
            type="number"
            step="0.1"
            min="0"
            className={`${inputClass} font-mono font-bold`}
            value={formData.total_distance_km}
            onChange={(e) => setFormData({ ...formData, total_distance_km: e.target.value })}
            placeholder="Auto KM"
          />
        </div>
        <div className="form-field-group">
          <label className={labelClass}><span>Est. Toll Charges (₹) <FieldHelp title="Estimated Toll" text="Estimated FASTag / highway toll expense for this route in ₹." /></span></label>
          <input
            type="number"
            step="1"
            min="0"
            className={`${inputClass} font-mono font-bold`}
            value={formData.toll_expense}
            onChange={(e) => setFormData({ ...formData, toll_expense: e.target.value })}
            placeholder="Auto Toll ₹"
          />
        </div>
      </div>

      {routeCalcError && (
        <div style={{ marginTop: '6px', color: '#B91C1C', fontSize: '0.74rem', fontWeight: 600 }}>
          {routeCalcError}
        </div>
      )}

      {routeCalcResult?.routes && (
        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '0.7rem', color: '#475569' }}>{routeCalcResult.notice}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '8px' }}>
            {routeCalcResult.routes.map((rt, idx) => {
              const selected = selectedRouteIdx === idx;
              return (
                <div
                  key={idx}
                  onClick={() => {
                    setSelectedRouteIdx(idx);
                    handleApplyRouteOption(rt, routeCalcResult?.calculated_at);
                  }}
                  style={{
                    background: selected ? '#FFFFFF' : '#F8FAFC',
                    border: `1.5px solid ${selected ? '#2563EB' : '#CBD5E1'}`,
                    borderRadius: '8px',
                    padding: '8px 10px',
                    cursor: 'pointer',
                    fontSize: '0.74rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <strong style={{ color: '#0F172A' }}>{rt.route_label}</strong>
                    {rt.is_shortest && (
                      <span style={{ background: '#DCFCE7', color: '#15803D', padding: '1px 6px', borderRadius: '999px', fontSize: '0.66rem', fontWeight: 800 }}>
                        SHORTEST
                      </span>
                    )}
                  </div>
                  <div className="font-mono" style={{ color: '#1E40AF', fontWeight: 700 }}>
                    {rt.total_distance_km} KM &bull; {rt.total_duration_text} &bull; Toll ₹{(rt.estimated_toll_inr || 0).toLocaleString('en-IN')} ({rt.toll_plaza_count || 0} Plazas)
                  </div>
                  {Array.isArray(rt.segments) && rt.segments.length > 0 && (
                    <div style={{ marginTop: '4px', color: '#475569', fontSize: '0.7rem' }}>
                      {rt.segments.map((s, sIdx) => (
                        <div key={sIdx}>
                          &bull; {s.from} &rarr; {s.to}: <strong>{s.distance_km} km</strong>
                          {s.toll_plazas?.length ? ` (${s.toll_plazas.join(', ')}: ₹${s.estimated_toll_inr})` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ marginTop: '5px', fontSize: '0.68rem', color: selected ? '#1D4ED8' : '#64748B', fontWeight: 700 }}>
                    {selected ? `✓ Applied to ${appliedTargetLabel}` : 'Click to Apply Route & Toll'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!routeCalcResult && Number(formData.route_plan?.total_distance_km) > 0 && (
        <div style={{ marginTop: '6px', fontSize: '0.72rem', color: '#1E40AF', fontWeight: 600 }}>
          Saved Route: {formData.route_plan.total_distance_km} KM &bull; Est. Toll ₹{(formData.route_plan.estimated_toll_inr || 0).toLocaleString('en-IN')}
          {formData.route_plan.toll_plazas?.length ? ` (${formData.route_plan.toll_plazas.join(', ')})` : ''}
        </div>
      )}
    </div>
  );
};

export default RouteEstimatorWidget;

