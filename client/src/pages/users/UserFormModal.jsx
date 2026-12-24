import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  User,
  Mail,
  Lock,
  Unlock,
  Phone,
  Shield,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Layers,
  ClipboardList,
  ShoppingCart,
  FileText,
  DollarSign,
  Receipt,
  Boxes,
  Truck,
  Sparkles,
  Users,
  LayoutDashboard,
  Package,
  MapPin,
  TrendingUp,
  Settings,
  ShieldCheck,
  Check,
  KeyRound
} from 'lucide-react';
import userService from '../../services/user.service';
import { officeService } from '../../services/master.service';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import './users.css';

// Modules Configuration with Brand Tints
const MODULES_CONFIG = [
  { key: 'dashboard', label: 'Dashboard', sub: 'Overview & Analytics', icon: LayoutDashboard, color: '#0C3866', bg: '#EFF6FF' },
  { key: 'inquiries', label: 'Inquiries', sub: 'CHA & Forwarder Leads', icon: ClipboardList, color: '#0284C7', bg: '#E0F2FE' },
  { key: 'bookings', label: 'Booking & LR', sub: 'Dispatch Operations', icon: Package, color: '#EA580C', bg: '#FFF7ED' },
  { key: 'purchasing', label: 'Purchasing', sub: 'Vendor Bills & Spares', icon: ShoppingCart, color: '#9333EA', bg: '#FAF5FF' },
  { key: 'container_register', label: 'Container Register', sub: 'ISO Units & Seals', icon: Boxes, color: '#059669', bg: '#ECFDF5' },
  { key: 'customers', label: 'Customers', sub: 'Shippers Directory', icon: Users, color: '#0284C7', bg: '#F0F9FF' },
  { key: 'vehicles', label: 'Vehicles', sub: 'Fleet & Trailers', icon: Truck, color: '#D97706', bg: '#FFFBEB' },
  { key: 'drivers', label: 'Drivers', sub: 'Licensing & Pilots', icon: ShieldCheck, color: '#0A325C', bg: '#F0F4F9' },
  { key: 'locations', label: 'Locations & Ports', sub: 'Transit Hubs & CFS', icon: MapPin, color: '#E11D48', bg: '#FFF1F2' },
  { key: 'reports', label: 'Reports', sub: 'MIS & Audit Logs', icon: TrendingUp, color: '#0D9488', bg: '#F0FDFA' },
  { key: 'settings', label: 'Settings', sub: 'System Defaults', icon: Settings, color: '#475569', bg: '#F8FAFC' },
];

// Sensitive Booking & LR Fields
const SENSITIVE_FIELDS_CONFIG = [
  {
    key: 'movement',
    title: 'Movement & Transit Route',
    sub: 'Truck, Driver, Loading Dates & Destination CFS',
    icon: Truck,
    sensitive: false
  },
  {
    key: 'containers',
    title: 'Container & Cargo Specs',
    sub: 'ISO Container No, Size, Seal & Weights',
    icon: Boxes,
    sensitive: false
  },
  {
    key: 'freight',
    title: 'Freight & Fuel Advance',
    sub: 'Truck freight rate, advance, diesel & net payable',
    icon: DollarSign,
    sensitive: true
  },
  {
    key: 'billing',
    title: 'Billing & Charges Table',
    sub: 'Client billing party, haulage charges & margins',
    icon: Receipt,
    sensitive: true
  },
  {
    key: 'vouchers',
    title: 'Audit Voucher Slips',
    sub: '10 internal voucher slips (G.Adv, Hand.J, etc.)',
    icon: FileText,
    sensitive: true
  }
];

const ADMIN_CONTROLS_CONFIG = [
  {
    key: 'can_edit_vehicle_ownership',
    title: 'Vehicle Ownership & Contract Hire',
    sub: 'Change Own / 1-Yr Contract / Market owner flags',
  },
  {
    key: 'can_manage_quotations',
    title: 'Customer Rate Cards & Quotations',
    sub: 'Approve, revise & toggle active customer rate agreements',
  },
  {
    key: 'can_manage_cashbook',
    title: 'Office Cashbook Top-Ups & Audits',
    sub: 'Issue cash to Sanand / Khodiyar desks & reconcile ledgers',
  },
  {
    key: 'can_manage_masters',
    title: 'Fuel Pump, Charge & Yard PD Masters',
    sub: 'Add/edit Fuel Pumps, Charge Heads & Yard PD accounts',
  },
];

export const UserFormModal = ({
  isOpen,
  onClose,
  userToEdit = null,
  onSuccess
}) => {
  const isEditMode = Boolean(userToEdit);

  const [offices, setOffices] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'EMPLOYEE',
    default_office: '',
    default_office_name: '',
    isActive: true,
    permissions: {
      modules: {
        dashboard: true,
        inquiries: true,
        bookings: true,
        purchasing: true,
        container_register: true,
        customers: true,
        vehicles: true,
        drivers: true,
        locations: true,
        reports: false,
        settings: false,
      },
      booking_fields: {
        movement: true,
        containers: true,
        freight: false,
        billing: false,
        vouchers: false,
      },
      admin_controls: {
        can_edit_vehicle_ownership: false,
        can_manage_quotations: false,
        can_manage_cashbook: false,
        can_manage_masters: false,
      },
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    officeService.getOffices({ isActive: 'true' })
      .then((res) => setOffices(Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []))
      .catch(() => {});
  }, [isOpen]);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      if (userToEdit) {
        setShowPassword(false);
        setFormData({
          name: userToEdit.name || '',
          email: userToEdit.email || '',
          password: userToEdit.plain_password || userToEdit.password || (userToEdit.email?.includes('admin') ? 'admin123' : 'goyam123'),
          phone: userToEdit.phone || '',
          role: userToEdit.role || 'EMPLOYEE',
          default_office: typeof userToEdit.default_office === 'object' ? userToEdit.default_office?._id || '' : userToEdit.default_office || '',
          default_office_name: userToEdit.default_office?.name || userToEdit.default_office_name || '',
          isActive: userToEdit.isActive !== false,
          permissions: {
            modules: {
              dashboard: userToEdit.permissions?.modules?.dashboard ?? true,
              inquiries: userToEdit.permissions?.modules?.inquiries ?? true,
              bookings: userToEdit.permissions?.modules?.bookings ?? true,
              purchasing: userToEdit.permissions?.modules?.purchasing ?? true,
              container_register: userToEdit.permissions?.modules?.container_register ?? true,
              customers: userToEdit.permissions?.modules?.customers ?? true,
              vehicles: userToEdit.permissions?.modules?.vehicles ?? true,
              drivers: userToEdit.permissions?.modules?.drivers ?? true,
              locations: userToEdit.permissions?.modules?.locations ?? true,
              reports: userToEdit.permissions?.modules?.reports ?? false,
              settings: userToEdit.permissions?.modules?.settings ?? false,
            },
            booking_fields: {
              movement: userToEdit.permissions?.booking_fields?.movement ?? true,
              containers: userToEdit.permissions?.booking_fields?.containers ?? true,
              freight: userToEdit.permissions?.booking_fields?.freight ?? false,
              billing: userToEdit.permissions?.booking_fields?.billing ?? false,
              vouchers: userToEdit.permissions?.booking_fields?.vouchers ?? false,
            },
            admin_controls: {
              can_edit_vehicle_ownership: userToEdit.permissions?.admin_controls?.can_edit_vehicle_ownership ?? false,
              can_manage_quotations: userToEdit.permissions?.admin_controls?.can_manage_quotations ?? false,
              can_manage_cashbook: userToEdit.permissions?.admin_controls?.can_manage_cashbook ?? false,
              can_manage_masters: userToEdit.permissions?.admin_controls?.can_manage_masters ?? false,
            },
          },
        });
      } else {
        setFormData({
          name: '',
          email: '',
          password: '',
          phone: '',
          role: 'EMPLOYEE',
          default_office: '',
          default_office_name: '',
          isActive: true,
          permissions: {
            modules: {
              dashboard: true,
              inquiries: true,
              bookings: true,
              purchasing: true,
              container_register: true,
              customers: true,
              vehicles: true,
              drivers: true,
              locations: true,
              reports: false,
              settings: false,
            },
            booking_fields: {
              movement: true,
              containers: true,
              freight: false,
              billing: false,
              vouchers: false,
            },
            admin_controls: {
              can_edit_vehicle_ownership: false,
              can_manage_quotations: false,
              can_manage_cashbook: false,
              can_manage_masters: false,
            },
          },
        });
      }
      setError(null);
    }
  }, [isOpen, userToEdit]);

  // Counts for summary footer
  const activeModulesCount = useMemo(() => {
    return Object.values(formData.permissions?.modules || {}).filter(Boolean).length;
  }, [formData.permissions?.modules]);

  const hiddenSensitiveCount = useMemo(() => {
    const bf = formData.permissions?.booking_fields || {};
    let count = 0;
    if (!bf.freight) count++;
    if (!bf.billing) count++;
    if (!bf.vouchers) count++;
    return count;
  }, [formData.permissions?.booking_fields]);

  if (!isOpen) return null;

  // Toggle Module Checkbox
  const handleToggleModule = (key) => {
    setFormData(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        modules: {
          ...prev.permissions.modules,
          [key]: !prev.permissions.modules[key]
        }
      }
    }));
  };

  // Toggle Booking Field Checkbox
  const handleToggleBookingField = (key) => {
    setFormData(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        booking_fields: {
          ...prev.permissions.booking_fields,
          [key]: !prev.permissions.booking_fields[key]
        }
      }
    }));
  };

  const handleToggleAdminControl = (key) => {
    setFormData(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        admin_controls: {
          ...prev.permissions.admin_controls,
          [key]: !prev.permissions.admin_controls?.[key]
        }
      }
    }));
  };

  // Quick Preset: Dispatch Only (Hide sensitive financial rates)
  const applyDispatchPreset = () => {
    setFormData(prev => ({
      ...prev,
      role: 'EMPLOYEE',
      permissions: {
        modules: {
          dashboard: true,
          inquiries: true,
          bookings: true,
          purchasing: true,
          container_register: true,
          customers: true,
          vehicles: true,
          drivers: true,
          locations: true,
          reports: false,
          settings: false,
        },
        booking_fields: {
          movement: true,
          containers: true,
          freight: false, // 🔒 HIDDEN
          billing: false, // 🔒 HIDDEN
          vouchers: false, // 🔒 HIDDEN
        },
        admin_controls: {
          can_edit_vehicle_ownership: false,
          can_manage_quotations: false,
          can_manage_cashbook: false,
          can_manage_masters: false,
        }
      }
    }));
  };

  // Quick Preset: Full Access (All modules and all fields)
  const applyFullAccessPreset = () => {
    setFormData(prev => ({
      ...prev,
      permissions: {
        modules: {
          dashboard: true,
          inquiries: true,
          bookings: true,
          purchasing: true,
          container_register: true,
          customers: true,
          vehicles: true,
          drivers: true,
          locations: true,
          reports: true,
          settings: true,
        },
        booking_fields: {
          movement: true,
          containers: true,
          freight: true,
          billing: true,
          vouchers: true,
        }
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Employee full name is required.');
      return;
    }
    if (!formData.email.trim()) {
      setError('Valid login email is required.');
      return;
    }
    if (!formData.password || formData.password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        role: formData.role,
        default_office: formData.default_office || null,
        default_office_name: formData.default_office_name || '',
        isActive: formData.isActive,
        permissions: formData.permissions,
        password: formData.password.trim(),
      };

      let res;
      if (isEditMode) {
        res = await userService.updateUser(userToEdit._id, payload);
      } else {
        res = await userService.createUser(payload);
      }

      if (onSuccess) onSuccess(res?.data || res);
      onClose();
    } catch (err) {
      console.error('Error saving user:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to save employee profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="user-modal-overlay" onClick={onClose}>
      <div className="user-modal-card pro-level-modal" onClick={e => e.stopPropagation()}>
        {/* Brand Accent Top Line */}
        <div className="modal-brand-accent-strip" />

        {/* ── MODAL HEADER ── */}
        <div className="user-modal-header">
          <div className="user-modal-title-group">
            <div className="user-modal-icon-badge">
              <Users size={20} />
            </div>
            <div>
              <div className="modal-header-top-tag">
                <span>IDENTITY &amp; ACCESS CONTROL (RBAC)</span>
              </div>
              <h3 className="user-modal-title">
                {isEditMode ? `Edit Staff — ${userToEdit.name}` : 'Add New Staff / Employee'}
              </h3>
              <p className="user-modal-sub">
                Configure account credentials, sidebar page modules, and sensitive Dispatch rates
              </p>
            </div>
          </div>
          <button
            type="button"
            className="user-modal-close-btn"
            onClick={onClose}
            title="Close (Esc)"
          >
            <X size={17} strokeWidth={2.4} />
          </button>
        </div>

        {/* ── ERROR BANNER ── */}
        {error && (
          <div className="user-modal-error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* ── MODAL FORM WRAPPER (PINNED HEADER & DOCKED FOOTER) ── */}
        <form onSubmit={handleSubmit} className="user-modal-form-wrap">
          <div className="user-modal-body pro-modal-scroll">
            {/* Section 1: Basic Credentials Grid */}
          <div className="form-card-section credentials-section">
            <div className="section-label-bar">
              <span className="section-step-pill">01</span>
              <span className="section-step-title">Account Credentials &amp; Role</span>
            </div>

            <div className="pro-form-grid-2">
              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>Employee Full Name</span>
                  <span className="req">*</span>
                </label>
                <div className="pro-input-wrap">
                  <User size={15} className="input-affix-icon" />
                  <input
                    type="text"
                    className="pro-input font-bold"
                    placeholder="e.g. Rahul Sharma"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>Login Email Address</span>
                  <span className="req">*</span>
                </label>
                <div className="pro-input-wrap">
                  <Mail size={15} className="input-affix-icon" />
                  <input
                    type="email"
                    className="pro-input"
                    placeholder="rahul@goyamlogistics.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>Login Password</span>
                  <span className="req">*</span>
                </label>
                <div className="pro-input-wrap">
                  <Lock size={15} className="input-affix-icon" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="pro-input has-action-btn font-mono"
                    placeholder="Min. 6 characters"
                    value={formData.password}
                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    className="input-eye-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>Contact Mobile Number</span>
                </label>
                <div className="pro-input-wrap">
                  <Phone size={15} className="input-affix-icon" />
                  <input
                    type="tel"
                    className="pro-input font-mono"
                    placeholder="9876543210"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="pro-input-group" style={{ gridColumn: 'span 2' }}>
                <label className="pro-input-label">
                  <span>Default Dispatch / Petty Cash Office (Sanand vs Khodiyar)</span>
                </label>
                <div className="pro-input-wrap">
                  <select
                    className="pro-input font-bold"
                    style={{ paddingLeft: '12px' }}
                    value={formData.default_office || ''}
                    onChange={e => {
                      const chosen = offices.find(o => o._id === e.target.value);
                      setFormData({
                        ...formData,
                        default_office: e.target.value,
                        default_office_name: chosen?.name || '',
                      });
                    }}
                  >
                    <option value="">-- Select Default Office (Auto-tags Cash LRs) --</option>
                    {offices.map(o => (
                      <option key={o._id} value={o._id}>
                        {o.name}{o.code ? ` (${o.code})` : ''}{o.city ? ` — ${o.city}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pro Segmented Role Selector */}
              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>System Role Selection <FieldHelp title="User Role" text={FIELD_HELP.user.role} /></span>
                </label>
                <div className="role-selector-pair">
                  <div
                    className={`role-select-tile ${formData.role === 'EMPLOYEE' ? 'is-selected' : ''}`}
                    onClick={() => setFormData({ ...formData, role: 'EMPLOYEE' })}
                  >
                    <div className="role-tile-icon employee-tone">
                      <User size={15} />
                    </div>
                    <div className="role-tile-content">
                      <strong className="role-tile-name">Employee</strong>
                      <span className="role-tile-desc">Configurable Access</span>
                    </div>
                    <span className="role-tile-radio" />
                  </div>

                  <div
                    className={`role-select-tile is-admin ${formData.role === 'ADMIN' ? 'is-selected' : ''}`}
                    onClick={() => setFormData({ ...formData, role: 'ADMIN' })}
                  >
                    <div className="role-tile-icon admin-tone">
                      <Shield size={15} />
                    </div>
                    <div className="role-tile-content">
                      <strong className="role-tile-name">Admin</strong>
                      <span className="role-tile-desc">Universal Access</span>
                    </div>
                    <span className="role-tile-radio" />
                  </div>
                </div>
              </div>

              {/* Pro Status Toggle */}
              <div className="pro-input-group">
                <label className="pro-input-label">
                  <span>Account Login Status</span>
                </label>
                <div className="status-toggle-pair">
                  <button
                    type="button"
                    className={`status-toggle-card active-card ${formData.isActive ? 'is-selected' : ''}`}
                    onClick={() => setFormData({ ...formData, isActive: true })}
                  >
                    <span className="status-live-dot active-dot" />
                    <div className="status-toggle-info">
                      <strong>Active</strong>
                      <span>Login Allowed</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`status-toggle-card suspend-card ${!formData.isActive ? 'is-selected' : ''}`}
                    onClick={() => setFormData({ ...formData, isActive: false })}
                  >
                    <span className="status-live-dot suspend-dot" />
                    <div className="status-toggle-info">
                      <strong>Suspended</strong>
                      <span>Access Blocked</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Admin Bypass Notification Tip */}
            {formData.role === 'ADMIN' && (
              <div className="admin-active-callout">
                <div className="admin-callout-icon">
                  <Shield size={15} />
                </div>
                <div className="admin-callout-body">
                  <strong>Universal Admin Mode Enabled</strong>
                  <p>Administrators bypass all module locks and rate restrictions automatically.</p>
                </div>
              </div>
            )}
          </div>

          {/* Quick Access Presets Toolbar */}
          <div className="presets-bar-pro">
            <div className="presets-bar-left">
              <span className="presets-bolt-icon">
                <Sparkles size={14} />
              </span>
              <div>
                <strong className="presets-bar-title">Quick Permission Presets</strong>
                <span className="presets-bar-subtitle">Apply recommended security configurations with 1-click</span>
              </div>
            </div>
            <div className="presets-bar-actions">
              <button
                type="button"
                onClick={applyDispatchPreset}
                className="btn-preset-action dispatch"
                title="Recommended for fleet dispatchers: All operations allowed, freight and billing rates hidden"
              >
                <Truck size={13} />
                <span>Dispatcher (Hide Rates)</span>
                <span className="preset-chip chip-private">🔒 Rates Protected</span>
              </button>
              <button
                type="button"
                onClick={applyFullAccessPreset}
                className="btn-preset-action full"
                title="Enable all modules and all financial fields"
              >
                <CheckCircle2 size={13} />
                <span>Full Operations</span>
                <span className="preset-chip chip-all">All Active</span>
              </button>
            </div>
          </div>

          {/* Section 2: Module & Sidebar Access (9 Modules) */}
          <div className="form-card-section modules-section">
            <div className="section-label-bar">
              <span className="section-step-pill sec-pill-orange">02</span>
              <div className="section-label-text-wrap">
                <span className="section-step-title">Allowed Modules &amp; Sidebar Pages</span>
                <span className="section-step-sub">Select which functional navigation menus this employee can access</span>
              </div>
              <span className="section-count-badge">
                {activeModulesCount} / 9 Active
              </span>
            </div>

            <div className="modules-pro-grid">
              {MODULES_CONFIG.map(item => {
                const Icon = item.icon;
                const checked = Boolean(formData.permissions?.modules?.[item.key]);
                return (
                  <div
                    key={item.key}
                    className={`module-card-pro ${checked ? 'is-active' : ''}`}
                    onClick={() => handleToggleModule(item.key)}
                  >
                    <div className="module-card-left">
                      <div className="module-icon-tile" style={{ background: item.bg, color: item.color }}>
                        <Icon size={17} />
                      </div>
                      <div className="module-card-info">
                        <span className="module-card-name">{item.label}</span>
                        <span className="module-card-sub">{item.sub}</span>
                      </div>
                    </div>

                    <div className={`module-check-pill ${checked ? 'checked' : ''}`}>
                      {checked ? (
                        <Check size={12} strokeWidth={3.5} />
                      ) : (
                        <span className="module-empty-circle" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Booking & LR Field Visibility (Sensitive Financial Privacy) */}
          <div className="form-card-section privacy-section">
            <div className="section-label-bar">
              <span className="section-step-pill sec-pill-navy">03</span>
              <div className="section-label-text-wrap">
                <span className="section-step-title">Booking &amp; LR Dispatch Privacy &amp; Rates</span>
                <span className="section-step-sub">Control visibility of rates, fuel advances, and invoices inside the Dispatch form</span>
              </div>
              <span className={`section-privacy-badge ${hiddenSensitiveCount > 0 ? 'is-secured' : 'is-open'}`}>
                {hiddenSensitiveCount > 0 ? `🔒 ${hiddenSensitiveCount} Protected` : '🔓 Rates Visible'}
              </span>
            </div>

            <div className="privacy-fields-pro-grid">
              {SENSITIVE_FIELDS_CONFIG.map(f => {
                const Icon = f.icon;
                const checked = Boolean(formData.permissions?.booking_fields?.[f.key]);

                return (
                  <div
                    key={f.key}
                    className={`privacy-field-card ${checked ? 'is-visible' : 'is-locked'} ${f.sensitive ? 'has-financial-tag' : ''}`}
                    onClick={() => handleToggleBookingField(f.key)}
                  >
                    <div className="privacy-card-header">
                      <div className="privacy-icon-box">
                        <Icon size={16} />
                      </div>
                      <div className="privacy-status-pill">
                        {checked ? (
                          <span className="privacy-tag-open">
                            <Unlock size={10} />
                            <span>ACCESSIBLE</span>
                          </span>
                        ) : (
                          <span className="privacy-tag-locked">
                            <Lock size={10} />
                            <span>🔒 HIDDEN FROM STAFF</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="privacy-card-body">
                      <strong className="privacy-field-name">{f.title}</strong>
                      <span className="privacy-field-sub">{f.sub}</span>
                    </div>

                    <div className="privacy-card-footer">
                      <span className="privacy-switch-label">
                        {checked ? 'Visible in Dispatch Console' : 'Strictly Hidden & Redacted'}
                      </span>
                      <div className={`pro-switch-toggle ${checked ? 'is-on' : 'is-off'}`}>
                        <span className="pro-switch-knob" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 4: Protected Admin Controls */}
          <div className="form-card-section privacy-section" style={{ marginTop: '12px' }}>
            <div className="section-label-bar">
              <span className="section-step-pill sec-pill-navy">04</span>
              <div className="section-label-text-wrap">
                <span className="section-step-title">Protected Admin Controls (Master Locks)</span>
                <span className="section-step-sub">Keep off for regular LR operators so Fleet Ownership, Rate Cards &amp; Cash Top-ups stay protected</span>
              </div>
            </div>
            <div className="modules-pro-grid">
              {ADMIN_CONTROLS_CONFIG.map(ctrl => {
                const checked = Boolean(formData.permissions?.admin_controls?.[ctrl.key]);
                return (
                  <div
                    key={ctrl.key}
                    className={`module-card-pro ${checked ? 'is-active' : ''}`}
                    onClick={() => handleToggleAdminControl(ctrl.key)}
                  >
                    <div className="module-card-left">
                      <div className="module-icon-tile" style={{ background: checked ? '#FEF3C7' : '#F1F5F9', color: checked ? '#B45309' : '#64748B' }}>
                        <Shield size={16} />
                      </div>
                      <div className="module-card-info">
                        <span className="module-card-name">{ctrl.title}</span>
                        <span className="module-card-sub">{ctrl.sub}</span>
                      </div>
                    </div>
                    <div className={`module-check-pill ${checked ? 'checked' : ''}`}>
                      {checked ? <Check size={12} strokeWidth={3.5} /> : <span className="module-empty-circle" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── MODAL ACTIONS FOOTER DOCK (PINNED AT BOTTOM) ── */}
        <div className="user-modal-footer-dock">
            <div className="footer-dock-left">
              <span className="dock-stat-pill">
                <Layers size={13} />
                <span><strong>{activeModulesCount}</strong> of 9 Modules Allowed</span>
              </span>
              {hiddenSensitiveCount > 0 ? (
                <span className="dock-stat-pill is-shielded">
                  <Lock size={12} />
                  <span><strong>{hiddenSensitiveCount}</strong> Financial Sections Protected</span>
                </span>
              ) : (
                <span className="dock-stat-pill is-open">
                  <Unlock size={12} />
                  <span>Full Financial View</span>
                </span>
              )}
            </div>

            <div className="footer-dock-actions">
              <button
                type="button"
                className="btn-dock-cancel"
                onClick={onClose}
                disabled={submitting}
              >
                <span>Cancel</span>
                <kbd className="console-kbd-mini">Esc</kbd>
              </button>
              <button
                type="submit"
                className="btn-dock-save"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <span className="spinner-mini" />
                    <span>Saving Employee...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>{isEditMode ? 'Update Employee Profile' : 'Save Employee Profile'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserFormModal;
