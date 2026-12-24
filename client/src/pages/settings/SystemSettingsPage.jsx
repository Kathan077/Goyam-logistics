import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Save,
  RefreshCw,
  Trash2,
  ShieldAlert,
  Archive,
  Hash,
  Bell,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import settingService from '../../services/setting.service';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
import '../bookings/booking.css';
import '../opsModules.css';

export const SystemSettingsPage = () => {
  const { isAdmin } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [form, setForm] = useState({
    retention_days: 45,
    booking_prefix: 'BK',
    lr_prefix: 'LR',
    yearly_sequence_reset: true,
    duplicate_ref_mode: 'WARN',
    expired_doc_action: 'WARN',
    cutoff_alert_hours: 48,
    doc_expiry_alert_days: 30,
  });

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await settingService.getSettings();
      const s = res?.data || {};
      setForm({
        retention_days: s.retention_days ?? 45,
        booking_prefix: s.booking_prefix || 'BK',
        lr_prefix: s.lr_prefix || 'LR',
        yearly_sequence_reset: s.yearly_sequence_reset !== false,
        duplicate_ref_mode: s.duplicate_ref_mode || 'WARN',
        expired_doc_action: s.expired_doc_action || 'WARN',
        cutoff_alert_hours: s.cutoff_alert_hours ?? 48,
        doc_expiry_alert_days: s.doc_expiry_alert_days ?? 30,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load system settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      setSaving(true);
      setErrorMsg('');
      setSuccessMsg('');
      const payload = {
        retention_days: Number(form.retention_days),
        booking_prefix: form.booking_prefix.trim().toUpperCase(),
        lr_prefix: form.lr_prefix.trim().toUpperCase(),
        yearly_sequence_reset: Boolean(form.yearly_sequence_reset),
        duplicate_ref_mode: form.duplicate_ref_mode,
        expired_doc_action: form.expired_doc_action,
        cutoff_alert_hours: Number(form.cutoff_alert_hours),
        doc_expiry_alert_days: Number(form.doc_expiry_alert_days),
      };
      const res = await settingService.updateSettings(payload);
      if (res?.data) {
        setForm((prev) => ({ ...prev, ...res.data }));
      }
      setSuccessMsg('System settings saved successfully.');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunPurge = async () => {
    if (!isAdmin) return;
    try {
      setPurging(true);
      setErrorMsg('');
      setSuccessMsg('');
      const res = await settingService.triggerPurge();
      const purgedCount = res?.data?.purged_count ?? res?.data?.purgedCount ?? 0;
      setSuccessMsg(
        `Container retention purge completed. ${purgedCount} expired register record(s) removed.`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to run manual purge.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <AppLayout>
      <div className="bookings-page-shell">
        <div className="bookings-action-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div className="bookings-header-icon-box">
              <Settings size={22} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span>Administration</span>
                <span className="bc-sep">/</span>
                <span className="bc-current">System Settings</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">ERP Governance & Retention Policy</h1>
                <span className="bookings-count-pill">
                  {isAdmin ? 'Admin Control' : 'Read-Only'}
                </span>
              </div>
              <p className="bookings-header-subtitle">
                Configure container retention window (30–60 days), numbering prefixes & compliance rules
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button type="button" className="btn-refresh-bookings" onClick={loadSettings}>
              <RefreshCw size={15} />
              <span>Reload</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                className="btn-refresh-bookings"
                onClick={handleRunPurge}
                disabled={purging || loading}
              >
                <Trash2 size={15} />
                <span>{purging ? 'Purging...' : 'Run Purge Now'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange">
              <Archive size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Retention Window</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">{form.retention_days} Days</span>
              </div>
              <span className="kpi-footer-sub">Allowed: 30 – 60 days</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue">
              <Hash size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Numbering Prefixes</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">
                  {form.booking_prefix} / {form.lr_prefix}
                </span>
              </div>
              <span className="kpi-footer-sub">
                {form.yearly_sequence_reset ? 'Yearly FY reset ON' : 'Continuous sequence'}
              </span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-amber">
              <ShieldAlert size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Compliance Guard</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">
                  {form.duplicate_ref_mode} / {form.expired_doc_action}
                </span>
              </div>
              <span className="kpi-footer-sub">Dup Ref / Expired Doc</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-emerald">
              <Bell size={20} />
            </div>
            <div className="kpi-content">
              <span className="kpi-caption">Alert Windows</span>
              <div className="kpi-num-row">
                <span className="kpi-main-num">
                  {form.cutoff_alert_hours}h / {form.doc_expiry_alert_days}d
                </span>
              </div>
              <span className="kpi-footer-sub">Cutoff / Doc expiry</span>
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

        <div className="bookings-table-card" style={{ padding: '24px' }}>
          {loading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
              Loading system settings...
            </div>
          ) : (
            <form onSubmit={handleSave}>
              <div
                className="ops-section-box"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}
              >
                <div>
                  <label className="ops-label"><span>Container Register Retention Days (30–60) * <FieldHelp title="Retention Window" text={FIELD_HELP.settings.retentionDefault} /></span></label>
                  <input
                    className="ops-input"
                    type="number"
                    min="30"
                    max="60"
                    required
                    disabled={!isAdmin}
                    value={form.retention_days}
                    onChange={(e) => setForm({ ...form, retention_days: e.target.value })}
                  />
                </div>

                <div>
                  <label className="ops-label"><span>Booking Sequence Prefix (1–6 chars) * <FieldHelp title="Booking Prefix" text={FIELD_HELP.settings.prefixes} /></span></label>
                  <input
                    className="ops-input"
                    type="text"
                    maxLength={6}
                    required
                    disabled={!isAdmin}
                    value={form.booking_prefix}
                    onChange={(e) =>
                      setForm({ ...form, booking_prefix: e.target.value.toUpperCase() })
                    }
                  />
                </div>

                <div>
                  <label className="ops-label"><span>LR Sequence Prefix (1–6 chars) * <FieldHelp title="LR Prefix" text={FIELD_HELP.settings.prefixes} /></span></label>
                  <input
                    className="ops-input"
                    type="text"
                    maxLength={6}
                    required
                    disabled={!isAdmin}
                    value={form.lr_prefix}
                    onChange={(e) =>
                      setForm({ ...form, lr_prefix: e.target.value.toUpperCase() })
                    }
                  />
                </div>

                <div>
                  <label className="ops-label">FY Sequence Reset Mode</label>
                  <select
                    className="ops-select"
                    disabled={!isAdmin}
                    value={form.yearly_sequence_reset ? 'true' : 'false'}
                    onChange={(e) =>
                      setForm({ ...form, yearly_sequence_reset: e.target.value === 'true' })
                    }
                  >
                    <option value="true">Reset Sequence Each Financial Year (Apr–Mar)</option>
                    <option value="false">Continuous Lifetime Sequence</option>
                  </select>
                </div>

                <div>
                  <label className="ops-label">Duplicate Booking Ref Handling</label>
                  <select
                    className="ops-select"
                    disabled={!isAdmin}
                    value={form.duplicate_ref_mode}
                    onChange={(e) => setForm({ ...form, duplicate_ref_mode: e.target.value })}
                  >
                    <option value="WARN">WARN — Allow with warning notice</option>
                    <option value="BLOCK">BLOCK — Reject duplicate line booking ref</option>
                  </select>
                </div>

                <div>
                  <label className="ops-label">Expired Driver / Vehicle Document Guard</label>
                  <select
                    className="ops-select"
                    disabled={!isAdmin}
                    value={form.expired_doc_action}
                    onChange={(e) => setForm({ ...form, expired_doc_action: e.target.value })}
                  >
                    <option value="WARN">WARN — Warn dispatcher on LR creation</option>
                    <option value="BLOCK">BLOCK — Prevent dispatch with expired docs</option>
                  </select>
                </div>

                <div>
                  <label className="ops-label">Vessel Cutoff Alert Threshold (Hours: 1–168)</label>
                  <input
                    className="ops-input"
                    type="number"
                    min="1"
                    max="168"
                    required
                    disabled={!isAdmin}
                    value={form.cutoff_alert_hours}
                    onChange={(e) => setForm({ ...form, cutoff_alert_hours: e.target.value })}
                  />
                </div>

                <div>
                  <label className="ops-label">Document Expiry Warning Lead Time (Days: 1–90)</label>
                  <input
                    className="ops-input"
                    type="number"
                    min="1"
                    max="90"
                    required
                    disabled={!isAdmin}
                    value={form.doc_expiry_alert_days}
                    onChange={(e) => setForm({ ...form, doc_expiry_alert_days: e.target.value })}
                  />
                </div>
              </div>

              {isAdmin ? (
                <div
                  style={{
                    marginTop: '20px',
                    display: 'flex',
                    justifyContent: 'flex-end',
                  }}
                >
                  <button type="submit" className="ops-btn-primary" disabled={saving}>
                    <Save size={16} />
                    <span>{saving ? 'Saving Policy...' : 'Save System Settings'}</span>
                  </button>
                </div>
              ) : (
                <div style={{ marginTop: '16px', fontSize: '13px', color: '#64748b' }}>
                  Only administrators can modify system policies or trigger container retention purges.
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default SystemSettingsPage;
