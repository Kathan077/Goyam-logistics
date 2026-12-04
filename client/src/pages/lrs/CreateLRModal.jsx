import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck,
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
  Package,
  User,
  Fuel,
  Receipt,
  Printer,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  Hash,
  Send,
  ExternalLink,
  ChevronLeft,
  ChevronDown,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import bookingService from '../../services/booking.service';
import lrService from '../../services/lr.service';
import { useAuth } from '../../context/AuthContext';
import DriverFormModal from '../masters/DriverFormModal';
import RouteMovementFields from '../../components/common/RouteMovementFields';
import RouteEstimatorWidget from '../../components/common/RouteEstimatorWidget';
import SelectWithOther from '../../components/common/SelectWithOther';
import { validateContainerFormat } from '../../utils/containerValidator';
import { getCurrentFinancialYear, getFinancialYearOptions } from '../../utils/financialYear';
import '../bookings/booking.css';
import './lr.css';

export const CreateLRModal = ({
  isOpen,
  onClose,
  onLRCreated,
  initialBookingId = null,
  editingLR = null
}) => {
  const { activeCompany, user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  // Loading & notification states
  const [loading, setLoading] = useState(false);
  const [dropdownsLoading, setDropdownsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successToast, setSuccessToast] = useState(null);

  // Master dropdown data
  const [confirmedBookings, setConfirmedBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isQuickDriverModalOpen, setIsQuickDriverModalOpen] = useState(false);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [routeResetTick, setRouteResetTick] = useState(0);
  const [splitTwoLRs, setSplitTwoLRs] = useState(false);
  const [nextLrPreview, setNextLrPreview] = useState('');
  const [manualLrOverride, setManualLrOverride] = useState(false);

  // Default financial year (e.g. 26-27)
  const defaultFinYear = useMemo(() => getCurrentFinancialYear(), []);

  // Form State — 100% Complete LR Business Fields
  const [formData, setFormData] = useState({
    booking: initialBookingId || '',
    financial_year: defaultFinYear,
    entry_no: '',
    book_type: 'Container Export',
    operation_type: 'Export',
    commercial_doc_type: 'SB',
    lr_category: 'Standard',
    lr_stage: 'Full Round Trip',
    lr_no: '',
    lr_date: new Date().toISOString().split('T')[0],
    loading_date: new Date().toISOString().split('T')[0],
    sailing_date: '',
    transporter_name: 'Goyam Own Fleet',
    container_status: 'Loaded',

    // Vehicle & Driver Allocation
    vehicle: '',
    vehicle_number: '',
    truck_size: '20 ft',
    driver: '',
    driver_name: '',
    driver_mobile: '',
    driver_license: '',
    driver_licence_expiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],

    // Container & Customs (Trip Level)
    container_allocation_status: 'Allocated',
    container_no: '',
    container_size: '20 ft',
    container_type: 'Dry',
    container_category: 'IMP',
    payload_capacity: '',
    tare_weight: '',
    seal_no: '',
    shipping_line_seal_no: '',
    e_seal_no: '',
    pallets_count: '',
    actual_weight: '',
    chargeable_weight: '',
    be_invoice_no: '',
    commercial_doc_no: '',
    commercial_doc_date: '',
    declared_value: '',
    particulars: '',

    // Route & Ports (4-Stage Empty Location & Loaded Drop + Auto-Sync from Booking)
    empty_start_location: '',
    empty_container_pickup_location: '',
    loaded_pickup_location: '',
    loaded_container_drop_location: '',
    from_location: '',
    to_location: '',
    pickup_locations: [
      { location: '', address: '', notes: 'Empty Start' },
      { location: '', address: '', notes: 'Empty Container Pickup' },
    ],
    drop_locations: [
      { location: '', address: '', notes: 'Loaded Pickup' },
      { location: '', address: '', notes: 'Loaded Container Drop' },
    ],
    destination: '',
    port: 'Mundra Port',
    pod: '',
    shipping_line: '',
    shipping_line_booking_ref_no: '',

    // Parties & Billing Snapshot
    customer_name: '',
    consignor: '',
    consignee: '',
    billing_party_name: '',
    company_account: 'Main Operating A/c',

    // Freight Agreement & Fuel Settlement
    total_distance_km: '',
    toll_expense: '',
    route_plan: null,
    truck_freight: '',
    driver_advance: '',
    diesel_ltr: '',
    diesel_rate: '92',
    diesel_amount: '',
    fuel_pump: 'Indian Oil Highway Depot',
    diesel_slip_no: '',
    balance_freight: '',

    // 8 Incidental Surcharges
    detention_charge: '',
    extra_charge: '',
    loading_charge: '',
    handling_charge: '',
    washing_charge: '',
    weighment_charge: '',
    repair_charge: '',
    kb_amount: '',

    // 10 Audit Voucher Slips
    voucher_slips: {
      g_adv_e_no: '',
      g_hand_e_no: '',
      weigh_no: '',
      kb_e_no: '',
      r_adv_v_no: '',
      lu_e_no: '',
      washing_e_no: '',
      rep_e_no: '',
      diesel_e_no: '',
      hand_j_no: '',
    },

    // Charges Breakdown Grid
    charges_breakdown: [
      {
        category: 'Freight',
        charge_type: 'Basic Container Haulage',
        bill_amt: 0,
        advance: 0,
        amount: 0,
        rcm: false,
        cash_type: 'Bank Transfer'
      }
    ],

    // Status & Remarks
    status: 'Created',
    remarks: ''
  });

  // Background scroll lock when modal open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Reset auto/manual LR number state whenever modal opens for a new LR
  useEffect(() => {
    if (!isOpen || editingLR) return;
    setManualLrOverride(false);
    setFormData(prev => ({ ...prev, lr_no: '' }));
  }, [isOpen, editingLR]);

  // Fetch live read-only LR number preview (refreshes on company/booking change & tab focus)
  const refreshNextLrPreview = useCallback(async () => {
    if (!isOpen || editingLR) return;
    try {
      const targetCompanyId = selectedBooking?.company || activeCompany?._id;
      const res = await lrService.getNextNumber({
        company: targetCompanyId,
        booking_id: formData.booking || undefined,
      });
      const payload = res?.data || res;
      if (payload?.next_lr_no) {
        setNextLrPreview(payload.next_lr_no);
      }
    } catch (err) {
      console.debug('LR sequence preview unavailable:', err?.message);
    }
  }, [isOpen, editingLR, selectedBooking?.company, activeCompany?._id, formData.booking]);

  useEffect(() => {
    if (!isOpen || editingLR) return;
    refreshNextLrPreview();
    window.addEventListener('focus', refreshNextLrPreview);
    return () => window.removeEventListener('focus', refreshNextLrPreview);
  }, [isOpen, editingLR, refreshNextLrPreview]);

  // Populate form on edit
  useEffect(() => {
    if (!isOpen || !editingLR) return;
    const lr = editingLR;
    const c0 = lr.containers?.[0] || {};
    const inferredOpType = lr.operation_type || (String(lr.book_type || '').toLowerCase().includes('import') ? 'Import' : 'Export');
    setFormData({
      booking: lr.booking?._id || lr.booking || '',
      financial_year: lr.financial_year || defaultFinYear,
      entry_no: lr.entry_no || '',
      book_type: lr.book_type || 'Container Export',
      operation_type: inferredOpType,
      commercial_doc_type: inferredOpType === 'Import' ? 'BE' : 'SB',
      lr_category: lr.lr_category || 'Standard',
      lr_stage: lr.lr_stage || 'Full Round Trip',
      lr_no: lr.lr_no || '',
      lr_date: lr.lr_date ? new Date(lr.lr_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      loading_date: lr.loading_date
        ? new Date(lr.loading_date).toISOString().split('T')[0]
        : (lr.lr_date ? new Date(lr.lr_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
      sailing_date: lr.sailing_date ? new Date(lr.sailing_date).toISOString().split('T')[0] : '',
      transporter_name: lr.transporter_name || 'Goyam Own Fleet',
      container_status: lr.container_status || 'Loaded',

      vehicle: lr.vehicle?._id || lr.vehicle || '',
      vehicle_number: lr.vehicle_number || '',
      truck_size: lr.truck_size || '20 ft',
      driver: lr.driver?._id || lr.driver || '',
      driver_name: lr.driver_name || '',
      driver_mobile: lr.driver_mobile || '',
      driver_license: lr.driver_licence_number || lr.driver_license || '',
      driver_licence_expiry: lr.driver_licence_expiry ? new Date(lr.driver_licence_expiry).toISOString().split('T')[0] : '',

      container_no: c0.container_no || lr.container_no || '',
      container_allocation_status: (c0.container_no || lr.container_no) ? 'Allocated' : (c0.allocation_status || lr.container_allocation_status || 'Pending'),
      container_size: c0.container_size || lr.container_size || '20 ft',
      container_type: c0.container_type || lr.container_type || 'Dry',
      container_category: c0.container_category || lr.container_category || (String(lr.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP'),
      payload_capacity: c0.payload_capacity !== undefined && c0.payload_capacity !== null && c0.payload_capacity !== 0 ? String(c0.payload_capacity) : (lr.payload_capacity ? String(lr.payload_capacity) : ''),
      tare_weight: c0.tare_weight !== undefined && c0.tare_weight !== null && c0.tare_weight !== 0 ? String(c0.tare_weight) : (lr.tare_weight ? String(lr.tare_weight) : ''),
      seal_no: lr.shipping_line_seal_no || c0.seal_no || lr.seal_no || '',
      shipping_line_seal_no: lr.shipping_line_seal_no || c0.seal_no || lr.seal_no || '',
      e_seal_no: lr.e_seal_no || c0.e_seal_no || '',
      pallets_count: lr.pallets_count !== undefined ? String(lr.pallets_count) : '',
      actual_weight: c0.cargo_weight !== undefined && c0.cargo_weight !== null ? String(c0.cargo_weight) : (lr.actual_weight !== undefined ? String(lr.actual_weight) : ''),
      chargeable_weight: lr.chargeable_weight !== undefined && lr.chargeable_weight !== null ? String(lr.chargeable_weight) : '',
      be_invoice_no: lr.commercial_doc_no || lr.be_invoice_no || '',
      commercial_doc_no: lr.commercial_doc_no || lr.be_invoice_no || '',
      commercial_doc_date: lr.commercial_doc_date ? new Date(lr.commercial_doc_date).toISOString().split('T')[0] : '',
      declared_value: lr.declared_value !== undefined && lr.declared_value !== null ? String(lr.declared_value) : '',
      particulars: c0.packages_description || lr.particulars || '',

      empty_start_location: lr.empty_start_location || lr.pickup_locations?.[0]?.location || lr.from_location || '',
      empty_container_pickup_location: lr.empty_container_pickup_location || lr.pickup_locations?.[1]?.location || '',
      loaded_pickup_location: lr.loaded_pickup_location || lr.drop_locations?.[0]?.location || '',
      loaded_container_drop_location: lr.loaded_container_drop_location || lr.drop_locations?.[lr.drop_locations?.length - 1]?.location || lr.to_location || lr.destination || '',
      from_location: lr.empty_start_location || (Array.isArray(lr.pickup_locations) && lr.pickup_locations[0]?.location) || lr.from_location || '',
      to_location: lr.loaded_container_drop_location || (Array.isArray(lr.drop_locations) && lr.drop_locations[lr.drop_locations.length - 1]?.location) || lr.to_location || '',
      pickup_locations: Array.isArray(lr.pickup_locations) && lr.pickup_locations.length >= 2
        ? lr.pickup_locations.map(p => ({ location: p.location || '', address: p.address || '', notes: p.notes || '' }))
        : [
            { location: lr.empty_start_location || lr.from_location || '', address: '', notes: 'Empty Start' },
            { location: lr.empty_container_pickup_location || '', address: '', notes: 'Empty Container Pickup' },
          ],
      drop_locations: Array.isArray(lr.drop_locations) && lr.drop_locations.length >= 2
        ? lr.drop_locations.map(d => ({ location: d.location || '', address: d.address || '', notes: d.notes || '' }))
        : [
            { location: lr.loaded_pickup_location || '', address: '', notes: 'Loaded Pickup' },
            { location: lr.loaded_container_drop_location || lr.to_location || lr.destination || '', address: '', notes: 'Loaded Container Drop' },
          ],
      destination: lr.loaded_container_drop_location || lr.destination || '',
      port: lr.port || 'Mundra Port',
      pod: lr.pod || '',
      shipping_line: lr.shipping_line?._id || lr.shipping_line || '',
      shipping_line_booking_ref_no: lr.shipping_line_booking_ref_no || '',

      customer_name: lr.customer_name || '',
      consignor: lr.consignor || '',
      consignee: lr.consignee || '',
      billing_party_name: lr.billing_party_name || '',
      company_account: lr.company_account || 'Main Operating A/c',

      total_distance_km: lr.total_distance_km !== undefined && lr.total_distance_km !== null ? String(lr.total_distance_km) : (lr.route_plan?.total_distance_km ? String(lr.route_plan.total_distance_km) : ''),
      toll_expense: lr.toll_expense !== undefined && lr.toll_expense !== null ? String(lr.toll_expense) : (lr.route_plan?.estimated_toll_inr ? String(lr.route_plan.estimated_toll_inr) : ''),
      route_plan: lr.route_plan || null,
      truck_freight: lr.truck_freight !== undefined && lr.truck_freight !== null ? String(lr.truck_freight) : (lr.freight_amount !== undefined ? String(lr.freight_amount) : ''),
      driver_advance: lr.driver_advance !== undefined && lr.driver_advance !== null ? String(lr.driver_advance) : (lr.kick_off_money !== undefined ? String(lr.kick_off_money) : ''),
      diesel_ltr: lr.diesel_ltr !== undefined && lr.diesel_ltr !== null ? String(lr.diesel_ltr) : '',
      diesel_rate: lr.diesel_rate !== undefined && lr.diesel_rate !== null ? String(lr.diesel_rate) : '92',
      diesel_amount: lr.diesel_amount !== undefined && lr.diesel_amount !== null ? String(lr.diesel_amount) : (lr.fuel_expense !== undefined ? String(lr.fuel_expense) : ''),
      fuel_pump: lr.fuel_pump || 'Indian Oil Highway Depot',
      diesel_slip_no: lr.diesel_slip_no || '',
      balance_freight: lr.balance_freight !== undefined && lr.balance_freight !== null ? String(lr.balance_freight) : '',

      detention_charge: lr.detention_charge !== undefined && lr.detention_charge !== null ? String(lr.detention_charge) : '',
      extra_charge: lr.extra_charge !== undefined && lr.extra_charge !== null ? String(lr.extra_charge) : '',
      loading_charge: lr.loading_charge !== undefined && lr.loading_charge !== null ? String(lr.loading_charge) : '',
      handling_charge: lr.handling_charge !== undefined && lr.handling_charge !== null ? String(lr.handling_charge) : '',
      washing_charge: lr.washing_charge !== undefined && lr.washing_charge !== null ? String(lr.washing_charge) : '',
      weighment_charge: lr.weighment_charge !== undefined && lr.weighment_charge !== null ? String(lr.weighment_charge) : '',
      repair_charge: lr.repair_charge !== undefined && lr.repair_charge !== null ? String(lr.repair_charge) : '',
      kb_amount: lr.kb_amount !== undefined && lr.kb_amount !== null ? String(lr.kb_amount) : '',

      voucher_slips: {
        g_adv_e_no: lr.voucher_slips?.g_adv_e_no || '',
        g_hand_e_no: lr.voucher_slips?.g_hand_e_no || '',
        weigh_no: lr.voucher_slips?.weigh_no || '',
        kb_e_no: lr.voucher_slips?.kb_e_no || '',
        r_adv_v_no: lr.voucher_slips?.r_adv_v_no || '',
        lu_e_no: lr.voucher_slips?.lu_e_no || '',
        washing_e_no: lr.voucher_slips?.washing_e_no || '',
        rep_e_no: lr.voucher_slips?.rep_e_no || '',
        diesel_e_no: lr.voucher_slips?.diesel_e_no || '',
        hand_j_no: lr.voucher_slips?.hand_j_no || ''
      },

      charges_breakdown: Array.isArray(lr.charges_breakdown) ? lr.charges_breakdown : [],
      status: lr.status || 'Created',
      remarks: lr.remarks || ''
    });
  }, [isOpen, editingLR, defaultFinYear]);

  // Live Auto Calculations: Diesel Amount = Litres * Rate
  const calculatedDiesel = useMemo(() => {
    const ltr = parseFloat(formData.diesel_ltr) || 0;
    const rate = parseFloat(formData.diesel_rate) || 0;
    return Math.round(ltr * rate * 100) / 100;
  }, [formData.diesel_ltr, formData.diesel_rate]);

  // Live Auto Calculations: Net Balance = Freight - Cash Advance - Diesel
  const calculatedBalance = useMemo(() => {
    const freight = parseFloat(formData.truck_freight) || 0;
    const adv = parseFloat(formData.driver_advance) || 0;
    const diesel = calculatedDiesel || parseFloat(formData.diesel_amount) || 0;
    return Math.round((freight - adv - diesel) * 100) / 100;
  }, [formData.truck_freight, formData.driver_advance, calculatedDiesel, formData.diesel_amount]);

  // Live Auto Calculations: (Hand)+(Toll) indicator
  const calculatedHandToll = useMemo(() => {
    const handling = parseFloat(formData.handling_charge) || 0;
    const kbToll = parseFloat(formData.kb_amount) || 0;
    return Math.round((handling + kbToll) * 100) / 100;
  }, [formData.handling_charge, formData.kb_amount]);

  // Total Trip Surcharges Sum
  const calculatedTotalSurcharges = useMemo(() => {
    return (
      (parseFloat(formData.detention_charge) || 0) +
      (parseFloat(formData.extra_charge) || 0) +
      (parseFloat(formData.loading_charge) || 0) +
      (parseFloat(formData.handling_charge) || 0) +
      (parseFloat(formData.washing_charge) || 0) +
      (parseFloat(formData.weighment_charge) || 0) +
      (parseFloat(formData.repair_charge) || 0) +
      (parseFloat(formData.kb_amount) || 0)
    );
  }, [
    formData.detention_charge,
    formData.extra_charge,
    formData.loading_charge,
    formData.handling_charge,
    formData.washing_charge,
    formData.weighment_charge,
    formData.repair_charge,
    formData.kb_amount
  ]);

  // Sync internal amounts
  useEffect(() => {
    if (calculatedDiesel > 0) {
      setFormData(prev => ({ ...prev, diesel_amount: calculatedDiesel }));
    }
  }, [calculatedDiesel]);

  useEffect(() => {
    setFormData(prev => ({ ...prev, balance_freight: calculatedBalance }));
  }, [calculatedBalance]);

  // Mandatory Container Number Validation: 4 English Alphabets (A-Z) + 7 Numeric Digits (0-9)
  const containerValidation = useMemo(
    () => validateContainerFormat(formData.container_no),
    [formData.container_no]
  );
  const isContainerValid = containerValidation.isValid;

  // Select Booking Handler
  const handleSelectBooking = useCallback((bookingObj, preserveTripFields = false) => {
    setSelectedBooking(bookingObj);
    if (!bookingObj) return;

    const bPickups = Array.isArray(bookingObj.pickup_locations) ? bookingObj.pickup_locations : [];
    const bDrops = Array.isArray(bookingObj.drop_locations) ? bookingObj.drop_locations : [];

    const bStage1 = bookingObj.empty_start_location || bPickups[0]?.location || bookingObj.from_location || '';
    const bStage2 = bookingObj.empty_container_pickup_location || bPickups[1]?.location || bookingObj.pickup_location || '';
    const bStage3 = bookingObj.loaded_pickup_location || bDrops[0]?.location || bookingObj.loading_location || '';
    const bStage4 = bookingObj.loaded_container_drop_location || bDrops[bDrops.length - 1]?.location || bookingObj.destination || bookingObj.to_location || '';

    const nextBookingPickups = bPickups.length >= 2
      ? bPickups.map(p => ({ location: p.location || '', address: p.address || '', notes: p.notes || '' }))
      : [
          { location: bStage1, address: '', notes: 'Empty Start' },
          { location: bStage2, address: '', notes: 'Empty Container Pickup' },
        ];
    const nextBookingDrops = bDrops.length >= 2
      ? bDrops.map(d => ({ location: d.location || '', address: d.address || '', notes: d.notes || '' }))
      : [
          { location: bStage3, address: '', notes: 'Loaded Pickup' },
          { location: bStage4, address: '', notes: 'Loaded Container Drop' },
        ];

    setFormData(prev => ({
      ...prev,
      booking: bookingObj._id,
      book_type: bookingObj.book_type || prev.book_type,
      operation_type: bookingObj.operation_type || (String(bookingObj.book_type || '').toLowerCase().includes('import') ? 'Import' : 'Export'),
      commercial_doc_type: (bookingObj.operation_type || (String(bookingObj.book_type || '').toLowerCase().includes('import') ? 'Import' : 'Export')) === 'Import' ? 'BE' : 'SB',
      financial_year: bookingObj.financial_year || prev.financial_year,
      customer_name: bookingObj.customer?.name || bookingObj.customer_name || prev.customer_name,
      consignor: bookingObj.consignor || prev.consignor,
      consignee: bookingObj.consignee || prev.consignee,
      billing_party_name: bookingObj.billing_party_name || bookingObj.consignor || prev.billing_party_name,
      company_account: bookingObj.company_account || prev.company_account,
      shipping_line: bookingObj.shipping_line?._id || bookingObj.shipping_line || prev.shipping_line,
      shipping_line_booking_ref_no: bookingObj.shipping_line_booking_ref_no || prev.shipping_line_booking_ref_no,
      shipping_line_seal_no: preserveTripFields ? prev.shipping_line_seal_no : (prev.shipping_line_seal_no || bookingObj.shipping_line_seal_no || bookingObj.seal_no || ''),
      seal_no: preserveTripFields ? prev.seal_no : (prev.seal_no || bookingObj.shipping_line_seal_no || bookingObj.seal_no || ''),
      empty_start_location: preserveTripFields ? prev.empty_start_location : (bStage1 || prev.empty_start_location),
      empty_container_pickup_location: preserveTripFields ? prev.empty_container_pickup_location : (bStage2 || prev.empty_container_pickup_location),
      loaded_pickup_location: preserveTripFields ? prev.loaded_pickup_location : (bStage3 || prev.loaded_pickup_location),
      loaded_container_drop_location: preserveTripFields ? prev.loaded_container_drop_location : (bStage4 || prev.loaded_container_drop_location),
      from_location: preserveTripFields ? prev.from_location : (bStage1 || bStage2 || prev.from_location),
      to_location: preserveTripFields ? prev.to_location : (bStage4 || bStage3 || prev.to_location),
      pickup_locations: preserveTripFields ? prev.pickup_locations : nextBookingPickups,
      drop_locations: preserveTripFields ? prev.drop_locations : nextBookingDrops,
      destination: bStage4 || bookingObj.destination || prev.destination,
      port: bookingObj.port || prev.port,
      pod: bookingObj.pod || prev.pod,
      total_distance_km: preserveTripFields
        ? prev.total_distance_km
        : (bookingObj.total_distance_km > 0
            ? String(bookingObj.total_distance_km)
            : (bookingObj.route_plan?.total_distance_km ? String(bookingObj.route_plan.total_distance_km) : prev.total_distance_km)),
      toll_expense: preserveTripFields
        ? prev.toll_expense
        : (bookingObj.toll_expense > 0
            ? String(bookingObj.toll_expense)
            : (bookingObj.route_plan?.estimated_toll_inr ? String(bookingObj.route_plan.estimated_toll_inr) : prev.toll_expense)),
      route_plan: preserveTripFields ? prev.route_plan : (bookingObj.route_plan || prev.route_plan),
      via_stops: preserveTripFields ? prev.via_stops : (bookingObj.via_stops || prev.via_stops),
      be_invoice_no: bookingObj.commercial_doc_no || bookingObj.be_invoice_no || prev.be_invoice_no,
      commercial_doc_no: bookingObj.commercial_doc_no || bookingObj.be_invoice_no || prev.commercial_doc_no,
      commercial_doc_date: bookingObj.commercial_doc_date ? new Date(bookingObj.commercial_doc_date).toISOString().split('T')[0] : prev.commercial_doc_date,
      declared_value: bookingObj.declared_value || prev.declared_value,
      particulars: bookingObj.particulars || bookingObj.commodity || prev.particulars,
      container_size: bookingObj.container_size || bookingObj.container_lines?.[0]?.container_size || prev.container_size,
      container_type: bookingObj.container_type || bookingObj.container_lines?.[0]?.container_type || prev.container_type,
      container_category: bookingObj.container_category || bookingObj.container_lines?.[0]?.container_category || prev.container_category || 'IMP',
      payload_capacity: bookingObj.payload_capacity || bookingObj.container_lines?.[0]?.payload_capacity || prev.payload_capacity || '',
      tare_weight: bookingObj.tare_weight || bookingObj.container_lines?.[0]?.tare_weight || prev.tare_weight || '',
      truck_size: bookingObj.container_size === '40 ft' || bookingObj.container_size === '40 ft HC' ? '40 ft' : '20 ft',
    }));
  }, []);

  // Load Dropdowns (Vehicles, Drivers, Bookings)
  useEffect(() => {
    if (!isOpen) return;

    const fetchMasters = async () => {
      try {
        setDropdownsLoading(true);
        const [dropdowns, bookingsRes] = await Promise.all([
          bookingService.getMasterDropdowns({ company: activeCompany?._id }),
          bookingService.getBookings({ limit: 100, company: activeCompany?._id })
        ]);

        setVehicles(dropdowns.vehicles || []);
        setDrivers(dropdowns.drivers || []);
        setShippingLines(dropdowns.shippingLines || []);

        const bList = bookingsRes?.data?.bookings || bookingsRes?.data || [];
        setConfirmedBookings(Array.isArray(bList) ? bList : []);

        const targetBookingId = initialBookingId || (editingLR?.booking?._id || editingLR?.booking) || formData.booking;
        if (targetBookingId && Array.isArray(bList)) {
          const matched = bList.find(b => b._id === targetBookingId);
          if (matched) {
            handleSelectBooking(matched, Boolean(editingLR));
          }
        }
      } catch (err) {
        console.error('Error fetching LR master data in modal:', err);
      } finally {
        setDropdownsLoading(false);
      }
    };

    fetchMasters();
  }, [isOpen, activeCompany, initialBookingId, editingLR, handleSelectBooking]);

  // Quick Pick Vehicle
  const handleVehicleChange = (e) => {
    const vId = e.target.value;
    const v = vehicles.find(item => item._id === vId);
    if (v) {
      const linkedDriverObj =
        (typeof v.assigned_driver === 'object' && v.assigned_driver) ||
        (typeof v.current_driver === 'object' && v.current_driver) ||
        drivers.find((d) => d._id === (v.assigned_driver || v.current_driver)) ||
        null;

      setFormData(prev => ({
        ...prev,
        vehicle: v._id,
        vehicle_number: v.vehicle_number || '',
        truck_size: v.truck_size || prev.truck_size,
        transporter_name:
          v.owner_company_name || v.transporter_name || prev.transporter_name || 'Goyam Own Fleet',
        driver: linkedDriverObj?._id || v.assigned_driver || prev.driver,
        driver_name: linkedDriverObj?.name || v.assigned_driver_name || prev.driver_name,
        driver_mobile: linkedDriverObj?.mobile || v.assigned_driver_mobile || prev.driver_mobile,
        driver_license:
          linkedDriverObj?.licence_number || linkedDriverObj?.license_number || prev.driver_license,
      }));
    } else {
      setFormData(prev => ({ ...prev, vehicle: vId }));
    }
  };

  // Quick Pick Driver
  const handleDriverChange = (e) => {
    const dId = e.target.value;
    const d = drivers.find(item => item._id === dId);
    if (d) {
      setFormData(prev => ({
        ...prev,
        driver: d._id,
        driver_name: d.name || '',
        driver_mobile: d.mobile || '',
        driver_license: d.licence_number || d.license_number || '',
      }));
    } else {
      setFormData(prev => ({ ...prev, driver: dId }));
    }
  };

  // Voucher Slip Change
  const handleVoucherChange = (field, val) => {
    setFormData(prev => ({
      ...prev,
      voucher_slips: {
        ...prev.voucher_slips,
        [field]: val
      }
    }));
  };

  // Charges Breakdown Grid Handlers
  const handleAddCharge = () => {
    setFormData(prev => ({
      ...prev,
      charges_breakdown: [
        ...prev.charges_breakdown,
        { category: '', charge_type: '', bill_amt: 0, advance: 0, amount: 0, rcm: false, cash_type: 'Cash' }
      ]
    }));
  };

  const handleRemoveCharge = (index) => {
    if (formData.charges_breakdown.length <= 1) return;
    setFormData(prev => ({
      ...prev,
      charges_breakdown: prev.charges_breakdown.filter((_, idx) => idx !== index)
    }));
  };

  const handleChargeChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...prev.charges_breakdown];
      updated[index] = { ...updated[index], [field]: value };
      if (field === 'bill_amt' || field === 'advance') {
        const b = parseFloat(field === 'bill_amt' ? value : updated[index].bill_amt) || 0;
        const a = parseFloat(field === 'advance' ? value : updated[index].advance) || 0;
        updated[index].amount = Math.max(0, Math.round((b - a) * 100) / 100);
      }
      return { ...prev, charges_breakdown: updated };
    });
  };

  // Container Fulfillment Stats for Selected Booking
  const containerStats = useMemo(() => {
    if (!selectedBooking?.container_lines || !Array.isArray(selectedBooking.container_lines)) {
      return { total: 1, assigned: 0, pending: 1 };
    }
    const total = selectedBooking.container_lines.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0);
    const assigned = selectedBooking.container_lines.reduce((acc, l) => acc + (Number(l.assigned_quantity) || 0), 0);
    const pending = Math.max(0, total - assigned);
    return { total, assigned, pending };
  }, [selectedBooking]);

  // Submit Handler
  const handleSubmit = async (e, saveAndAddNext = false) => {
    if (e) e.preventDefault();
    setError(null);

    if (!formData.booking) {
      setError('Please select or link a Booking for this LR.');
      return;
    }
    if (!formData.vehicle_number?.trim()) {
      setError('Vehicle / Truck Number Plate is required.');
      return;
    }
    const rawContNo = (formData.container_no || '').trim().toUpperCase();
    if (rawContNo) {
      const cCheck = validateContainerFormat(rawContNo);
      if (!cCheck.isValid) {
        setError(`Invalid Container Number: ${cCheck.error}`);
        return;
      }
    } else if (formData.container_allocation_status !== 'Pending' && formData.book_type !== 'Loose Cargo') {
      setError('Container Number is required (4 letters + 7 digits, e.g. ABCD1234567). Change Allocation Status to "Pending" if container number is awaited.');
      return;
    }
    if (!formData.truck_freight || parseFloat(formData.truck_freight) <= 0) {
      setError('Truck Freight Amount (₹) is required.');
      return;
    }

    const sanitizedPickups = (Array.isArray(formData.pickup_locations) ? formData.pickup_locations : [])
      .map(s => ({
        location: String(s?.location || '').trim(),
        address: String(s?.address || '').trim(),
        notes: String(s?.notes || '').trim(),
      }))
      .filter(s => s.location.length > 0);
    if (sanitizedPickups.length === 0 && formData.from_location?.trim()) {
      sanitizedPickups.push({ location: formData.from_location.trim(), address: '', notes: '' });
    }
    if (sanitizedPickups.length === 0) {
      setError('At least one Pickup Location is required.');
      return;
    }

    const sanitizedDrops = (Array.isArray(formData.drop_locations) ? formData.drop_locations : [])
      .map(s => ({
        location: String(s?.location || '').trim(),
        address: String(s?.address || '').trim(),
        notes: String(s?.notes || '').trim(),
      }))
      .filter(s => s.location.length > 0);
    if (sanitizedDrops.length === 0 && formData.to_location?.trim()) {
      sanitizedDrops.push({ location: formData.to_location.trim(), address: '', notes: '' });
    }
    if (sanitizedDrops.length === 0) {
      setError('At least one Drop Location is required.');
      return;
    }

    try {
      setLoading(true);

      const isImportOp = String(formData.operation_type || '').toLowerCase() === 'import';
      const eSealTrimmed = (formData.e_seal_no || '').trim().toUpperCase();
      const slSealTrimmed = (formData.shipping_line_seal_no || formData.seal_no || '').trim().toUpperCase();
      const s1 = String(formData.empty_start_location || sanitizedPickups[0]?.location || '').trim();
      const s2 = String(formData.empty_container_pickup_location || sanitizedPickups[1]?.location || sanitizedPickups[0]?.location || '').trim();
      const s3 = String(formData.loaded_pickup_location || sanitizedDrops[0]?.location || '').trim();
      const s4 = String(formData.loaded_container_drop_location || sanitizedDrops[sanitizedDrops.length - 1]?.location || '').trim();

      const resolvedFrom = isImportOp ? (s3 || sanitizedDrops[0]?.location || sanitizedPickups[0]?.location) : (s1 || sanitizedPickups[0].location);
      const resolvedTo = isImportOp ? (s2 || s1 || s4 || sanitizedDrops[sanitizedDrops.length - 1]?.location) : (s4 || sanitizedDrops[sanitizedDrops.length - 1].location);

      const payload = {
        ...formData,
        lr_no: editingLR?._id || manualLrOverride ? (formData.lr_no || '').trim().toUpperCase() : '',
        lr_category: formData.lr_category || 'Standard',
        lr_stage: formData.lr_stage || 'Full Round Trip',
        lr_date: formData.lr_date || new Date().toISOString().split('T')[0],
        loading_date: formData.loading_date || formData.lr_date || new Date().toISOString().split('T')[0],
        empty_start_location: s1,
        empty_container_pickup_location: s2,
        loaded_pickup_location: s3,
        loaded_container_drop_location: s4,
        pickup_locations: sanitizedPickups,
        drop_locations: sanitizedDrops,
        from_location: resolvedFrom,
        to_location: resolvedTo,
        destination: formData.destination || resolvedTo,
        total_distance_km: parseFloat(formData.total_distance_km) || parseFloat(formData.route_plan?.total_distance_km) || 0,
        toll_expense: parseFloat(formData.toll_expense) || parseFloat(formData.route_plan?.estimated_toll_inr) || 0,
        route_plan: formData.route_plan || undefined,
        vehicle_number: formData.vehicle_number.trim().toUpperCase(),
        container_no: rawContNo,
        container_allocation_status: rawContNo ? 'Allocated' : 'Pending',
        container_category: formData.container_category || 'IMP',
        container_status: (formData.container_category || 'IMP') === 'EX' ? 'Empty' : (formData.container_status || 'Loaded'),
        payload_capacity: parseFloat(formData.payload_capacity) || 0,
        tare_weight: parseFloat(formData.tare_weight) || 0,
        seal_no: slSealTrimmed,
        shipping_line_seal_no: slSealTrimmed,
        e_seal_no: eSealTrimmed,
        operation_type: formData.operation_type || 'Export',
        commercial_doc_type: formData.operation_type === 'Import' ? 'BE' : 'SB',
        commercial_doc_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        be_invoice_no: (formData.commercial_doc_no || formData.be_invoice_no || '').trim().toUpperCase(),
        commercial_doc_date: formData.commercial_doc_date || null,
        driver_licence_number: formData.driver_license || formData.driver_licence_number || '',
        driver_license: formData.driver_license || formData.driver_licence_number || '',
        truck_freight: parseFloat(formData.truck_freight) || 0,
        freight_amount: parseFloat(formData.truck_freight) || 0,
        driver_advance: parseFloat(formData.driver_advance) || 0,
        kick_off_money: parseFloat(formData.driver_advance) || 0,
        diesel_ltr: parseFloat(formData.diesel_ltr) || 0,
        diesel_rate: parseFloat(formData.diesel_rate) || 0,
        diesel_amount: calculatedDiesel || parseFloat(formData.diesel_amount) || 0,
        fuel_expense: calculatedDiesel || parseFloat(formData.diesel_amount) || 0,
        balance_freight: calculatedBalance,
        detention_charge: parseFloat(formData.detention_charge) || 0,
        extra_charge: parseFloat(formData.extra_charge) || 0,
        loading_charge: parseFloat(formData.loading_charge) || 0,
        handling_charge: parseFloat(formData.handling_charge) || 0,
        washing_charge: parseFloat(formData.washing_charge) || 0,
        weighment_charge: parseFloat(formData.weighment_charge) || 0,
        repair_charge: parseFloat(formData.repair_charge) || 0,
        kb_amount: parseFloat(formData.kb_amount) || 0,
        actual_weight: parseFloat(formData.actual_weight) || 0,
        chargeable_weight: parseFloat(formData.chargeable_weight) || 0,
        pallets_count: parseInt(formData.pallets_count, 10) || 0,
        declared_value: parseFloat(formData.declared_value) || 0,
        vehicle_type: formData.transporter_name && !formData.transporter_name.toLowerCase().includes('own') ? 'Market' : 'Own',
        ...(activeCompany?._id ? { company: activeCompany._id } : {})
      };

      let res;
      let createdSummaryLabel = '';
      if (editingLR?._id) {
        res = await lrService.updateLR(editingLR._id, payload);
        const createdObj = res?.data || res;
        if (onLRCreated) onLRCreated(createdObj);
      } else if (splitTwoLRs) {
        // Auto-create 2 LRs: 1. Repositioning LR (Empty/First Leg) + 2. Final LR (Loaded/Second Leg)
        const baseNo = manualLrOverride ? (payload.lr_no || '').trim().toUpperCase() : '';
        const repoRes = await bookingService.addLRToBooking(formData.booking, {
          ...payload,
          lr_no: baseNo ? `${baseNo}-R` : '',
          lr_stage: 'Repositioning LR',
          lr_category: payload.lr_category || 'Shifter LR',
          from_location: isImportOp ? s3 : s1,
          to_location: isImportOp ? s4 : (s2 || s3),
          remarks: `${payload.remarks ? `${payload.remarks} • ` : ''}Repositioning LR (Leg 1)`,
        });
        const repoObj = repoRes?.data || repoRes;
        if (onLRCreated) onLRCreated(repoObj);

        const finalRes = await bookingService.addLRToBooking(formData.booking, {
          ...payload,
          lr_no: baseNo || '',
          lr_stage: 'Final LR',
          from_location: isImportOp ? s1 : s3,
          to_location: isImportOp ? s2 : s4,
          remarks: `${payload.remarks ? `${payload.remarks} • ` : ''}Final LR (Leg 2)`,
        });
        res = finalRes;
        const finalObj = finalRes?.data || finalRes;
        if (onLRCreated) onLRCreated(finalObj);

        const repoNo = repoObj?.lr?.lr_no || repoObj?.lr_no || 'Leg-1';
        const finalNo = finalObj?.lr?.lr_no || finalObj?.lr_no || 'Leg-2';
        createdSummaryLabel = `${repoNo} + ${finalNo}`;
      } else {
        res = await bookingService.addLRToBooking(formData.booking, payload);
        const createdObj = res?.data || res;
        if (onLRCreated) onLRCreated(createdObj);
        createdSummaryLabel = createdObj?.lr?.lr_no || createdObj?.lr_no || payload.lr_no || 'Trip';
      }

      if (saveAndAddNext) {
        let nextLrVal = '';
        if (manualLrOverride) {
          const currentLrNum = parseInt(formData.lr_no, 10);
          nextLrVal = !isNaN(currentLrNum) ? String(currentLrNum + 1) : '';
        }

        setSuccessToast(
          splitTwoLRs
            ? `✓ 2 LRs (${createdSummaryLabel}) generated automatically!`
            : `✓ LR #${createdSummaryLabel} generated automatically! Ready for next vehicle...`
        );
        setTimeout(() => setSuccessToast(null), 4000);

        setRouteResetTick(t => t + 1);
        setSplitTwoLRs(false);
        if (!manualLrOverride) {
          refreshNextLrPreview();
        }

        // Reset trip-specific fields for next truck while keeping booking
        setFormData(prev => ({
          ...prev,
          lr_no: nextLrVal,
          vehicle: '',
          vehicle_number: '',
          driver: '',
          driver_name: '',
          driver_mobile: '',
          driver_license: '',
          container_allocation_status: 'Allocated',
          container_no: '',
          seal_no: '',
          shipping_line_seal_no: '',
          e_seal_no: '',
          total_distance_km: '',
          toll_expense: '',
          route_plan: null,
          actual_weight: '',
          chargeable_weight: '',
          pallets_count: '',
          driver_advance: '',
          diesel_ltr: '',
          diesel_amount: '',
          diesel_slip_no: '',
          balance_freight: '',
          detention_charge: '',
          extra_charge: '',
          loading_charge: '',
          handling_charge: '',
          washing_charge: '',
          weighment_charge: '',
          repair_charge: '',
          kb_amount: '',
          voucher_slips: {
            g_adv_e_no: '',
            g_hand_e_no: '',
            weigh_no: '',
            kb_e_no: '',
            r_adv_v_no: '',
            lu_e_no: '',
            washing_e_no: '',
            rep_e_no: '',
            diesel_e_no: '',
            hand_j_no: ''
          }
        }));
      } else {
        onClose();
      }
    } catch (err) {
      console.error('Error creating LR in modal:', err);
      setError(err?.response?.data?.message || err.message || 'Failed to dispatch LR.');
    } finally {
      setLoading(false);
    }
  };

  // Keyboard shortcut: F2 to Quick Save, Esc to Close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit(null, false);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, formData]);

  if (!isOpen) return null;

  return (
    <div className="lr-modal-overlay" onClick={onClose}>
      <div
        className="lr-enterprise-pro-modal"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Multi-Tone Brand Accent Strip */}
        <div className="lr-modal-accent-strip" />

        {/* ── TOP CONSOLE HEADER BAR (PRO LEVEL) ── */}
        <div className="lr-modal-header">
          <div className="lr-title-cluster" style={{ gap: '10px' }}>
            <div className="pro-header-icon-box" style={{ width: '36px', height: '36px' }}>
              <Truck size={18} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="pro-header-title" style={{ fontSize: '1.05rem' }}>
                  Create Lorry Receipt (LR / Bilty) &amp; Vehicle Dispatch
                </h2>
                <span className="console-finyear-badge font-mono">
                  FY: {formData.financial_year || defaultFinYear}
                </span>
                <span className="console-carrier-badge">
                  {activeCompany?.name || 'Goyam Logistics'}
                </span>
                {formData.lr_no && (
                  <span className="console-entry-badge font-mono">
                    LR #{formData.lr_no}
                  </span>
                )}
              </div>
              <p className="pro-header-sub" style={{ fontSize: '0.72rem' }}>
                <span>Complete Transport Dispatch Console</span>
                <span className="sub-dot">&bull;</span>
                <span>Press <kbd className="console-kbd">F2</kbd> to Quick Save</span>
                <span className="sub-dot">&bull;</span>
                <span>Instant Diesel &amp; Balance Settlement</span>
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* Live Financials Ribbon */}
            <div className="header-calc-pill">
              <div className="header-calc-item">
                <span className="header-calc-lbl">Freight</span>
                <span className="header-calc-val font-mono font-bold">
                  ₹{(parseFloat(formData.truck_freight) || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="header-calc-sep">-</div>
              <div className="header-calc-item">
                <span className="header-calc-lbl">Cash Adv</span>
                <span className="header-calc-val font-mono font-bold">
                  ₹{(parseFloat(formData.driver_advance) || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="header-calc-sep">-</div>
              <div className="header-calc-item">
                <span className="header-calc-lbl">Diesel ({formData.diesel_ltr || 0}L)</span>
                <span className="header-calc-val font-mono font-bold font-orange">
                  ₹{calculatedDiesel.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="header-calc-sep">=</div>
              <div className={`header-calc-item balance-pill ${calculatedBalance < 0 ? 'is-negative' : 'is-positive'}`}>
                <span className="header-calc-lbl">Net Payable</span>
                <span className="header-calc-val font-mono font-bold">
                  ₹{calculatedBalance.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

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

        {/* ── TOAST NOTIFICATIONS ── */}
        {successToast && (
          <div style={{
            background: '#ECFDF5',
            border: '1.5px solid #10B981',
            color: '#065F46',
            padding: '7px 16px',
            margin: '6px 16px 0',
            borderRadius: '8px',
            fontWeight: 700,
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 8px rgba(16, 185, 129, 0.16)'
          }}>
            <CheckCircle2 size={16} color="#059669" />
            <span>{successToast}</span>
          </div>
        )}

        {error && (
          <div className="form-error-banner" style={{ margin: '6px 16px 0', padding: '6px 12px', fontSize: '0.78rem' }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {/* ── MODAL FORM BODY WITH COMPACT PRO DENSITY ── */}
        <form
          onSubmit={e => handleSubmit(e, false)}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}
        >
          <div className="lr-modal-body-scroll">

            {/* ── BOOKING LINKER CARD ── */}
            <div className="form-section-card console-card sec-amber">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-amber">
                    <Package size={11} />
                    <span>REF</span>
                  </span>
                  <span>Linked Booking Order</span>
                  <span className="req">*</span>
                </div>

                {selectedBooking && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span className="font-mono" style={{ fontSize: '0.78rem', fontWeight: 800, color: '#334155' }}>
                      Total Order: <strong>{containerStats.total}</strong> Containers
                    </span>
                    <span
                      className="font-mono"
                      style={{
                        background: containerStats.pending > 0 ? '#FEF3C7' : '#DCFCE7',
                        color: containerStats.pending > 0 ? '#B45309' : '#15803D',
                        border: `1px solid ${containerStats.pending > 0 ? '#FDE68A' : '#86EFAC'}`,
                        padding: '2px 8px',
                        borderRadius: '5px',
                        fontSize: '0.74rem',
                        fontWeight: 800
                      }}
                    >
                      {containerStats.assigned} Dispatched • {containerStats.pending} Pending
                    </span>
                  </div>
                )}
              </div>

              <div className="console-grid-3">
                <div className="form-field-group">
                  <label className="form-label">Select Confirmed Booking <span className="req">*</span></label>
                  <select
                    className="form-select font-mono font-bold"
                    value={formData.booking}
                    onChange={e => {
                      const bId = e.target.value;
                      const found = confirmedBookings.find(b => b._id === bId);
                      handleSelectBooking(found);
                    }}
                    required
                  >
                    <option value="">-- Choose Booking --</option>
                    {confirmedBookings.map(b => (
                      <option key={b._id} value={b._id}>
                        {b.booking_no} — {b.customer?.name || b.customer_name || 'Customer'} ({b.shipping_line?.name || 'Line'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field-group">
                  <label className="form-label">Customer / Shipper</label>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.customer_name || formData.consignor}
                    readOnly
                    placeholder="Auto-populated from Booking"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Shipping Line &amp; Line Ref / SO #</label>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    value={formData.shipping_line_booking_ref_no ? `REF: ${formData.shipping_line_booking_ref_no}` : ''}
                    readOnly
                    placeholder="Auto-populated from Booking"
                  />
                </div>
              </div>
            </div>

            {/* ══════════════ 1. MOVEMENT, FLEET & TRANSIT ROUTE ══════════════ */}
            <div className="form-section-card console-card section-movement sec-blue">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-blue">
                    <Truck size={11} />
                    <span>01</span>
                  </span>
                  <span>Movement, Fleet &amp; Transit Route</span>
                </div>
              </div>

              {/* Row 1: Document Serial, Dates & Container Status (8 columns) */}
              <div className="console-grid-8">
                <div className="form-field-group">
                  <label className="form-label">Fin. Year (Manual)</label>
                  <SelectWithOther
                    className="form-select font-mono font-bold"
                    value={formData.financial_year}
                    onChange={e => setFormData({ ...formData, financial_year: e.target.value })}
                    inputPlaceholder="e.g. 28-29"
                  >
                    {getFinancialYearOptions(formData.financial_year).map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <label className="form-label">Book Type</label>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.book_type}
                    inputPlaceholder="Type book type..."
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

                <div className="form-field-group">
                  <label className="form-label">Operation (BE/SB)</label>
                  <select
                    className="form-select font-bold"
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
                    <option value="Export">Export (SB)</option>
                    <option value="Import">Import (BE)</option>
                  </select>
                </div>

                <div className="form-field-group">
                  <label className="form-label">LR Category &amp; Stage</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                    <SelectWithOther
                      className="form-select font-bold"
                      value={formData.lr_category}
                      onChange={e => setFormData({ ...formData, lr_category: e.target.value })}
                      title="LR Operational Type (Standard / Shifter / Purchase / Hiring / Other)"
                      inputPlaceholder="Custom category..."
                    >
                      <option value="Standard">Standard LR</option>
                      <option value="Shifter LR">Shifter LR</option>
                      <option value="Purchase LR">Purchase LR</option>
                      <option value="Hiring LR">Hiring LR</option>
                    </SelectWithOther>
                    <SelectWithOther
                      className="form-select font-bold"
                      value={formData.lr_stage}
                      onChange={e => setFormData({ ...formData, lr_stage: e.target.value })}
                      title="Trip Leg Stage (Full Round Trip / Repositioning LR / Final LR / Other)"
                      inputPlaceholder="Custom stage..."
                    >
                      <option value="Full Round Trip">Full Trip</option>
                      <option value="Repositioning LR">Repositioning LR</option>
                      <option value="Final LR">Final LR</option>
                    </SelectWithOther>
                  </div>
                </div>

                <div className="form-field-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>
                      LR No / Bilty #{' '}
                      {editingLR || manualLrOverride ? (
                        <span className="req">*</span>
                      ) : (
                        <span style={{ color: '#059669', fontWeight: 800, fontSize: '0.68rem', marginLeft: '2px' }}>
                          AUTO
                        </span>
                      )}
                    </label>
                    {!editingLR && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextManual = !manualLrOverride;
                          setManualLrOverride(nextManual);
                          setFormData(prev => ({
                            ...prev,
                            lr_no: nextManual ? (nextLrPreview || '') : '',
                          }));
                        }}
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '4px',
                          border: '1px solid #CBD5E1',
                          background: manualLrOverride ? '#FEF3C7' : '#F8FAFC',
                          color: manualLrOverride ? '#92400E' : '#475569',
                          cursor: 'pointer',
                        }}
                        title={
                          manualLrOverride
                            ? 'Switch back to Automatic Concurrency-Safe LR Numbering'
                            : 'Click to enter a manual pre-printed Bilty number'
                        }
                      >
                        {manualLrOverride ? 'Use Auto' : 'Manual'}
                      </button>
                    )}
                  </div>
                  {editingLR || manualLrOverride ? (
                    <input
                      type="text"
                      className="form-input font-mono font-bold"
                      value={formData.lr_no}
                      onChange={e => setFormData({ ...formData, lr_no: e.target.value.toUpperCase() })}
                      placeholder={nextLrPreview || 'e.g. WET-LR-2026-00001'}
                      required
                    />
                  ) : (
                    <div
                      className="form-input font-mono font-bold"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        background: '#ECFDF5',
                        borderColor: '#A7F3D0',
                        color: '#065F46',
                        fontSize: '0.78rem',
                      }}
                      title="Assigned atomically per Company when saved (multi-user safe)"
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {nextLrPreview ? `Next: ${nextLrPreview}` : 'Auto-Assigned on Save'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.62rem',
                          background: '#D1FAE5',
                          color: '#047857',
                          padding: '1px 5px',
                          borderRadius: '4px',
                          flexShrink: 0,
                        }}
                      >
                        LIVE
                      </span>
                    </div>
                  )}
                </div>

                <div className="form-field-group">
                  <label className="form-label">LR Date (Issue) <span className="req">*</span></label>
                  <input
                    type="date"
                    className="form-input font-bold"
                    value={formData.lr_date}
                    onChange={e => setFormData({ ...formData, lr_date: e.target.value })}
                    title="Official LR Document Date (independent from Loading Date)"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Loading Date <span className="req">*</span></label>
                  <input
                    type="date"
                    className="form-input font-bold"
                    value={formData.loading_date}
                    onChange={e => setFormData({ ...formData, loading_date: e.target.value })}
                    title="Actual Physical Loading Date (independent from LR Date)"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">S.Date (Sailing)</label>
                  <input
                    type="date"
                    className="form-input"
                    value={formData.sailing_date}
                    onChange={e => setFormData({ ...formData, sailing_date: e.target.value })}
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Entry No</label>
                  <input
                    type="text"
                    className="form-input font-mono"
                    value={formData.entry_no}
                    onChange={e => setFormData({ ...formData, entry_no: e.target.value })}
                    placeholder="B/26-27/01562"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Transporter</label>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.transporter_name}
                    onChange={e => setFormData({ ...formData, transporter_name: e.target.value })}
                    placeholder="Own Fleet / Market"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Cont. Status</label>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.container_status}
                    inputPlaceholder="Type status..."
                    onChange={e => {
                      const val = e.target.value;
                      setFormData({
                        ...formData,
                        container_status: val,
                        container_category: val === 'Empty' ? 'EX' : val === 'Loaded' ? 'IMP' : formData.container_category,
                      });
                    }}
                  >
                    <option value="Loaded">Loaded (IMP)</option>
                    <option value="Empty">Empty (EX)</option>
                    <option value="Yard Stock">Yard Stock</option>
                    <option value="Port In">Port In</option>
                  </SelectWithOther>
                </div>
              </div>

              {/* Row 2: Fleet Allocation, Driver & Seal No (8 columns) */}
              <div className="console-grid-8 mt-1">
                <div className="form-field-group">
                  <label className="form-label">Select Truck</label>
                  <SelectWithOther
                    className="form-select font-mono"
                    value={formData.vehicle || ''}
                    isEntitySelect
                    otherLabel="Other (Type Plate Manually)..."
                    inputPlaceholder="Type vehicle number..."
                    uppercase
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = vehicles.find(v => v._id === val);
                      if (matched) {
                        handleVehicleChange(e);
                      } else {
                        setFormData(prev => ({ ...prev, vehicle: '', vehicle_number: val.toUpperCase() }));
                      }
                    }}
                  >
                    <option value="">-- Fleet Pick --</option>
                    {vehicles.map(v => (
                      <option key={v._id} value={v._id}>
                        {v.vehicle_number} ({v.truck_size || '20 ft'})
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <label className="form-label">Truck No (Plate) <span className="req">*</span></label>
                  <input
                    type="text"
                    className="form-input text-uppercase font-mono font-bold"
                    value={formData.vehicle_number}
                    onChange={e => setFormData({ ...formData, vehicle_number: e.target.value.toUpperCase() })}
                    placeholder="GJ18BV8255"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Truck Size Class</label>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.truck_size}
                    onChange={e => setFormData({ ...formData, truck_size: e.target.value })}
                    inputPlaceholder="e.g. 32 ft MXL"
                  >
                    <option value="20 ft">20 FT Truck</option>
                    <option value="40 ft">40 FT Truck</option>
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label className="form-label" style={{ margin: 0 }}>Pick Driver</label>
                    <button
                      type="button"
                      onClick={() => setIsQuickDriverModalOpen(true)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#EA580C',
                        fontSize: '0.70rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                      title="Register new driver on the fly"
                    >
                      + Quick Add
                    </button>
                  </div>
                  <SelectWithOther
                    className="form-select"
                    value={formData.driver || ''}
                    isEntitySelect
                    otherLabel="Other (Type Driver Manually)..."
                    inputPlaceholder="Type driver name..."
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = drivers.find(d => d._id === val);
                      if (matched) {
                        handleDriverChange(e);
                      } else {
                        setFormData(prev => ({ ...prev, driver: '', driver_name: val }));
                      }
                    }}
                  >
                    <option value="">-- Choose Driver --</option>
                    {drivers.map(d => (
                      <option key={d._id} value={d._id}>
                        {d.name} ({d.mobile || 'No Mobile'})
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <label className="form-label">Driver Pilot Name</label>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.driver_name}
                    onChange={e => setFormData({ ...formData, driver_name: e.target.value })}
                    placeholder="Driver full name"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Driver Mobile</label>
                  <input
                    type="tel"
                    className="form-input font-mono"
                    value={formData.driver_mobile}
                    onChange={e => setFormData({ ...formData, driver_mobile: e.target.value })}
                    placeholder="9876543210"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Lic. No.</label>
                  <input
                    type="text"
                    className="form-input font-mono"
                    value={formData.driver_license}
                    onChange={e => setFormData({ ...formData, driver_license: e.target.value.toUpperCase() })}
                    placeholder="GJ-01-2019-XXXX"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Shipping Line Seal No</label>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    value={formData.shipping_line_seal_no || formData.seal_no}
                    onChange={e => {
                      const val = e.target.value.toUpperCase();
                      setFormData({ ...formData, shipping_line_seal_no: val, seal_no: val });
                    }}
                    placeholder="SL990142"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">E-Seal (Customs Seal)</label>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    style={{ borderColor: formData.e_seal_no ? '#86EFAC' : undefined, background: formData.e_seal_no ? '#F0FDF4' : undefined }}
                    value={formData.e_seal_no}
                    onChange={e => setFormData({ ...formData, e_seal_no: e.target.value.toUpperCase() })}
                    placeholder="ESEL884411"
                    title="Electronic Customs Seal (kept strictly separate from Shipping Line Seal)"
                  />
                </div>
              </div>

              {/* Row 3: Structured 4-Stage Empty Location & Loaded Drop (+ Dynamic Stops) */}
              <div style={{ marginTop: '10px' }}>
                <RouteMovementFields formData={formData} setFormData={setFormData} />
              </div>

              {/* Row 4: Terminal, Port & POD (4 columns) */}
              <div className="console-grid-8 mt-1">
                <div className="form-field-group span-4">
                  <label className="form-label">Destination Terminal / Yard</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.destination}
                    onChange={e => setFormData({ ...formData, destination: e.target.value })}
                    placeholder="Terminal 2"
                  />
                </div>

                <div className="form-field-group span-2">
                  <label className="form-label">Port</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.port}
                    onChange={e => setFormData({ ...formData, port: e.target.value })}
                    placeholder="Mundra Port"
                  />
                </div>

                <div className="form-field-group span-2">
                  <label className="form-label">POD</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.pod}
                    onChange={e => setFormData({ ...formData, pod: e.target.value })}
                    placeholder="Jebel Ali"
                  />
                </div>
              </div>

              {/* Row 5: Google Maps Route Suggestions, Multi-Segment Distance & Toll Estimator (Doc 2.5) */}
              <RouteEstimatorWidget
                formData={formData}
                setFormData={setFormData}
                resetTrigger={routeResetTick}
                appliedTargetLabel="LR Distance & Toll"
              />
            </div>

            {/* ══════════════ 2. CONTAINER, CUSTOMS & CARGO SPECS ══════════════ */}
            <div className="form-section-card console-card section-container sec-emerald">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-emerald">
                    <Boxes size={11} />
                    <span>02</span>
                  </span>
                  <span>Container Specifications, Customs &amp; Cargo Specs</span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Alloc. Status</label>
                  <select
                    className="form-select font-bold"
                    value={formData.container_allocation_status}
                    onChange={e => setFormData({ ...formData, container_allocation_status: e.target.value })}
                    title="Select Pending if container number is awaited"
                  >
                    <option value="Allocated">✓ Allocated</option>
                    <option value="Pending">⏳ Pending</option>
                  </select>
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <label className="form-label mb-0" style={{ whiteSpace: 'nowrap' }}>
                      Container No {formData.container_allocation_status === 'Pending' ? '' : <span className="req">*</span>}
                    </label>
                    {isContainerValid === true && (
                      <span style={{ fontSize: '0.62rem', color: '#16A34A', fontWeight: 800, whiteSpace: 'nowrap' }}>✓ 4A+7N</span>
                    )}
                    {isContainerValid === false && (
                      <span style={{ fontSize: '0.62rem', color: '#DC2626', fontWeight: 800, whiteSpace: 'nowrap' }}>✗ Invalid</span>
                    )}
                    {!formData.container_no && formData.container_allocation_status === 'Pending' && (
                      <span style={{ fontSize: '0.62rem', color: '#D97706', fontWeight: 800, whiteSpace: 'nowrap' }}>⏳ Optional</span>
                    )}
                  </div>
                  <input
                    type="text"
                    className="form-input text-uppercase font-mono font-bold"
                    style={
                      isContainerValid === false
                        ? { borderColor: '#EF4444', background: '#FEF2F2' }
                        : isContainerValid === true
                        ? { borderColor: '#10B981' }
                        : formData.container_allocation_status === 'Pending'
                        ? { borderColor: '#F59E0B', background: '#FFFBEB' }
                        : undefined
                    }
                    value={formData.container_no}
                    onChange={e => {
                      const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                      setFormData({
                        ...formData,
                        container_no: val,
                        container_allocation_status: val.length > 0 ? 'Allocated' : formData.container_allocation_status,
                      });
                    }}
                    placeholder={formData.container_allocation_status === 'Pending' ? 'Awaited (Pending)' : 'ABCD1234567'}
                    maxLength={11}
                  />
                  {isContainerValid === false && containerValidation.error && (
                    <span style={{ fontSize: '0.65rem', color: '#DC2626', fontWeight: 600, marginTop: '2px', display: 'block' }}>
                      {containerValidation.error}
                    </span>
                  )}
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Category (EX / IMP)</label>
                  <select
                    className="form-select font-bold"
                    value={formData.container_category}
                    onChange={e => {
                      const cat = e.target.value;
                      setFormData({
                        ...formData,
                        container_category: cat,
                        container_status: cat === 'EX' ? 'Empty' : 'Loaded',
                      });
                    }}
                    title="EX = Empty Container | IMP = Loaded Container"
                  >
                    <option value="IMP">IMP (Loaded)</option>
                    <option value="EX">EX (Empty)</option>
                  </select>
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Container Size &amp; Type</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <SelectWithOther
                      className="form-select font-bold"
                      value={formData.container_size}
                      onChange={e => setFormData({ ...formData, container_size: e.target.value })}
                      inputPlaceholder="e.g. 22 ft / Loose"
                    >
                      <option value="20 ft">20 FT</option>
                      <option value="40 ft">40 FT</option>
                      <option value="40 ft HC">40 HC</option>
                    </SelectWithOther>
                    <SelectWithOther
                      className="form-select"
                      value={formData.container_type}
                      onChange={e => setFormData({ ...formData, container_type: e.target.value })}
                      inputPlaceholder="e.g. Tank / Bulk"
                    >
                      <option value="Dry">Dry</option>
                      <option value="Reefer">Reefer</option>
                      <option value="Open Top">Open Top</option>
                      <option value="Flat Rack">Flat Rack</option>
                    </SelectWithOther>
                  </div>
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Payload Cap. (MT)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input font-mono font-bold"
                    value={formData.payload_capacity}
                    onChange={e => setFormData({ ...formData, payload_capacity: e.target.value })}
                    placeholder="28.20"
                    title="Maximum cargo payload capacity of container"
                  />
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Tare Weight (MT)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input font-mono font-bold"
                    value={formData.tare_weight}
                    onChange={e => setFormData({ ...formData, tare_weight: e.target.value })}
                    placeholder="2.30"
                    title="Empty container tare weight"
                  />
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Pallets &amp; Actual Wt (MT)</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '6px' }}>
                    <input
                      type="number"
                      className="form-input font-mono"
                      value={formData.pallets_count}
                      onChange={e => setFormData({ ...formData, pallets_count: e.target.value })}
                      placeholder="Pallets"
                      min="0"
                      title="No. of Pallets"
                    />
                    <input
                      type="number"
                      step="0.01"
                      className="form-input font-mono font-bold"
                      value={formData.actual_weight}
                      onChange={e => setFormData({ ...formData, actual_weight: e.target.value })}
                      placeholder="Act Wt"
                      title="Actual Cargo Weight (MT)"
                    />
                  </div>
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Chargeable Wt (MT)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input font-mono font-bold"
                    value={formData.chargeable_weight}
                    onChange={e => setFormData({ ...formData, chargeable_weight: e.target.value })}
                    placeholder="22.00"
                  />
                </div>
              </div>

              <div className="console-grid-8 mt-1">
                <div className="form-field-group span-2">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label className="form-label mb-0">
                      {formData.operation_type === 'Import' ? 'BE No (Bill of Entry)' : 'SB No (Shipping Bill)'}
                    </label>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '0.60rem',
                        fontWeight: 800,
                        padding: '1px 5px',
                        borderRadius: '4px',
                        background: formData.operation_type === 'Import' ? '#DBEAFE' : '#FEF3C7',
                        color: formData.operation_type === 'Import' ? '#1D4ED8' : '#B45309',
                      }}
                    >
                      {formData.operation_type === 'Import' ? 'BE' : 'SB'}
                    </span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono"
                    value={formData.commercial_doc_no || formData.be_invoice_no}
                    onChange={e => {
                      const val = e.target.value.toUpperCase();
                      setFormData({ ...formData, commercial_doc_no: val, be_invoice_no: val });
                    }}
                    placeholder={formData.operation_type === 'Import' ? 'BE/9912401' : 'SB/8821045'}
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">
                    {formData.operation_type === 'Import' ? 'BE Date' : 'SB Date'}
                  </label>
                  <input
                    type="date"
                    className="form-input font-mono"
                    value={formData.commercial_doc_date}
                    onChange={e => setFormData({ ...formData, commercial_doc_date: e.target.value })}
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Value (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.declared_value}
                    onChange={e => setFormData({ ...formData, declared_value: e.target.value })}
                    placeholder="1500000"
                  />
                </div>
              </div>

              <div className="console-grid-8 mt-1">
                <div className="form-field-group span-4">
                  <label className="form-label">Particulars (Commodity Description)</label>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.particulars}
                    onChange={e => setFormData({ ...formData, particulars: e.target.value })}
                    placeholder="Heavy Engineering Spares & Machinery"
                  />
                </div>

                <div className="form-field-group span-2">
                  <label className="form-label">Consignor</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.consignor}
                    onChange={e => setFormData({ ...formData, consignor: e.target.value })}
                    placeholder="Shipper Firm"
                  />
                </div>

                <div className="form-field-group span-2">
                  <label className="form-label">Consignee</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.consignee}
                    onChange={e => setFormData({ ...formData, consignee: e.target.value })}
                    placeholder="Receiver Firm"
                  />
                </div>
              </div>
            </div>

            {/* ══════════════ 3. FREIGHT AGREEMENT, FUEL & SURCHARGES ══════════════ */}
            <div className="form-section-card console-card section-freight sec-amber">
              <div className="form-section-title">
                <div className="flex-align-gap" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div className="flex-align-gap">
                    <span className="section-pill-badge sec-amber">
                      <Fuel size={11} />
                      <span>03</span>
                    </span>
                    <span>Freight Agreement, Fuel Advance &amp; Incidental Surcharges</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="font-mono" style={{ fontSize: '0.74rem', background: '#FEF3C7', color: '#92400E', padding: '2px 7px', borderRadius: '5px', fontWeight: 800 }}>
                      (Hand)+(Toll): ₹{calculatedHandToll.toLocaleString('en-IN')}
                    </span>
                    <span className="font-mono" style={{ fontSize: '0.74rem', background: '#F1F5F9', color: '#334155', padding: '2px 7px', borderRadius: '5px', fontWeight: 800 }}>
                      Total Surcharges: ₹{calculatedTotalSurcharges.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 1: Freight, Advance, Diesel & Net Settlement (8 columns) */}
              <div className="console-grid-8">
                <div className="form-field-group">
                  <label className="form-label">Tr. Freight (₹) <span className="req">*</span></label>
                  <input
                    type="number"
                    className="form-input font-mono font-bold"
                    value={formData.truck_freight}
                    onChange={e => setFormData({ ...formData, truck_freight: e.target.value })}
                    placeholder="0.00"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Advance (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.driver_advance}
                    onChange={e => setFormData({ ...formData, driver_advance: e.target.value })}
                    placeholder="0.00"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Diesel Ltr</label>
                  <input
                    type="number"
                    step="0.1"
                    className="form-input font-mono font-bold"
                    value={formData.diesel_ltr}
                    onChange={e => setFormData({ ...formData, diesel_ltr: e.target.value })}
                    placeholder="0.0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Diesel Rate (₹/L)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input font-mono"
                    value={formData.diesel_rate}
                    onChange={e => setFormData({ ...formData, diesel_rate: e.target.value })}
                    placeholder="92.00"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Diesel (₹ Auto)</label>
                  <input
                    type="number"
                    className="form-input font-mono font-bold auto-calc-diesel"
                    value={calculatedDiesel}
                    readOnly
                    title="Auto-calculated: Litres * Rate"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">F.Pump</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.fuel_pump}
                    onChange={e => setFormData({ ...formData, fuel_pump: e.target.value })}
                    placeholder="IOCL Highway Depot"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">DS No</label>
                  <input
                    type="text"
                    className="form-input font-mono"
                    value={formData.diesel_slip_no}
                    onChange={e => setFormData({ ...formData, diesel_slip_no: e.target.value.toUpperCase() })}
                    placeholder="DS/99214"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Balance (₹ Auto)</label>
                  <input
                    type="number"
                    className={`form-input font-mono font-bold ${calculatedBalance < 0 ? 'auto-calc-negative' : 'auto-calc-positive'}`}
                    value={calculatedBalance}
                    readOnly
                    title="Auto-calculated: Freight - Advance - Diesel"
                  />
                </div>
              </div>

              {/* Row 2: 8 Incidental Surcharges (8 columns) */}
              <div className="console-grid-8 mt-1">
                <div className="form-field-group">
                  <label className="form-label">Detention (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.detention_charge}
                    onChange={e => setFormData({ ...formData, detention_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Ex. Ch (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.extra_charge}
                    onChange={e => setFormData({ ...formData, extra_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Load/Unload (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.loading_charge}
                    onChange={e => setFormData({ ...formData, loading_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Handling (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.handling_charge}
                    onChange={e => setFormData({ ...formData, handling_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Washing (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.washing_charge}
                    onChange={e => setFormData({ ...formData, washing_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Weighment (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.weighment_charge}
                    onChange={e => setFormData({ ...formData, weighment_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">Rep. Charge (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.repair_charge}
                    onChange={e => setFormData({ ...formData, repair_charge: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div className="form-field-group">
                  <label className="form-label">KB Amt (₹)</label>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.kb_amount}
                    onChange={e => setFormData({ ...formData, kb_amount: e.target.value })}
                    placeholder="0"
                  />
                </div>
              </div>
            </div>

            {/* ══════════════ 4. BILLING ALLOCATION, CHARGES TABLE & VOUCHER SLIPS ══════════════ */}
            <div className="console-split-layout">
              {/* Left: Itemized Charges Breakdown Table */}
              <div className="form-section-card console-card section-billing sec-purple">
                <div className="form-section-title">
                  <div className="flex-align-gap">
                    <span className="section-pill-badge sec-purple">
                      <Receipt size={11} />
                      <span>04</span>
                    </span>
                    <span>Bill Party &amp; Charges Table</span>
                  </div>
                  <button
                    type="button"
                    className="btn-add-line"
                    onClick={handleAddCharge}
                  >
                    <Plus size={11} />
                    <span>Add Row</span>
                  </button>
                </div>

                <div className="console-grid-2 mb-2">
                  <div className="form-field-group">
                    <label className="form-label">Bill Party (Invoice To)</label>
                    <input
                      type="text"
                      className="form-input font-bold"
                      value={formData.billing_party_name || formData.consignor}
                      onChange={e => setFormData({ ...formData, billing_party_name: e.target.value })}
                      placeholder="Corporate Billing Party"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-label">Company A/c (Ledger)</label>
                    <input
                      type="text"
                      className="form-input font-bold"
                      value={formData.company_account}
                      onChange={e => setFormData({ ...formData, company_account: e.target.value })}
                      placeholder="Freight Receivable A/c"
                    />
                  </div>
                </div>

                <div className="charges-table-wrapper" style={{ maxHeight: '115px' }}>
                  <table className="console-charges-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Types of Charges</th>
                        <th>Bill Amt (₹)</th>
                        <th>Advance (₹)</th>
                        <th>Net (₹)</th>
                        <th className="text-center">RCM</th>
                        <th className="text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.charges_breakdown.map((row, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              type="text"
                              className="table-input"
                              value={row.category}
                              onChange={e => handleChargeChange(idx, 'category', e.target.value)}
                              placeholder="Freight / Toll"
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="table-input"
                              value={row.charge_type}
                              onChange={e => handleChargeChange(idx, 'charge_type', e.target.value)}
                              placeholder="Haulage Charge"
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              className="table-input font-mono text-right"
                              value={row.bill_amt}
                              onChange={e => handleChargeChange(idx, 'bill_amt', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              className="table-input font-mono text-right"
                              value={row.advance}
                              onChange={e => handleChargeChange(idx, 'advance', e.target.value)}
                            />
                          </td>
                          <td>
                            <span className="table-val-display font-mono text-right d-block font-bold">
                              ₹{(row.amount || 0).toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={row.rcm}
                              onChange={e => handleChargeChange(idx, 'rcm', e.target.checked)}
                            />
                          </td>
                          <td className="text-center">
                            {formData.charges_breakdown.length > 1 && (
                              <button
                                type="button"
                                className="btn-table-del"
                                onClick={() => handleRemoveCharge(idx)}
                                title="Delete Row"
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
              </div>

              {/* Right: 10 Audit Voucher Slips */}
              <div className="form-section-card console-card section-vouchers sec-slate">
                <div className="form-section-title">
                  <div className="flex-align-gap">
                    <span className="section-pill-badge sec-slate">
                      <FileText size={11} />
                      <span>05</span>
                    </span>
                    <span>Audit Voucher Slips (10 Fields)</span>
                  </div>
                </div>

                <div className="console-grid-5">
                  <div className="form-field-group">
                    <label className="form-sub-label">G.Adv.E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.g_adv_e_no}
                      onChange={e => handleVoucherChange('g_adv_e_no', e.target.value)}
                      placeholder="V-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">G.Hand.E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.g_hand_e_no}
                      onChange={e => handleVoucherChange('g_hand_e_no', e.target.value)}
                      placeholder="H-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">Weigh.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.weigh_no}
                      onChange={e => handleVoucherChange('weigh_no', e.target.value)}
                      placeholder="W-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">KB.E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.kb_e_no}
                      onChange={e => handleVoucherChange('kb_e_no', e.target.value)}
                      placeholder="K-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">R.Adv.V.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.r_adv_v_no}
                      onChange={e => handleVoucherChange('r_adv_v_no', e.target.value)}
                      placeholder="R-01"
                    />
                  </div>
                </div>

                <div className="console-grid-5 mt-1">
                  <div className="form-field-group">
                    <label className="form-sub-label">L/U E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.lu_e_no}
                      onChange={e => handleVoucherChange('lu_e_no', e.target.value)}
                      placeholder="L-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">Washing.E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.washing_e_no}
                      onChange={e => handleVoucherChange('washing_e_no', e.target.value)}
                      placeholder="WS-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">Rep E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.rep_e_no}
                      onChange={e => handleVoucherChange('rep_e_no', e.target.value)}
                      placeholder="RP-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">Diesel.E.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.diesel_e_no}
                      onChange={e => handleVoucherChange('diesel_e_no', e.target.value)}
                      placeholder="DE-01"
                    />
                  </div>

                  <div className="form-field-group">
                    <label className="form-sub-label">Hand.J.No</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      value={formData.voucher_slips.hand_j_no}
                      onChange={e => handleVoucherChange('hand_j_no', e.target.value)}
                      placeholder="HJ-01"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ══════════════ 5. LIFECYCLE STAGE, REMARKS & ACTIONS DOCK ══════════════ */}
            <div className="form-section-card console-card sec-indigo">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-indigo">
                    <ShieldCheck size={11} />
                    <span>06</span>
                  </span>
                  <span>LR Status Stage &amp; Trip Remarks</span>
                </div>
              </div>

              <div className="console-grid-3">
                <div className="form-field-group">
                  <label className="form-label">LR Status Stage</label>
                  <select
                    className="form-select font-bold"
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="Created">Created (Draft Stage)</option>
                    <option value="Loaded">Loaded (Ready for Dispatch)</option>
                    <option value="In Transit">In Transit (Vehicle on Road)</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Closed">Closed (POD Received)</option>
                  </select>
                </div>

                <div className="form-field-group span-2">
                  <label className="form-label">LR / Trip Remarks</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.remarks}
                    onChange={e => setFormData({ ...formData, remarks: e.target.value })}
                    placeholder="En-route instructions, fuel vouchers, driver remarks or transit notes..."
                  />
                </div>
              </div>
            </div>

          </div>

          {/* ── MODAL FOOTER DOCK (GOD-TIER ENTERPRISE PRO FINISH) ── */}
          <div className="lr-modal-footer">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {!editingLR && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: `1.5px solid ${splitTwoLRs ? '#EA580C' : '#CBD5E1'}`,
                    background: splitTwoLRs ? '#FFF7ED' : '#F8FAFC',
                    color: splitTwoLRs ? '#C2410C' : '#334155',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  title="Automatically generate 2 linked LRs: 1. Repositioning LR + 2. Final LR"
                >
                  <input
                    type="checkbox"
                    checked={splitTwoLRs}
                    onChange={e => setSplitTwoLRs(e.target.checked)}
                    style={{ accentColor: '#EA580C' }}
                  />
                  <span>Generate 2 LRs (Repositioning + Final)</span>
                </label>
              )}
              <span className="font-mono font-bold" style={{ fontSize: '0.82rem', color: '#334155' }}>
                Quick Save: <kbd className="console-kbd">F2</kbd>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="btn-cancel-console"
                onClick={onClose}
                disabled={loading}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-primary-console btn-dispatch-next"
                onClick={e => handleSubmit(e, true)}
                disabled={loading}
                title="Save this truck dispatch and immediately prepare entry for next truck (F2)"
              >
                <Plus size={15} />
                <span>Save &amp; Dispatch Next Truck</span>
              </button>

              <button
                type="submit"
                className="btn-primary-console btn-save-return"
                disabled={loading}
                title="Save LR and return to list (F2)"
              >
                <CheckCircle2 size={16} />
                <span>{loading ? 'Dispatching...' : 'Save & Return to LRs'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Quick Driver Add Modal */}
        <DriverFormModal
          isOpen={isQuickDriverModalOpen}
          onClose={() => setIsQuickDriverModalOpen(false)}
          onSuccess={(saved) => {
            if (saved?._id) {
              setDrivers(prev => [saved, ...prev.filter(d => d._id !== saved._id)]);
              setFormData(prev => ({
                ...prev,
                driver: saved._id,
                driver_name: saved.name || '',
                driver_mobile: saved.mobile || '',
                driver_license: saved.licence_number || saved.license_number || '',
              }));
            }
          }}
        />

      </div>
    </div>
  );
};

export default CreateLRModal;
