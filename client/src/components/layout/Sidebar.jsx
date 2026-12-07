import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  FileText,
  ShoppingCart,
  Boxes,
  Users,
  Building2,
  Truck,
  MapPin,
  Route,
  Fuel,
  Receipt,
  TrendingUp,
  Settings,
  Shield,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './sidebar.css';

export const Sidebar = ({ isOpen, onClose, isCollapsed = false, onToggleCollapse }) => {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const navItems = [
    {
      section: 'OPERATIONS',
      items: [
        { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, moduleKey: 'dashboard' },
        { name: 'Inquiries', path: '/inquiries', icon: ClipboardList, badge: 'CHA/Fwd', moduleKey: 'inquiries' },
        { name: 'Bookings', path: '/bookings', icon: Package, badge: 'Live', moduleKey: 'bookings' },
        { name: 'Lorry Receipts (LR)', path: '/lrs', icon: FileText, badge: 'Trips', moduleKey: 'bookings' },
        { name: 'Purchasing', path: '/purchasing', icon: ShoppingCart, badge: 'Bills', moduleKey: 'purchasing' },
        { name: 'Container Register', path: '/container-register', icon: Boxes, moduleKey: 'container_register' },
      ]
    },
    {
      section: 'DIRECTORY & FLEET',
      items: [
        { name: 'Customers', path: '/masters/customers', icon: Users, moduleKey: 'customers' },
        { name: 'Consignors / Consignees', path: '/masters/consignors', icon: Building2, moduleKey: 'customers' },
        { name: 'Vehicles', path: '/masters/vehicles', icon: Truck, moduleKey: 'vehicles' },
        { name: 'Drivers', path: '/drivers', icon: ShieldCheck, moduleKey: 'drivers' },
        { name: 'Routes & Locations', path: '/masters/locations', icon: Route, moduleKey: 'locations' },
        { name: 'Fuel Pumps', path: '/masters/fuel-pumps', icon: Fuel, moduleKey: 'locations' },
        { name: 'Charge Heads', path: '/masters/charges', icon: Receipt, moduleKey: 'settings' },
      ]
    },
    {
      section: 'ANALYTICS & SYSTEM',
      items: [
        { name: 'Reports', path: '/reports', icon: TrendingUp, moduleKey: 'reports' },
        { name: 'Settings', path: '/settings', icon: Settings, moduleKey: 'settings' },
        { name: 'Users & Staff', path: '/users', icon: Shield, adminOnly: true },
      ]
    }
  ];

  // Filter items dynamically according to role & module permissions
  const visibleNavGroups = navItems
    .map(group => ({
      ...group,
      items: group.items.filter(item => {
        if (item.adminOnly) return isAdmin;
        if (isAdmin) return true;
        if (item.moduleKey) return user?.permissions?.modules?.[item.moduleKey] !== false;
        return true;
      })
    }))
    .filter(group => group.items.length > 0);

  return (
    <>
      <aside className={`app-sidebar ${isOpen ? 'open' : ''} ${isCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-glass-panel">
          {/* Brand Header — Perfectly Centered Logo & Collapse Control */}
          <div className="sidebar-brand-header">
            <NavLink
              to="/dashboard"
              className="sidebar-brand-link"
              title="Goyam Logistics Control Tower"
              onClick={() => onClose && onClose()}
            >
              <img
                src="/logo/GOYAM_LOGISTICS_LOGO_page-0001-removebg-preview.png"
                alt="Goyam Logistics"
                className="sidebar-brand-logo"
              />
            </NavLink>

            {/* Desktop Collapse / Expand Toggle Button */}
            {onToggleCollapse && (
              <button
                type="button"
                className="sidebar-collapse-btn"
                onClick={onToggleCollapse}
                title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {isCollapsed ? (
                  <ChevronRight size={15} strokeWidth={2.4} />
                ) : (
                  <ChevronLeft size={15} strokeWidth={2.4} />
                )}
              </button>
            )}

            {/* Mobile Close Button */}
            {onClose && (
              <button
                type="button"
                className="mobile-close-btn"
                onClick={onClose}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Navigation Items (Scrollable Viewport) */}
          <nav className="sidebar-nav-scroll">
            {visibleNavGroups.map((group) => (
              <div key={group.section} className="sidebar-group">
                <div className="sidebar-section-label" title={group.section}>
                  {!isCollapsed ? (
                    <>
                      <span className="section-label-text">{group.section}</span>
                      <span className="section-label-line" />
                    </>
                  ) : (
                    <span className="collapsed-section-divider" />
                  )}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      title={item.name}
                      data-tooltip={item.name}
                      className={({ isActive }) =>
                        `sidebar-nav-link ${isActive ? 'active' : ''}`
                      }
                      onClick={() => onClose && onClose()}
                    >
                      <span className="sidebar-nav-icon-box">
                        <Icon size={18} className="sidebar-nav-icon" />
                      </span>
                      {!isCollapsed && <span className="sidebar-nav-text">{item.name}</span>}
                      {!isCollapsed && item.badge && (
                        <span className="sidebar-nav-badge">
                          <span className="badge-live-pulse" />
                          {item.badge}
                        </span>
                      )}
                      {isCollapsed && item.badge && (
                        <span className="sidebar-nav-dot-badge" title={item.badge} />
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Footer Active User Section — Pinned Flush to Bottom */}
          <div className="sidebar-footer-user">
            {isCollapsed ? (
              <div className="sidebar-collapsed-user-stack">
                <div
                  className="sidebar-user-avatar-wrap"
                  title={`${user?.name || 'Administrator'} (${user?.role || 'ADMIN'})`}
                >
                  <div className="sidebar-user-avatar">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
                  </div>
                  <span className="sidebar-user-online-dot" />
                </div>

                <button
                  type="button"
                  className="sidebar-collapsed-logout-btn"
                  onClick={logout}
                  title="Sign Out"
                  data-tooltip="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <div className="sidebar-user-card-expanded">
                <div className="sidebar-user-avatar-wrap">
                  <div className="sidebar-user-avatar">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
                  </div>
                  <span className="sidebar-user-online-dot" title="Online" />
                </div>

                <div className="sidebar-user-details">
                  <div className="sidebar-user-name" title={user?.name || 'Administrator'}>
                    {user?.name || 'Administrator'}
                  </div>
                  <div className="sidebar-user-role-badge">
                    <span className="role-dot" />
                    {user?.role || 'ADMIN'}
                  </div>
                </div>

                <button
                  type="button"
                  className="sidebar-user-logout-btn"
                  onClick={logout}
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Backdrop overlay for mobile drawer */}
      {isOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={onClose}
        />
      )}
    </>
  );
};

export default Sidebar;
