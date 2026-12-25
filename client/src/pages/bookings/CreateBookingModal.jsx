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
  Search,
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
import ConsignorFormModal from '../masters/ConsignorFormModal';
import ShippingLineFormModal from '../masters/ShippingLineFormModal';
import PortQuickModal from '../masters/PortQuickModal';
import RouteMovementFields from '../../components/common/RouteMovementFields';
import RouteEstimatorWidget from '../../components/common/RouteEstimatorWidget';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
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
  const [consignors, setConsignors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [masterCounts, setMasterCounts] = useState({
    customers: 0,
    shippingLines: 0,
    locations: 0,
    vehicles: 0,
    drivers: 0,
    consignors: 0,
  });

  // Searchable dropdown states for Customer & Container Vehicle Pickers
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [openVehicleRowIdx, setOpenVehicleRowIdx] = useState(null);
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState('');

  // Live sequence preview state (read-only; server increments atomically on Save)
  const [nextPreview, setNextPreview] = useState({ booking_no: '', entry_no: '' });

  // Customer & Consignor/Consignee/ShippingLine/Port Quick Add Modals
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [showConsignorModal, setShowConsignorModal] = useState(false);
  const [consignorModalRole, setConsignorModalRole] = useState('Consignor');
  const [showShippingLineModal, setShowShippingLineModal] = useState(false);
  const [portQuickTarget, setPortQuickTarget] = useState(null); // 'port' | 'pod' | null

  // Default financial year (e.g. 26-27)
  const defaultFinYear = useMemo(() => getCurrentFinancialYear(), []);

  // Form State — Pure Booking Fields
  const [formData, setFormData] = useState({
    financial_year: defaultFinYear,
    entry_no: '',
    job_no: '',
    book_type: 'Containerized',
    operation_type: 'Export',
    commercial_doc_type: 'SB',
    booking_no: '',
    entry_date: new Date().toISOString().split('T')[0],
    booking_date: new Date().toISOString().split('T')[0],
    booking_validation_date: '',
    mail_received_datetime: new Date().toISOString().slice(0, 16),

    // Shipping Line & Vessel
    shipping_line: '',
    shipping_line_booking_ref_no: '',
    shipping_line_seal_no: '',
    e_seal_no: '',
    vessel_name: '',
    voyage_no: '',
    cutoff_datetime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    sailing_date: '',
    port: 'Mundra Port',
    pod: '',

    // Parties & Billing
    customer: '',
    consignor: '',
    consignor_id: '',
    consignor_address: '',
    consignor_city: '',
    consignor_state: '',
    consignor_gstin: '',
    consignor_mobile: '',
    consignee: '',
    consignee_id: '',
    consignee_address: '',
    consignee_city: '',
    consignee_state: '',
    consignee_gstin: '',
    consignee_mobile: '',
    factory_unit_number: '',
    factory_unit_name: '',
    factory_area_name: '',
    factory_area_code: '',
    factory_unit_address: '',
    billing_mode: 'DIRECT',
    billing_party: '',
    billing_party_name: '',
    billing_party_gstin: '',
    billing_party_pan: '',
    billing_party_address: '',
    billing_party_state_code: '',
    company_account: 'Main Operating A/c',

    // Cargo & Transit Route
    commodity: '',
    particulars: '',
    be_invoice_no: '',
    commercial_doc_no: '',
    commercial_doc_date: '',
    declared_value: '',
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
    container_category: 'EX',
    payload_capacity: '',
    tare_weight: '',
    container_size: '20 ft',
    container_type: 'Dry',
    container_lines: [
      {
        container_no: '',
        vehicle_number: '',
        container_size: '20 ft',
        container_type: 'Dry',
        container_category: 'EX',
        payload_capacity: '',
        tare_weight: '',
        max_gross_weight: '',
        cargo_weight: '',
        cargo_weight_unit: 'MT',
        allocation_status: 'Pending',
        allocated_lr: null,
        allocated_lr_no: '',
        repositioning_lr: null,
        repositioning_lr_no: '',
        container_validity_date: '',
        container_location: '',
        loose_length: '',
        loose_width: '',
        loose_height: '',
        loose_dim_unit: 'ft',
        quantity: 1,
      }
    ],

    // Lifecycle & Governance
    status: 'Draft',
    remarks: ''
  });

  // Calculate container totals & total Cargo Weight (MT)
  const totalContainersCount = useMemo(() => {
    if (!Array.isArray(formData.container_lines)) return 1;
    return formData.container_lines.reduce((sum, line) => sum + (parseInt(line.quantity, 10) || 1), 0);
  }, [formData.container_lines]);

  const totalCargoWeightMt = useMemo(() => {
    if (!Array.isArray(formData.container_lines)) return 0;
    const sum = formData.container_lines.reduce((acc, l) => {
      const w = parseFloat(l.cargo_weight) || 0;
      return acc + (l.cargo_weight_unit === 'KG' ? w / 1000 : w);
    }, 0);
    return Math.round(sum * 1000) / 1000;
  }, [formData.container_lines]);

  // Port dropdown options built from LocationMaster (ports/ICDs/CFS first) + standard fallback ports
  const portOptions = useMemo(() => {
    const basePorts = [
      'Mundra Port',
      'Nhava Sheva (JNPT)',
      'Hazira Port',
      'Pipavav Port',
      'Kandla Port (Deendayal)',
      'Jebel Ali',
      'Colombo',
      'Singapore',
    ];
    const seen = new Set();
    const result = [];
    const sortedLocs = [...(locations || [])].sort((a, b) => {
      const aIsPort = ['port', 'ICD', 'CFS'].includes(a.type) ? 0 : 1;
      const bIsPort = ['port', 'ICD', 'CFS'].includes(b.type) ? 0 : 1;
      if (aIsPort !== bIsPort) return aIsPort - bIsPort;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
    for (const loc of sortedLocs) {
      const nm = String(loc?.name || '').trim();
      if (!nm) continue;
      const key = nm.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ label: loc.city && !nm.toLowerCase().includes(loc.city.toLowerCase()) ? `${nm} (${loc.city})` : nm, value: nm });
    }
    for (const p of basePorts) {
      if (!seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        result.push({ label: p, value: p });
      }
    }
    return result;
  }, [locations]);

  // Unified Party Directory merging Consignor/Consignee Master + Unified CustomerMaster roles
  const allUnifiedParties = useMemo(() => {
    const map = new Map();
    for (const c of consignors || []) {
      if (c?._id) map.set(c._id, c);
    }
    for (const c of customers || []) {
      if (!c?._id || map.has(c._id)) continue;
      const roles = c.party_roles || {};
      const roleLabel =
        roles.is_consignor && roles.is_consignee
          ? 'Both'
          : roles.is_consignor
            ? 'Consignor'
            : roles.is_consignee
              ? 'Consignee'
              : 'Both';
      map.set(c._id, { ...c, party_role: roleLabel });
    }
    return Array.from(map.values());
  }, [consignors, customers]);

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
        setConsignors(data.consignors || []);
        setVehicles(data.vehicles || []);
        if (data.counts) {
          setMasterCounts(data.counts);
        }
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
      const inferredOpType = b.operation_type || (String(b.book_type || '').toLowerCase().includes('import') ? 'Import' : String(b.book_type || '').toLowerCase().includes('domestic') ? 'Domestic' : 'Export');
      const normalizedBookType = ['Container Export', 'Container Import'].includes(b.book_type)
        ? 'Containerized'
        : (b.book_type || 'Containerized');
      setFormData({
        financial_year: b.financial_year || defaultFinYear,
        entry_no: b.entry_no || '',
        job_no: b.job_no || '',
        book_type: normalizedBookType,
        operation_type: inferredOpType,
        commercial_doc_type: inferredOpType === 'Import' ? 'BE' : inferredOpType === 'Domestic' ? 'DOM' : 'SB',
        booking_no: b.booking_no || '',
        entry_date: b.entry_date
          ? new Date(b.entry_date).toISOString().split('T')[0]
          : (b.createdAt ? new Date(b.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
        booking_date: b.booking_date ? new Date(b.booking_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        booking_validation_date: b.booking_validation_date ? new Date(b.booking_validation_date).toISOString().split('T')[0] : '',
        mail_received_datetime: b.mail_received_datetime ? new Date(b.mail_received_datetime).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16),
        shipping_line: b.shipping_line?._id || b.shipping_line || '',
        shipping_line_booking_ref_no: b.shipping_line_booking_ref_no || '',
        shipping_line_seal_no: b.shipping_line_seal_no || b.seal_no || '',
        e_seal_no: b.e_seal_no || '',
        vessel_name: b.vessel_name || '',
        voyage_no: b.voyage_no || '',
        cutoff_datetime: b.cutoff_datetime ? new Date(b.cutoff_datetime).toISOString().slice(0, 16) : '',
        sailing_date: b.sailing_date ? new Date(b.sailing_date).toISOString().split('T')[0] : '',
        port: b.port || 'Mundra Port',
        pod: b.pod || '',
        customer: b.customer?._id || b.customer || '',
        consignor: b.consignor || '',
        consignor_id: b.consignor_id?._id || b.consignor_id || '',
        consignor_address: b.consignor_address || '',
        consignor_city: b.consignor_city || '',
        consignor_state: b.consignor_state || '',
        consignor_gstin: b.consignor_gstin || '',
        consignor_mobile: b.consignor_mobile || '',
        consignee: b.consignee || '',
        consignee_id: b.consignee_id?._id || b.consignee_id || '',
        consignee_address: b.consignee_address || '',
        consignee_city: b.consignee_city || '',
        consignee_state: b.consignee_state || '',
        consignee_gstin: b.consignee_gstin || '',
        consignee_mobile: b.consignee_mobile || '',
        factory_unit_number: b.factory_unit_number || '',
        factory_unit_name: b.factory_unit_name || '',
        factory_area_name: b.factory_area_name || '',
        factory_area_code: b.factory_area_code || '',
        factory_unit_address: b.factory_unit_address || '',
        billing_mode: b.billing_mode || 'DIRECT',
        billing_party: b.billing_party?._id || b.billing_party || '',
        billing_party_name: b.billing_party_name || b.consignor || '',
        billing_party_gstin: b.billing_party_gstin || '',
        billing_party_pan: b.billing_party_pan || '',
        billing_party_address: b.billing_party_address || '',
        billing_party_state_code: b.billing_party_state_code || '',
        company_account: b.company_account || 'Main Operating A/c',
        commodity: b.commodity || b.particulars || '',
        particulars: b.particulars || b.commodity || '',
        be_invoice_no: b.commercial_doc_no || b.be_invoice_no || '',
        commercial_doc_no: b.commercial_doc_no || b.be_invoice_no || '',
        commercial_doc_date: b.commercial_doc_date ? new Date(b.commercial_doc_date).toISOString().split('T')[0] : '',
        declared_value: b.declared_value || '',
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
        container_category:
          b.container_category ||
          (inferredOpType === 'Export' || String(b.book_type || '').toLowerCase().includes('repositioning') || String(b.container_status || '').toLowerCase() === 'empty'
            ? 'EX'
            : 'IMP'),
        payload_capacity: b.payload_capacity !== undefined && b.payload_capacity !== null ? String(b.payload_capacity) : '',
        tare_weight: b.tare_weight !== undefined && b.tare_weight !== null ? String(b.tare_weight) : '',
        container_size: b.container_size || '20 ft',
        container_type: b.container_type || 'Dry',
        container_lines: Array.isArray(b.container_lines) && b.container_lines.length > 0
          ? b.container_lines.flatMap((l) => {
              const qty = Math.max(1, parseInt(l.quantity, 10) || 1);
              const valDate = l.container_validity_date
                ? new Date(l.container_validity_date).toISOString().split('T')[0]
                : (b.booking_validation_date ? new Date(b.booking_validation_date).toISOString().split('T')[0] : '');
              const baseRow = {
                container_no: l.container_no || (b.container_lines.length === 1 ? (b.container_no || '') : ''),
                vehicle_number: l.vehicle_number || (b.container_lines.length === 1 ? (b.vehicle_number || '') : ''),
                container_size: l.container_size || '20 ft',
                container_type: l.container_type || 'Dry',
                container_category: l.container_category || b.container_category || (inferredOpType === 'Export' ? 'EX' : 'IMP'),
                payload_capacity: l.payload_capacity || b.payload_capacity || '',
                tare_weight: l.tare_weight || b.tare_weight || '',
                max_gross_weight: l.max_gross_weight || '',
                cargo_weight: l.cargo_weight || '',
                cargo_weight_unit: l.cargo_weight_unit === 'KG' ? 'KG' : 'MT',
                allocation_status: l.allocated_lr || l.allocation_status === 'Allocated' ? 'Allocated' : 'Pending',
                allocated_lr: l.allocated_lr?._id || l.allocated_lr || null,
                allocated_lr_no: l.allocated_lr_no || '',
                repositioning_lr: l.repositioning_lr?._id || l.repositioning_lr || null,
                repositioning_lr_no: l.repositioning_lr_no || '',
                container_validity_date: valDate,
                container_location: l.container_location || (b.container_lines.length === 1 ? (b.container_location || '') : ''),
                loose_length: l.loose_length ?? '',
                loose_width: l.loose_width ?? '',
                loose_height: l.loose_height ?? '',
                loose_dim_unit: l.loose_dim_unit || 'ft',
                quantity: 1,
              };
              if (qty > 1 && !l.container_no) {
                const assignedCount = Number(l.assigned_quantity) || 0;
                return Array.from({ length: qty }, (_, subIdx) => ({
                  ...baseRow,
                  ...(subIdx === 0 && l._id ? { _id: l._id } : {}),
                  allocation_status: subIdx < assignedCount ? 'Allocated' : 'Pending',
                }));
              }
              return [{ ...baseRow, ...(l._id ? { _id: l._id } : {}) }];
            })
          : [{
              container_no: b.container_no || '',
              vehicle_number: b.vehicle_number || '',
              container_size: b.container_size || '20 ft',
              container_type: b.container_type || 'Dry',
              max_gross_weight: '',
              cargo_weight: '',
              cargo_weight_unit: 'MT',
              allocation_status: 'Pending',
              allocated_lr: null,
              allocated_lr_no: '',
              repositioning_lr: null,
              repositioning_lr_no: '',
              container_validity_date: b.booking_validation_date ? new Date(b.booking_validation_date).toISOString().split('T')[0] : '',
              loose_length: '',
              loose_width: '',
              loose_height: '',
              loose_dim_unit: 'ft',
              quantity: 1,
            }],
        status: b.status || 'Draft',
        remarks: b.remarks || ''
      });
    } else {
      setFormData({
        financial_year: defaultFinYear,
        entry_no: '',
        job_no: '',
        book_type: 'Containerized',
        operation_type: 'Export',
        commercial_doc_type: 'SB',
        booking_no: '',
        entry_date: new Date().toISOString().split('T')[0],
        booking_date: new Date().toISOString().split('T')[0],
        booking_validation_date: '',
        mail_received_datetime: new Date().toISOString().slice(0, 16),
        shipping_line: '',
        shipping_line_booking_ref_no: '',
        shipping_line_seal_no: '',
        e_seal_no: '',
        vessel_name: '',
        voyage_no: '',
        cutoff_datetime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
        sailing_date: '',
        port: 'Mundra Port',
        pod: '',
        customer: '',
        consignor: '',
        consignor_id: '',
        consignor_address: '',
        consignor_city: '',
        consignor_state: '',
        consignor_gstin: '',
        consignor_mobile: '',
        consignee: '',
        consignee_id: '',
        consignee_address: '',
        consignee_city: '',
        consignee_state: '',
        consignee_gstin: '',
        consignee_mobile: '',
        factory_unit_number: '',
        factory_unit_name: '',
        factory_area_name: '',
        factory_area_code: '',
        factory_unit_address: '',
        billing_mode: 'DIRECT',
        billing_party: '',
        billing_party_name: '',
        billing_party_gstin: '',
        billing_party_pan: '',
        billing_party_address: '',
        billing_party_state_code: '',
        company_account: 'Main Operating A/c',
        commodity: '',
        particulars: '',
        be_invoice_no: '',
        commercial_doc_no: '',
        commercial_doc_date: '',
        declared_value: '',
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
        container_category: 'EX',
        payload_capacity: '',
        tare_weight: '',
        container_size: '20 ft',
        container_type: 'Dry',
        container_lines: [
          {
            container_no: '',
            vehicle_number: '',
            container_size: '20 ft',
            container_type: 'Dry',
            container_category: 'EX',
            payload_capacity: '',
            tare_weight: '',
            max_gross_weight: '',
            cargo_weight: '',
            cargo_weight_unit: 'MT',
            allocation_status: 'Pending',
            allocated_lr: null,
            allocated_lr_no: '',
            repositioning_lr: null,
            repositioning_lr_no: '',
            container_validity_date: '',
            container_location: '',
            loose_length: '',
            loose_width: '',
            loose_height: '',
            loose_dim_unit: 'ft',
            quantity: 1,
          }
        ],
        status: 'Draft',
        remarks: ''
      });
    }
  }, [isOpen, editingBooking, defaultFinYear]);

  // Handle Customer Selection (supports Master list pick, Quick New modal, or Other manual name)
  const applyUnitFromList = (unitNo, unitList = [], currentForm = formData) => {
    const matched = unitList.find(
      (fa) => String(fa.unit_number || '').toLowerCase() === String(unitNo || '').toLowerCase()
    );
    if (!matched) {
      return {
        factory_unit_number: '',
        factory_unit_name: '',
        factory_area_name: '',
        factory_area_code: '',
        factory_unit_address: '',
      };
    }
    const fullAddr = [
      matched.address,
      matched.area_name,
      matched.area_code ? `[${matched.area_code}]` : '',
      matched.city,
      matched.state,
      matched.pincode,
    ]
      .filter(Boolean)
      .join(', ');
    const cityOrArea = matched.city || matched.area_name || matched.unit_name || '';
    const isImp = String(currentForm.operation_type || '').toLowerCase() === 'import';
    const curPickups = Array.isArray(currentForm.pickup_locations) ? [...currentForm.pickup_locations] : [];
    const curDrops = Array.isArray(currentForm.drop_locations) ? [...currentForm.drop_locations] : [];

    const noteStr = [
      matched.unit_number,
      matched.unit_name,
      matched.area_code ? `Area: ${matched.area_code}` : '',
      fullAddr,
    ]
      .filter(Boolean)
      .join(' • ');

    if (isImp) {
      curDrops[1] = { ...(curDrops[1] || {}), location: cityOrArea, address: noteStr, notes: 'Loaded Container Drop' };
    } else {
      curDrops[0] = { ...(curDrops[0] || {}), location: cityOrArea, address: noteStr, notes: 'Loaded Pickup' };
    }

    return {
      factory_unit_number: matched.unit_number || '',
      factory_unit_name: matched.unit_name || '',
      factory_area_name: matched.area_name || '',
      factory_area_code: matched.area_code || '',
      factory_unit_address: fullAddr,
      ...(isImp
        ? { loaded_container_drop_location: cityOrArea, destination: cityOrArea }
        : { loaded_pickup_location: cityOrArea, loading_location: cityOrArea }),
      pickup_locations: curPickups,
      drop_locations: curDrops,
    };
  };

  const resolve4WayRulePatch = (cust, opType, currentForm) => {
    if (!cust || !Array.isArray(cust.party_link_rules) || cust.party_link_rules.length === 0) return {};
    const rule =
      cust.party_link_rules.find((r) => r.operation_type === opType && r.is_default) ||
      cust.party_link_rules.find((r) => r.operation_type === opType) ||
      cust.party_link_rules.find((r) => r.operation_type === 'All' && r.is_default) ||
      cust.party_link_rules.find((r) => r.operation_type === 'All');
    if (!rule) return {};

    const findParty = (idVal, nameVal) =>
      allUnifiedParties.find((p) => (idVal && p._id === (idVal?._id || idVal)) || (nameVal && p.name?.toLowerCase() === nameVal.toLowerCase())) || null;

    const patch = {};
    const cnor = findParty(rule.consignor_id, rule.consignor_name);
    if (cnor) {
      patch.consignor_id = cnor._id;
      patch.consignor = cnor.name;
      patch.consignor_address = [cnor.address, cnor.city, cnor.state, cnor.pincode].filter(Boolean).join(', ');
      patch.consignor_city = cnor.city || '';
      patch.consignor_state = cnor.state || '';
      patch.consignor_gstin = cnor.gstin || '';
      patch.consignor_mobile = cnor.mobile || cnor.phone || cnor.contact_no || '';
    } else if (rule.consignor_name) {
      patch.consignor = rule.consignor_name;
    }

    const cnee = findParty(rule.consignee_id, rule.consignee_name);
    if (cnee) {
      patch.consignee_id = cnee._id;
      patch.consignee = cnee.name;
      patch.consignee_address = [cnee.address, cnee.city, cnee.state, cnee.pincode].filter(Boolean).join(', ');
      patch.consignee_city = cnee.city || '';
      patch.consignee_state = cnee.state || '';
      patch.consignee_gstin = cnee.gstin || '';
      patch.consignee_mobile = cnee.mobile || cnee.phone || cnee.contact_no || '';
    } else if (rule.consignee_name) {
      patch.consignee = rule.consignee_name;
    }

    const bp = findParty(rule.billing_party_id, rule.billing_party_name);
    if (bp) {
      patch.billing_mode = bp._id === cust._id ? 'DIRECT' : 'CUSTOM_BILLING_PARTY';
      patch.billing_party = bp._id;
      patch.billing_party_name = bp.name;
      patch.billing_party_gstin = bp.gstin || '';
      patch.billing_party_pan = bp.pan_no || '';
      patch.billing_party_address = [bp.address, bp.city, bp.state].filter(Boolean).join(', ');
      patch.billing_party_state_code = bp.state_code || '';
    } else if (rule.billing_party_name) {
      patch.billing_party_name = rule.billing_party_name;
    }

    if (rule.factory_unit_number && Array.isArray(cust.factory_addresses)) {
      Object.assign(patch, applyUnitFromList(rule.factory_unit_number, cust.factory_addresses, { ...currentForm, operation_type: opType }));
    }
    return patch;
  };

  const applyCustomerSelection = (cust, valId, extraParties = allUnifiedParties) => {
    const resolvedName = cust?.name || valId;
    const units = Array.isArray(cust?.factory_addresses) ? cust.factory_addresses : [];
    const autoUnitPatch =
      units.length === 1
        ? applyUnitFromList(units[0].unit_number, units, formData)
        : applyUnitFromList('', [], formData);

    const rulePatch = resolve4WayRulePatch(cust, formData.operation_type || 'Export', formData);

    const custConsignors = extraParties.filter(
      (cc) =>
        (cc.party_roles?.is_consignor || cc.party_role === 'Consignor' || cc.party_role === 'Both') &&
        Array.isArray(cc.linked_customers) &&
        cc.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === valId)
    );
    const custConsignees = extraParties.filter(
      (cc) =>
        (cc.party_roles?.is_consignee || cc.party_role === 'Consignee' || cc.party_role === 'Both') &&
        Array.isArray(cc.linked_customers) &&
        cc.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === valId)
    );
    const defaultConsignor = custConsignors[0] || null;
    const defaultConsignee = custConsignees[0] || null;

    setFormData(prev => ({
      ...prev,
      customer: valId,
      consignor: defaultConsignor ? defaultConsignor.name : ((!prev.consignor || prev.consignor === prev.customer) ? resolvedName : prev.consignor),
      consignor_id: defaultConsignor ? defaultConsignor._id : (cust?.party_roles?.is_consignor !== false ? valId : prev.consignor_id),
      consignor_address: defaultConsignor
        ? [defaultConsignor.address, defaultConsignor.city, defaultConsignor.state, defaultConsignor.pincode].filter(Boolean).join(', ')
        : (cust?.address ? [cust.address, cust.city, cust.state, cust.pincode].filter(Boolean).join(', ') : prev.consignor_address),
      consignor_city: defaultConsignor ? (defaultConsignor.city || '') : (cust?.city || prev.consignor_city),
      consignor_state: defaultConsignor ? (defaultConsignor.state || '') : (cust?.state || prev.consignor_state),
      consignor_gstin: defaultConsignor ? (defaultConsignor.gstin || '') : (cust?.gstin || prev.consignor_gstin),
      consignor_mobile: defaultConsignor ? (defaultConsignor.mobile || '') : (cust?.phone || cust?.contact_no || prev.consignor_mobile),
      ...(defaultConsignee && !prev.consignee
        ? {
            consignee: defaultConsignee.name,
            consignee_id: defaultConsignee._id,
            consignee_address: [defaultConsignee.address, defaultConsignee.city, defaultConsignee.state, defaultConsignee.pincode].filter(Boolean).join(', '),
            consignee_city: defaultConsignee.city || '',
            consignee_state: defaultConsignee.state || '',
            consignee_gstin: defaultConsignee.gstin || '',
            consignee_mobile: defaultConsignee.mobile || '',
          }
        : {}),
      billing_mode: cust?.billing_mode || 'DIRECT',
      billing_party: cust?.billing_party?._id || cust?.billing_party || valId,
      billing_party_name: cust?.billing_party_name || resolvedName,
      billing_party_gstin: cust?.billing_party_gstin || cust?.gstin || '',
      billing_party_pan: cust?.billing_party_pan || cust?.pan_no || '',
      billing_party_address: cust?.billing_party_address || cust?.address || '',
      billing_party_state_code: cust?.billing_party_state_code || cust?.state_code || '',
      ...autoUnitPatch,
      ...rulePatch,
    }));
  };

  const handleCustomerChange = (e) => {
    const val = e.target.value;
    if (val === '__NEW__') {
      setIsCustomerModalOpen(true);
      return;
    }
    const trimmedLow = String(val || '').trim().toLowerCase();
    const cust = customers.find(
      (c) => c._id === val || (trimmedLow && String(c.name || '').trim().toLowerCase() === trimmedLow)
    );
    applyCustomerSelection(cust, cust?._id || val);
  };

  const handleBookingPartySelect = (prefix, val) => {
    const matched = allUnifiedParties.find((c) => c._id === val || String(c.name || '').toLowerCase() === String(val || '').trim().toLowerCase());
    if (matched) {
      // Case B: If selected Consignor/Consignee is a sub-client under a parent CHA/Forwarder, auto-link Billing Party to Parent CHA
      const parentChaObj =
        (typeof matched.billing_party === 'object' && matched.billing_party?._id ? matched.billing_party : null) ||
        (Array.isArray(matched.linked_customers)
          ? matched.linked_customers.find(
              (lc) =>
                typeof lc === 'object' &&
                (['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(lc.customer_category) || lc.party_roles?.is_cha_forwarder)
            )
          : null);
      const chaBillingPatch =
        parentChaObj
          ? {
              billing_mode: 'CUSTOM_BILLING_PARTY',
              billing_party: parentChaObj._id,
              billing_party_name: parentChaObj.name || matched.billing_party_name || '',
              billing_party_gstin: parentChaObj.gstin || matched.billing_party_gstin || '',
              billing_party_pan: parentChaObj.pan_no || matched.billing_party_pan || '',
              billing_party_address: parentChaObj.address || matched.billing_party_address || '',
              billing_party_state_code: parentChaObj.state_code || matched.billing_party_state_code || '',
            }
          : matched.billing_mode === 'CUSTOM_BILLING_PARTY' && matched.billing_party_name
            ? {
                billing_mode: 'CUSTOM_BILLING_PARTY',
                billing_party: typeof matched.billing_party === 'string' ? matched.billing_party : (matched.billing_party?._id || ''),
                billing_party_name: matched.billing_party_name || '',
                billing_party_gstin: matched.billing_party_gstin || '',
                billing_party_pan: matched.billing_party_pan || '',
                billing_party_address: matched.billing_party_address || '',
                billing_party_state_code: matched.billing_party_state_code || '',
              }
            : {};

      setFormData((prev) => ({
        ...prev,
        [`${prefix}_id`]: matched._id,
        [prefix]: matched.name,
        [`${prefix}_address`]: [matched.address, matched.city, matched.state, matched.pincode].filter(Boolean).join(', '),
        [`${prefix}_city`]: matched.city || '',
        [`${prefix}_state`]: matched.state || '',
        [`${prefix}_gstin`]: matched.gstin || '',
        [`${prefix}_mobile`]: matched.mobile || matched.phone || matched.contact_no || '',
        ...chaBillingPatch,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [`${prefix}_id`]: '',
        [prefix]: val,
      }));
    }
  };

  const handleUnitSelect = (e) => {
    const unitNo = e.target.value;
    const cust = customers.find((c) => c._id === formData.customer);
    const units = Array.isArray(cust?.factory_addresses) ? cust.factory_addresses : [];
    const patch = applyUnitFromList(unitNo, units, formData);
    setFormData((prev) => ({ ...prev, ...patch }));
  };

  // Add new physical container row (1 row = 1 container)
  const handleAddContainerLine = () => {
    setFormData(prev => {
      const lastLine = prev.container_lines?.[prev.container_lines.length - 1] || {};
      return {
        ...prev,
        container_lines: [
          ...(prev.container_lines || []),
          {
            container_no: '',
            vehicle_number: '',
            container_size: prev.book_type === 'Loose Cargo' ? 'Loose' : (lastLine.container_size || '20 ft'),
            container_type: lastLine.container_type || 'Dry',
            container_category: lastLine.container_category || prev.container_category || (prev.operation_type === 'Export' ? 'EX' : 'IMP'),
            payload_capacity: lastLine.payload_capacity || prev.payload_capacity || '',
            tare_weight: lastLine.tare_weight || prev.tare_weight || '',
            max_gross_weight: lastLine.max_gross_weight || '',
            cargo_weight: '',
            cargo_weight_unit: lastLine.cargo_weight_unit || 'MT',
            allocation_status: 'Pending',
            allocated_lr: null,
            allocated_lr_no: '',
            repositioning_lr: null,
            repositioning_lr_no: '',
            container_validity_date: prev.booking_validation_date || lastLine.container_validity_date || '',
            container_location: lastLine.container_location || '',
            loose_length: '',
            loose_width: '',
            loose_height: '',
            loose_dim_unit: lastLine.loose_dim_unit || 'ft',
            quantity: 1,
          }
        ]
      };
    });
  };

  // Remove container row (blocked if already allocated to an active LR)
  const handleRemoveContainerLine = (index) => {
    if (formData.container_lines.length <= 1) return;
    const row = formData.container_lines[index];
    if (row?.allocated_lr || row?.allocation_status === 'Allocated') return;
    setFormData(prev => ({
      ...prev,
      container_lines: prev.container_lines.filter((_, idx) => idx !== index)
    }));
  };

  // Filtered customers & vehicles for instant searchable dropdown pickers
  const filteredCustomersForPicker = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    if (!q) return customers;
    return (customers || []).filter((c) => {
      const hay = [
        c.name,
        c.common_name,
        c.code,
        c.city,
        c.gstin,
        c.pan_no,
        c.phone,
        c.contact_no,
        c.customer_category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [customers, customerSearchQuery]);

  const filteredVehiclesForPicker = useMemo(() => {
    const q = vehicleSearchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return (vehicles || []).filter((v) => {
      const hay = [
        v.vehicle_number,
        v.truck_size,
        v.type,
        v.ownership_mode,
        v.owner_company_name,
        v.transporter_name,
        v.owner_customer_name,
        v.assigned_driver_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, vehicleSearchQuery]);

  // Update container line
  const handleLineChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...prev.container_lines];
      const nextRow = { ...updated[index], [field]: value };
      if (field === 'vehicle_number') {
        const cleanV = String(value || '').trim().toUpperCase();
        const matchedVeh = cleanV
          ? vehicles.find((v) => String(v.vehicle_number || '').trim().toUpperCase() === cleanV)
          : null;
        nextRow.vehicle = matchedVeh?._id || null;
      }
      if (field === 'container_size' && value === 'Loose') {
        nextRow.container_no = '';
      }
      updated[index] = nextRow;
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

    const isDomesticBooking =
      formData.operation_type === 'Domestic' ||
      String(formData.book_type || '').toLowerCase().includes('domestic');

    if (!formData.customer) {
      setError('Please select a Customer for this booking.');
      return;
    }
    if (!isDomesticBooking && !formData.shipping_line) {
      setError('Please select a Shipping Line for Exim bookings.');
      return;
    }
    if (!isDomesticBooking && !formData.shipping_line_booking_ref_no?.trim()) {
      setError('Shipping Line Booking Ref No / SO No is required for Exim bookings.');
      return;
    }

    // Validate Booking Validation Date >= Liner Booking Date (prevent inverted/fake dates)
    if (formData.booking_validation_date && formData.booking_date) {
      const vDt = new Date(formData.booking_validation_date);
      const bDt = new Date(formData.booking_date);
      if (!isNaN(vDt.getTime()) && !isNaN(bDt.getTime())) {
        const vDay = new Date(vDt.getFullYear(), vDt.getMonth(), vDt.getDate()).getTime();
        const bDay = new Date(bDt.getFullYear(), bDt.getMonth(), bDt.getDate()).getTime();
        if (vDay < bDay) {
          setError('Booking Validation Date cannot be earlier than the Liner Booking Date.');
          return;
        }
      }
    }

    // Validate every non-Loose container number format (4 alphabets + 7 digits), duplicates, & weight limits
    const rows = Array.isArray(formData.container_lines) ? formData.container_lines : [];
    const seenRowContainers = new Set();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const maxGrossMt = parseFloat(row.max_gross_weight) || 0;
      const rawCargoWt = parseFloat(row.cargo_weight) || 0;
      const cargoMt = row.cargo_weight_unit === 'KG' ? rawCargoWt / 1000 : rawCargoWt;
      if (rawCargoWt < 0 || maxGrossMt < 0 || (parseFloat(row.payload_capacity) || 0) < 0 || (parseFloat(row.tare_weight) || 0) < 0) {
        setError(`Row #${i + 1}: Container weights / capacities cannot be negative.`);
        return;
      }
      if (maxGrossMt > 0 && cargoMt > maxGrossMt) {
        setError(`Row #${i + 1}: Cargo weight (${cargoMt.toFixed(2)} MT) cannot exceed Max Gross Weight (${maxGrossMt} MT).`);
        return;
      }
      if (row.container_size === 'Loose') continue;
      const rcNo = String(row.container_no || '').trim().toUpperCase();
      if (rcNo) {
        if (seenRowContainers.has(rcNo)) {
          setError(`Duplicate Container Number '${rcNo}' found on multiple rows within this Booking.`);
          return;
        }
        seenRowContainers.add(rcNo);
        const cCheck = validateContainerFormat(rcNo);
        if (!cCheck.isValid) {
          setError(`Row #${i + 1} Invalid Container Number (${rcNo}): ${cCheck.error}`);
          return;
        }
      }
    }

    const firstRow = rows[0] || {};
    const cleanContNo = String(firstRow.container_no || formData.container_no || '').trim().toUpperCase();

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

      const defaultCatForBooking =
        formData.container_category ||
        (formData.operation_type === 'Export' || String(formData.book_type || '').toLowerCase().includes('repositioning')
          ? 'EX'
          : 'IMP');

      const line0 = formData.container_lines?.[0] || {};
      const sanitizedLines = Array.isArray(formData.container_lines) && formData.container_lines.length > 0
        ? formData.container_lines.map(l => ({
            ...(l._id ? { _id: l._id } : {}),
            container_no: l.container_size === 'Loose' ? '' : String(l.container_no || '').trim().toUpperCase(),
            vehicle_number: String(l.vehicle_number || '').trim().toUpperCase(),
            container_size: l.container_size || '20 ft',
            container_type: l.container_type || 'Dry',
            container_category: l.container_category || defaultCatForBooking,
            payload_capacity: parseFloat(l.payload_capacity) || 0,
            tare_weight: parseFloat(l.tare_weight) || 0,
            max_gross_weight: parseFloat(l.max_gross_weight) || 0,
            cargo_weight: parseFloat(l.cargo_weight) || 0,
            cargo_weight_unit: l.cargo_weight_unit === 'KG' ? 'KG' : 'MT',
            allocation_status: l.allocated_lr ? 'Allocated' : (l.allocation_status || 'Pending'),
            allocated_lr: l.allocated_lr || null,
            allocated_lr_no: l.allocated_lr_no || '',
            repositioning_lr: l.repositioning_lr || null,
            repositioning_lr_no: l.repositioning_lr_no || '',
            container_validity_date: l.container_validity_date || formData.booking_validation_date || null,
            container_location: String(l.container_location || '').trim(),
            loose_length: l.container_size === 'Loose' && l.loose_length !== '' ? parseFloat(l.loose_length) : null,
            loose_width: l.container_size === 'Loose' && l.loose_width !== '' ? parseFloat(l.loose_width) : null,
            loose_height: l.container_size === 'Loose' && l.loose_height !== '' ? parseFloat(l.loose_height) : null,
            loose_dim_unit: l.loose_dim_unit || 'ft',
            quantity: 1,
          }))
        : [{ container_size: '20 ft', container_type: 'Dry', container_category: defaultCatForBooking, cargo_weight_unit: 'MT', allocation_status: 'Pending', quantity: 1 }];

      const payload = {
        ...formData,
        container_location: String(line0?.container_location || formData.container_location || '').trim(),
        entry_date: formData.entry_date || new Date().toISOString().split('T')[0],
        booking_date: formData.booking_date || formData.entry_date || new Date().toISOString().split('T')[0],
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
        vehicle_number: String(line0.vehicle_number || '').trim().toUpperCase(),
        container_size: line0.container_size || formData.container_size || '20 ft',
        container_type: line0.container_type || formData.container_type || 'Dry',
        payload_capacity: parseFloat(line0.payload_capacity ?? formData.payload_capacity) || 0,
        tare_weight: parseFloat(line0.tare_weight ?? formData.tare_weight) || 0,
        container_allocation_status: sanitizedLines.some(l => l.allocation_status === 'Allocated') ? 'Allocated' : 'Pending',
        container_category: line0.container_category || defaultCatForBooking,
        container_status: (line0.container_category || defaultCatForBooking) === 'EX' || formData.book_type === 'Empty Repositioning' ? 'Empty' : 'Loaded',
        operation_type: formData.operation_type || 'Export',
        commercial_doc_type:
          formData.operation_type === 'Import'
            ? 'BE'
            : formData.operation_type === 'Domestic'
              ? 'DOM'
              : 'SB',
        commercial_doc_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        be_invoice_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        commercial_doc_date: formData.commercial_doc_date || null,
        booking_validation_date: formData.booking_validation_date || null,
        job_no: (formData.job_no || '').trim().toUpperCase(),
        shipping_line_seal_no: (formData.shipping_line_seal_no || '').trim().toUpperCase(),
        seal_no: (formData.shipping_line_seal_no || '').trim().toUpperCase(),
        e_seal_no: (formData.e_seal_no || '').trim().toUpperCase(),
        particulars: formData.particulars || formData.commodity || '',
        commodity: formData.commodity || formData.particulars || 'General Cargo',
        shipping_line: formData.shipping_line || null,
        consignor_id: formData.consignor_id || null,
        consignee_id: formData.consignee_id || null,
        billing_party: formData.billing_party || null,
        billing_party_name: formData.billing_party_name || formData.consignor || '',
        declared_value: parseFloat(formData.declared_value) || 0,
        actual_weight: totalCargoWeightMt,
        total_order_qty: sanitizedLines.length,
        container_lines: sanitizedLines,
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
      } else if (e.key === 'Escape' && !isCustomerModalOpen && !showConsignorModal && !showShippingLineModal && !portQuickTarget) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, formData, isCustomerModalOpen, showConsignorModal, showShippingLineModal, portQuickTarget]);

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
                      ? `Booking Order — ${editingBooking.shipping_line_booking_ref_no || editingBooking.booking_no}`
                      : formData.shipping_line_booking_ref_no?.trim()
                        ? `New Booking — ${formData.shipping_line_booking_ref_no.trim().toUpperCase()}`
                        : 'New Booking Order'}
                  </h2>
                  {(formData.shipping_line_booking_ref_no?.trim() || editingBooking?.booking_no || nextPreview.booking_no) && (
                    <span
                      className="pro-badge-finyear font-mono"
                      style={{ background: '#DBEAFE', color: '#1D4ED8', borderColor: '#93C5FD', fontWeight: 800 }}
                      title="Booking Reference / System Order Number"
                    >
                      BOOKING #: {formData.shipping_line_booking_ref_no?.trim()
                        ? formData.shipping_line_booking_ref_no.trim().toUpperCase()
                        : (editingBooking?.booking_no || nextPreview.booking_no)}
                    </span>
                  )}
                  {(formData.entry_no?.trim() || nextPreview.entry_no) && (
                    <span
                      className="pro-badge-finyear font-mono"
                      style={{ background: '#ECFDF5', color: '#065F46', borderColor: '#A7F3D0' }}
                      title="Separate Entry Serial Number"
                    >
                      ENTRY #: {formData.entry_no?.trim() || nextPreview.entry_no}
                    </span>
                  )}
                  {formData.job_no?.trim() && (
                    <span
                      className="pro-badge-finyear font-mono"
                      style={{ background: '#F3E8FF', color: '#6B21A8', borderColor: '#D8B4FE', fontWeight: 700 }}
                      title="Client / CHA Job Number"
                    >
                      JOB #: {formData.job_no.trim().toUpperCase()}
                    </span>
                  )}
                  {formData.booking_validation_date && (() => {
                    const vd = new Date(formData.booking_validation_date);
                    const eod = new Date(vd);
                    eod.setHours(23, 59, 59, 999);
                    const diffDays = Math.ceil((eod.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                    const isExpired = eod.getTime() < Date.now();
                    const isExpiringSoon = !isExpired && diffDays <= 3;
                    const formatted = vd.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                    return (
                      <span
                        className="pro-badge-finyear font-mono"
                        style={{
                          background: isExpired ? '#FEE2E2' : isExpiringSoon ? '#FEF3C7' : '#DCFCE7',
                          color: isExpired ? '#B91C1C' : isExpiringSoon ? '#B45309' : '#15803D',
                          borderColor: isExpired ? '#FCA5A5' : isExpiringSoon ? '#FDE68A' : '#86EFAC',
                          fontWeight: 800,
                        }}
                        title={`Booking Validity Date: ${formatted}`}
                      >
                        {isExpired ? 'EXPIRED:' : 'VALIDITY:'} {formatted}
                      </span>
                    );
                  })()}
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
                    <span className="title-text">Document Reference &amp; Entry Dates <FieldHelp title="Document Reference & Entry Dates" text="Core booking serials, shipping line reference, and key dates for this order." /></span>
                  </div>
                </div>

                <div className="console-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                  <div className="pro-field-group">
                    <label className="pro-label"><span>Fin. Year (Manual / Advance) <FieldHelp title="Financial Year" text={FIELD_HELP.booking.fy} /></span></label>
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
                    <label className="pro-label"><span>Book Type <FieldHelp title="Book Type" text={FIELD_HELP.booking.bookType} /></span></label>
                    <SelectWithOther
                      className="pro-select font-bold"
                      value={formData.book_type}
                      inputPlaceholder="Type book type manually..."
                      onChange={e => {
                        const val = e.target.value;
                        const low = val.toLowerCase();
                        const nextOp = low.includes('import')
                          ? 'Import'
                          : low.includes('domestic')
                            ? 'Domestic'
                            : low.includes('export')
                              ? 'Export'
                              : formData.operation_type;
                        const nextCat =
                          nextOp === 'Export' || low.includes('repositioning') ? 'EX' : 'IMP';
                        const nextLines = (formData.container_lines || []).map((row) => ({
                          ...row,
                          container_category: nextCat,
                          ...(val === 'Loose Cargo' && !row.container_no ? { container_size: 'Loose', container_no: '' } : {}),
                        }));
                        setFormData({
                          ...formData,
                          book_type: val,
                          operation_type: nextOp,
                          container_category: nextCat,
                          container_lines: nextLines,
                          commercial_doc_type: nextOp === 'Import' ? 'BE' : nextOp === 'Domestic' ? 'DOM' : 'SB',
                          ...(val === 'Loose Cargo' ? { container_allocation_status: 'Pending', container_size: 'Loose' } : {}),
                        });
                      }}
                    >
                      <option value="Containerized">Containerized</option>
                      <option value="Loose Cargo">Loose Cargo</option>
                      <option value="Empty Repositioning">Empty Repositioning</option>
                      <option value="Domestic Cargo">Domestic Cargo</option>
                    </SelectWithOther>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Operation Type <FieldHelp title="Operation Type" text={FIELD_HELP.booking.operationType} /></span></label>
                    <select
                      className="pro-select font-bold"
                      value={formData.operation_type}
                      onChange={e => {
                        const op = e.target.value;
                        const cust = customers.find((c) => c._id === formData.customer);
                        const opRulePatch = resolve4WayRulePatch(cust, op, formData);
                        const nextCat =
                          op === 'Export' || String(formData.book_type || '').toLowerCase().includes('repositioning')
                            ? 'EX'
                            : 'IMP';
                        setFormData({
                          ...formData,
                          operation_type: op,
                          container_category: nextCat,
                          container_lines: (formData.container_lines || []).map((row) => ({
                            ...row,
                            container_category: nextCat,
                          })),
                          commercial_doc_type: op === 'Import' ? 'BE' : op === 'Domestic' ? 'DOM' : 'SB',
                          ...opRulePatch,
                        });
                      }}
                    >
                      <option value="Export">Export (SB - Shipping Bill)</option>
                      <option value="Import">Import (BE - Bill of Entry)</option>
                      <option value="Domestic">Domestic (Invoice / E-Way Bill)</option>
                    </select>
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">
                      <span>Entry No <span style={{ color: '#059669', fontWeight: 700, fontSize: '0.68rem', marginLeft: '4px' }}>AUTO</span> <FieldHelp title="Entry Serial No." text="Internal sequential entry number (leave blank for automatic numbering)." /></span>
                    </label>
                    <input
                      type="text"
                      className="pro-input font-mono"
                      value={formData.entry_no}
                      onChange={e => setFormData({ ...formData, entry_no: e.target.value })}
                      placeholder={nextPreview.entry_no ? `Auto: ${nextPreview.entry_no}` : `Auto: B/${formData.financial_year || defaultFinYear}/00001`}
                      title="Separate Entry Serial — leave blank for atomic auto numbering"
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Entry Date <span className="req">*</span> <FieldHelp title="Entry Date" text="System date when this booking record is logged." /></span></label>
                    <input
                      type="date"
                      className="pro-input font-bold booking-field-manual-req"
                      value={formData.entry_date}
                      onChange={e => setFormData({ ...formData, entry_date: e.target.value })}
                      title="System Entry Date (when this booking record was logged)"
                      required
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Job No <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.68rem' }}>(Optional)</span> <FieldHelp title="Job Number" text="Optional internal or CHA / Forwarder job reference number." /></span></label>
                    <input
                      type="text"
                      className="pro-input font-mono text-uppercase booking-field-optional"
                      value={formData.job_no}
                      onChange={e => setFormData({ ...formData, job_no: e.target.value.toUpperCase() })}
                      placeholder="e.g. JOB/26-27/104"
                      title="Optional client or CHA job number reference"
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">
                      <span>Booking No (Line Ref) {!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic')) ? <span className="req">*</span> : <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.66rem' }}>(Optional)</span>} <FieldHelp title="Line Booking / SO #" text={FIELD_HELP.booking.lineBookingRef} /></span>
                    </label>
                    <input
                      type="text"
                      className={`pro-input font-mono font-bold text-uppercase ${!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic')) ? 'booking-field-manual-req' : 'booking-field-optional'}`}
                      value={formData.shipping_line_booking_ref_no}
                      onChange={e => setFormData({ ...formData, shipping_line_booking_ref_no: e.target.value.toUpperCase() })}
                      placeholder="e.g. MSK-249210"
                      required={!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic'))}
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Liner Booking Date <span className="req">*</span> <FieldHelp title="Liner Booking Date" text={FIELD_HELP.booking.bookingDate} /></span></label>
                    <input
                      type="date"
                      className="pro-input font-bold booking-field-manual-req"
                      value={formData.booking_date}
                      onChange={e => setFormData({ ...formData, booking_date: e.target.value })}
                      title="Official Shipping Line Booking issue date (from liner email)"
                      required
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Booking Validity Date <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.66rem' }}>(Optional)</span> <FieldHelp title="Booking Validity" text="Last date until which empty container pickup under this liner booking is valid." /></span></label>
                    <input
                      type="date"
                      className="pro-input font-bold booking-field-optional"
                      value={formData.booking_validation_date}
                      onChange={e => setFormData({ ...formData, booking_validation_date: e.target.value })}
                      title="Date until which this liner booking remains valid"
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label"><span>Mail Received Date &amp; Time <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.66rem' }}>(Optional)</span> <FieldHelp title="Mail Received Time" text="Date and time the booking email was received from the customer or CHA." /></span></label>
                    <input
                      type="datetime-local"
                      className="pro-input font-mono booking-field-optional"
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
                    <span className="title-text">Container Movement Route — Empty Location &amp; Loaded Drop (Auto-fills in LR) <FieldHelp title="4-Stage Route" text="Define the 4 container movement stages here; they automatically carry over when dispatching LRs." /></span>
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
                    <label className="pro-label"><span>Destination Terminal / Yard <FieldHelp title="Destination Terminal" text={FIELD_HELP.masters.locationName} /></span></label>
                    <input
                      type="text"
                      className="pro-input"
                      value={formData.destination}
                      onChange={e => setFormData({ ...formData, destination: e.target.value })}
                      placeholder="Terminal 2"
                    />
                  </div>
                  <div className="pro-field-group">
                    <div className="customer-field-header">
                      <label className="pro-label mb-0"><span>Port of Loading (POL) <span style={{ color: '#64748B', fontWeight: 700 }}>({portOptions.length})</span> <FieldHelp title="Port of Loading (POL)" text="Origin sea port or ICD where cargo/container is loaded onto the vessel." /></span></label>
                      <button
                        type="button"
                        className="btn-customer-new-badge"
                        onClick={() => setPortQuickTarget('port')}
                        title="Add New Loading Port to Location Master"
                      >
                        <Plus size={11} />
                        <span>Add</span>
                      </button>
                    </div>
                    <SelectWithOther
                      className="pro-select font-bold"
                      value={formData.port}
                      onChange={e => setFormData({ ...formData, port: e.target.value })}
                      otherLabel="Other (Type Port Name)..."
                      inputPlaceholder="Type POL name manually..."
                    >
                      <option value="">-- Select POL --</option>
                      {portOptions.map(p => (
                        <option key={`pol-${p.value}`} value={p.value}>{p.label}</option>
                      ))}
                    </SelectWithOther>
                  </div>
                  <div className="pro-field-group">
                    <div className="customer-field-header">
                      <label className="pro-label mb-0"><span>Port of Discharge (POD) <span style={{ color: '#64748B', fontWeight: 700 }}>({portOptions.length})</span> <FieldHelp title="Port of Discharge (POD)" text="Destination sea port or ICD where cargo/container is unloaded from the vessel." /></span></label>
                      <button
                        type="button"
                        className="btn-customer-new-badge"
                        onClick={() => setPortQuickTarget('pod')}
                        title="Add New Discharge Port to Location Master"
                      >
                        <Plus size={11} />
                        <span>Add</span>
                      </button>
                    </div>
                    <SelectWithOther
                      className="pro-select font-bold"
                      value={formData.pod}
                      onChange={e => setFormData({ ...formData, pod: e.target.value })}
                      otherLabel="Other (Type POD Name)..."
                      inputPlaceholder="Type POD name manually..."
                    >
                      <option value="">-- Select POD --</option>
                      {portOptions.map(p => (
                        <option key={`pod-${p.value}`} value={p.value}>{p.label}</option>
                      ))}
                    </SelectWithOther>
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

                  <div className="pro-field-group">
                    <div className="customer-field-header">
                      <label className="pro-label mb-0">
                        Shipping Line <span style={{ color: '#64748B', fontWeight: 700 }}>({masterCounts.shippingLines || shippingLines.length})</span>{' '}
                        {!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic'))
                          ? <span className="req">*</span>
                          : <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.66rem' }}>(Optional for Domestic)</span>}
                        {' '}<FieldHelp text={FIELD_HELP.booking.shippingLine} />
                      </label>
                      <button
                        type="button"
                        className="btn-customer-new-badge"
                        onClick={() => setShowShippingLineModal(true)}
                        title="Add New Shipping Line to Master"
                      >
                        <Plus size={11} />
                        <span>Add</span>
                      </button>
                    </div>
                    <SelectWithOther
                      className={`pro-select font-bold ${!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic')) ? 'booking-field-manual-req' : 'booking-field-optional'}`}
                      value={formData.shipping_line}
                      onChange={e => setFormData({ ...formData, shipping_line: e.target.value })}
                      otherLabel="Other (Type Shipping Line)..."
                      inputPlaceholder="Type shipping line name..."
                      isEntitySelect
                      required={!(formData.operation_type === 'Domestic' || String(formData.book_type || '').toLowerCase().includes('domestic'))}
                    >
                      <option value="">-- Select Line --</option>
                      {shippingLines.map(s => (
                        <option key={s._id} value={s._id}>{s.name} ({s.code || 'SL'})</option>
                      ))}
                    </SelectWithOther>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label"><span>Shipping Line Seal Number <FieldHelp title="Line Seal No." text={FIELD_HELP.booking.sealNo} /></span></label>
                      <input
                        type="text"
                        className="pro-input font-mono font-bold text-uppercase"
                        value={formData.shipping_line_seal_no}
                        onChange={e => setFormData({ ...formData, shipping_line_seal_no: e.target.value.toUpperCase() })}
                        placeholder="e.g. SL-990142"
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">E-Seal / Customs Seal Number <FieldHelp text={FIELD_HELP.booking.eSeal} /></label>
                      <input
                        type="text"
                        className="pro-input font-mono font-bold text-uppercase"
                        style={{ borderColor: formData.e_seal_no ? '#86EFAC' : undefined, background: formData.e_seal_no ? '#F0FDF4' : undefined }}
                        value={formData.e_seal_no}
                        onChange={e => setFormData({ ...formData, e_seal_no: e.target.value.toUpperCase() })}
                        placeholder="e.g. ES-409112"
                      />
                    </div>
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label"><span>Vessel Name <FieldHelp title="Vessel & Voyage" text={FIELD_HELP.booking.vesselVoyage} /></span></label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.vessel_name}
                        onChange={e => setFormData({ ...formData, vessel_name: e.target.value })}
                        placeholder="MSC Clorinda"
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Voyage No <FieldHelp text={FIELD_HELP.booking.voyageNo} /></label>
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
                      <label className="pro-label"><span>Gate-In Cut-off Date &amp; Time <FieldHelp title="Gate-In Cut-off" text={FIELD_HELP.booking.cutoff} /></span></label>
                      <input
                        type="datetime-local"
                        className="pro-input font-mono"
                        value={formData.cutoff_datetime}
                        onChange={e => setFormData({ ...formData, cutoff_datetime: e.target.value })}
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label"><span>Expected Sailing Date <FieldHelp title="Sailing Date (ETD)" text={FIELD_HELP.booking.sailingDate} /></span></label>
                      <input
                        type="date"
                        className="pro-input"
                        value={formData.sailing_date}
                        onChange={e => setFormData({ ...formData, sailing_date: e.target.value })}
                      />
                    </div>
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

                  <div className="pro-field-group" style={{ position: 'relative' }}>
                    <div className="customer-field-header">
                      <label className="pro-label mb-0">
                        Customer / Account <span className="req">*</span>{' '}
                        <span
                          className="font-mono"
                          style={{
                            background: '#EFF6FF',
                            color: '#1D4ED8',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            marginLeft: '4px',
                          }}
                          title="Total Customers loaded from Customer Master"
                        >
                          {masterCounts.customers || customers.length} Total
                        </span>
                        {' '}<FieldHelp text={FIELD_HELP.booking.customer} />
                      </label>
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
                    {(() => {
                      const activeCust = customers.find((c) => c._id === formData.customer);
                      return (
                        <div style={{ position: 'relative' }}>
                          <Search
                            size={13}
                            style={{
                              position: 'absolute',
                              left: '10px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              color: '#64748B',
                              pointerEvents: 'none',
                            }}
                          />
                          <input
                            type="text"
                            className="pro-input font-bold booking-field-manual-req"
                            style={{ paddingLeft: '30px', paddingRight: '30px' }}
                            value={
                              isCustomerPickerOpen
                                ? customerSearchQuery
                                : activeCust
                                  ? `${activeCust.name}${activeCust.code ? ` (${activeCust.code})` : ''}${activeCust.city ? ` • ${activeCust.city}` : ''}`
                                  : (formData.customer || customerSearchQuery)
                            }
                            onFocus={() => {
                              setCustomerSearchQuery('');
                              setIsCustomerPickerOpen(true);
                            }}
                            onChange={(e) => {
                              setCustomerSearchQuery(e.target.value);
                              setIsCustomerPickerOpen(true);
                            }}
                            placeholder={`Click to pick from ${masterCounts.customers || customers.length} Customers or type to search...`}
                            required={!formData.customer}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCustomerSearchQuery('');
                              setIsCustomerPickerOpen((prev) => !prev);
                            }}
                            style={{
                              position: 'absolute',
                              right: '7px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              border: 'none',
                              background: 'transparent',
                              color: '#64748B',
                              cursor: 'pointer',
                              padding: '2px',
                            }}
                            title="Show All Customers"
                          >
                            <ChevronDown size={14} />
                          </button>

                          {isCustomerPickerOpen && (
                            <div
                              style={{
                                position: 'absolute',
                                top: '100%',
                                left: 0,
                                right: 0,
                                zIndex: 60,
                                marginTop: '4px',
                                background: '#FFFFFF',
                                border: '1.5px solid #93C5FD',
                                borderRadius: '8px',
                                boxShadow: '0 12px 28px rgba(15, 23, 42, 0.18)',
                                maxHeight: '260px',
                                overflowY: 'auto',
                              }}
                            >
                              <div
                                style={{
                                  position: 'sticky',
                                  top: 0,
                                  zIndex: 2,
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '5px 10px',
                                  background: '#EFF6FF',
                                  borderBottom: '1px solid #BFDBFE',
                                  fontSize: '0.67rem',
                                  fontWeight: 800,
                                  color: '#1E3A8A',
                                }}
                              >
                                <span>
                                  Showing {filteredCustomersForPicker.length} of {masterCounts.customers || customers.length} Customers
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCustomerPickerOpen(false);
                                    setIsCustomerModalOpen(true);
                                  }}
                                  style={{
                                    border: 'none',
                                    background: '#2563EB',
                                    color: '#FFFFFF',
                                    borderRadius: '4px',
                                    padding: '2px 7px',
                                    fontSize: '0.64rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  + New Customer
                                </button>
                              </div>

                              {filteredCustomersForPicker.length === 0 ? (
                                <div style={{ padding: '10px 12px', fontSize: '0.74rem', color: '#64748B' }}>
                                  No matching customers found.{' '}
                                  {customerSearchQuery.trim() && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        applyCustomerSelection(null, customerSearchQuery.trim());
                                        setIsCustomerPickerOpen(false);
                                      }}
                                      style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#1D4ED8',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        textDecoration: 'underline',
                                      }}
                                    >
                                      Use "{customerSearchQuery.trim()}" as manual name
                                    </button>
                                  )}
                                </div>
                              ) : (
                                filteredCustomersForPicker.map((c) => {
                                  const uCnt = Array.isArray(c.factory_addresses) ? c.factory_addresses.length : 0;
                                  return (
                                    <button
                                      key={c._id}
                                      type="button"
                                      onClick={() => {
                                        applyCustomerSelection(c, c._id);
                                        setCustomerSearchQuery('');
                                        setIsCustomerPickerOpen(false);
                                      }}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '7px 10px',
                                        border: 'none',
                                        borderBottom: '1px solid #F1F5F9',
                                        background: formData.customer === c._id ? '#EFF6FF' : '#FFFFFF',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '2px',
                                      }}
                                    >
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0F172A' }}>
                                          {c.name}
                                          {c.common_name && c.common_name !== c.name ? ` (${c.common_name})` : ''}
                                        </span>
                                        <span className="font-mono" style={{ fontSize: '0.63rem', fontWeight: 700, color: '#1D4ED8' }}>
                                          {c.code || c.customer_category || 'CUST'}
                                        </span>
                                      </div>
                                      <div style={{ fontSize: '0.67rem', color: '#475569' }}>
                                        {[
                                          c.gstin ? `GST: ${c.gstin}` : 'No GSTIN',
                                          c.city || '',
                                          c.phone || c.contact_no ? `Mob: ${c.phone || c.contact_no}` : '',
                                          uCnt > 0 ? `${uCnt} Units` : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' • ')}
                                      </div>
                                    </button>
                                  );
                                })
                              )}

                              <div style={{ padding: '4px 8px', background: '#F8FAFC', textAlign: 'right', borderTop: '1px solid #E2E8F0' }}>
                                <button
                                  type="button"
                                  onClick={() => setIsCustomerPickerOpen(false)}
                                  style={{ fontSize: '0.67rem', fontWeight: 700, color: '#475569', border: 'none', background: 'transparent', cursor: 'pointer' }}
                                >
                                  Close List
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {(() => {
                    const selCust = customers.find((c) => c._id === formData.customer);
                    if (!selCust) return null;
                    const refLabel = selCust.ref_company_name || selCust.referred_by?.name || selCust.referred_by_name || '';
                    const opDr = Number(selCust.opening_balance_db) || 0;
                    const opCr = Number(selCust.opening_balance_cr) || 0;
                    const unitCnt = Array.isArray(selCust.factory_addresses) ? selCust.factory_addresses.length : 0;
                    const rulesCnt = Array.isArray(selCust.party_link_rules) ? selCust.party_link_rules.length : 0;
                    return (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          marginTop: '5px',
                          padding: '6px 9px',
                          background: '#F8FAFC',
                          border: '1px solid #CBD5E1',
                          borderRadius: '7px',
                          fontSize: '0.68rem',
                          color: '#334155',
                          fontWeight: 700,
                        }}
                      >
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                          {selCust.code && (
                            <span className="font-mono" style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '1px 6px', borderRadius: '4px' }}>
                              Code: {selCust.code}
                            </span>
                          )}
                          {selCust.gstin && (
                            <span className="font-mono" style={{ background: '#ECFDF5', color: '#065F46', padding: '1px 6px', borderRadius: '4px' }}>
                              GSTIN: {selCust.gstin}
                            </span>
                          )}
                          {selCust.pan_no && (
                            <span className="font-mono" style={{ background: '#F1F5F9', padding: '1px 6px', borderRadius: '4px' }}>
                              PAN: {selCust.pan_no}
                            </span>
                          )}
                          {selCust.state_code && (
                            <span className="font-mono" style={{ background: '#F1F5F9', padding: '1px 6px', borderRadius: '4px' }}>
                              State: {selCust.state_code}
                            </span>
                          )}
                          {selCust.tds && (
                            <span className="font-mono" style={{ background: '#FEF3C7', color: '#92400E', padding: '1px 6px', borderRadius: '4px' }}>
                              TDS: {selCust.tds}
                            </span>
                          )}
                          {refLabel && (
                            <span style={{ background: '#F3E8FF', color: '#6B21A8', padding: '1px 6px', borderRadius: '4px' }}>
                              Ref ({selCust.ref_type || 'Party'}): {refLabel}
                            </span>
                          )}
                          {(opDr > 0 || opCr > 0) && (
                            <span className="font-mono" style={{ background: opDr > 0 ? '#FEF2F2' : '#ECFDF5', color: opDr > 0 ? '#B91C1C' : '#047857', padding: '1px 6px', borderRadius: '4px' }}>
                              Op. Bal: {opDr > 0 ? `DR ₹${opDr.toLocaleString('en-IN')}` : ''}{opDr > 0 && opCr > 0 ? ' / ' : ''}{opCr > 0 ? `CR ₹${opCr.toLocaleString('en-IN')}` : ''}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.67rem', color: '#475569', fontWeight: 600 }}>
                          {[
                            [selCust.address, selCust.city, selCust.state, selCust.pincode].filter(Boolean).join(', '),
                            selCust.contact_person ? `Contact: ${selCust.contact_person}` : '',
                            selCust.phone || selCust.contact_no ? `Mob: ${selCust.phone || selCust.contact_no}` : '',
                            `Units: ${unitCnt}`,
                            rulesCnt > 0 ? `4-Way Rules: ${rulesCnt}` : '',
                            `Billing: ${selCust.billing_mode || 'DIRECT'}`,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      </div>
                    );
                  })()}

                  {(() => {
                    const selCust = customers.find((c) => c._id === formData.customer);
                    const selCnor = allUnifiedParties.find((c) => c._id === formData.consignor_id);
                    const selCnee = allUnifiedParties.find((c) => c._id === formData.consignee_id);
                    const unitSources = [
                      ...(Array.isArray(selCust?.factory_addresses) ? selCust.factory_addresses.map((u) => ({ ...u, _source: selCust.name })) : []),
                      ...(selCnor && selCnor._id !== selCust?._id && Array.isArray(selCnor.factory_addresses)
                        ? selCnor.factory_addresses.map((u) => ({ ...u, _source: selCnor.name }))
                        : []),
                      ...(selCnee && selCnee._id !== selCust?._id && selCnee._id !== selCnor?._id && Array.isArray(selCnee.factory_addresses)
                        ? selCnee.factory_addresses.map((u) => ({ ...u, _source: selCnee.name }))
                        : []),
                    ];
                    const units = unitSources;
                    if (units.length === 0 && !formData.factory_unit_number) return null;
                    return (
                      <div className="pro-field-group mt-1" style={{ background: '#F0FDF4', padding: '7px 9px', borderRadius: '8px', border: '1px solid #BBF7D0' }}>
                        <label className="pro-label" style={{ color: '#166534' }}>
                          Factory Unit / Plant (Auto-grabs Unit Address &amp; Route)
                        </label>
                        <select
                          className="pro-select font-bold"
                          style={{ background: '#FFFFFF' }}
                          value={formData.factory_unit_number}
                          onChange={(e) => {
                            const unitNo = e.target.value;
                            const patch = applyUnitFromList(unitNo, units, formData);
                            setFormData((prev) => ({ ...prev, ...patch }));
                          }}
                        >
                          <option value="">-- Select Factory Unit ({units.length}) --</option>
                          {units.map((u, idx) => (
                            <option key={`bk-u-${idx}`} value={u.unit_number}>
                              {u._source && u._source !== selCust?.name ? `[${u._source}] ` : ''}
                              {u.unit_number}{u.unit_name ? ` — ${u.unit_name}` : ''}
                              {u.short_name ? ` (${u.short_name})` : ''}
                              {u.area_name || u.area_code ? ` (${[u.area_name, u.area_code].filter(Boolean).join(' / ')})` : ''}
                              {u.city ? ` • ${u.city}` : ''}
                            </option>
                          ))}
                        </select>
                        {formData.factory_unit_address && (
                          <div style={{ fontSize: '0.69rem', color: '#15803D', fontWeight: 700, marginTop: '4px' }}>
                            Picked Address: {formData.factory_unit_address}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="console-grid-2 mt-1">
                    {['consignor', 'consignee'].map((prefix) => {
                      const roleLabel = prefix === 'consignor' ? 'Consignor' : 'Consignee';
                      const roleFilter = (c) =>
                        prefix === 'consignor'
                          ? (c.party_roles?.is_consignor || c.party_role === 'Consignor' || c.party_role === 'Both')
                          : (c.party_roles?.is_consignee || c.party_role === 'Consignee' || c.party_role === 'Both');
                      const linked = allUnifiedParties.filter(
                        (c) =>
                          roleFilter(c) &&
                          formData.customer &&
                          Array.isArray(c.linked_customers) &&
                          c.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === formData.customer)
                      );
                      const linkedIds = new Set(linked.map((x) => x._id));
                      const others = allUnifiedParties.filter((c) => roleFilter(c) && !linkedIds.has(c._id));
                      const selectVal = formData[`${prefix}_id`] || formData[prefix] || '';
                      return (
                        <div className="pro-field-group" key={prefix}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                            <label className="pro-label mb-0">
                              {prefix === 'consignor' ? (
                                <>Consignor (Shipper) <span className="req">*</span> <FieldHelp text={FIELD_HELP.booking.consignor} /></>
                              ) : (
                                <>Consignee (Receiver) <FieldHelp text={FIELD_HELP.booking.consignee} /></>
                              )}
                            </label>
                            <button
                              type="button"
                              className="btn-customer-new-badge"
                              onClick={() => {
                                setConsignorModalRole(roleLabel);
                                setShowConsignorModal(true);
                              }}
                              title={`Add new ${roleLabel} to Master with Address & GSTIN`}
                            >
                              <Plus size={11} />
                              <span>Add</span>
                            </button>
                          </div>
                          <SelectWithOther
                            className="pro-select font-bold"
                            value={selectVal}
                            onChange={(e) => handleBookingPartySelect(prefix, e.target.value)}
                            otherLabel={`Other (Type ${roleLabel} Manually)...`}
                            inputPlaceholder={`Type ${roleLabel} name...`}
                            isEntitySelect
                            required={prefix === 'consignor'}
                          >
                            <option value="">-- Select {roleLabel} --</option>
                            {linked.length > 0 && (
                              <optgroup label="Linked to Selected Customer">
                                {linked.map((c) => (
                                  <option key={c._id} value={c._id}>
                                    {c.name}{c.city ? ` (${c.city})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {others.length > 0 && (
                              <optgroup label="All Master / Standalone">
                                {others.map((c) => (
                                  <option key={c._id} value={c._id}>
                                    {c.name}{c.city ? ` (${c.city})` : ''}{c.lr_only ? ' • LR' : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </SelectWithOther>
                          {(formData[`${prefix}_address`] || formData[`${prefix}_gstin`]) && (
                            <div style={{ fontSize: '0.67rem', color: '#475569', marginTop: '3px', lineHeight: 1.25 }}>
                              {[formData[`${prefix}_address`], formData[`${prefix}_gstin`] ? `GST: ${formData[`${prefix}_gstin`]}` : ''].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="console-grid-2 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Billing Mode <FieldHelp text={FIELD_HELP.booking.billingMode} /></label>
                      <select
                        className="pro-select font-bold"
                        value={formData.billing_mode || 'DIRECT'}
                        onChange={(e) => {
                          const m = e.target.value;
                          const selCust = customers.find((c) => c._id === formData.customer);
                          if (m === 'DIRECT' && selCust) {
                            setFormData((prev) => ({
                              ...prev,
                              billing_mode: 'DIRECT',
                              billing_party: '',
                              billing_party_name: selCust.name || '',
                              billing_party_gstin: selCust.gstin || '',
                              billing_party_pan: selCust.pan_no || '',
                              billing_party_address: selCust.address || '',
                              billing_party_state_code: selCust.state_code || '',
                            }));
                          } else if (m === 'REFERRED_PARTY' && selCust) {
                            const refObj =
                              typeof selCust.referred_by === 'object' && selCust.referred_by
                                ? selCust.referred_by
                                : customers.find((x) => x._id === selCust.referred_by);
                            setFormData((prev) => ({
                              ...prev,
                              billing_mode: 'REFERRED_PARTY',
                              billing_party: refObj?._id || '',
                              billing_party_name: refObj?.name || selCust.ref_company_name || prev.billing_party_name,
                              billing_party_gstin: refObj?.gstin || '',
                              billing_party_pan: refObj?.pan_no || '',
                              billing_party_address: refObj?.address || '',
                              billing_party_state_code: refObj?.state_code || '',
                            }));
                          } else {
                            setFormData((prev) => ({ ...prev, billing_mode: m }));
                          }
                        }}
                      >
                        <option value="DIRECT">Direct (Customer)</option>
                        <option value="REFERRED_PARTY">Referred (CHA / Forwarder)</option>
                        <option value="CUSTOM_BILLING_PARTY">Custom Billing Party</option>
                      </select>
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Bill Party (Invoice To) <FieldHelp text={FIELD_HELP.booking.billParty} /></label>
                      <input
                        type="text"
                        className="pro-input font-bold"
                        value={formData.billing_party_name}
                        onChange={e => setFormData({ ...formData, billing_party_name: e.target.value })}
                        placeholder="Corporate Billing Account"
                      />
                    </div>
                  </div>

                  {formData.billing_mode === 'CUSTOM_BILLING_PARTY' && (
                    <div className="pro-field-group mt-1">
                      <label className="pro-label">Pick Billing Party from Customer Master</label>
                      <select
                        className="pro-select"
                        value={formData.billing_party || ''}
                        onChange={(e) => {
                          const bp = customers.find((c) => c._id === e.target.value);
                          if (bp) {
                            setFormData((prev) => ({
                              ...prev,
                              billing_party: bp._id,
                              billing_party_name: bp.name || '',
                              billing_party_gstin: bp.gstin || '',
                              billing_party_pan: bp.pan_no || '',
                              billing_party_address: bp.address || '',
                              billing_party_state_code: bp.state_code || '',
                            }));
                          } else {
                            setFormData((prev) => ({ ...prev, billing_party: '' }));
                          }
                        }}
                      >
                        <option value="">-- Select Registered Billing Party --</option>
                        {customers.map((c) => (
                          <option key={`bp-${c._id}`} value={c._id}>
                            {c.name}{c.gstin ? ` (${c.gstin})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="console-grid-3 mt-1">
                    <div className="pro-field-group">
                      <label className="pro-label">Billing GSTIN <FieldHelp text={FIELD_HELP.customer.gstin} /></label>
                      <input
                        type="text"
                        maxLength={15}
                        className="pro-input font-mono text-uppercase"
                        value={formData.billing_party_gstin || ''}
                        onChange={(e) => setFormData({ ...formData, billing_party_gstin: e.target.value.toUpperCase() })}
                        placeholder="15-char GSTIN"
                      />
                    </div>
                    <div className="pro-field-group">
                      <label className="pro-label">Billing PAN <FieldHelp text={FIELD_HELP.customer.pan} /></label>
                      <input
                        type="text"
                        maxLength={10}
                        className="pro-input font-mono text-uppercase"
                        value={formData.billing_party_pan || ''}
                        onChange={(e) => setFormData({ ...formData, billing_party_pan: e.target.value.toUpperCase() })}
                        placeholder="10-char PAN"
                      />
                    </div>
                    <div className="pro-field-group">
                      <label className="pro-label">Company A/c (Ledger) <FieldHelp text={FIELD_HELP.booking.companyAccount} /></label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.company_account}
                        onChange={e => setFormData({ ...formData, company_account: e.target.value })}
                        placeholder="Main Operating A/c"
                      />
                    </div>
                  </div>
                  {(formData.billing_party_address || formData.billing_mode !== 'DIRECT') && (
                    <div className="pro-field-group mt-1">
                      <label className="pro-label">Billing Address <FieldHelp text={FIELD_HELP.customer.gstAddress} /></label>
                      <input
                        type="text"
                        className="pro-input"
                        value={formData.billing_party_address || ''}
                        onChange={(e) => setFormData({ ...formData, billing_party_address: e.target.value })}
                        placeholder="Bill-to office address..."
                      />
                    </div>
                  )}

                  <div className="console-grid-3 mt-1">
                    <div className="pro-field-group">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                        <label className="pro-label mb-0">
                          {formData.operation_type === 'Import' ? 'BE No (Bill of Entry)' : 'SB No (Shipping Bill)'}{' '}
                          <FieldHelp text={FIELD_HELP.booking.sbBeNo} />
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
                        {formData.operation_type === 'Import' ? 'BE Date' : 'SB Date'}{' '}
                        <FieldHelp text={FIELD_HELP.booking.sbBeDate} />
                      </label>
                      <input
                        type="date"
                        className="pro-input font-mono"
                        value={formData.commercial_doc_date}
                        onChange={e => setFormData({ ...formData, commercial_doc_date: e.target.value })}
                      />
                    </div>

                    <div className="pro-field-group">
                      <label className="pro-label">Declared Value (₹) <FieldHelp text={FIELD_HELP.booking.declaredValue} /></label>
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

              {/* ═══ ROW 2: CARGO COMMODITY & REMARKS + FULL-WIDTH 1-ROW-PER-CONTAINER TABLE ═══ */}
              <div className="pro-section-card sec-emerald">
                <div className="pro-section-title">
                  <div className="title-left">
                    <span className="section-pill-badge sec-emerald">
                      <MapPin size={11} />
                      <span>04</span>
                    </span>
                    <span className="title-text">Cargo, Commodity &amp; Instructions</span>
                  </div>
                </div>

                <div className="console-grid-2">
                  <div className="pro-field-group">
                    <label className="pro-label">Commodity / Particulars <span className="req">*</span> <FieldHelp text={FIELD_HELP.booking.commodity} /></label>
                    <input
                      type="text"
                      className="pro-input font-bold"
                      value={formData.commodity || formData.particulars}
                      onChange={e => setFormData({ ...formData, commodity: e.target.value, particulars: e.target.value })}
                      placeholder="e.g. Heavy Machineries & Industrial Spares"
                      required
                    />
                  </div>

                  <div className="pro-field-group">
                    <label className="pro-label">Special Remarks / Handling Notes <FieldHelp text={FIELD_HELP.booking.remarks} /></label>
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

              {/* Section 05: Full-Width Physical Container List (1 Row = 1 Container) */}
              <div className="pro-section-card sec-indigo">
                <div className="pro-section-title">
                  <div className="title-left">
                    <span className="section-pill-badge sec-indigo">
                      <Boxes size={11} />
                      <span>05</span>
                    </span>
                    <span className="title-text">
                      Containers / Cargo Breakdown ({totalContainersCount} {totalContainersCount === 1 ? 'Unit' : 'Units'} • {totalCargoWeightMt} MT Cargo){' '}
                      <FieldHelp text="Add one row per physical container or loose cargo unit. Totals update automatically." />
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn-add-container-size"
                    onClick={handleAddContainerLine}
                    title="Add Physical Container Row"
                  >
                    <Plus size={12} />
                    <span>Add Container</span>
                  </button>
                </div>

                <datalist id="booking-vehicles-list">
                  {vehicles.map((v) => (
                    <option key={v._id} value={v.vehicle_number}>
                      {v.vehicle_number} ({v.type || 'Own'} • {v.truck_size || '20 ft'})
                    </option>
                  ))}
                </datalist>

                <div className="pro-containers-table-wrap" style={{ overflowX: 'auto' }}>
                  <table className="pro-containers-table" style={{ minWidth: '1080px' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '34px' }} className="text-center">#</th>
                        <th style={{ width: '13%' }}>Container No (4A+7D) <FieldHelp text={FIELD_HELP.booking.containerNo} /></th>
                        <th style={{ width: '11%' }}>Vehicle No ({masterCounts.vehicles || vehicles.length}) <FieldHelp text="Pre-assign a truck from Vehicle Master (or type a walk-in truck number) for this container." /></th>
                        <th style={{ width: '9%' }}>Cat. (EX/IMP) <FieldHelp text="Container movement category: EX (Empty) or IMP (Loaded)." /></th>
                        <th style={{ width: '10%' }}>Size <FieldHelp text="Container length (20 ft, 40 ft, 40 ft HC, or Loose Cargo)." /></th>
                        <th style={{ width: '9%' }}>Type <FieldHelp text="Container equipment type (Dry/GP, Reefer, High Cube, Open Top, etc.)." /></th>
                        <th style={{ width: '12%' }}>Payload / Tare (MT) <FieldHelp text="Payload = max cargo weight capacity; Tare = empty weight of the container in Metric Tons." /></th>
                        <th style={{ width: '8%' }}>Max Gross (MT) <FieldHelp text="Maximum permitted combined weight (Payload + Tare) in Metric Tons." /></th>
                        <th style={{ width: '13%' }}>Cargo Wt &amp; Unit <FieldHelp text="Actual cargo weight loaded in this container and its unit (MT, KG, etc.)." /></th>
                        <th style={{ width: '10%' }} className="text-center">Alloc. Status <FieldHelp text="Shows whether this container is Pending dispatch or Allocated to an LR." /></th>
                        <th style={{ width: '12%' }}>Container Location <FieldHelp title="Container Location" text="Current physical location/yard/port of this container." /></th>
                        <th style={{ width: '10%' }}>Validity Date <FieldHelp text="Container free-time / booking validity expiry date." /></th>
                        <th style={{ width: '36px' }} className="text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.container_lines.map((line, idx) => {
                        const isLooseRow = line.container_size === 'Loose' || formData.book_type === 'Loose Cargo';
                        const isRowAllocated = Boolean(line.allocated_lr) || line.allocation_status === 'Allocated';
                        const cNoTrim = String(line.container_no || '').trim().toUpperCase();
                        const cFormatCheck = cNoTrim && !isLooseRow ? validateContainerFormat(cNoTrim) : { isValid: true };

                        return (
                          <React.Fragment key={line._id || `row-${idx}`}>
                            <tr>
                              <td className="font-mono font-bold text-center" style={{ color: '#64748B', fontSize: '0.74rem' }}>
                                {idx + 1}
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="table-input font-mono font-bold text-uppercase"
                                  disabled={isLooseRow}
                                  maxLength={11}
                                  style={
                                    isLooseRow
                                      ? { background: '#F1F5F9', color: '#64748B' }
                                      : !cFormatCheck.isValid
                                        ? { borderColor: '#DC2626', background: '#FEF2F2' }
                                        : cNoTrim
                                          ? { borderColor: '#86EFAC', background: '#F0FDF4' }
                                          : undefined
                                  }
                                  value={isLooseRow ? 'LOOSE / LCL' : (line.container_no || '')}
                                  onChange={e => {
                                    const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                                    handleLineChange(idx, 'container_no', cleaned);
                                  }}
                                  placeholder="Optional / ABCD1234567"
                                  title={!cFormatCheck.isValid ? cFormatCheck.error : '4 English letters + 7 digits (Optional while Pending)'}
                                />
                                {!isLooseRow && !cFormatCheck.isValid && (
                                  <div style={{ fontSize: '0.62rem', color: '#DC2626', fontWeight: 700, marginTop: '2px' }}>
                                    Needs 4 letters + 7 digits
                                  </div>
                                )}
                              </td>
                              <td style={{ position: 'relative' }}>
                                {(() => {
                                  const rawV = String(line.vehicle_number || '').trim().toUpperCase();
                                  const matchedV = rawV
                                    ? vehicles.find((v) => String(v.vehicle_number || '').trim().toUpperCase() === rawV)
                                    : null;
                                  const isWalkInUnregistered = rawV.length >= 4 && !matchedV;
                                  const isVOpen = openVehicleRowIdx === idx;
                                  return (
                                    <div style={{ position: 'relative' }}>
                                      <input
                                        type="text"
                                        className="table-input font-mono font-bold text-uppercase"
                                        style={{
                                          paddingRight: '22px',
                                          ...(isWalkInUnregistered
                                            ? { borderColor: '#F59E0B', background: '#FFFBEB' }
                                            : matchedV
                                              ? { borderColor: '#86EFAC', background: '#F0FDF4' }
                                              : undefined),
                                        }}
                                        value={line.vehicle_number || ''}
                                        onFocus={() => {
                                          setVehicleSearchQuery('');
                                          setOpenVehicleRowIdx(idx);
                                        }}
                                        onChange={e => {
                                          const vText = e.target.value.toUpperCase();
                                          handleLineChange(idx, 'vehicle_number', vText);
                                          setVehicleSearchQuery(vText);
                                          setOpenVehicleRowIdx(idx);
                                        }}
                                        placeholder={`Pick (${vehicles.length})`}
                                        title="Click to pick from Vehicle Master or type Plate No."
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setVehicleSearchQuery('');
                                          setOpenVehicleRowIdx(isVOpen ? null : idx);
                                        }}
                                        style={{
                                          position: 'absolute',
                                          right: '4px',
                                          top: '6px',
                                          border: 'none',
                                          background: 'transparent',
                                          color: '#64748B',
                                          cursor: 'pointer',
                                          padding: '1px',
                                        }}
                                        title="Toggle Truck List"
                                      >
                                        <ChevronDown size={12} />
                                      </button>

                                      {isVOpen && (
                                        <div
                                          style={{
                                            position: 'absolute',
                                            top: '100%',
                                            left: 0,
                                            width: '270px',
                                            zIndex: 65,
                                            marginTop: '3px',
                                            background: '#FFFFFF',
                                            border: '1.5px solid #93C5FD',
                                            borderRadius: '8px',
                                            boxShadow: '0 10px 24px rgba(15, 23, 42, 0.18)',
                                            maxHeight: '210px',
                                            overflowY: 'auto',
                                          }}
                                        >
                                          <div
                                            style={{
                                              position: 'sticky',
                                              top: 0,
                                              zIndex: 2,
                                              display: 'flex',
                                              justifyContent: 'space-between',
                                              alignItems: 'center',
                                              padding: '4px 8px',
                                              background: '#EFF6FF',
                                              borderBottom: '1px solid #BFDBFE',
                                              fontSize: '0.64rem',
                                              fontWeight: 800,
                                              color: '#1E3A8A',
                                            }}
                                          >
                                            <span>{filteredVehiclesForPicker.length} / {masterCounts.vehicles || vehicles.length} Master Trucks</span>
                                            <button
                                              type="button"
                                              onClick={() => setOpenVehicleRowIdx(null)}
                                              style={{ border: 'none', background: 'transparent', color: '#475569', cursor: 'pointer', fontSize: '0.64rem', fontWeight: 800 }}
                                            >
                                              ✕
                                            </button>
                                          </div>
                                          {filteredVehiclesForPicker.length === 0 ? (
                                            <div style={{ padding: '8px 10px', fontSize: '0.7rem', color: '#64748B' }}>
                                              No matching truck in master (walk-in allowed).
                                            </div>
                                          ) : (
                                            filteredVehiclesForPicker.map((v) => (
                                              <button
                                                key={v._id}
                                                type="button"
                                                onClick={() => {
                                                  handleLineChange(idx, 'vehicle_number', v.vehicle_number);
                                                  setOpenVehicleRowIdx(null);
                                                  setVehicleSearchQuery('');
                                                }}
                                                style={{
                                                  width: '100%',
                                                  textAlign: 'left',
                                                  padding: '6px 8px',
                                                  border: 'none',
                                                  borderBottom: '1px solid #F1F5F9',
                                                  background: rawV === String(v.vehicle_number || '').toUpperCase() ? '#EFF6FF' : '#FFFFFF',
                                                  cursor: 'pointer',
                                                  display: 'flex',
                                                  flexDirection: 'column',
                                                  gap: '1px',
                                                }}
                                              >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 800 }}>
                                                  <span className="font-mono" style={{ color: '#0F172A' }}>{v.vehicle_number}</span>
                                                  <span style={{ color: v.ownership_mode === 'MARKET' || v.type === 'Market' ? '#C2410C' : '#047857' }}>
                                                    {v.ownership_mode || v.type || 'Own'} • {v.truck_size || '20 ft'}
                                                  </span>
                                                </div>
                                                {(v.owner_company_name || v.transporter_name || v.assigned_driver_name) && (
                                                  <div style={{ fontSize: '0.63rem', color: '#475569' }}>
                                                    {[v.owner_company_name || v.transporter_name, v.assigned_driver_name ? `Driver: ${v.assigned_driver_name}` : ''].filter(Boolean).join(' • ')}
                                                  </div>
                                                )}
                                              </button>
                                            ))
                                          )}
                                        </div>
                                      )}

                                      {matchedV && (
                                        <div style={{ fontSize: '0.61rem', color: '#047857', fontWeight: 700, marginTop: '2px', lineHeight: 1.2 }}>
                                          ✓ {matchedV.ownership_mode || matchedV.type || 'Own'}
                                          {matchedV.assigned_driver_name ? ` • ${matchedV.assigned_driver_name}` : ''}
                                        </div>
                                      )}
                                      {isWalkInUnregistered && (
                                        <div style={{ fontSize: '0.61rem', color: '#B45309', fontWeight: 700, marginTop: '2px', lineHeight: 1.2 }}>
                                          Walk-in (KYC alert on LR)
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td>
                                <select
                                  className="table-input font-mono font-bold"
                                  value={line.container_category || formData.container_category || (formData.operation_type === 'Export' ? 'EX' : 'IMP')}
                                  onChange={e => handleLineChange(idx, 'container_category', e.target.value)}
                                  title="EX = Empty Container | IMP = Loaded Container"
                                >
                                  <option value="EX">EX (Empty)</option>
                                  <option value="IMP">IMP (Loaded)</option>
                                </select>
                              </td>
                              <td>
                                <SelectWithOther
                                  className="table-input font-bold"
                                  value={line.container_size}
                                  onChange={e => handleLineChange(idx, 'container_size', e.target.value)}
                                  inputPlaceholder="e.g. 22 ft"
                                >
                                  <option value="20 ft">20 ft</option>
                                  <option value="40 ft">40 ft</option>
                                  <option value="40 ft HC">40 ft HC</option>
                                  <option value="Loose">Loose (L×W×H)</option>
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
                                  <option value="Tank">Tank</option>
                                </SelectWithOther>
                              </td>
                              <td>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="table-input font-mono text-center"
                                    value={line.payload_capacity ?? ''}
                                    onChange={e => handleLineChange(idx, 'payload_capacity', e.target.value)}
                                    placeholder="Pay"
                                    title="Payload Capacity (MT)"
                                  />
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="table-input font-mono text-center"
                                    value={line.tare_weight ?? ''}
                                    onChange={e => handleLineChange(idx, 'tare_weight', e.target.value)}
                                    placeholder="Tare"
                                    title="Container Tare Weight (MT)"
                                  />
                                </div>
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  className="table-input font-mono text-center"
                                  value={line.max_gross_weight ?? ''}
                                  onChange={e => handleLineChange(idx, 'max_gross_weight', e.target.value)}
                                  placeholder="30.48"
                                  title="Maximum Gross Weight (MT)"
                                />
                              </td>
                              <td>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 56px', gap: '4px' }}>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="table-input font-mono text-center"
                                    value={line.cargo_weight ?? ''}
                                    onChange={e => handleLineChange(idx, 'cargo_weight', e.target.value)}
                                    placeholder="21.5"
                                    title="Net / Cargo Weight"
                                  />
                                  <select
                                    className="table-input font-mono font-bold"
                                    value={line.cargo_weight_unit || 'MT'}
                                    onChange={e => handleLineChange(idx, 'cargo_weight_unit', e.target.value)}
                                    title="Weight Unit (MT / KG)"
                                  >
                                    <option value="MT">MT</option>
                                    <option value="KG">KG</option>
                                  </select>
                                </div>
                              </td>
                              <td className="text-center">
                                <span
                                  className="font-mono"
                                  style={{
                                    display: 'inline-block',
                                    fontSize: '0.67rem',
                                    fontWeight: 800,
                                    padding: '3px 7px',
                                    borderRadius: '6px',
                                    background: isRowAllocated ? '#DCFCE7' : '#FEF3C7',
                                    color: isRowAllocated ? '#15803D' : '#B45309',
                                    border: `1px solid ${isRowAllocated ? '#86EFAC' : '#FDE68A'}`,
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={line.allocated_lr_no ? `Dispatched on LR #${line.allocated_lr_no}` : 'Pending LR dispatch'}
                                >
                                  {isRowAllocated
                                    ? (line.allocated_lr_no ? `✓ ${line.allocated_lr_no}` : '✓ Allocated')
                                    : line.repositioning_lr_no
                                      ? `⏳ Repo: ${line.repositioning_lr_no}`
                                      : '⏳ Pending'}
                                </span>
                              </td>
                              <td>
                                <SelectWithOther
                                  className="table-input font-bold"
                                  value={line.container_location || ''}
                                  options={locations.flatMap((loc) => {
                                    const base = {
                                      value: loc.name,
                                      label: `${loc.name}${loc.city ? ` (${loc.city})` : ''}`,
                                    };
                                    const yardOpts = Array.isArray(loc.yards)
                                      ? loc.yards
                                          .filter((y) => y?.yard_name && y?.isActive !== false)
                                          .map((y) => ({
                                            value: y.yard_name,
                                            label: `${y.yard_name} (${loc.name} Yard)`,
                                          }))
                                      : [];
                                    return [base, ...yardOpts];
                                  })}
                                  onChange={e => handleLineChange(idx, 'container_location', e.target.value)}
                                  inputPlaceholder="Yard / Port / Plant..."
                                />
                              </td>
                              <td>
                                <input
                                  type="date"
                                  className="table-input font-mono"
                                  value={line.container_validity_date || ''}
                                  onChange={e => handleLineChange(idx, 'container_validity_date', e.target.value)}
                                  title="Per-Container / DO Validity Date"
                                />
                              </td>
                              <td className="text-center">
                                {formData.container_lines.length > 1 && (
                                  <button
                                    type="button"
                                    className="btn-table-del"
                                    disabled={isRowAllocated}
                                    onClick={() => handleRemoveContainerLine(idx)}
                                    title={isRowAllocated ? 'Cannot delete container already dispatched on LR' : 'Remove Container Row'}
                                    style={isRowAllocated ? { opacity: 0.35, cursor: 'not-allowed' } : undefined}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </td>
                            </tr>

                            {isLooseRow && (
                              <tr>
                                <td colSpan={12} style={{ background: '#FFFBEB', padding: '6px 12px', borderBottom: '1px solid #FDE68A' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#92400E', textTransform: 'uppercase' }}>
                                      Loose Cargo Dimensions #{idx + 1}:
                                    </span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      className="table-input font-mono"
                                      style={{ width: '90px', background: '#FFFFFF' }}
                                      value={line.loose_length ?? ''}
                                      onChange={e => handleLineChange(idx, 'loose_length', e.target.value)}
                                      placeholder="Length"
                                    />
                                    <span style={{ fontWeight: 800, color: '#B45309' }}>×</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      className="table-input font-mono"
                                      style={{ width: '90px', background: '#FFFFFF' }}
                                      value={line.loose_width ?? ''}
                                      onChange={e => handleLineChange(idx, 'loose_width', e.target.value)}
                                      placeholder="Width"
                                    />
                                    <span style={{ fontWeight: 800, color: '#B45309' }}>×</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      className="table-input font-mono"
                                      style={{ width: '90px', background: '#FFFFFF' }}
                                      value={line.loose_height ?? ''}
                                      onChange={e => handleLineChange(idx, 'loose_height', e.target.value)}
                                      placeholder="Height"
                                    />
                                    <select
                                      className="table-input font-bold"
                                      style={{ width: '82px', background: '#FFFFFF' }}
                                      value={line.loose_dim_unit || 'ft'}
                                      onChange={e => handleLineChange(idx, 'loose_dim_unit', e.target.value)}
                                    >
                                      <option value="ft">Feet (ft)</option>
                                      <option value="in">Inch (in)</option>
                                      <option value="cm">cm</option>
                                      <option value="m">Meter (m)</option>
                                    </select>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="pro-containers-summary-bar">
                  <div className="summary-left">
                    <Boxes size={13} className="summary-icon" />
                    <span className="summary-title">Total Booked Units:</span>
                  </div>
                  <span className="summary-badge font-mono">
                    {totalContainersCount} {totalContainersCount === 1 ? 'Unit' : 'Units'} • {totalCargoWeightMt} MT Cargo
                  </span>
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
          isNested={true}
          onClose={() => setIsCustomerModalOpen(false)}
          onSuccess={(newCustomer) => {
            if (!newCustomer?._id) return;
            setCustomers(prev => [newCustomer, ...prev.filter(c => c._id !== newCustomer._id)]);
            setConsignors(prev => [newCustomer, ...prev.filter(c => c._id !== newCustomer._id)]);
            applyCustomerSelection(newCustomer, newCustomer._id, [newCustomer, ...allUnifiedParties]);
            setIsCustomerModalOpen(false);
          }}
        />
      )}

      {/* ── CONSIGNOR / CONSIGNEE QUICK ADD MODAL ── */}
      {showConsignorModal && (
        <ConsignorFormModal
          isOpen={showConsignorModal}
          isNested={true}
          defaultRole={consignorModalRole}
          defaultCustomerId={formData.customer || ''}
          defaultCustomerName={customers.find((c) => c._id === formData.customer)?.name || ''}
          customersList={customers}
          onClose={() => setShowConsignorModal(false)}
          onSuccess={(savedDoc) => {
            if (!savedDoc?._id) return;
            setConsignors((prev) =>
              prev.some((x) => x._id === savedDoc._id)
                ? prev.map((x) => (x._id === savedDoc._id ? savedDoc : x))
                : [savedDoc, ...prev]
            );
            if (savedDoc.party_roles?.is_customer !== false) {
              setCustomers((prev) =>
                prev.some((x) => x._id === savedDoc._id)
                  ? prev.map((x) => (x._id === savedDoc._id ? savedDoc : x))
                  : [savedDoc, ...prev]
              );
            }
            const targetPrefix = consignorModalRole === 'Consignee' ? 'consignee' : 'consignor';
            const formattedAddr = [savedDoc.address, savedDoc.city, savedDoc.state, savedDoc.pincode].filter(Boolean).join(', ');
            setFormData((prev) => ({
              ...prev,
              [`${targetPrefix}_id`]: savedDoc._id,
              [targetPrefix]: savedDoc.name,
              [`${targetPrefix}_address`]: formattedAddr,
              [`${targetPrefix}_city`]: savedDoc.city || '',
              [`${targetPrefix}_state`]: savedDoc.state || '',
              [`${targetPrefix}_gstin`]: savedDoc.gstin || '',
              [`${targetPrefix}_mobile`]: savedDoc.mobile || savedDoc.phone || '',
              ...(savedDoc.party_roles?.is_billing_party
                ? {
                    billing_mode: 'CUSTOM_BILLING_PARTY',
                    billing_party: savedDoc._id,
                    billing_party_name: savedDoc.name,
                    billing_party_gstin: savedDoc.gstin || '',
                    billing_party_pan: savedDoc.pan_no || '',
                    billing_party_address: formattedAddr,
                    billing_party_state_code: savedDoc.state_code || '',
                  }
                : {}),
            }));
          }}
        />
      )}

      {/* ── SHIPPING LINE QUICK ADD MODAL ── */}
      {showShippingLineModal && (
        <ShippingLineFormModal
          isOpen={showShippingLineModal}
          isNested={true}
          onClose={() => setShowShippingLineModal(false)}
          onSuccess={(savedLine) => {
            if (!savedLine?._id) return;
            setShippingLines(prev => [savedLine, ...prev.filter(x => x._id !== savedLine._id)]);
            setFormData(prev => ({ ...prev, shipping_line: savedLine._id }));
          }}
        />
      )}

      {/* ── PORT (POL / POD) QUICK ADD MODAL ── */}
      {Boolean(portQuickTarget) && (
        <PortQuickModal
          isOpen={Boolean(portQuickTarget)}
          isNested={true}
          defaultTargetLabel={portQuickTarget === 'pod' ? 'Port of Discharge (POD)' : 'Port of Loading (POL)'}
          onClose={() => setPortQuickTarget(null)}
          onSuccess={(savedLoc) => {
            if (!savedLoc?._id) return;
            setLocations(prev => [savedLoc, ...prev.filter(x => x._id !== savedLoc._id)]);
            const targetKey = portQuickTarget === 'pod' ? 'pod' : 'port';
            setFormData(prev => ({ ...prev, [targetKey]: savedLoc.name }));
          }}
        />
      )}
    </>
  );
};

export default CreateBookingModal;
