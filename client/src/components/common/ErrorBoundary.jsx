import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('CRITICAL: React Error Boundary Caught:', error, errorInfo);
    this.setState({ errorInfo });
    try {
      window.__last_react_error = {
        message: error?.message,
        stack: error?.stack,
        componentStack: errorInfo?.componentStack,
      };
    } catch {}
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetSession = () => {
    try {
      localStorage.removeItem('goyam_token');
      localStorage.removeItem('goyam_user');
      localStorage.removeItem('goyam_active_company');
    } catch {}
    window.location.href = '/login';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #070F22 0%, #0B192C 100%)',
          color: '#F8FAFC',
          fontFamily: "'Inter', sans-serif",
          padding: '24px',
          boxSizing: 'border-box'
        }}>
          <div style={{
            maxWidth: '620px',
            width: '100%',
            background: 'rgba(16, 36, 62, 0.85)',
            border: '1px solid rgba(226, 232, 240, 0.15)',
            borderRadius: '20px',
            padding: '36px',
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.45)',
            backdropFilter: 'blur(16px)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px' }}>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: 'rgba(234, 88, 12, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px'
              }}>
                ⚠️
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#FFFFFF' }}>
                  Application Error Caught
                </h2>
                <span style={{ fontSize: '13px', color: '#94A3B8' }}>
                  Goyam Logistics Enterprise Platform
                </span>
              </div>
            </div>

            <p style={{ fontSize: '14px', color: '#CBD5E1', lineHeight: '1.6', margin: '0 0 20px 0' }}>
              A client-side runtime exception occurred while rendering this view. Your session data is intact.
            </p>

            <div style={{
              background: 'rgba(4, 9, 20, 0.65)',
              border: '1px solid rgba(220, 38, 38, 0.3)',
              borderRadius: '10px',
              padding: '14px 18px',
              marginBottom: '24px',
              fontFamily: 'monospace',
              fontSize: '12.5px',
              color: '#FCA5A5',
              wordBreak: 'break-word'
            }}>
              {this.state.error?.toString() || 'Unknown React error occurred.'}
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReload}
                style={{
                  padding: '11px 22px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                  color: '#FFFFFF',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)'
                }}
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleResetSession}
                style={{
                  padding: '11px 22px',
                  borderRadius: '10px',
                  border: '1px solid rgba(226, 232, 240, 0.2)',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#F1F5F9',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  cursor: 'pointer'
                }}
              >
                Reset Session &amp; Login
              </button>
            </div>

            {this.state.error?.stack && (
              <details style={{ marginTop: '22px', cursor: 'pointer' }}>
                <summary style={{ fontSize: '12px', color: '#64748B' }}>
                  Technical Stack Trace
                </summary>
                <pre style={{
                  marginTop: '10px',
                  padding: '12px',
                  background: '#040914',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#94A3B8',
                  overflowX: 'auto',
                  maxHeight: '160px'
                }}>
                  {this.state.error.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
