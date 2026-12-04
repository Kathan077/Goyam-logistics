import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Package,
  Plus,
  Trash2,
  Calendar,
  Clock,
  MapPin,
  Building2,
  Ship,
  FileText,
  AlertCircle,
  CheckCircle2,
  Boxes,
  Truck,
  User,
  Layers,
  ChevronDown,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  Hash,
  Send,
  ExternalLink
} from 'lucide-react';
import bookingService from '../../services/booking.service';
import customerService from '../../services/customer.service';
import { useAuth } from '../../context/AuthContext';
import CustomerFormModal from '../masters/CustomerFormModal';
import RouteMovementFields from '../../components/common/RouteMovementFields';
import RouteEstimatorWidget from '../../components/common/RouteEstimatorWidget';
import SelectWithOther from '../../components/common/SelectWithOther';
import { getCurrentFinancialYear, getFinancialYearOptions } from '../../utils/financialYear';
import { validateContainerFormat } from '../../utils/containerValidator';
import './booking.css';

export const CreateBookingModal = ({
  isOpen,
  onClose,
  onBookingCreated,
  editingBooking = null,
}) => {
  const navigate = useNavigate();
  const { activeCompany, user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [dropdownsLoading, setDropdownsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refWarning, setRefWarning] = useState(null);

  // Dropdown options
  const [customers, setCustomers] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [locations, setLocations] = useState([]);

  // Live sequence preview state (read-only; server increments atomically on Save)
  const [nextPreview, setNextPreview] = useState({ booking_no: '', entry_no: '' });

  // Customer Quick Add Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

  // Default financial year (e.g. 26-27)
  const defaultFinYear = useMemo(() => getCurrentFinancialYear(), []);

  // Form State — Pure Booking Fields
  const [formData, setFormData] = useState({
    financial_year: defaultFinYear,
    entry_no: '',
    book_type: 'Container Export',
    operation_type: 'Export',
    commercial_doc_type: 'SB',
    booking_no: '',
    booking_date: new Date().toISOString().split('T')[0],
    booking_validation_date: '',
    mail_received_datetime: new Date().toISOString().slice(0, 16),

    // Shipping Line & Vessel
    shipping_line: '',
    shipping_line_booking_ref_no: '',
    shipping_line_seal_no: '',
    vessel_name: '',
    voyage_no: '',
    cutoff_datetime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    sailing_date: '',
    port: 'Mundra Port',
    pod: '',

    // Parties & Billing
    customer: '',
    consignor: '',
    consignee: '',
    billing_party_name: '',
    company_account: 'Main Operating A/c',

    // Cargo & Transit Route
    commodity: '',
    particulars: '',
    be_invoice_no: '',
    commercial_doc_no: '',
    commercial_doc_date: '',
    declared_value: '',
    estimated_weight_per_container: '',
    empty_start_location: '',
    empty_container_pickup_location: '',
    loaded_pickup_location: '',
    loaded_container_drop_location: '',
    pickup_locations: [
      { location: '', address: '', notes: 'Empty Start' },
      { location: '', address: '', notes: 'Empty Container Pickup' },
    ],
    drop_locations: [
      { location: '', address: '', notes: 'Loaded Pickup' },
      { location: '', address: '', notes: 'Loaded Container Drop' },
    ],
    pickup_location: '',
    loading_location: '',
    destination: '',
    total_distance_km: '',
    toll_expense: '',
    route_plan: null,
    via_stops: [],

    // Container Lines & Allocation Specs
    total_order_qty: 1,
    container_allocation_status: 'Pending',
    container_no: '',
    container_category: 'IMP',
    payload_capacity: '',
    tare_weight: '',
    container_size: '20 ft',
    container_type: 'Dry',
    container_lines: [
      { container_size: '20 ft', container_type: 'Dry', container_category: 'IMP', payload_capacity: '', tare_weight: '', quantity: 1 }
    ],

    // Lifecycle & Governance
    status: 'Draft',
    remarks: ''
  });

  // Calculate container totals
  const totalContainersCount = useMemo(() => {
    if (!Array.isArray(formData.container_lines)) return 1;
    return formData.container_lines.reduce((sum, line) => sum + (parseInt(line.quantity, 10) || 0), 0);
  }, [formData.container_lines]);

  // Keep total_order_qty in sync
  useEffect(() => {
    setFormData(prev => ({ ...prev, total_order_qty: totalContainersCount || 1 }));
  }, [totalContainersCount]);

  // Lock background page scroll when modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isOpen]);

  // Load dropdowns
  useEffect(() => {
    if (!isOpen) return;
    const loadDropdownData = async () => {
      try {
        setDropdownsLoading(true);
        const data = await bookingService.getMasterDropdowns({
          company: activeCompany?._id,
        });
        setCustomers(data.customers || []);
        setShippingLines(data.shippingLines || []);
        setLocations(data.locations || []);
      } catch (err) {
        console.error('Failed to load masters dropdowns:', err);
      } finally {
        setDropdownsLoading(false);
      }
    };
    loadDropdownData();
  }, [isOpen, activeCompany]);

  // Fetch read-only live Booking & Entry sequence preview when creating a new Booking
  useEffect(() => {
    if (!isOpen || editingBooking) return;
    let cancelled = false;

    const refreshPreview = async () => {
      try {
        const res = await bookingService.getNextNumber({
          company: activeCompany?._id,
          financial_year: formData.financial_year || defaultFinYear,
        });
        const payload = res?.data || res;
        if (!cancelled && payload) {
          setNextPreview({
            booking_no: payload.next_booking_no || '',
            entry_no: payload.next_entry_no || '',
          });
        }
      } catch (err) {
        console.debug('Booking sequence preview unavailable:', err?.message);
      }
    };

    refreshPreview();
    window.addEventListener('focus', refreshPreview);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshPreview);
    };
  }, [isOpen, editingBooking, activeCompany?._id, formData.financial_year, defaultFinYear]);

  // Populate form on edit
  useEffect(() => {
    if (!isOpen) return;
    if (editingBooking) {
      const b = editingBooking;
      const inferredOpType = b.operation_type || (String(b.book_type || '').toLowerCase().includes('import') ? 'Import' : 'Export');
      setFormData({
        financial_year: b.financial_year || defaultFinYear,
        entry_no: b.entry_no || '',
        book_type: b.book_type || 'Container Export',
        operation_type: inferredOpType,
        commercial_doc_type: inferredOpType === 'Import' ? 'BE' : 'SB',
        booking_no: b.booking_no || '',
        booking_date: b.booking_date ? new Date(b.booking_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        booking_validation_date: b.booking_validation_date ? new Date(b.booking_validation_date).toISOString().split('T')[0] : '',
        mail_received_datetime: b.mail_received_datetime ? new Date(b.mail_received_datetime).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16),
        shipping_line: b.shipping_line?._id || b.shipping_line || '',
        shipping_line_booking_ref_no: b.shipping_line_booking_ref_no || '',
        shipping_line_seal_no: b.shipping_line_seal_no || b.seal_no || '',
        vessel_name: b.vessel_name || '',
        voyage_no: b.voyage_no || '',
        cutoff_datetime: b.cutoff_datetime ? new Date(b.cutoff_datetime).toISOString().slice(0, 16) : '',
        sailing_date: b.sailing_date ? new Date(b.sailing_date).toISOString().split('T')[0] : '',
        port: b.port || 'Mundra Port',
        pod: b.pod || '',
        customer: b.customer?._id || b.customer || '',
        consignor: b.consignor || '',
        consignee: b.consignee || '',
        billing_party_name: b.billing_party_name || b.consignor || '',
        company_account: b.company_account || 'Main Operating A/c',
        commodity: b.commodity || b.particulars || '',
        particulars: b.particulars || b.commodity || '',
        be_invoice_no: b.commercial_doc_no || b.be_invoice_no || '',
        commercial_doc_no: b.commercial_doc_no || b.be_invoice_no || '',
        commercial_doc_date: b.commercial_doc_date ? new Date(b.commercial_doc_date).toISOString().split('T')[0] : '',
        declared_value: b.declared_value || '',
        estimated_weight_per_container: b.estimated_weight_per_container || '',
        empty_start_location: b.empty_start_location || b.pickup_locations?.[0]?.location || b.from_location || '',
        empty_container_pickup_location: b.empty_container_pickup_location || b.pickup_locations?.[1]?.location || b.pickup_location || '',
        loaded_pickup_location: b.loaded_pickup_location || b.drop_locations?.[0]?.location || b.loading_location || '',
        loaded_container_drop_location: b.loaded_container_drop_location || b.drop_locations?.[b.drop_locations?.length - 1]?.location || b.destination || '',
        pickup_locations: Array.isArray(b.pickup_locations) && b.pickup_locations.length >= 2
          ? b.pickup_locations.map(p => ({ location: p.location || '', address: p.address || '', notes: p.notes || '' }))
          : [
              { location: b.empty_start_location || b.from_location || '', address: '', notes: 'Empty Start' },
              { location: b.empty_container_pickup_location || b.pickup_location || '', address: '', notes: 'Empty Container Pickup' },
            ],
        drop_locations: Array.isArray(b.drop_locations) && b.drop_locations.length >= 2
          ? b.drop_locations.map(d => ({ location: d.location || '', address: d.address || '', notes: d.notes || '' }))
          : [
              { location: b.loaded_pickup_location || b.loading_location || '', address: '', notes: 'Loaded Pickup' },
              { location: b.loaded_container_drop_location || b.destination || '', address: '', notes: 'Loaded Container Drop' },
            ],
        pickup_location: b.empty_container_pickup_location || b.pickup_location || '',
        loading_location: b.loaded_pickup_location || b.loading_location || '',
        destination: b.loaded_container_drop_location || b.destination || '',
        total_distance_km: b.total_distance_km !== undefined && b.total_distance_km !== null && b.total_distance_km !== 0 ? String(b.total_distance_km) : (b.route_plan?.total_distance_km ? String(b.route_plan.total_distance_km) : ''),
        toll_expense: b.toll_expense !== undefined && b.toll_expense !== null && b.toll_expense !== 0 ? String(b.toll_expense) : (b.route_plan?.estimated_toll_inr ? String(b.route_plan.estimated_toll_inr) : ''),
        route_plan: b.route_plan || null,
        via_stops: Array.isArray(b.via_stops) ? b.via_stops : [],
        total_order_qty: b.container_lines?.reduce((s, l) => s + (Number(l.quantity) || 0), 0) || 1,
        container_allocation_status: b.container_no ? 'Allocated' : (b.container_allocation_status || 'Pending'),
        container_no: b.container_no || '',
        container_category: b.container_category || (String(b.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP'),
        payload_capacity: b.payload_capacity !== undefined && b.payload_capacity !== null ? String(b.payload_capacity) : '',
        tare_weight: b.tare_weight !== undefined && b.tare_weight !== null ? String(b.tare_weight) : '',
        container_size: b.container_size || '20 ft',
        container_type: b.container_type || 'Dry',
        container_lines: Array.isArray(b.container_lines) && b.container_lines.length > 0
          ? b.container_lines.map(l => ({
              container_size: l.container_size || '20 ft',
              container_type: l.container_type || 'Dry',
              container_category: l.container_category || 'IMP',
              payload_capacity: l.payload_capacity || '',
              tare_weight: l.tare_weight || '',
              quantity: l.quantity || 1
            }))
          : [{ container_size: '20 ft', container_type: 'Dry', container_category: 'IMP', payload_capacity: '', tare_weight: '', quantity: 1 }],
        status: b.status || 'Draft',
        remarks: b.remarks || ''
      });
    } else {
      setFormData({
        financial_year: defaultFinYear,
        entry_no: '',
        book_type: 'Container Export',
        operation_type: 'Export',
        commercial_doc_type: 'SB',
        booking_no: '',
        booking_date: new Date().toISOString().split('T')[0],
        booking_validation_date: '',
        mail_received_datetime: new Date().toISOString().slice(0, 16),
        shipping_line: '',
        shipping_line_booking_ref_no: '',
        shipping_line_seal_no: '',
        vessel_name: '',
        voyage_no: '',
        cutoff_datetime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
        sailing_date: '',
        port: 'Mundra Port',
        pod: '',
        customer: '',
        consignor: '',
        consignee: '',
        billing_party_name: '',
        company_account: 'Main Operating A/c',
        commodity: '',
        particulars: '',
        be_invoice_no: '',
        commercial_doc_no: '',
        commercial_doc_date: '',
        declared_value: '',
        estimated_weight_per_container: '',
        empty_start_location: '',
        empty_container_pickup_location: '',
        loaded_pickup_location: '',
        loaded_container_drop_location: '',
        pickup_locations: [
          { location: '', address: '', notes: 'Empty Start' },
          { location: '', address: '', notes: 'Empty Container Pickup' },
        ],
        drop_locations: [
          { location: '', address: '', notes: 'Loaded Pickup' },
          { location: '', address: '', notes: 'Loaded Container Drop' },
        ],
        pickup_location: '',
        loading_location: '',
        destination: '',
        total_distance_km: '',
        toll_expense: '',
        route_plan: null,
        via_stops: [],
        total_order_qty: 1,
        container_allocation_status: 'Pending',
        container_no: '',
        container_category: 'IMP',
        payload_capacity: '',
        tare_weight: '',
        container_size: '20 ft',
        container_type: 'Dry',
        container_lines: [
          { container_size: '20 ft', container_type: 'Dry', container_category: 'IMP', payload_capacity: '', tare_weight: '', quantity: 1 }
        ],
        status: 'Draft',
        remarks: ''
      });
    }
  }, [isOpen, editingBooking, defaultFinYear]);

  // Handle Customer Selection (supports Master list pick, Quick New modal, or Other manual name)
  const handleCustomerChange = (e) => {
    const val = e.target.value;
    if (val === '__NEW__') {
      setIsCustomerModalOpen(true);
      return;
    }
    const cust = customers.find(c => c._id === val);
    const resolvedName = cust?.name || val;
    setFormData(prev => ({
      ...prev,
      customer: val,
      consignor: (!prev.consignor || prev.consignor === prev.customer) ? resolvedName : prev.consignor,
      billing_party_name: (!prev.billing_party_name || prev.billing_party_name === prev.customer) ? resolvedName : prev.billing_party_name,
    }));
  };

  // Add container line
  const handleAddContainerLine = () => {
    setFormData(prev => ({
      ...prev,
      container_lines: [
        ...prev.container_lines,
        { container_size: '20 ft', container_type: 'Dry', container_category: prev.container_category || 'IMP', payload_capacity: '', tare_weight: '', quantity: 1 }
      ]
    }));
  };

  // Remove container line
  const handleRemoveContainerLine = (index) => {
    if (formData.container_lines.length <= 1) return;
    setFormData(prev => ({
      ...prev,
      container_lines: prev.container_lines.filter((_, idx) => idx !== index)
    }));
  };

  // Update container line
  const handleLineChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...prev.container_lines];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, container_lines: updated };
    });
  };

  // Check Duplicate Shipping Line Reference Number
  useEffect(() => {
    const lineId = formData.shipping_line;
    const refNo = formData.shipping_line_booking_ref_no?.trim();
    if (!lineId || !refNo || refNo.length < 3) {
      setRefWarning(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await bookingService.checkDuplicateRef({
          shipping_line: lineId,
          ref_no: refNo,
          exclude_id: editingBooking?._id
        });
        if (res?.data?.isDuplicate) {
          setRefWarning(`Ref #${refNo} already exists in Booking #${res.data.existingBooking?.booking_no || ''}`);
        } else {
          setRefWarning(null);
        }
      } catch {
        setRefWarning(null);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [formData.shipping_line, formData.shipping_line_booking_ref_no, editingBooking]);

  // Form Submit
  const handleSubmit = async (e, andCreateLR = false) => {
    if (e) e.preventDefault();
    setError(null);

    if (!formData.customer) {
      setError('Please select a Customer for this booking.');
      return;
    }
    if (!formData.shipping_line) {
      setError('Please select a Shipping Line.');
      return;
    }
    if (!formData.shipping_line_booking_ref_no?.trim()) {
      setError('Shipping Line Booking Ref No / SO No is required.');
      return;
    }

    const cleanContNo = (formData.container_no || '').trim().toUpperCase();
    if (cleanContNo) {
      const cCheck = validateContainerFormat(cleanContNo);
      if (!cCheck.isValid) {
        setError(`Invalid Container Number: ${cCheck.error}`);
        return;
      }
    } else if (formData.container_allocation_status === 'Allocated' && formData.book_type !== 'Loose Cargo') {
      setError('Container number is required when Allocation Status is Allocated (or select Pending).');
      return;
    }

    try {
      setLoading(true);

      const sanitizedPickups = (Array.isArray(formData.pickup_locations) ? formData.pickup_locations : [])
        .map(s => ({
          location: String(s?.location || '').trim(),
          address: String(s?.address || '').trim(),
          notes: String(s?.notes || '').trim(),
        }))
        .filter(s => s.location.length > 0);
      const sanitizedDrops = (Array.isArray(formData.drop_locations) ? formData.drop_locations : [])
        .map(s => ({
          location: String(s?.location || '').trim(),
          address: String(s?.address || '').trim(),
          notes: String(s?.notes || '').trim(),
        }))
        .filter(s => s.location.length > 0);

      const s1 = String(formData.empty_start_location || sanitizedPickups[0]?.location || '').trim();
      const s2 = String(formData.empty_container_pickup_location || sanitizedPickups[1]?.location || '').trim();
      const s3 = String(formData.loaded_pickup_location || sanitizedDrops[0]?.location || '').trim();
      const s4 = String(formData.loaded_container_drop_location || sanitizedDrops[sanitizedDrops.length - 1]?.location || '').trim();

      const line0 = formData.container_lines?.[0] || {};
      const payload = {
        ...formData,
        empty_start_location: s1,
        empty_container_pickup_location: s2,
        loaded_pickup_location: s3,
        loaded_container_drop_location: s4,
        pickup_locations: sanitizedPickups,
        drop_locations: sanitizedDrops,
        pickup_location: s2 || s1 || 'Origin Port CFS',
        loading_location: s3 || 'Sanand Industrial GIDC',
        destination: formData.destination || s4 || 'Mundra Terminal 2',
        total_distance_km: parseFloat(formData.total_distance_km) || parseFloat(formData.route_plan?.total_distance_km) || 0,
        toll_expense: parseFloat(formData.toll_expense) || parseFloat(formData.route_plan?.estimated_toll_inr) || 0,
        route_plan: formData.route_plan || undefined,
        via_stops: Array.isArray(formData.via_stops) ? formData.via_stops : [],
        container_no: cleanContNo,
        container_allocation_status: cleanContNo ? 'Allocated' : (formData.container_allocation_status || 'Pending'),
        container_category: formData.container_category || line0.container_category || 'IMP',
        container_status: (formData.container_category || line0.container_category) === 'EX' ? 'Empty' : 'Loaded',
        payload_capacity: parseFloat(formData.payload_capacity || line0.payload_capacity) || 0,
        tare_weight: parseFloat(formData.tare_weight || line0.tare_weight) || 0,
        operation_type: formData.operation_type || 'Export',
        commercial_doc_type: formData.operation_type === 'Import' ? 'BE' : 'SB',
        commercial_doc_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        be_invoice_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        commercial_doc_date: formData.commercial_doc_date || null,
        booking_validation_date: formData.booking_validation_date || null,
        shipping_line_seal_no: (formData.shipping_line_seal_no || '').trim().toUpperCase(),
        seal_no: (formData.shipping_line_seal_no || '').trim().toUpperCase(),
        particulars: formData.particulars || formData.commodity || '',
        commodity: formData.commodity || formData.particulars || 'General Cargo',
        billing_party_name: formData.billing_party_name || formData.consignor || '',
        declared_value: parseFloat(formData.declared_value) || 0,
        estimated_weight_per_container: parseFloat(formData.estimated_weight_per_container) || null,
        total_order_qty: totalContainersCount,
        container_lines: Array.isArray(formData.container_lines) && formData.container_lines.length > 0
          ? formData.container_lines.map(l => ({
              container_size: l.container_size || '20 ft',
              container_type: l.container_type || 'Dry',
              container_category: l.container_category || formData.container_category || 'IMP',
              payload_capacity: parseFloat(l.payload_capacity) || 0,
              tare_weight: parseFloat(l.tare_weight) || 0,
              quantity: parseInt(l.quantity, 10) || 1
            }))
          : [{ container_size: '20 ft', container_type: 'Dry', container_category: 'IMP', payload_capacity: 0, tare_weight: 0, quantity: 1 }],
        ...(activeCompany?._id ? { company: activeCompany._id } : {})
      };

      let res;
      if (editingBooking?._id) {
        res = await bookingService.updateBooking(editingBooking._id, payload);
      } else {
        res = await bookingService.createBooking(payload);
      }

      const createdObj = res?.data || res;
      const targetB = createdObj?.booking ? createdObj.booking : createdObj;

      if (onBookingCreated) {
        onBookingCreated(targetB, andCreateLR);
      }
      onClose();
    } catch (err) {
      console.error('Error saving booking:', err);
      setError(err?.response?.data?.message || err.message || 'Failed to save booking order.');
    } finally {
      setLoading(false);
    }
  };

  // Keyboard shortcut: F2 to Quick Save
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit(null, false);
      } else if (e.key === 'Escape' && !isCustomerModalOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, formData, isCustomerModalOpen]);

  if (!isOpen) return null;

  return (
    <>
      <div className="booking-modal-overlay" onClick={onClose}>
        <div
          className="enterprise-pro-modal"
          onClick={e => e.stopPropagation()}
        >
          {/* Top Multi-Tone Brand Accent Strip */}
          <div className="pro-modal-accent-strip" />

          {/* ── TOP CONSOLE HEADER BAR (PRO LEVEL) ── */}
          <div className="pro-modal-header">
            <div className="pro-header-left">
              <div className="pro-header-icon-box">
                <Package size={17} />
              </div>
              <div className="pro-header-meta">
                <div className="pro-header-title-row">
                  <h2 className="pro-header-title">
                    {editingBooking
                      ? `Edit Booking — ${editingBooking.booking_no}`
                      : 'New Booking Order'}
                  </h2>
                  {!editingBooking && nextPreview.booking_no && (
                    <span
                      className="pro-badge-finyear font-mono"
                      style={{ background: '#ECFDF5', color: '#065F46', borderColor: '#A7F3D0' }}
                      title="Automatically generated per company on Save (concurrency-safe)"
                    >
                      AUTO: {nextPreview.booking_no}
                    </span>
                  )}
                  <span className="pro-badge-finyear font-mono">
                    FY: {formData.financial_year || defaultFinYear}
                  </span>
                  <span className="pro-badge-carrier">
                    {activeCompany?.name || 'Goyam Logistics'}
                  </span>
                  <span className={`pro-badge-status status-${(formData.status || 'Draft').toLowerCase().replace(/\s+/g, '-')}`}>
                    <span className="status-live-dot" />
                    <span>{formData.status}</span>
                  </span>
                </div>
                <p className="pro-header-sub">
                  <span>Customer Order &amp; Container Nomination</span>
                  <span className="sub-dot">&bull;</span>
                  <span>Press <kbd className="console-kbd">F2</kbd> to Quick Save</span>
                </p>
              </div>
            </div>

            <div className="pro-header-right">
              <button
                type="button"
                className="pro-close-btn"
                onClick={onClose}
                aria-label="Close"
                title="Close (Esc)"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* ── ERROR & WARNING NOTIFICATIONS ── */}
          {error && (
            <div className="form-error-banner" style={{ margin: '8px 16px 0', padding: '6px 12px', fontSize: '0.78rem' }}>
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}
          {refWarning && (
            <div
              style={{
                background: '#FEF3C7',
                border: '1.5px solid #F59E0B',
                color: '#92400E',
                padding: '6px 14px',
                borderRadius: '6px',
                margin: '6px 16px 0',
                fontWeight: 700,
                fontSize: '0.76rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <AlertCircle size={14} color="#D97706" />
              <span>{refWarning}</span>
            </div>
          )}

          {/* ── MODAL FORM BODY: COMPACT 2-COLUMN PRO GRID (ZERO SCROLL) ── */}
          <form onSubmit={e => handleSubmit(e, false)} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <div className="pro-body-scroll">

              {/* ═══ 1. COMPACT TOP STRIP: DOCUMENT & META (6 COLUMNS) ═══ */}
              <div className="pro-section-card sec-amber">
                <div className="pro-section-title">
                  <div className="title-left">
                    <span className="section-pill-badge sec-amber">
                      <FileText size={11} />
                      <span>01</span>
                    </span>
                    <span className="title-text">Document Reference &amp; Order Dates</span>
                  </div>
                </div>

                <div className="console-grid-6">
                  <div className="pro-field-group">
                    <label className="pro-label">Fin. Year (Manual / Advance)</label>
                    <SelectWithOther
                      className="pro-select font-mono font-bold"
                      value={formData.financial_year}
                      onChange={e => setFormData({ ...formData, financial_year: e.target.value })}
                      inputPlaceholder="e.g. 28-29"
                    >
                      {getFinancialYearOptions(formData.financial_year).map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </SelectWithOther>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Book Type</label>
                    <SelectWithOther
                      className="pro-select font-bold"
                      value={formData.book_type}
                      inputPlaceholder="Type book type manually..."
                      onChange={e => {
                        const val = e.target.value;
                        const nextOp = val.toLowerCase().includes('import') ? 'Import' : val.toLowerCase().includes('export') ? 'Export' : formData.operation_type;
                        setFormData({
                          ...formData,
                          book_type: val,
                          operation_type: nextOp,
                          commercial_doc_type: nextOp === 'Import' ? 'BE' : 'SB',
                          ...(val === 'Loose Cargo' ? { container_allocation_status: 'Pending' } : {}),
                        });
                      }}
                    >
                      <option value="Container Export">Container Export</option>
                      <option value="Container Import">Container Import</option>
                      <option value="Domestic Cargo">Domestic Cargo</option>
                      <option value="Empty Repositioning">Empty Repositioning</option>
                      <option value="Loose Cargo">Loose Cargo</option>
                    </SelectWithOther>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Operation Type (BE/SB)</label>
                    <select
                      className="pro-select font-bold"
                      value={formData.operation_type}
                      onChange={e => {
                        const op = e.target.value;
                        setFormData({
                          ...formData,
                          operation_type: op,
                          commercial_doc_type: op === 'Import' ? 'BE' : 'SB',
                        });
                      }}
                    >
                      <option value="Export">Export (SB - Shipping Bill)</option>
                      <option value="Import">Import (BE - Bill of Entry)</option>
                    </select>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Booking Validation Date</label>
                    <input
                      type="date"
                      className="pro-input font-bold"
                      value={formData.booking_validation_date}
                      onChange={e => setFormData({ ...formData, booking_validation_date: e.target.value })}
                      title="Date until which this booking remains valid"
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">
                      Entry No <span style={{ color: '#059669', fontWeight: 700, fontSize: '0.68rem', marginLeft: '4px' }}>AUTO</span>
                    </label>
                    <input
                      type="text"
                      className="pro-input font-mono"
                      value={formData.entry_no}
                      onChange={e => setFormData({ ...formData, entry_no: e.target.value })}
                      placeholder={nextPreview.entry_no ? `Auto: ${nextPreview.entry_no}` : `Auto: B/${formData.financial_year || defaultFinYear}/00001`}
                      title="Leave blank for atomic concurrency-safe auto numbering"
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Booking Date <span className="req">*</span></label>
                    <input
                      type="date"
                      className="pro-input font-bold"
                      value={formData.booking_date}
                      onChange={e => setFormData({ ...formData, booking_date: e.target.value })}
                      required
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Mail Received Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      className="pro-input font-mono"
                      value={formData.mail_received_datetime}
                      onChange={e => setFormData({ ...formData, mail_received_datetime: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* ═══ UPPER ROUTE BLOCK: 4-STAGE EMPTY LOCATION & LOADED DROP (AUTO-SYNCS TO LR) ═══ */}
              <div className="pro-section-card sec-blue">
                <div className="pro-section-title">
                  <div className="title-left">
                    <span className="section-pill-badge sec-blue">
                      <MapPin size={11} />
                      <span>ROUTE</span>
                    </span>
                    <span className="title-text">Container Movement Route — Empty Location &amp; Loaded Drop (Auto-fills in LR)</span>
                  </div>
                </div>
                <RouteMovementFields
                  formData={formData}
                  setFormData={setFormData}
                  inputClass="pro-input"
                  labelClass="pro-label"
                />

                <div className="console-grid-3 mt-1">
                  <div className="pro-field-group">
                    <label className="pro-label">Destination Terminal / Yard</label>
                    <input
                      type="text"
                      className="pro-input"
                      value={formData.destination}
                      onChange={e => setFormData({ ...formData, destination: e.target.value })}
                      placeholder="Terminal 2"
                    />
                  </div>
                  <div className="pro-field-group">
                    <label className="pro-label">Port</label>
                    <input
                      type="text"
                      className="pro-input"
                      value={formData.port}
                      onChange={e => setFormData({ ...formData, port: e.target.value })}
                      placeholder="Mundra Port"
                    />
                  </div>
                  <div className="pro-field-group">
                    <label className="pro-label">POD (Discharge Port)</label>
                    <input
                      type="text"
                      className="pro-input"
                      value={formData.pod}
                      onChange={e => setFormData({ ...formData, pod: e.target.value })}
                      placeholder="Jebel Ali"
                    />
                  </div>
                </div>

                <RouteEstimatorWidget
                  formData={formData}
                  setFormData={setFormData}
                  resetTrigger={isOpen ? editingBooking?._id || 'new' : 0}
                  inputClass="pro-input"
                  labelClass="pro-label"
                  appliedTargetLabel="Booking Distance & Toll"
                />
              </div>

              {/* ═══ ROW 1: 2-COLUMN SPLIT (SHIPPING LINE & PARTIES SIDE-BY-SIDE) ═══ */}
              <div className="pro-2col-layout">
                {/* Left Column: Shipping Line Carrier & Voyage */}
                <div className="pro-section-card sec-blue">
                  <div className="pro-section-title">
                    <div className="title-left">
                      <span className="section-pill-badge sec-blue">
                        <Ship size={11} />
                        <span>02</span>
                      </span>
                      <span className="title-text">Shipping Line, Vessel &amp; Cutoff</span>
                    </div>
                  </div>

                  <div className="console-grid-2">
                    <div className="pro-field-group">
                      <label className="pro-label">Shipping Line <span className="req">*</span></label>
                      <SelectWithOther
                        className="pro-select font-bold"
                        value={formData.shipping_line}
                        onChange={e => setFormData({ ...formData, shipping_line: e.target.value })}
                        otherLabel="Other (Type Shipping Line)..."
                        inputPlaceholder="Type shipping line name..."
                        isEntitySelect
                        required
                      >
                        <option value="">-- Select Line --</option>
                        {shippingLines.map(s => (
                          <option key={s._id} value={s._id}>{s.name} ({s.code || 'SL'})</option>
                        ))}
                      </SelectWithOther>
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Line Booking Ref / SO # <span className="req">*</span></label>
                      <input
                        type="text"
                        className="pro-input font-mono font-bold text-uppercase"
                        value={formData.shipping_line_booking_ref_no}
                        onChange={e => setFormData({ ...formData, shipping_line_booking_ref_no: e.target.value.toUpperCase() })}
                        placeholder="MSK-249210"
                        required
                      />
                    </div>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Vessel Name</label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.vessel_name}
                        onChange={e => setFormData({ ...formData, vessel_name: e.target.value })}
                        placeholder="MSC Clorinda"
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Voyage No</label>
                      <input
                        type="text"
                        className="pro-input font-mono"
                        value={formData.voyage_no}
                        onChange={e => setFormData({ ...formData, voyage_no: e.target.value })}
                        placeholder="V.2410W"
                      />
                    </div>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Gate-In Cut-off Date &amp; Time</label>
                      <input
                        type="datetime-local"
                        className="pro-input font-mono"
                        value={formData.cutoff_datetime}
                        onChange={e => setFormData({ ...formData, cutoff_datetime: e.target.value })}
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Expected Sailing Date</label>
                      <input
                        type="date"
                        className="pro-input"
                        value={formData.sailing_date}
                        onChange={e => setFormData({ ...formData, sailing_date: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="pro-field-group mt-1">
                    <label className="pro-label">Shipping Line Seal Number</label>
                    <input
                      type="text"
                      className="pro-input font-mono font-bold text-uppercase"
                      value={formData.shipping_line_seal_no}
                      onChange={e => setFormData({ ...formData, shipping_line_seal_no: e.target.value.toUpperCase() })}
                      placeholder="e.g. SL-990142 (Provided by Shipping Line)"
                    />
                  </div>
                </div>

                {/* Right Column: Commercial Parties & Invoicing */}
                <div className="pro-section-card sec-purple">
                  <div className="pro-section-title">
                    <div className="title-left">
                      <span className="section-pill-badge sec-purple">
                        <Building2 size={11} />
                        <span>03</span>
                      </span>
                      <span className="title-text">Commercial Parties &amp; Billing</span>
                    </div>
                  </div>

                  <div className="pro-field-group">
                    <div className="customer-field-header">
                      <label className="pro-label mb-0">Customer / Account <span className="req">*</span></label>
                      <button
                        type="button"
                        className="btn-customer-new-badge"
                        onClick={() => setIsCustomerModalOpen(true)}
                        title="Add New Customer"
                      >
                        <Plus size={11} />
                        <span>New</span>
                      </button>
                    </div>
                    <SelectWithOther
                      className="pro-select font-bold"
                      value={formData.customer}
                      onChange={handleCustomerChange}
                      otherLabel="Other (Type Customer Name)..."
                      inputPlaceholder="Type new customer firm name..."
                      isEntitySelect
                      required
                    >
                      <option value="">-- Select Customer --</option>
                      <option value="__NEW__">➕ Add New Customer...</option>
                      {customers.map(c => (
                        <option key={c._id} value={c._id}>{c.name}</option>
                      ))}
                    </SelectWithOther>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Consignor (Shipper) <span className="req">*</span></label>
                      <input
                        type="text"
                        className="pro-input font-bold"
                        value={formData.consignor}
                        onChange={e => setFormData({ ...formData, consignor: e.target.value })}
                        placeholder="Shipper Firm Name"
                        required
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Consignee (Receiver)</label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.consignee}
                        onChange={e => setFormData({ ...formData, consignee: e.target.value })}
                        placeholder="Consignee Importer Unit"
                      />
                    </div>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Bill Party (Invoice To)</label>
                      <input
                        type="text"
                        className="pro-input font-bold"
                        value={formData.billing_party_name}
                        onChange={e => setFormData({ ...formData, billing_party_name: e.target.value })}
                        placeholder="Corporate Billing Account"
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Company A/c (Ledger)</label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.company_account}
                        onChange={e => setFormData({ ...formData, company_account: e.target.value })}
                        placeholder="Main Operating A/c"
                      />
                    </div>
                  </div>

                  <div className="console-grid-3 mt-1">
                    <div className="pro-field-group">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                        <label className="pro-label mb-0">
                          {formData.operation_type === 'Import' ? 'BE No (Bill of Entry)' : 'SB No (Shipping Bill)'}
                        </label>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.62rem',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: '4px',
                            background: formData.operation_type === 'Import' ? '#DBEAFE' : '#FEF3C7',
                            color: formData.operation_type === 'Import' ? '#1D4ED8' : '#B45309',
                          }}
                        >
                          {formData.operation_type === 'Import' ? 'IMP • BE' : 'EXP • SB'}
                        </span>
                      </div>
                      <input
                        type="text"
                        className="pro-input font-mono"
                        value={formData.commercial_doc_no || formData.be_invoice_no}
                        onChange={e => {
                          const val = e.target.value.toUpperCase();
                          setFormData({ ...formData, commercial_doc_no: val, be_invoice_no: val });
                        }}
                        placeholder={formData.operation_type === 'Import' ? 'BE/9912401' : 'SB/8821045'}
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">
                        {formData.operation_type === 'Import' ? 'BE Date' : 'SB Date'}
                      </label>
                      <input
                        type="date"
                        className="pro-input font-mono"
                        value={formData.commercial_doc_date}
                        onChange={e => setFormData({ ...formData, commercial_doc_date: e.target.value })}
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Declared Value (₹)</label>
                      <input
                        type="number"
                        className="pro-input font-mono"
                        value={formData.declared_value}
                        onChange={e => setFormData({ ...formData, declared_value: e.target.value })}
                        placeholder="1500000"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* ═══ ROW 2: 2-COLUMN SPLIT (CARGO/ROUTE & CONTAINERS SIDE-BY-SIDE) ═══ */}
              <div className="pro-2col-layout">
                {/* Left Column: Cargo & Transit Route */}
                <div className="pro-section-card sec-emerald">
                  <div className="pro-section-title">
                    <div className="title-left">
                      <span className="section-pill-badge sec-emerald">
                        <MapPin size={11} />
                        <span>04</span>
                      </span>
                      <span className="title-text">Cargo &amp; Transit Route</span>
                    </div>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Commodity / Particulars <span className="req">*</span></label>
                    <input
                      type="text"
                      className="pro-input font-bold"
                      value={formData.commodity || formData.particulars}
                      onChange={e => setFormData({ ...formData, commodity: e.target.value, particulars: e.target.value })}
                      placeholder="e.g. Heavy Machineries & Industrial Spares"
                      required
                    />
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Est. Weight / Box (MT)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="pro-input font-mono"
                        value={formData.estimated_weight_per_container}
                        onChange={e => setFormData({ ...formData, estimated_weight_per_container: e.target.value })}
                        placeholder="21.50"
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Special Remarks</label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.remarks}
                        onChange={e => setFormData({ ...formData, remarks: e.target.value })}
                        placeholder="Special handling instructions..."
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Container Requirements Breakdown */}
                <div className="pro-section-card sec-indigo">
                  <div className="pro-section-title">
                    <div className="title-left">
                      <span className="section-pill-badge sec-indigo">
                        <Boxes size={11} />
                        <span>05</span>
                      </span>
                      <span className="title-text">Containers Order ({totalContainersCount} Boxes)</span>
                    </div>

                    <button
                      type="button"
                      className="btn-add-container-size"
                      onClick={handleAddContainerLine}
                      title="Add Container Size"
                    >
                      <Plus size={12} />
                      <span>Add Size</span>
                    </button>
                  </div>

                  <div className="pro-containers-table-wrap">
                    <table className="pro-containers-table">
                      <thead>
                        <tr>
                          <th style={{ width: '21%' }}>Size</th>
                          <th style={{ width: '19%' }}>Type</th>
                          <th style={{ width: '18%' }}>Cat (EX/IMP)</th>
                          <th style={{ width: '14%' }}>Payload(T)</th>
                          <th style={{ width: '13%' }}>Tare(T)</th>
                          <th style={{ width: '9%' }} className="text-center">Qty</th>
                          <th style={{ width: '6%' }} className="text-center">Del</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formData.container_lines.map((line, idx) => (
                          <tr key={idx}>
                            <td>
                              <SelectWithOther
                                className="table-input font-bold"
                                value={line.container_size}
                                onChange={e => handleLineChange(idx, 'container_size', e.target.value)}
                                inputPlaceholder="e.g. 22 ft / Loose"
                              >
                                <option value="20 ft">20 FT Std</option>
                                <option value="40 ft">40 FT Std</option>
                                <option value="40 ft HC">40 FT HC</option>
                              </SelectWithOther>
                            </td>
                            <td>
                              <SelectWithOther
                                className="table-input"
                                value={line.container_type}
                                onChange={e => handleLineChange(idx, 'container_type', e.target.value)}
                                inputPlaceholder="e.g. Tank / Bulk"
                              >
                                <option value="Dry">Dry</option>
                                <option value="Reefer">Reefer</option>
                                <option value="Open Top">Open Top</option>
                                <option value="Flat Rack">Flat Rack</option>
                              </SelectWithOther>
                            </td>
                            <td>
                              <select
                                className="table-input font-bold"
                                value={line.container_category || 'IMP'}
                                onChange={e => handleLineChange(idx, 'container_category', e.target.value)}
                                title="EX = Empty Container | IMP = Loaded Container"
                              >
                                <option value="IMP">IMP (Load)</option>
                                <option value="EX">EX (Empty)</option>
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="table-input font-mono text-center"
                                value={line.payload_capacity ?? ''}
                                onChange={e => handleLineChange(idx, 'payload_capacity', e.target.value)}
                                placeholder="28"
                                title="Payload Capacity (MT)"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="table-input font-mono text-center"
                                value={line.tare_weight ?? ''}
                                onChange={e => handleLineChange(idx, 'tare_weight', e.target.value)}
                                placeholder="2.3"
                                title="Empty Tare Weight (MT)"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="1"
                                max="100"
                                className="table-input font-mono font-bold text-center"
                                value={line.quantity}
                                onChange={e => handleLineChange(idx, 'quantity', Math.max(1, parseInt(e.target.value, 10) || 1))}
                              />
                            </td>
                            <td className="text-center">
                              {formData.container_lines.length > 1 && (
                                <button
                                  type="button"
                                  className="btn-table-del"
                                  onClick={() => handleRemoveContainerLine(idx)}
                                  title="Remove Line"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Container Allocation & Master Weight Snapshot — Pro 2-Row Balanced Layout */}
                  <div
                    style={{
                      marginTop: '10px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(115px, 1fr) minmax(150px, 1.35fr) minmax(125px, 1.05fr)',
                        gap: '10px',
                        alignItems: 'end'
                      }}
                    >
                      <div className="pro-field-group" style={{ minWidth: 0 }}>
                        <label className="pro-label" style={{ whiteSpace: 'nowrap' }}>Alloc. Status</label>
                        <select
                          className="pro-select font-bold"
                          style={{ width: '100%', height: '36px' }}
                          value={formData.container_allocation_status}
                          onChange={e => setFormData({ ...formData, container_allocation_status: e.target.value })}
                        >
                          <option value="Pending">⏳ Pending</option>
                          <option value="Allocated">✓ Allocated</option>
                        </select>
                      </div>

                      <div className="pro-field-group" style={{ minWidth: 0 }}>
                        <label className="pro-label" style={{ whiteSpace: 'nowrap', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>Container No {formData.container_allocation_status === 'Pending' ? '' : '*'}</span>
                          {formData.container_allocation_status === 'Pending' && (
                            <span style={{ fontSize: '0.62rem', color: '#D97706', fontWeight: 700, textTransform: 'none' }}>Optional</span>
                          )}
                        </label>
                        <input
                          type="text"
                          className="pro-input font-mono font-bold text-uppercase"
                          style={{ width: '100%', height: '36px', boxSizing: 'border-box' }}
                          value={formData.container_no}
                          onChange={e => {
                            const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                            setFormData({
                              ...formData,
                              container_no: v,
                              container_allocation_status: v.length > 0 ? 'Allocated' : 'Pending',
                            });
                          }}
                          maxLength={11}
                          placeholder={formData.container_allocation_status === 'Pending' ? 'Awaited (Pending)' : 'ABCD1234567'}
                        />
                      </div>

                      <div className="pro-field-group" style={{ minWidth: 0 }}>
                        <label className="pro-label" style={{ whiteSpace: 'nowrap' }}>Category (EX/IMP)</label>
                        <select
                          className="pro-select font-bold"
                          style={{ width: '100%', height: '36px' }}
                          value={formData.container_category}
                          onChange={e => setFormData({ ...formData, container_category: e.target.value })}
                        >
                          <option value="IMP">IMP (Loaded)</option>
                          <option value="EX">EX (Empty)</option>
                        </select>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '10px',
                        alignItems: 'end'
                      }}
                    >
                      <div className="pro-field-group" style={{ minWidth: 0 }}>
                        <label className="pro-label" style={{ whiteSpace: 'nowrap' }}>Payload Cap. (MT)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="pro-input font-mono"
                          style={{ width: '100%', height: '36px', boxSizing: 'border-box' }}
                          value={formData.payload_capacity}
                          onChange={e => setFormData({ ...formData, payload_capacity: e.target.value })}
                          placeholder="e.g. 28.20 MT"
                          title="Max Payload Capacity (MT)"
                        />
                      </div>

                      <div className="pro-field-group" style={{ minWidth: 0 }}>
                        <label className="pro-label" style={{ whiteSpace: 'nowrap' }}>Tare Weight (MT)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="pro-input font-mono"
                          style={{ width: '100%', height: '36px', boxSizing: 'border-box' }}
                          value={formData.tare_weight}
                          onChange={e => setFormData({ ...formData, tare_weight: e.target.value })}
                          placeholder="e.g. 2.30 MT"
                          title="Empty Container Tare Weight (MT)"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pro-containers-summary-bar">
                    <div className="summary-left">
                      <Boxes size={13} className="summary-icon" />
                      <span className="summary-title">Total Booked Quantity:</span>
                    </div>
                    <span className="summary-badge font-mono">
                      {totalContainersCount} Containers
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* ── MODAL FOOTER DOCK (PRO LEVEL & SEPARATED BUTTONS) ── */}
            <div className="pro-modal-footer">
              <div className="pro-stage-selector-wrap">
                <span className="stage-selector-label">Stage:</span>
                <div className="status-radio-pill-group">
                  <button
                    type="button"
                    className={`status-radio-pill ${formData.status === 'Draft' ? 'active' : ''}`}
                    onClick={() => setFormData({ ...formData, status: 'Draft' })}
                    title="Mark as Draft Stage (Open for modifications)"
                  >
                    <span className="stage-icon">📝</span>
                    <span>Draft</span>
                  </button>
                  <button
                    type="button"
                    className={`status-radio-pill confirmed ${formData.status === 'Confirmed' ? 'active' : ''}`}
                    onClick={() => setFormData({ ...formData, status: 'Confirmed' })}
                    title="Mark as Confirmed (Ready for LR Dispatches)"
                  >
                    <span className="stage-icon">🔒</span>
                    <span>Confirmed</span>
                  </button>
                </div>
              </div>

              <div className="pro-footer-actions">
                <button
                  type="button"
                  className="btn-pro-cancel"
                  onClick={onClose}
                  disabled={loading}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn-pro-save"
                  disabled={loading}
                  title="Save Booking Order (F2)"
                >
                  <CheckCircle2 size={17} strokeWidth={2.4} />
                  <span>{loading ? 'Saving...' : editingBooking ? 'Update Booking' : 'Save Booking'}</span>
                </button>

                {!editingBooking && (
                  <button
                    type="button"
                    className="btn-pro-dispatch"
                    onClick={e => handleSubmit(e, true)}
                    disabled={loading}
                    title="Save this booking and immediately open the LR Dispatch Console for the first truck"
                  >
                    <Truck size={17} strokeWidth={2.4} />
                    <span>Save &amp; Dispatch First LR</span>
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* ── CUSTOMER CREATION MODAL ── */}
      {isCustomerModalOpen && (
        <CustomerFormModal
          isOpen={isCustomerModalOpen}
          onClose={() => setIsCustomerModalOpen(false)}
          onCustomerSaved={(newCustomer) => {
            setCustomers(prev => [newCustomer, ...prev]);
            setFormData(prev => ({
              ...prev,
              customer: newCustomer._id,
              consignor: prev.consignor || newCustomer.name,
              billing_party_name: prev.billing_party_name || newCustomer.name
            }));
            setIsCustomerModalOpen(false);
          }}
        />
      )}
    </>
  );
};

export default CreateBookingModal;
