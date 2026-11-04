import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  User,
  Plus,
  Search,
  RefreshCw,
  Shield,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit2,
  Trash2,
  Key,
  Lock,
  Layers,
  Phone,
  Mail,
  DollarSign,
  Truck
} from 'lucide-react';
import AppLayout from '../../components/layout/AppLayout';
import userService from '../../services/user.service';
import UserFormModal from './UserFormModal';
import { useAuth } from '../../context/AuthContext';
import './users.css';

export const UsersPage = () => {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await userService.getUsers({
        search: searchTerm.trim() || undefined,
        role: selectedRole !== 'ALL' ? selectedRole : undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
      });

      const list = res?.data || res || [];
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load users:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedRole, selectedStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  // Handle Add New Employee
  const handleOpenAddModal = () => {
    setUserToEdit(null);
    setIsModalOpen(true);
  };

  // Handle Edit Employee
  const handleOpenEditModal = (u) => {
    setUserToEdit(u);
    setIsModalOpen(true);
  };

  // Handle Toggle Active/Suspend
  const handleToggleStatus = async (u) => {
    const action = u.isActive ? 'suspend' : 'activate';
    if (!window.confirm(`Are you sure you want to ${action} ${u.name}?`)) return;

    try {
      await userService.toggleUserStatus(u._id);
      loadUsers();
    } catch (err) {
      alert('Error updating user status: ' + (err?.response?.data?.message || err.message));
    }
  };

  // Handle Admin Reset Password
  const handleResetPassword = async (u) => {
    const newPass = window.prompt(`Enter new password for ${u.name} (Min. 6 characters):`);
    if (!newPass) return;
    if (newPass.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }

    try {
      await userService.resetPassword(u._id, newPass);
      alert(`Password successfully updated for ${u.name}.`);
    } catch (err) {
      alert('Failed to reset password: ' + (err?.response?.data?.message || err.message));
    }
  };

  // Handle Delete User
  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Permanently delete employee account for ${u.name}? This action cannot be undone.`)) return;

    try {
      await userService.deleteUser(u._id);
      loadUsers();
    } catch (err) {
      alert('Failed to delete user: ' + (err?.response?.data?.message || err.message));
    }
  };

  // KPI Metrics
  const stats = useMemo(() => {
    let total = users.length;
    let active = 0;
    let suspended = 0;
    let admins = 0;

    users.forEach(u => {
      if (u.isActive) active++;
      else suspended++;
      if (u.role === 'ADMIN') admins++;
    });

    return { total, active, suspended, admins };
  }, [users]);

  return (
    <AppLayout
      title="Staff & User Management"
      breadcrumb="System / Users & Permissions"
    >
      <div className="users-page-container">
        {/* ── TOP ACTION HEADER BAR ── */}
        <div className="users-action-header">
          <div className="users-header-left">
            <div className="users-header-icon-box">
              <Users size={24} />
            </div>
            <div>
              <div className="users-header-breadcrumb">
                <span>System Administration</span>
                <span>/</span>
                <span>Access Control</span>
              </div>
              <div className="users-header-title-row">
                <h1 className="users-header-title">Staff &amp; User Directory</h1>
                <span className="users-count-pill font-mono">
                  {stats.total} Total Staff
                </span>
              </div>
              <p className="users-header-subtitle">
                Manage company employees, assign sidebar modules, and control Booking &amp; LR financial field visibility
              </p>
            </div>
          </div>

          <div className="users-header-right">
            <button
              type="button"
              className="btn-refresh-users"
              onClick={loadUsers}
              disabled={loading}
              title="Refresh employee records"
            >
              <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              className="btn-primary-new-user"
              onClick={handleOpenAddModal}
            >
              <Plus size={18} />
              <span>Add New Employee</span>
            </button>
          </div>
        </div>

        {/* ── KPI METRICS RIBBON ── */}
        <div className="users-kpi-grid">
          <div className="user-kpi-card">
            <div className="user-kpi-icon orange">
              <Users size={22} />
            </div>
            <div className="user-kpi-info">
              <span className="user-kpi-lbl">Total Staff</span>
              <h3 className="user-kpi-val">{stats.total}</h3>
            </div>
          </div>

          <div className="user-kpi-card">
            <div className="user-kpi-icon green">
              <CheckCircle2 size={22} />
            </div>
            <div className="user-kpi-info">
              <span className="user-kpi-lbl">Active Logins</span>
              <h3 className="user-kpi-val">{stats.active}</h3>
            </div>
          </div>

          <div className="user-kpi-card">
            <div className="user-kpi-icon navy">
              <Shield size={22} />
            </div>
            <div className="user-kpi-info">
              <span className="user-kpi-lbl">Admins</span>
              <h3 className="user-kpi-val">{stats.admins}</h3>
            </div>
          </div>

          <div className="user-kpi-card">
            <div className="user-kpi-icon slate">
              <AlertCircle size={22} />
            </div>
            <div className="user-kpi-info">
              <span className="user-kpi-lbl">Suspended</span>
              <h3 className="user-kpi-val">{stats.suspended}</h3>
            </div>
          </div>
        </div>

        {/* ── TOOLBAR & SEARCH ── */}
        <div className="users-toolbar-card">
          <div className="users-search-box">
            <Search size={16} color="#64748B" />
            <input
              type="text"
              className="users-search-input"
              placeholder="Search employee by name, email, or mobile..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: '#64748B' }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="users-filter-pills">
            {['ALL', 'ADMIN', 'EMPLOYEE'].map(r => (
              <button
                key={r}
                type="button"
                className={`filter-pill ${selectedRole === r ? 'active' : ''}`}
                onClick={() => setSelectedRole(r)}
              >
                {r === 'ALL' ? 'All Roles' : r}
              </button>
            ))}

            {['ALL', 'Active', 'Inactive'].map(s => (
              <button
                key={s}
                type="button"
                className={`filter-pill ${selectedStatus === s ? 'active' : ''}`}
                onClick={() => setSelectedStatus(s)}
              >
                {s === 'ALL' ? 'All Status' : s}
              </button>
            ))}
          </div>
        </div>

        {/* ── ERROR BANNER ── */}
        {error && (
          <div style={{ padding: '12px 18px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#DC2626', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
            <button type="button" onClick={loadUsers} style={{ marginLeft: 'auto', background: '#DC2626', color: '#FFF', border: 'none', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer' }}>Retry</button>
          </div>
        )}

        {/* ── EMPLOYEE CARDS GRID ── */}
        {loading && users.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '50px 0', color: '#64748B' }}>
            <RefreshCw size={24} className="spin-icon" style={{ margin: '0 auto 10px auto' }} />
            <p>Loading company employees...</p>
          </div>
        ) : users.length === 0 ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '16px', padding: '40px', textAlign: 'center' }}>
            <Users size={36} color="#94A3B8" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', margin: 0 }}>No Employees Found</h3>
            <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px' }}>
              {searchTerm ? 'No staff matched your search filter.' : 'Click "Add New Employee" to register your first staff account.'}
            </p>
          </div>
        ) : (
          <div className="users-cards-grid">
            {users.map(u => {
              const isAdmin = u.role === 'ADMIN';
              const bf = u.permissions?.booking_fields || {};

              return (
                <div key={u._id} className="employee-card">
                  {/* Card Header: Avatar, Name, Role & Status */}
                  <div className="employee-card-header">
                    <div className="employee-profile-wrap">
                      <div className={`employee-avatar ${isAdmin ? 'admin-avatar' : ''}`}>
                        {u.name ? u.name.slice(0, 2).toUpperCase() : 'EM'}
                      </div>
                      <div className="employee-name-row">
                        <h4 className="employee-name">{u.name}</h4>
                        <span className="employee-email">{u.email}</span>
                        {u.phone && (
                          <span style={{ fontSize: '11px', color: '#475569', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Phone size={10} />
                            <span>{u.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="employee-badges">
                      <span className={`role-badge ${isAdmin ? 'admin' : 'employee'}`}>
                        {isAdmin ? 'ADMIN' : 'EMPLOYEE'}
                      </span>
                      <span className={`status-badge ${u.isActive ? 'active' : 'inactive'}`}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: u.isActive ? '#16A34A' : '#94A3B8' }} />
                        <span>{u.isActive ? 'Active' : 'Suspended'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Card Body: Module and Field Permissions Summary */}
                  <div className="employee-card-body">
                    <div>
                      <span className="perm-section-label">Allowed Modules</span>
                      <div className="perm-tags-list" style={{ marginTop: '4px' }}>
                        {isAdmin ? (
                          <span className="perm-tag tag-allowed">🌟 Universal Access (All Modules)</span>
                        ) : (
                          <>
                            {u.permissions?.modules?.dashboard && <span className="perm-tag">Dashboard</span>}
                            {u.permissions?.modules?.bookings && <span className="perm-tag tag-allowed">Booking &amp; LR</span>}
                            {u.permissions?.modules?.container_register && <span className="perm-tag">Containers</span>}
                            {u.permissions?.modules?.customers && <span className="perm-tag">Customers</span>}
                            {u.permissions?.modules?.vehicles && <span className="perm-tag">Vehicles</span>}
                            {u.permissions?.modules?.drivers && <span className="perm-tag">Drivers</span>}
                            {u.permissions?.modules?.locations && <span className="perm-tag">Locations</span>}
                            {u.permissions?.modules?.reports && <span className="perm-tag tag-allowed">Reports</span>}
                          </>
                        )}
                      </div>
                    </div>

                    <div>
                      <span className="perm-section-label">Booking &amp; LR Field Visibility</span>
                      <div className="perm-tags-list" style={{ marginTop: '4px' }}>
                        {isAdmin ? (
                          <span className="perm-tag tag-allowed">All 5 Sections Visible (Financials &amp; Billing)</span>
                        ) : (
                          <>
                            <span className="perm-tag tag-allowed">Movement: Show</span>
                            <span className="perm-tag tag-allowed">Containers: Show</span>
                            <span className={`perm-tag ${bf.freight ? 'tag-allowed' : 'tag-hidden'}`}>
                              {bf.freight ? 'Freight: Show' : '🔒 Freight: Hidden'}
                            </span>
                            <span className={`perm-tag ${bf.billing ? 'tag-allowed' : 'tag-hidden'}`}>
                              {bf.billing ? 'Billing: Show' : '🔒 Billing: Hidden'}
                            </span>
                            <span className={`perm-tag ${bf.vouchers ? 'tag-allowed' : 'tag-hidden'}`}>
                              {bf.vouchers ? 'Vouchers: Show' : '🔒 Vouchers: Hidden'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Action Controls */}
                  <div className="employee-card-footer">
                    <button
                      type="button"
                      className="btn-card-action btn-edit"
                      onClick={() => handleOpenEditModal(u)}
                      title="Edit employee and permissions"
                    >
                      <Edit2 size={13} />
                      <span>Edit Access</span>
                    </button>

                    <button
                      type="button"
                      className="btn-card-action"
                      onClick={() => handleResetPassword(u)}
                      title="Set new password for this employee"
                    >
                      <Key size={13} />
                      <span>Reset Pass</span>
                    </button>

                    <button
                      type="button"
                      className={`btn-card-action ${u.isActive ? 'btn-danger' : ''}`}
                      onClick={() => handleToggleStatus(u)}
                      title={u.isActive ? 'Suspend account' : 'Re-activate account'}
                      disabled={currentUser?._id === u._id}
                    >
                      <span>{u.isActive ? 'Suspend' : 'Activate'}</span>
                    </button>

                    {currentUser?._id !== u._id && (
                      <button
                        type="button"
                        className="btn-card-action btn-danger"
                        onClick={() => handleDeleteUser(u)}
                        title="Delete user"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── USER FORM MODAL ── */}
        <UserFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          userToEdit={userToEdit}
          onSuccess={() => loadUsers()}
        />
      </div>
    </AppLayout>
  );
};

export default UsersPage;
