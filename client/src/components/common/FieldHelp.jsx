import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

/**
 * Reusable inline help icon with a portal-rendered summary popover.
 * Explains technical / domain-specific fields ("hard words") without clipping inside modals.
 */
export const FieldHelp = ({ text, title = '' }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: 'top' });
  const btnRef = useRef(null);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const spaceAbove = rect.top;
    const placement = spaceAbove > 110 ? 'top' : 'bottom';
    const left = Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130);
    const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left, placement });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleOutside = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!text) return null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onMouseEnter={() => {
          updatePosition();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          updatePosition();
          setOpen((prev) => !prev);
        }}
        aria-label={title || 'Field help'}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '15px',
          height: '15px',
          marginLeft: '5px',
          padding: 0,
          border: 'none',
          background: 'transparent',
          color: '#64748B',
          cursor: 'pointer',
          verticalAlign: 'middle',
          borderRadius: '9999px',
        }}
      >
        <HelpCircle size={13} strokeWidth={2.2} />
      </button>

      {open &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform:
                coords.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
              zIndex: 99999,
              maxWidth: '260px',
              width: 'max-content',
              padding: '8px 10px',
              borderRadius: '8px',
              background: '#0F172A',
              color: '#F8FAFC',
              fontSize: '0.73rem',
              lineHeight: 1.4,
              fontWeight: 500,
              boxShadow: '0 10px 25px rgba(15, 23, 42, 0.25)',
              pointerEvents: 'none',
              textAlign: 'left',
            }}
          >
            {title && (
              <div style={{ fontWeight: 700, color: '#FDBA74', marginBottom: '2px', fontSize: '0.72rem' }}>
                {title}
              </div>
            )}
            <div>{text}</div>
          </div>,
          document.body
        )}
    </>
  );
};

export default FieldHelp;

