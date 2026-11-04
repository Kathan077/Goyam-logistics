import React, { useState } from 'react';
import {
  X,
  Truck,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Edit2,
  Building2,
  FileText,
  Plus
} from 'lucide-react';

export const VehicleDetailsDrawer = ({
  isOpen,
  onClose,
  vehicle,
  onEdit,
  onCreateLR,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !vehicle) return null;

  const handleCopyPlate = () => {
    if (!vehicle.vehicle_number) return;
    navigator.clipboard.writeText(vehicle.vehicle_number);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getDocStatus = (date) => {
    if (!date) {
      return { status: 'empty', label: 'Not Recorded', days: null };
    }
    const expiry = new Date(date);
    const now = new Date();
    const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        status: 'expired',
        label: `Expired ${Math.abs(diffDays)}d ago`,
        days: diffDays,
        formatted: expiry.toISOString().slice(0, 10),
      };
    }
    if (diffDays <= 30) {
      return {
        status: 'expiring',
        label: `Expires in ${diffDays} days!`,
        days: diffDays,
        formatted: expiry.toISOString().slice(0, 10),
      };
    }
    return {
      status: 'valid',
      label: `Valid (${diffDays}d left)`,
      days: diffDays,
      formatted: expiry.toISOString().slice(0, 10),
    };
  };

  const docs = [
    { name: 'Commercial Insurance', ...getDocStatus(vehicle.insurance_expiry) },
    { name: 'Vehicle Fitness Certificate', ...getDocStatus(vehicle.fitness_expiry) },
    { name: 'National / State Permit', ...getDocStatus(vehicle.permit_expiry) },
    { name: 'Pollution Under Control (PUC)', ...getDocStatus(vehicle.puc_expiry) },
  ];

  const hasExpired = docs.some((d) => d.status === 'expired');
  const hasExpiring = docs.some((d) => d.status === 'expiring');

  return (
    <div className="vehicle-drawer-overlay" onClick={onClose}>
      <div className="vehicle-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="vehicle-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: '#FFF7ED',
                color: '#EA580C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Truck size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="hsrp-plate" onClick={handleCopyPlate} style={{ cursor: 'pointer' }} title="Click to copy number">
                  <span className="hsrp-ind">IND</span>
                  <span className="hsrp-num">{vehicle.vehicle_number}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyPlate}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748B',
                    cursor: 'pointer',
                    padding: '2px',
                  }}
                  title="Copy Vehicle Number"
                >
                  {copied ? <Check size={14} color="#16A34A" /> : <Copy size={14} />}
                </button>
              </div>
              <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                {vehicle.type === 'Market'
                  ? `Market Vehicle • ${vehicle.transporter_name || 'Attached Carrier'}`
                  : 'Own Goyam Fleet Truck'}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {onEdit && (
              <button
                type="button"
                className="btn-vehicle-action action-edit"
                onClick={() => {
                  onClose();
                  onEdit(vehicle);
                }}
                title="Edit Vehicle"
              >
                <Edit2 size={16} />
              </button>
            )}
            <button
              type="button"
              className="btn-vehicle-action"
              onClick={onClose}
              title="Close Drawer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="vehicle-drawer-body">
          {/* Status Alert Banner */}
          {hasExpired ? (
            <div
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                borderRadius: '12px',
                padding: '12px 14px',
                color: '#991B1B',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertCircle size={20} color="#DC2626" style={{ flexShrink: 0 }} />
              <div>
                <strong>Compliance Warning:</strong> One or more documents are expired. Dispatching on LR may incur RTO penalties.
              </div>
            </div>
          ) : hasExpiring ? (
            <div
              style={{
                background: '#FEFCE8',
                border: '1px solid #FEF08A',
                borderRadius: '12px',
                padding: '12px 14px',
                color: '#854D0E',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertTriangle size={20} color="#D97706" style={{ flexShrink: 0 }} />
              <div>
                <strong>Upcoming Expiry:</strong> Documents expiring in less than 30 days. Plan renewals promptly.
              </div>
            </div>
          ) : (
            <div
              style={{
                background: '#F0FDF4',
                border: '1px solid #BBF7D0',
                borderRadius: '12px',
                padding: '12px 14px',
                color: '#166534',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <CheckCircle2 size={20} color="#16A34A" style={{ flexShrink: 0 }} />
              <div>
                <strong>Fleet Compliant:</strong> All active RTO documents are valid for highway transit.
              </div>
            </div>
          )}

          {/* Quick Specs Overview */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
              Physical Specifications
            </span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>Truck Bed Size</span>
              <span className={`badge-truck-size ${vehicle.truck_size === '40 ft' ? 'size-40' : 'size-20'}`}>
                {vehicle.truck_size}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>Container Capacity</span>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>
                {vehicle.truck_size === '40 ft' ? '1x 40ft OR 2x 20ft' : '1x 20ft Container'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>Ownership Type</span>
              <span className={`badge-fleet-type ${vehicle.type === 'Own' ? 'own' : 'market'}`}>
                {vehicle.type === 'Own' ? 'Own Fleet' : 'Market / Hired'}
              </span>
            </div>
            {vehicle.type === 'Market' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#475569' }}>Transporter Name</span>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>
                  {vehicle.transporter_name || '-'}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>Operational Status</span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: vehicle.isActive ? '#16A34A' : '#DC2626',
                }}
              >
                {vehicle.isActive ? '● Active in Service' : '○ Grounded / Suspended'}
              </span>
            </div>
          </div>

          {/* RTO Document Health Breakdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
              RTO Document Compliance Details
            </span>

            {docs.map((doc, idx) => (
              <div
                key={idx}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                    {doc.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '2px' }}>
                    {doc.formatted ? `Expiry Date: ${doc.formatted}` : 'Expiry Date Not Set'}
                  </div>
                </div>

                <span className={`doc-pill ${doc.status}`}>
                  {doc.label}
                </span>
              </div>
            ))}
          </div>

          {/* Action Button: Create LR with this Vehicle */}
          {onCreateLR && vehicle.isActive && (
            <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateLR(vehicle);
                }}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                  color: '#FFFFFF',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)',
                }}
              >
                <Plus size={18} />
                <span>Create LR with this Truck</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VehicleDetailsDrawer;

