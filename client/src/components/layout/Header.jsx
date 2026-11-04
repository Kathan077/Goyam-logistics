import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Building2,
  Truck,
  Repeat,
  LogOut,
  ChevronRight,
  MapPin,
  ShieldCheck,
  User,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './header.css';

export const Header = ({
  title = 'Operations Dashboard',
  breadcrumb = 'Control Tower',
  onOpenMobileNav,
  isCollapsed = false,
  onToggleCollapse
}) => {
  const navigate = useNavigate();
  const { user, logout, activeCompany } = useAuth();

  const handleSwitchCompany = () => {
    navigate('/select-company');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isGst = activeCompany?.type === 'GST';

  return (
    <header className="app-header">
      {/* ── LEFT: COLLAPSE TOGGLE + BREADCRUMBS & EXECUTIVE TITLE ── */}
      <div className="header-left-group">
        <button
          type="button"
          className="mobile-toggle-btn"
          onClick={onOpenMobileNav}
          aria-label="Open Navigation Menu"
        >
          <Menu size={20} />
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            className="desktop-sidebar-toggle-btn"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Menu size={18} strokeWidth={2.4} />
          </button>
        )}

        <div className="header-page-title">
          <nav className="header-breadcrumb" aria-label="Breadcrumb">
            <span className="breadcrumb-root">Goyam Logistics</span>
            <ChevronRight size={13} className="breadcrumb-separator" />
            <span className="breadcrumb-current">{breadcrumb}</span>
          </nav>
          <h1 className="header-heading">{title}</h1>
        </div>
      </div>

      {/* ── RIGHT: ACTIVE TRANSPORT FLEET CAPSULE + USER + SIGN OUT ── */}
      <div className="header-right-group">
        {activeCompany && (
          <div className="header-company-control">
            <div className={`company-icon-circle ${isGst ? 'gst' : 'nongst'}`}>
              {isGst ? (
                <Building2 size={16} strokeWidth={2.2} />
              ) : (
                <Truck size={16} strokeWidth={2.2} />
              )}
            </div>

            <div className="company-meta-text">
              <div className="company-active-title-row">
                <span className="company-active-name" title={activeCompany.name}>
                  {activeCompany.name}
                </span>
              </div>
              <div className="company-active-sub">
                <span className={`company-type-mini-badge ${isGst ? 'gst' : 'nongst'}`}>
                  <span className={`badge-dot ${isGst ? 'green' : 'amber'}`} />
                  {isGst ? 'GST REGISTERED' : 'NON-GST ENTITY'}
                </span>
                <span className="company-location-tag">
                  <MapPin size={11} className="location-pin-icon" />
                  {activeCompany.state || 'Headquarters'}
                  {activeCompany.stateCode && ` (${activeCompany.stateCode})`}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn-switch-company-action"
              onClick={handleSwitchCompany}
              title="Switch to another transport fleet"
            >
              <Repeat size={12} strokeWidth={2.5} />
              <span>Switch Transport Co</span>
            </button>
          </div>
        )}

        {/* User Pill */}
        <div className="header-user-pill">
          <div className="header-user-avatar">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
          </div>
          <div className="header-user-info">
            <span className="header-user-name">{user?.name || 'Admin'}</span>
            <span className="header-user-role">{user?.role || 'ADMIN'}</span>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          className="header-logout-btn"
          onClick={handleLogout}
          title="Sign out of system"
        >
          <LogOut size={14} strokeWidth={2.2} />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
};

export default Header;
