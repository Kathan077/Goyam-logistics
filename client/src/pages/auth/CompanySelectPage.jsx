import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Truck,
  ShieldCheck,
  Check,
  Sparkles,
  ArrowRight,
  LogOut,
  MapPin,
  FileText,
  AlertCircle,
  Hash,
  Compass,
  CheckCircle2,
  Package
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './companySelect.css';

export const CompanySelectPage = () => {
  const navigate = useNavigate();
  const { user, logout, activeCompany, setActiveCompany } = useAuth();

  const [companies, setCompanies]             = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [loading, setLoading]                 = useState(true);
  const [error, setError]                     = useState('');

  // Fetch companies directly from MongoDB backend
  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await api.get('/companies');
        const companyList = res.data || res || [];
        setCompanies(companyList);

        if (companyList.length > 0) {
          const current = activeCompany
            ? companyList.find((c) => c._id === activeCompany._id) || companyList[0]
            : companyList[0];
          setSelectedCompany(current);
        }
      } catch (err) {
        console.error('Failed to load companies:', err);
        setError(err.message || 'Failed to load transport companies.');
      } finally {
        setLoading(false);
      }
    };

    fetchCompanies();
  }, [activeCompany]);

  const handleProceed = () => {
    if (!selectedCompany) return;
    setActiveCompany(selectedCompany);
    navigate('/dashboard');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="company-select-page">
      {/* Background ambient lighting */}
      <div className="select-page-ambient">
        <div className="ambient-spot ambient-spot-orange" />
        <div className="ambient-spot ambient-spot-blue" />
        <div className="ambient-spot ambient-spot-slate" />
      </div>

      <div className="select-page-inner">
        {/* Top Executive Header Bar */}
        <header className="select-page-header">
          <div className="select-header-logo-wrap">
            <img
              src="/logo/GOYAM_LOGISTICS_LOGO_page-0001-removebg-preview.png"
              alt="Goyam Transworld Logistics"
              className="select-page-logo"
            />
            <div className="select-header-divider" />
            <div className="select-header-brand-tag">
              <Sparkles size={12} color="#EA580C" />
              <span>GOYAM LOGISTICS</span>
            </div>
          </div>

          <div className="select-header-actions">
            <div className="select-user-chip">
              <div className="user-avatar-circle">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <div className="user-info-text">
                <span className="user-name">{user?.name || 'Administrator'}</span>
                <span className="user-role-tag">{user?.role || 'ADMIN'}</span>
              </div>
            </div>

            <button type="button" className="select-logout-btn" onClick={handleLogout} title="Logout">
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Selection Showcase Container */}
        <main className="select-main-card">
          <div className="select-card-accent-top" />

          {/* Heading */}
          <div className="select-title-section">
            <div className="select-badge">
              <Truck size={13} />
              <span>CHOOSE TRANSPORT COMPANY</span>
            </div>
            <h1 className="select-heading">Select Transport Company to Continue</h1>
            <p className="select-subheading">
              Choose the transport company handling the fleet and trucking operations. Your bookings, bills, and challans will be managed under this account.
            </p>
          </div>

          {error && (
            <div className="select-error-banner">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="select-loading-state">
              <div className="spinner select-spinner" />
              <span>Loading transport companies, please wait...</span>
            </div>
          ) : (
            <div className="select-cards-grid">
              {companies.map((comp) => {
                const isSelected = selectedCompany?._id === comp._id;
                const isGst = comp.type === 'GST';
                const bookingCount = comp.bookingCount || 0;

                return (
                  <div
                    key={comp._id}
                    className={`company-entity-card ${isSelected ? 'selected' : ''} ${isGst ? 'gst-card' : 'nongst-card'}`}
                    onClick={() => setSelectedCompany(comp)}
                    role="button"
                    tabIndex={0}
                  >
                    {/* Top Badges Row */}
                    <div className="entity-card-top">
                      <div className={`entity-icon-badge ${isGst ? 'gst' : 'nongst'}`}>
                        {isGst ? <Building2 size={22} /> : <Truck size={22} />}
                      </div>

                      <div className="entity-status-tags">
                        <span className={`entity-type-pill ${isGst ? 'gst' : 'nongst'}`}>
                          {isGst ? (
                            <>
                              <span className="status-dot green" />
                              GST REGISTERED
                            </>
                          ) : (
                            <>
                              <span className="status-dot amber" />
                              NON-GST ENTITY
                            </>
                          )}
                        </span>
                        <span className="entity-code-pill">{comp.code}</span>
                      </div>

                      <div className={`entity-radio-indicator ${isSelected ? 'checked' : ''}`}>
                        {isSelected && <Check size={14} strokeWidth={3.5} />}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="entity-card-content">
                      <h3 className="entity-name">{comp.name}</h3>
                      <p className="entity-tagline">{comp.tagline || comp.address}</p>

                      {/* Live Booking Count Badge */}
                      <div className={`entity-booking-count-badge ${bookingCount > 0 ? 'has-bookings' : ''}`}>
                        <Package size={13} />
                        <span>
                          <strong>{bookingCount}</strong> {bookingCount === 1 ? 'Booking Active' : 'Bookings Active'}
                        </span>
                      </div>

                      {/* Specs Detail Box */}
                      <div className="entity-specs-box">
                        <div className="spec-row">
                          <span className="spec-label">Total Bookings:</span>
                          <span
                            className="spec-val"
                            style={{
                              fontWeight: '700',
                              color: bookingCount > 0 ? '#EA580C' : '#64748B'
                            }}
                          >
                            {bookingCount} {bookingCount === 1 ? 'Booking' : 'Bookings'}
                          </span>
                        </div>
                        {isGst ? (
                          <>
                            <div className="spec-row">
                              <span className="spec-label">GST Number:</span>
                              <span className="spec-val gstin-val">{comp.gstin}</span>
                            </div>
                            <div className="spec-row">
                              <span className="spec-label">Location:</span>
                              <span className="spec-val">{comp.state} (State: {comp.stateCode})</span>
                            </div>
                            <div className="spec-row">
                              <span className="spec-label">Billing:</span>
                              <span className="spec-val compliance-val">GST Tax Invoice</span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="spec-row">
                              <span className="spec-label">Type:</span>
                              <span className="spec-val nongst-val">Non-GST Transport</span>
                            </div>
                            <div className="spec-row">
                              <span className="spec-label">Location:</span>
                              <span className="spec-val">{comp.state} (Mundra Branch)</span>
                            </div>
                            <div className="spec-row">
                              <span className="spec-label">Billing:</span>
                              <span className="spec-val compliance-val">Standard LR / Bilty</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Action Footer */}
          <div className="select-footer-actions">
            <button
              type="button"
              className="btn-terminal-launch"
              onClick={handleProceed}
              disabled={!selectedCompany || loading}
            >
              {/* Left Frosted Icon Circle */}
              <div className="btn-terminal-icon-circle">
                {selectedCompany?.type === 'GST' ? (
                  <Building2 size={22} strokeWidth={2.2} />
                ) : (
                  <Truck size={22} strokeWidth={2.2} />
                )}
              </div>

              {/* Center Text & Status Block */}
              <div className="btn-terminal-meta">
                <div className="btn-terminal-headline">
                  <span className="btn-terminal-title">Continue to Bookings & Dashboard</span>
                  {selectedCompany && (
                    <span className={`btn-terminal-tag ${selectedCompany.type === 'GST' ? 'gst' : 'nongst'}`}>
                      <span className={`tag-dot ${selectedCompany.type === 'GST' ? 'green' : 'amber'}`} />
                      {selectedCompany.type === 'GST' ? 'GST REGISTERED' : 'NON-GST'}
                    </span>
                  )}
                </div>
                <div className="btn-terminal-subline">
                  <span className="btn-sub-label">Selected Transport Company:</span>
                  <span className="btn-sub-company" title={selectedCompany?.name}>
                    {selectedCompany ? selectedCompany.name : 'Please select a transport company above'}
                  </span>
                </div>
              </div>

              {/* Right Action Circle with Arrow */}
              <div className="btn-terminal-action-circle">
                <ArrowRight size={20} strokeWidth={2.5} className="btn-arrow-svg" />
              </div>
            </button>

            <div className="select-security-notes">
              <span className="sec-item"><ShieldCheck size={13} color="#059669" /> 100% Safe & Secure</span>
              <span className="sec-dot">•</span>
              <span className="sec-item"><FileText size={13} color="#0284C7" /> Switch Company Anytime</span>
              <span className="sec-dot">•</span>
              <span className="sec-item"><CheckCircle2 size={13} color="#EA580C" /> Real-Time Sync</span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default CompanySelectPage;
