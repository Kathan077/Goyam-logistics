import React, { useState, useEffect, useRef } from 'react';

const OTHER_SENTINEL = '__OTHER__';

/**
 * Reusable Drop-in Replacement for <select> with an automatic bottom "Other (Type Manually)" option.
 * - Preserves all existing <option> children or `options` prop items.
 * - Appends "Other (Type Manually)..." at the bottom of every dropdown.
 * - Selecting "Other" switches seamlessly into an inline text input while keeping a quick "List" button to go back.
 * - Emits standard { target: { name, value } } events so existing form handlers work unchanged.
 */
export const SelectWithOther = ({
  name = '',
  value = '',
  onChange,
  options = null,
  children = null,
  className = '',
  style = {},
  disabled = false,
  required = false,
  title = '',
  otherLabel = 'Other (Type Manually)...',
  inputPlaceholder = 'Type manually...',
  inputType = 'text',
  uppercase = false,
  isEntitySelect = false,
  onOtherSelected = null,
}) => {
  const inputRef = useRef(null);

  // Extract normalized list of known option values from either `options` prop or <option> children
  const extractedValues = [];
  if (Array.isArray(options)) {
    options.forEach((opt) => {
      const val = typeof opt === 'object' ? opt.value : opt;
      if (val !== undefined && val !== null) extractedValues.push(String(val));
    });
  } else if (children) {
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.props && 'value' in child.props) {
        extractedValues.push(String(child.props.value ?? ''));
      }
    });
  }

  const stringVal = value === null || value === undefined ? '' : String(value);
  const looksLikeObjectId = /^[a-f\d]{24}$/i.test(stringVal);
  const isUnknownCustomValue =
    !isEntitySelect &&
    stringVal.trim() !== '' &&
    !looksLikeObjectId &&
    extractedValues.length > 0 &&
    !extractedValues.includes(stringVal);

  const [manualMode, setManualMode] = useState(isUnknownCustomValue);

  useEffect(() => {
    if (!isEntitySelect && isUnknownCustomValue) {
      setManualMode(true);
    } else if (stringVal && extractedValues.includes(stringVal) && manualMode) {
      // Value matches a preset option cleanly (e.g. loaded new record on Edit)
      setManualMode(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stringVal, isUnknownCustomValue]);

  const emitChange = (nextVal) => {
    if (!onChange) return;
    onChange({
      target: {
        name,
        value: nextVal,
        type: inputType,
      },
    });
  };

  const handleSelectChange = (e) => {
    const selected = e.target.value;
    if (selected === OTHER_SENTINEL) {
      if (typeof onOtherSelected === 'function') {
        const handledExternally = onOtherSelected();
        if (handledExternally === false) return;
      }
      setManualMode(true);
      emitChange('');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 15);
      return;
    }
    setManualMode(false);
    if (onChange) onChange(e);
  };

  const handleManualInput = (e) => {
    const raw = e.target.value;
    const nextVal = uppercase ? raw.toUpperCase() : raw;
    emitChange(nextVal);
  };

  const handleExitManual = () => {
    setManualMode(false);
    // Reset to first option if current value isn't in presets
    if (!extractedValues.includes(stringVal)) {
      const fallback = extractedValues.find((v) => v !== '') ?? '';
      emitChange(fallback);
    }
  };

  if (manualMode) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          width: '100%',
          minWidth: 0,
          ...style,
        }}
      >
        <input
          ref={inputRef}
          type={inputType}
          name={name}
          className={className ? `${className}` : 'field-input'}
          style={{ flex: 1, minWidth: 0 }}
          value={stringVal}
          onChange={handleManualInput}
          placeholder={inputPlaceholder}
          disabled={disabled}
          required={required}
          title={title || 'Manual custom entry (click list icon to switch back to dropdown)'}
        />
        {!disabled && (
          <button
            type="button"
            onClick={handleExitManual}
            title="Switch back to dropdown options"
            style={{
              flexShrink: 0,
              height: '28px',
              padding: '0 7px',
              borderRadius: '6px',
              border: '1px solid #CBD5E1',
              background: '#F8FAFC',
              color: '#475569',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            List
          </button>
        )}
      </div>
    );
  }

  return (
    <select
      name={name}
      className={className}
      style={style}
      value={stringVal}
      onChange={handleSelectChange}
      disabled={disabled}
      required={required}
      title={title}
    >
      {Array.isArray(options)
        ? options.map((opt, i) => {
            const optVal = typeof opt === 'object' ? opt.value : opt;
            const optLbl = typeof opt === 'object' ? opt.label : opt;
            return (
              <option key={`${String(optVal)}-${i}`} value={optVal}>
                {optLbl}
              </option>
            );
          })
        : children}
      <option value={OTHER_SENTINEL}>{otherLabel}</option>
    </select>
  );
};

export default SelectWithOther;

