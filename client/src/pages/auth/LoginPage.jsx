import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Truck,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  KeyRound,
  Layers,
  Clock,
  TrendingUp,
  Globe,
  Package,
  BarChart3,
  Zap,
  Check,
  Building2,
  FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './login.css';

export const LoginPage = () => {
  const navigate = useNavigate();
  const {
    login,
    isAuthenticated,
    user,
    logout,
    activeCompany,
  } = useAuth();

  const [email, setEmail]                   = useState('');
  const [password, setPassword]             = useState('');
  const [showPassword, setShowPassword]     = useState(false);
  const [rememberMe, setRememberMe]         = useState(true);
  const [loading, setLoading]               = useState(false);
  const [errorMessage, setErrorMessage]     = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleQuickFill = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setErrorMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please enter both your work email and password.');
      return;
    }
    try {
      setLoading(true);
      setErrorMessage('');
      setSuccessMessage('');

      // 1. Authenticate user credentials with backend
      await login(email, password);

      // 2. Immediately navigate to /select-company with zero lag
      navigate('/select-company');
    } catch (err) {
      setErrorMessage(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      {/* ═══════════════════════════════════════════════════
          LEFT PANEL — Clean White Enterprise Brand Showcase
          ═══════════════════════════════════════════════════ */}
      <div className="login-left-panel" aria-hidden="true">

        {/* Subtle, clean dusky background ambient accents */}
        <div className="login-bg-decor">
          <div className="login-bg-subtle-mesh" />
        </div>

        {/* Brand content overlay - perfectly aligned & bold */}
        <div className="login-left-content">

          {/* Logo */}
          <div className="left-logo-wrap login-animate-item login-delay-1">
            <img
              src="/logo/GOYAM_LOGISTICS_LOGO_page-0001-removebg-preview.png"
              alt="Goyam Transworld Logistics"
              className="left-panel-logo"
            />
          </div>

          {/* Tagline */}
          <div className="left-tagline login-animate-item login-delay-2">
            <h1 className="left-tagline-title">
              Moving Cargo.<br />
              <span className="left-tagline-accent">Empowering Business.</span>
            </h1>
            <p className="left-tagline-sub">
              Complete logistics solution for container movement, fleet management, and billing operations.
            </p>
          </div>

          {/* Live stats — Solid White Card */}
          <div className="left-stats-row login-animate-item login-delay-3">
            <div className="left-stat">
              <Globe size={22} className="left-stat-icon stat-icon-blue" />
              <span className="left-stat-value">50K+</span>
              <span className="left-stat-label">Shipments</span>
            </div>
            <div className="left-stat-divider" />
            <div className="left-stat">
              <Zap size={22} className="left-stat-icon stat-icon-orange" />
              <span className="left-stat-value">99.9%</span>
              <span className="left-stat-label">Uptime</span>
            </div>
            <div className="left-stat-divider" />
            <div className="left-stat">
              <BarChart3 size={22} className="left-stat-icon stat-icon-blue" />
              <span className="left-stat-value">24/7</span>
              <span className="left-stat-label">Operations</span>
            </div>
          </div>

          {/* Feature list - Clean aligned grid (Solid White Cards) */}
          <div className="left-features-grid login-animate-item login-delay-4">
            <div className="left-feature-card">
              <div className="feature-icon-badge orange">
                <Package size={18} />
              </div>
              <div className="feature-info">
                <span className="feature-name">Container Tracking</span>
                <span className="feature-desc">Real-time status updates</span>
              </div>
            </div>
            <div className="left-feature-card">
              <div className="feature-icon-badge blue">
                <Clock size={18} />
              </div>
              <div className="feature-info">
                <span className="feature-name">Detention Alerts</span>
                <span className="feature-desc">Automated free days tracker</span>
              </div>
            </div>
            <div className="left-feature-card">
              <div className="feature-icon-badge green">
                <TrendingUp size={18} />
              </div>
              <div className="feature-info">
                <span className="feature-name">Trip Profit &amp; Loss</span>
                <span className="feature-desc">Clear cost &amp; margin visibility</span>
              </div>
            </div>
            <div className="left-feature-card">
              <div className="feature-icon-badge navy">
                <ShieldCheck size={18} />
              </div>
              <div className="feature-info">
                <span className="feature-name">Safe &amp; Secure</span>
                <span className="feature-desc">Protected cloud data</span>
              </div>
            </div>
          </div>

          {/* Bottom copyright */}
          <p className="left-copyright login-animate-item login-delay-5">
            © {new Date().getFullYear()} Goyam Transworld Logistics Pvt. Ltd. All rights reserved.
          </p>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          RIGHT PANEL — Clean login form
          ═══════════════════════════════════════════════════ */}
      <div className="login-right-panel">
        <div className="login-main-container">

          {/* Login Card */}
          <div className="glass-card login-card">
            <div className="glass-card-accent-top" />

            {/* Card Logo */}
            <div className="login-brand-wrapper login-animate-item login-delay-1">
              <img
                src="/logo/GOYAM_LOGISTICS_LOGO_page-0001-removebg-preview.png"
                alt="Goyam Transworld Logistics Private Limited"
                className="login-brand-logo"
              />
              <div className="login-portal-badge">
                <Sparkles size={11} className="badge-sparkle-icon" />
                <span>GOYAM LOGISTICS</span>
              </div>
            </div>

            {/* Active Session Box */}
            {isAuthenticated && user && !successMessage ? (
              <div className="login-session-box login-animate-item login-delay-2">
                <div className="login-session-icon">
                  <ShieldCheck size={26} />
                </div>
                <div>
                  <h3 className="login-session-title">Active Session</h3>
                  <p className="login-session-email">
                    Logged in as <strong>{user.email}</strong>
                  </p>
                  <span className="login-session-role">{user.role}</span>
                  {activeCompany && (
                    <div className="active-company-inline-pill">
                      <Building2 size={12} />
                      <span>Company: <strong>{activeCompany.name}</strong></span>
                      <span className={`company-mini-type ${activeCompany.type === 'GST' ? 'gst' : 'non-gst'}`}>
                        {activeCompany.type === 'GST' ? 'GST' : 'NON-GST'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="login-session-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => navigate(activeCompany ? '/dashboard' : '/select-company')}
                  >
                    Go to Dashboard <ArrowRight size={18} className="btn-arrow-icon" />
                  </button>
                  <button
                    type="button"
                    className="btn-switch-company"
                    onClick={() => navigate('/select-company')}
                  >
                    <Building2 size={15} /> Switch Company
                  </button>
                  <button type="button" className="btn-logout" onClick={logout}>
                    Logout
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="login-header-text login-animate-item login-delay-2">
                  <h2 className="login-heading">Sign In to Your Account</h2>
                  <p className="login-subheading">Enter your email and password to continue</p>
                </div>

                {errorMessage && (
                  <div className="alert-error login-alert">
                    <AlertCircle size={18} className="alert-icon" />
                    <span>{errorMessage}</span>
                  </div>
                )}
                {successMessage && (
                  <div className="alert-success login-alert">
                    <CheckCircle2 size={18} className="alert-icon" />
                    <span>{successMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="login-form">
                  {/* Email */}
                  <div className="form-field-group login-animate-item login-delay-3">
                    <label className="form-label">Email Address</label>
                    <div className="glass-input-wrapper">
                      <input
                        type="email"
                        className="glass-input"
                        placeholder="name@goyamlogistics.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="username"
                        disabled={loading}
                      />
                      <div className="glass-input-icon"><Mail size={18} /></div>
                    </div>
                  </div>

                  {/* Password */}
                  <div className="form-field-group login-animate-item login-delay-4">
                    <div className="password-label-row">
                      <label className="form-label">Password</label>
                      <span
                        className="forgot-password-link"
                        onClick={() => alert('Please contact your administrator to reset credentials.')}
                      >
                        Forgot Password?
                      </span>
                    </div>
                    <div className="glass-input-wrapper">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        className="glass-input"
                        placeholder="Enter secure password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        disabled={loading}
                      />
                      <div className="glass-input-icon"><Lock size={18} /></div>
                      <button
                        type="button"
                        className="glass-input-action"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex={-1}
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* Remember Me */}
                  <div className="remember-me-row login-animate-item login-delay-5">
                    <label className="remember-me-label" htmlFor="remember-me-checkbox">
                      <input
                        id="remember-me-checkbox"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="remember-me-hidden-input"
                      />
                      <span className={`custom-checkbox-box ${rememberMe ? 'checked' : ''}`}>
                        <Check size={13} strokeWidth={3.5} className="custom-check-icon" />
                      </span>
                      <span className="remember-me-text">Remember me</span>
                    </label>
                  </div>

                  {/* Submit */}
                  <button type="submit" className="btn-primary login-animate-item login-delay-6" disabled={loading}>
                    {loading ? (
                      <><div className="spinner" />Signing in...</>
                    ) : (
                      <>Sign In to Continue <ArrowRight size={18} className="btn-arrow-icon" /></>
                    )}
                  </button>
                </form>
              </>
            )}

            {/* Demo fill */}
            <div className="demo-fill-container login-animate-item login-delay-6">
              <div className="demo-fill-header">
                <span className="demo-fill-label">
                  <Sparkles size={13} color="var(--brand-orange-500)" />
                  Quick Demo Fill:
                </span>
              </div>
              <div className="demo-fill-pills">
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => handleQuickFill('admin@goyamlogistics.com', 'Admin@12345')}
                >
                  <KeyRound size={13} color="#EA580C" />
                  <span>Admin: <strong>admin@goyamlogistics.com</strong></span>
                </button>
              </div>
            </div>
          </div>

          {/* Feature chips */}
          <div className="feature-chips-container login-animate-item login-delay-7">
            <div className="feature-chip"><Layers size={13} color="#EA580C" /> Modulo-11 Validator</div>
            <div className="feature-chip"><Clock size={13} color="#0284C7" /> 30-60D Retention</div>
            <div className="feature-chip"><TrendingUp size={13} color="#059669" /> Real-Time P&L</div>
          </div>

          {/* Security footer */}
          <div className="login-security-footer login-animate-item login-delay-7">
            <span className="security-item">
              <ShieldCheck size={14} color="#059669" />256-Bit TLS
            </span>
            <span className="separator">•</span>
            <span className="security-item">
              <Truck size={14} color="var(--brand-orange-500)" />SRS Compliant
            </span>
            <span className="separator">•</span>
            <span className="security-item">
              <FileText size={14} color="#0284C7" />Multi-Entity GST
            </span>
          </div>
        </div>
      </div>

    </div>
  );
};

export default LoginPage;
