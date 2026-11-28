import React, { useState, useEffect, useCallback } from 'react';
import {
  ShoppingCart,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Receipt
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import purchaseService from '../../services/purchase.service';
import { useAuth } from '../../context/AuthContext';
import { getFinancialYearOptions } from '../../utils/financialYear';
import PurchaseFormModal from './PurchaseFormModal';
import '../bookings/booking.css';
import '../opsModules.css';

const PAYMENT_PILLS = ['ALL', 'Pending', 'Partial', 'Paid'];
const CATEGORIES = [
  'Spare Parts',
  'Tyres & Tubes',
  'Diesel & Fuel',
  'Fleet Maintenance',
  'Office Supplies',
  'Logistics Equipment',
  'Other',
];

export const PurchasingPage = () => {
  const { activeCompany } = useAuth();

  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    totalCount: 0,
    totalSpend: 0,
    paidTotal: 0,
    pendingTotal: 0,
    pendingCount: 0,
  });

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedPayment, setSelectedPayment] = useState('ALL');
  const [selectedFinYear, setSelectedFinYear] = useState('ALL');

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        company: activeCompany?._id,
        category: selectedCategory === 'ALL' ? undefined : selectedCategory,
        payment_status: selectedPayment === 'ALL' ? undefined : selectedPayment,
        financial_year: selectedFinYear === 'ALL' ? undefined : selectedFinYear,
        search: debouncedSearch.trim() || undefined,
      };
      const [listRes, statsRes] = await Promise.all([
        purchaseService.getPurchases(params),
        purchaseService.getPurchaseStats({ company: activeCompany?._id }).catch(() => null),
      ]);
      setPurchases(Array.isArray(listRes?.data) ? listRes.data : []);
      if (statsRes?.data) {
        setStats(statsRes.data);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load purchases.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, selectedCategory, selectedPayment, selectedFinYear, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete purchase bill ${p.purchase_no}?`)) return;
    try {
      await purchaseService.deletePurchase(p._id);
      loadData();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to delete purchase.');
    }
  };

  return (
    <AppLayout title="Purchasing Management" breadcrumb="Operations / Purchasing">
      <div className="bookings-page-shell">
        <div className="bookings-action-header">
          <div className="header-meta-left">
            <div className="bookings-header-icon-box" style={{ background: '#FFF7ED', color: '#EA580C' }}>
              <ShoppingCart size={24} />
            </div>
            <div>
              <div className="bookings-header-breadcrumb">
                <span className="crumb-root">Operations</span>
                <span className="crumb-sep">/</span>
                <span className="crumb-badge">Purchasing</span>
              </div>
              <div className="bookings-header-title-row">
                <h1 className="bookings-header-title">Purchasing Management</h1>
                <span className="bookings-count-pill font-mono">{stats.totalCount || purchases.length} Bills</span>
              </div>
              <p className="bookings-header-subtitle">
                Vendor Procurement, Spare Parts, Tyres, Fleet Bills &amp; Payables &bull; {activeCompany?.name || 'All Companies'}
              </p>
            </div>
          </div>

          <div className="header-actions-right">
            <button type="button" className="btn-refresh-bookings" onClick={loadData} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="btn-primary-new-booking"
              onClick={() => {
                setEditingPurchase(null);
                setIsFormOpen(true);
              }}
            >
              <Plus size={16} />
              <span>New Purchase</span>
            </button>
          </div>
        </div>

        {/* KPI Ribbon */}
        <div className="bookings-kpi-ribbon">
          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-orange"><ShoppingCart size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Bills</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">{stats.totalCount}</h3></div>
              <span className="kpi-footer-sub">Open Payables: {stats.pendingCount} Bills</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill icon-blue"><Receipt size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Total Procurement Spend</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">₹{(stats.totalSpend || 0).toLocaleString('en-IN')}</h3></div>
              <span className="kpi-footer-sub">Incl. GST</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#ECFDF5', color: '#059669' }}><CheckCircle2 size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Paid Settled</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">₹{(stats.paidTotal || 0).toLocaleString('en-IN')}</h3></div>
              <span className="kpi-footer-sub">Vendor Payments Cleared</span>
            </div>
          </div>

          <div className="bookings-kpi-card">
            <div className="kpi-icon-pill" style={{ background: '#FEF2F2', color: '#DC2626' }}><Clock size={22} /></div>
            <div className="kpi-content">
              <span className="kpi-caption">Balance Payable</span>
              <div className="kpi-num-row"><h3 className="kpi-main-num font-mono">₹{(stats.pendingTotal || 0).toLocaleString('en-IN')}</h3></div>
              <span className="kpi-footer-sub">Pending Vendor Dues</span>
            </div>
          </div>
        </div>

        {/* Filter Dock */}
        <div className="bookings-toolbar-card">
          <div className="search-input-wrapper">
            <Search size={17} className="search-icon" />
            <input
              type="text"
              className="bookings-search-input"
              placeholder="Search Purchase #, Vendor, Bill #, Vehicle #, Item..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button type="button" className="btn-clear-search" onClick={() => setSearchTerm('')}>
                Clear
              </button>
            )}
          </div>

          <select
            className="ops-filter-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            className="ops-filter-select font-mono"
            value={selectedFinYear}
            onChange={(e) => setSelectedFinYear(e.target.value)}
          >
            <option value="ALL">All FY</option>
            {getFinancialYearOptions(selectedFinYear === 'ALL' ? '' : selectedFinYear).map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <div className="status-filter-pills">
            {PAYMENT_PILLS.map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill-btn ${selectedPayment === st ? 'active' : ''}`}
                onClick={() => setSelectedPayment(st)}
              >
                {st === 'ALL' ? 'All Payments' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Data Table */}
        <div className="bookings-table-card">
          {error && (
            <div className="ops-error-banner" style={{ margin: '14px' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="table-responsive-wrapper">
            <table className="bookings-data-table">
              <thead>
                <tr>
                  <th>Purchase # &amp; Date</th>
                  <th>Vendor &amp; Bill Ref</th>
                  <th>Category &amp; Items</th>
                  <th>Total (₹)</th>
                  <th>Paid / Balance (₹)</th>
                  <th>Payment Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#94A3B8' }}>
                      Loading purchase bills...
                    </td>
                  </tr>
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#64748B' }}>
                      No purchase records found. Click <strong>+ New Purchase</strong> to add a vendor bill.
                    </td>
                  </tr>
                ) : (
                  purchases.map((p) => (
                    <tr key={p._id} className="booking-row">
                      <td>
                        <div className="font-mono font-bold" style={{ color: '#0C3866' }}>{p.purchase_no}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '2px' }}>
                          {p.purchase_date ? new Date(p.purchase_date).toLocaleDateString('en-IN') : ''} &bull; FY {p.financial_year}
                        </div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 700, color: '#0F172A' }}>{p.vendor_name}</div>
                        <div className="font-mono" style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '2px' }}>
                          {p.bill_no ? `Bill: ${p.bill_no}` : 'No Bill #'}
                          {p.vehicle_number ? ` • Truck: ${p.vehicle_number}` : ''}
                        </div>
                      </td>

                      <td>
                        <span className="ops-status-pill is-purple">{p.category}</span>
                        <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '4px' }}>
                          {Array.isArray(p.items) && p.items.length > 0
                            ? p.items.map((it) => `${it.item_name} (${it.quantity} ${it.unit})`).join(', ')
                            : 'General Purchase'}
                        </div>
                      </td>

                      <td className="font-mono font-bold" style={{ color: '#0F172A', fontSize: '0.88rem' }}>
                        ₹{(Number(p.total_amount) || 0).toLocaleString('en-IN')}
                      </td>

                      <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                        <div style={{ color: '#059669', fontWeight: 700 }}>Paid: ₹{(Number(p.paid_amount) || 0).toLocaleString('en-IN')}</div>
                        <div style={{ color: (p.balance_amount || 0) > 0 ? '#DC2626' : '#64748B', marginTop: '2px' }}>
                          Bal: ₹{(Number(p.balance_amount) || 0).toLocaleString('en-IN')}
                        </div>
                      </td>

                      <td>
                        <span className={`ops-status-pill ${p.payment_status === 'Paid' ? 'is-green' : p.payment_status === 'Partial' ? 'is-amber' : 'is-red'}`}>
                          {p.payment_status}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            className="ops-action-btn is-primary"
                            title="Edit Purchase"
                            onClick={() => {
                              setEditingPurchase(p);
                              setIsFormOpen(true);
                            }}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="ops-action-btn is-danger"
                            title="Delete Purchase"
                            onClick={() => handleDelete(p)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <PurchaseFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingPurchase={editingPurchase}
        onSaved={loadData}
      />
    </AppLayout>
  );
};

export default PurchasingPage;

