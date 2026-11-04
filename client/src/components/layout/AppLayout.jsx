import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import './layout.css';

export const AppLayout = ({ children, title = 'Operations Dashboard', breadcrumb = 'Control Tower' }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('goyam_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('goyam_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  return (
    <div className="app-shell">
      {/* Background ambient orbs */}
      <div className="app-shell-ambient">
        <div className="ambient-shell-orb-1" />
        <div className="ambient-shell-orb-2" />
      </div>

      {/* Global Sidebar (Fixed Docked Left) */}
      <Sidebar
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      {/* Main Workspace Area (Dynamically shifts margin) */}
      <div className={`app-main-workspace ${isCollapsed ? 'is-collapsed' : ''}`}>
        <Header
          title={title}
          breadcrumb={breadcrumb}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
        />
        <main className="app-content-body">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
