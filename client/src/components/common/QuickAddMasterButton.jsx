import React from 'react';
import { Plus } from 'lucide-react';

/**
 * Compact '+' Quick-Add button for Master-backed dropdowns across all modules.
 * Clicking opens the corresponding Master modal so newly added items are saved permanently in Masters.
 */
export const QuickAddMasterButton = ({
  onClick,
  title = 'Add new to Master',
  label = '',
  allowed = true,
  disabled = false,
}) => {
  if (!allowed) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled && typeof onClick === 'function') onClick(e);
      }}
      disabled={disabled}
      title={title}
      aria-label={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '3px',
        height: label ? '24px' : '28px',
        minWidth: label ? 'auto' : '28px',
        padding: label ? '0 7px' : '0 6px',
        borderRadius: '6px',
        border: '1px solid #FDBA74',
        background: '#FFF7ED',
        color: '#C2410C',
        fontSize: '0.7rem',
        fontWeight: 800,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        flexShrink: 0,
      }}
    >
      <Plus size={13} strokeWidth={2.6} />
      {label && <span>{label}</span>}
    </button>
  );
};

export default QuickAddMasterButton;

