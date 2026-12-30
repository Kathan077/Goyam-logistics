import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
import inquiryService from '../../services/inquiry.service';
import { officeService, fuelPumpService, expenseHeadService } from '../../services/master.service';
import { useAuth } from '../../context/AuthContext';
import DriverFormModal from '../masters/DriverFormModal';
import VehicleFormModal from '../masters/VehicleFormModal';
import ConsignorFormModal from '../masters/ConsignorFormModal';
import CustomerFormModal from '../masters/CustomerFormModal';
import PortQuickModal from '../masters/PortQuickModal';
import FuelPumpQuickModal from '../../components/common/FuelPumpQuickModal';
import ExpenseHeadQuickModal from '../../components/common/ExpenseHeadQuickModal';
import RouteMovementFields from '../../components/common/RouteMovementFields';
import RouteEstimatorWidget from '../../components/common/RouteEstimatorWidget';
import SelectWithOther from '../../components/common/SelectWithOther';
import FieldHelp from '../../components/common/FieldHelp';
import FIELD_HELP from '../../utils/fieldHelpTexts';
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
  const [isQuickVehicleModalOpen, setIsQuickVehicleModalOpen] = useState(false);
  const [quickVehicleToEdit, setQuickVehicleToEdit] = useState(null);
  const [kycAlertModal, setKycAlertModal] = useState({ open: false, saveAndAddNext: false });
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [locations, setLocations] = useState([]);
  const [offices, setOffices] = useState([]);
  const [fuelPumps, setFuelPumps] = useState([]);
  const [expenseHeads, setExpenseHeads] = useState([]);
  const [portQuickTarget, setPortQuickTarget] = useState(null); // 'port' | 'pod' | null
  const [showFuelPumpModal, setShowFuelPumpModal] = useState(false);
  const [fuelPumpTargetIdx, setFuelPumpTargetIdx] = useState(0);
  const [showChargeHeadModal, setShowChargeHeadModal] = useState(false);
  const [chargeHeadTargetIdx, setChargeHeadTargetIdx] = useState(0);
  const [showAuditVouchers, setShowAuditVouchers] = useState(false);
  const [matchedQuotationInfo, setMatchedQuotationInfo] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [consignors, setConsignors] = useState([]);
  const [masterCounts, setMasterCounts] = useState({
    customers: 0,
    vehicles: 0,
    drivers: 0,
    shippingLines: 0,
    locations: 0,
    consignors: 0,
  });
  const [showConsignorModal, setShowConsignorModal] = useState(false);
  const [consignorModalRole, setConsignorModalRole] = useState('Consignor');
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerModalTarget, setCustomerModalTarget] = useState('customer'); // 'customer' | 'billing'
  const [routeResetTick, setRouteResetTick] = useState(0);
  const [splitTwoLRs, setSplitTwoLRs] = useState(false);
  const [nextLrPreview, setNextLrPreview] = useState('');
  const [nextLrEntryPreview, setNextLrEntryPreview] = useState('');
  const [manualLrOverride, setManualLrOverride] = useState(false);
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');
  const [isBookingDropdownOpen, setIsBookingDropdownOpen] = useState(false);
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [containerLineSearch, setContainerLineSearch] = useState('');
  const [showAllCompaniesBookings, setShowAllCompaniesBookings] = useState(false);

  // Default financial year (e.g. 26-27)
  const defaultFinYear = useMemo(() => getCurrentFinancialYear(), []);

  // Port dropdown options from LocationMaster + standard fallback ports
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

  // Form State — 100% Complete LR Business Fields
  const [formData, setFormData] = useState({
    booking: initialBookingId || '',
    financial_year: defaultFinYear,
    entry_no: '',
    lr_entry_no: '',
    booking_container_line_id: '',
    job_no: '',
    book_type: 'Containerized',
    operation_type: 'Export',
    commercial_doc_type: 'SB',
    lr_category: 'Standard',
    lr_stage: 'Full Round Trip',
    lr_no: '',
    lr_date: new Date().toISOString().split('T')[0],
    loading_date: new Date().toISOString().split('T')[0],
    sailing_date: '',
    transporter_name: '',
    container_status: 'Loaded',

    // Vehicle & Driver Allocation
    vehicle: '',
    vehicle_number: '',
    truck_size: '20 ft',
    driver: '',
    driver_name: '',
    driver_mobile: '',
    driver_license: '',
    driver_licence_expiry: '',
    driver_pilot_name: '',
    driver_pilot_mobile: '',

    // Container & Customs (Trip Level)
    container_allocation_status: 'Allocated',
    container_no: '',
    container_size: '20 ft',
    container_type: 'Dry',
    container_category: 'IMP',
    payload_capacity: '',
    tare_weight: '',
    max_gross_weight: '',
    seal_no: '',
    shipping_line_seal_no: '',
    e_seal_no: '',
    pallets_count: '',
    actual_weight: '',
    cargo_weight_unit: 'MT',
    chargeable_weight: '',
    loose_length: '',
    loose_width: '',
    loose_height: '',
    loose_dim_unit: 'ft',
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
    customer: '',
    customer_name: '',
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
    company_account: 'Freight Operating A/c',

    // Office, Fleet Ownership & Freight / Fuel Cost Settlement
    dispatch_office: user?.default_office || '',
    dispatch_office_name: user?.default_office_name || '',
    vehicle_ownership_snapshot: 'OWN',
    vehicle_owner_company: '',
    vehicle_owner_company_name: '',
    total_distance_km: '',
    toll_expense: '',
    route_plan: null,
    truck_freight: '',
    driver_advance: '',
    diesel_ltr: '',
    diesel_rate: '',
    diesel_amount: '',
    fuel_pump: '',
    diesel_slip_no: '',
    fuel_entries: [
      {
        fuel_pump: '',
        pump_name: '',
        entry_mode: 'DETAILED_LTR_RATE',
        diesel_slip_no: '',
        diesel_ltr: '',
        diesel_rate: '',
        amount: 0,
        diesel_component_amt: '',
        cash_component_amt: '',
        paid_by: 'Company',
        payment_mode: 'Pump Credit Bill',
        paid_office: user?.default_office || '',
        paid_office_name: user?.default_office_name || '',
      }
    ],
    balance_freight: '',
    hire_charge: '',
    expense_paid_by: {
      driver_advance: 'Company',
      detention_charge: 'Company',
      loading_charge: 'Company',
      weighment_charge: 'Company',
      washing_charge: 'Company',
      handling_charge: 'Company',
      repair_charge: 'Company',
      kb_amount: 'Company',
      extra_charge: 'Company',
      toll_expense: 'Company',
    },
    expense_payment_modes: {
      driver_advance: 'Cash',
      detention_charge: 'Cash',
      loading_charge: 'Cash',
      weighment_charge: 'Cash',
      washing_charge: 'Cash',
      handling_charge: 'Cash',
      repair_charge: 'Cash',
      kb_amount: 'Cash',
      extra_charge: 'Cash',
    },
    expense_offices: {},
    expense_yards: {},
    expense_yard_ids: {},
    sales_billing: {
      quotation: '',
      quotation_no: '',
      agreed_freight_rate: 0,
      billable_charges_total: 0,
      total_sales_billable: 0,
      rate_source: 'None',
      sales_remarks: '',
    },
    revision_reason: '',

    // 8 Incidental Surcharges
    detention_days: '',
    detention_rate_per_day: '',
    detention_charge: '',
    extra_charge: '',
    loading_charge: '',
    loading_unloading_location: '',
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

    // Dynamic Charges Breakdown Grid (Actual Trip / Yard / Other Charges)
    charges_breakdown: [
      {
        category: 'Port / Handling',
        charge_type: '',
        bill_amt: 0,
        advance: 0,
        amount: 0,
        rcm: false,
        cash_type: 'Cash',
        paid_by: 'Company',
        payment_mode: 'Cash',
        yard_id: '',
        yard_name: '',
        paid_office: '',
        paid_office_name: '',
        remarks: '',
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
      if (payload?.next_lr_entry_no) {
        setNextLrEntryPreview(payload.next_lr_entry_no);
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
    const inferredOpType = lr.operation_type || (String(lr.book_type || '').toLowerCase().includes('import') ? 'Import' : String(lr.book_type || '').toLowerCase().includes('domestic') ? 'Domestic' : 'Export');
    const normalizedBookType = ['Container Export', 'Container Import'].includes(lr.book_type)
      ? 'Containerized'
      : (lr.book_type || 'Containerized');
    setFormData({
      booking: lr.booking?._id || lr.booking || '',
      financial_year: lr.financial_year || defaultFinYear,
      entry_no: lr.entry_no || '',
      lr_entry_no: lr.lr_entry_no || '',
      booking_container_line_id: lr.booking_container_line_id || '',
      job_no: lr.job_no || '',
      book_type: normalizedBookType,
      operation_type: inferredOpType,
      commercial_doc_type: inferredOpType === 'Import' ? 'BE' : inferredOpType === 'Domestic' ? 'DOM' : 'SB',
      lr_category: lr.lr_category || 'Standard',
      lr_stage: lr.lr_stage || 'Full Round Trip',
      lr_no: lr.lr_no || '',
      lr_date: lr.lr_date ? new Date(lr.lr_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      loading_date: lr.loading_date
        ? new Date(lr.loading_date).toISOString().split('T')[0]
        : (lr.lr_date ? new Date(lr.lr_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
      sailing_date: lr.sailing_date ? new Date(lr.sailing_date).toISOString().split('T')[0] : '',
      transporter_name: lr.transporter_name || (lr.vehicle_ownership_snapshot === 'MARKET' ? '' : (activeCompany?.name ? `${activeCompany.name} (Own Fleet)` : 'Own Fleet')),
      container_status: lr.container_status || 'Loaded',

      vehicle: lr.vehicle?._id || lr.vehicle || '',
      vehicle_number: lr.vehicle_number || '',
      truck_size: lr.truck_size || '20 ft',
      driver: lr.driver?._id || lr.driver || '',
      driver_name: lr.driver_name || '',
      driver_mobile: lr.driver_mobile || '',
      driver_license: lr.driver_licence_number || lr.driver_license || '',
      driver_licence_expiry: lr.driver_licence_expiry ? new Date(lr.driver_licence_expiry).toISOString().split('T')[0] : '',
      driver_pilot_name: lr.driver_pilot_name || '',
      driver_pilot_mobile: lr.driver_pilot_mobile || '',

      container_no: c0.container_no || lr.container_no || '',
      container_allocation_status: (c0.container_no || lr.container_no) ? 'Allocated' : (c0.allocation_status || lr.container_allocation_status || 'Pending'),
      container_size: c0.container_size || lr.container_size || '20 ft',
      container_type: c0.container_type || lr.container_type || 'Dry',
      container_category: c0.container_category || lr.container_category || (String(lr.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP'),
      payload_capacity: c0.payload_capacity !== undefined && c0.payload_capacity !== null && c0.payload_capacity !== 0 ? String(c0.payload_capacity) : (lr.payload_capacity ? String(lr.payload_capacity) : ''),
      tare_weight: c0.tare_weight !== undefined && c0.tare_weight !== null && c0.tare_weight !== 0 ? String(c0.tare_weight) : (lr.tare_weight ? String(lr.tare_weight) : ''),
      max_gross_weight: c0.max_gross_weight ? String(c0.max_gross_weight) : (lr.max_gross_weight ? String(lr.max_gross_weight) : ''),
      seal_no: lr.shipping_line_seal_no || c0.seal_no || lr.seal_no || '',
      shipping_line_seal_no: lr.shipping_line_seal_no || c0.seal_no || lr.seal_no || '',
      e_seal_no: lr.e_seal_no || c0.e_seal_no || '',
      pallets_count: lr.pallets_count !== undefined ? String(lr.pallets_count) : '',
      actual_weight: c0.cargo_weight !== undefined && c0.cargo_weight !== null ? String(c0.cargo_weight) : (lr.actual_weight !== undefined ? String(lr.actual_weight) : ''),
      cargo_weight_unit: c0.cargo_weight_unit || 'MT',
      chargeable_weight: lr.chargeable_weight !== undefined && lr.chargeable_weight !== null ? String(lr.chargeable_weight) : '',
      loose_length: c0.loose_length !== undefined && c0.loose_length !== null ? String(c0.loose_length) : (lr.loose_length ? String(lr.loose_length) : ''),
      loose_width: c0.loose_width !== undefined && c0.loose_width !== null ? String(c0.loose_width) : (lr.loose_width ? String(lr.loose_width) : ''),
      loose_height: c0.loose_height !== undefined && c0.loose_height !== null ? String(c0.loose_height) : (lr.loose_height ? String(lr.loose_height) : ''),
      loose_dim_unit: c0.loose_dim_unit || lr.loose_dim_unit || 'ft',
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

      customer: typeof lr.customer === 'object' ? (lr.customer?._id || '') : (lr.customer || ''),
      customer_name: lr.customer?.name || lr.customer_name || '',
      consignor: lr.consignor || '',
      consignor_id: lr.consignor_id?._id || lr.consignor_id || '',
      consignor_address: lr.consignor_address || '',
      consignor_city: lr.consignor_city || '',
      consignor_state: lr.consignor_state || '',
      consignor_gstin: lr.consignor_gstin || '',
      consignor_mobile: lr.consignor_mobile || '',
      consignee: lr.consignee || '',
      consignee_id: lr.consignee_id?._id || lr.consignee_id || '',
      consignee_address: lr.consignee_address || '',
      consignee_city: lr.consignee_city || '',
      consignee_state: lr.consignee_state || '',
      consignee_gstin: lr.consignee_gstin || '',
      consignee_mobile: lr.consignee_mobile || '',
      factory_unit_number: lr.factory_unit_number || '',
      factory_unit_name: lr.factory_unit_name || '',
      factory_area_name: lr.factory_area_name || '',
      factory_area_code: lr.factory_area_code || '',
      factory_unit_address: lr.factory_unit_address || '',
      billing_mode: lr.billing_mode || 'DIRECT',
      billing_party: lr.billing_party?._id || lr.billing_party || '',
      billing_party_name: lr.billing_party_name || '',
      billing_party_gstin: lr.billing_party_gstin || '',
      billing_party_pan: lr.billing_party_pan || '',
      billing_party_address: lr.billing_party_address || '',
      billing_party_state_code: lr.billing_party_state_code || '',
      company_account: lr.company_account || 'Main Operating A/c',

      dispatch_office: lr.dispatch_office?._id || lr.dispatch_office || user?.default_office || '',
      dispatch_office_name: lr.dispatch_office_name || user?.default_office_name || '',
      vehicle_ownership_snapshot:
        lr.vehicle_ownership_snapshot ||
        (String(lr.vehicle_type || '').toLowerCase() === 'market' ? 'MARKET' : 'OWN'),
      vehicle_owner_company: lr.vehicle_owner_company?._id || lr.vehicle_owner_company || '',
      vehicle_owner_company_name: lr.vehicle_owner_company_name || '',
      total_distance_km: lr.total_distance_km !== undefined && lr.total_distance_km !== null ? String(lr.total_distance_km) : (lr.route_plan?.total_distance_km ? String(lr.route_plan.total_distance_km) : ''),
      toll_expense: lr.toll_expense !== undefined && lr.toll_expense !== null ? String(lr.toll_expense) : (lr.route_plan?.estimated_toll_inr ? String(lr.route_plan.estimated_toll_inr) : ''),
      route_plan: lr.route_plan || null,
      truck_freight: lr.truck_freight !== undefined && lr.truck_freight !== null ? String(lr.truck_freight) : (lr.freight_amount !== undefined ? String(lr.freight_amount) : ''),
      driver_advance: lr.driver_advance !== undefined && lr.driver_advance !== null ? String(lr.driver_advance) : (lr.kick_off_money !== undefined ? String(lr.kick_off_money) : ''),
      diesel_ltr: lr.diesel_ltr !== undefined && lr.diesel_ltr !== null ? String(lr.diesel_ltr) : '',
      diesel_rate: lr.diesel_rate !== undefined && lr.diesel_rate !== null ? String(lr.diesel_rate) : '',
      diesel_amount: lr.diesel_amount !== undefined && lr.diesel_amount !== null ? String(lr.diesel_amount) : (lr.fuel_expense !== undefined ? String(lr.fuel_expense) : ''),
      fuel_pump: lr.fuel_pump || '',
      diesel_slip_no: lr.diesel_slip_no || '',
      fuel_entries: Array.isArray(lr.fuel_entries) && lr.fuel_entries.length > 0
        ? lr.fuel_entries.map(fe => ({
            fuel_pump: fe.fuel_pump?._id || fe.fuel_pump || '',
            pump_name: fe.pump_name || '',
            entry_mode: fe.entry_mode || 'DETAILED_LTR_RATE',
            diesel_slip_no: fe.diesel_slip_no || '',
            diesel_ltr: fe.diesel_ltr !== undefined && fe.diesel_ltr !== null ? String(fe.diesel_ltr) : '',
            diesel_rate: fe.diesel_rate !== undefined && fe.diesel_rate !== null ? String(fe.diesel_rate) : '',
            amount: Number(fe.amount) || 0,
            diesel_component_amt: fe.diesel_component_amt ? String(fe.diesel_component_amt) : '',
            cash_component_amt: fe.cash_component_amt ? String(fe.cash_component_amt) : '',
            paid_by: fe.paid_by || 'Company',
            payment_mode: fe.payment_mode || 'Pump Credit Bill',
            paid_office: fe.paid_office?._id || fe.paid_office || '',
            paid_office_name: fe.paid_office_name || '',
          }))
        : [{
            fuel_pump: '',
            pump_name: lr.fuel_pump || '',
            entry_mode: 'DETAILED_LTR_RATE',
            diesel_slip_no: lr.diesel_slip_no || '',
            diesel_ltr: lr.diesel_ltr !== undefined && lr.diesel_ltr !== null ? String(lr.diesel_ltr) : '',
            diesel_rate: lr.diesel_rate !== undefined && lr.diesel_rate !== null ? String(lr.diesel_rate) : '',
            amount: Number(lr.diesel_amount || lr.fuel_expense) || 0,
            diesel_component_amt: '',
            cash_component_amt: '',
            paid_by: 'Company',
            payment_mode: 'Pump Credit Bill',
            paid_office: lr.dispatch_office?._id || lr.dispatch_office || '',
            paid_office_name: lr.dispatch_office_name || '',
          }],
      balance_freight: lr.balance_freight !== undefined && lr.balance_freight !== null ? String(lr.balance_freight) : '',
      hire_charge: lr.hire_charge !== undefined && lr.hire_charge !== null && lr.hire_charge !== 0 ? String(lr.hire_charge) : '',
      expense_paid_by: {
        driver_advance: lr.expense_paid_by?.driver_advance || 'Company',
        detention_charge: lr.expense_paid_by?.detention_charge || 'Company',
        loading_charge: lr.expense_paid_by?.loading_charge || 'Company',
        weighment_charge: lr.expense_paid_by?.weighment_charge || 'Company',
        washing_charge: lr.expense_paid_by?.washing_charge || 'Company',
        handling_charge: lr.expense_paid_by?.handling_charge || 'Company',
        repair_charge: lr.expense_paid_by?.repair_charge || 'Company',
        kb_amount: lr.expense_paid_by?.kb_amount || 'Company',
        extra_charge: lr.expense_paid_by?.extra_charge || 'Company',
        toll_expense: lr.expense_paid_by?.toll_expense || 'Company',
      },
      expense_payment_modes: {
        driver_advance: lr.expense_payment_modes?.driver_advance || 'Cash',
        detention_charge: lr.expense_payment_modes?.detention_charge || 'Cash',
        loading_charge: lr.expense_payment_modes?.loading_charge || 'Cash',
        weighment_charge: lr.expense_payment_modes?.weighment_charge || 'Cash',
        washing_charge: lr.expense_payment_modes?.washing_charge || 'Cash',
        handling_charge: lr.expense_payment_modes?.handling_charge || 'Cash',
        repair_charge: lr.expense_payment_modes?.repair_charge || 'Cash',
        kb_amount: lr.expense_payment_modes?.kb_amount || 'Cash',
        extra_charge: lr.expense_payment_modes?.extra_charge || 'Cash',
      },
      expense_offices: lr.expense_offices ? { ...lr.expense_offices } : {},
      expense_yards: lr.expense_yards ? { ...lr.expense_yards } : {},
      expense_yard_ids: lr.expense_yard_ids ? { ...lr.expense_yard_ids } : {},
      sales_billing: lr.sales_billing ? {
        quotation: lr.sales_billing.quotation?._id || lr.sales_billing.quotation || '',
        quotation_no: lr.sales_billing.quotation_no || '',
        agreed_freight_rate: Number(lr.sales_billing.agreed_freight_rate) || 0,
        billable_charges_total: Number(lr.sales_billing.billable_charges_total) || 0,
        total_sales_billable: Number(lr.sales_billing.total_sales_billable) || 0,
        rate_source: lr.sales_billing.rate_source || 'None',
        sales_remarks: lr.sales_billing.sales_remarks || '',
      } : {
        quotation: '', quotation_no: '', agreed_freight_rate: 0, billable_charges_total: 0, total_sales_billable: 0, rate_source: 'None', sales_remarks: '',
      },
      revision_reason: '',

      detention_days: lr.detention_days !== undefined && lr.detention_days !== null && lr.detention_days !== 0 ? String(lr.detention_days) : '',
      detention_rate_per_day: lr.detention_rate_per_day !== undefined && lr.detention_rate_per_day !== null && lr.detention_rate_per_day !== 0 ? String(lr.detention_rate_per_day) : '',
      detention_charge: lr.detention_charge !== undefined && lr.detention_charge !== null ? String(lr.detention_charge) : '',
      extra_charge: lr.extra_charge !== undefined && lr.extra_charge !== null ? String(lr.extra_charge) : '',
      loading_charge: lr.loading_charge !== undefined && lr.loading_charge !== null ? String(lr.loading_charge) : '',
      loading_unloading_location: lr.loading_unloading_location || '',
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

      charges_breakdown: Array.isArray(lr.charges_breakdown) && lr.charges_breakdown.length > 0
        ? lr.charges_breakdown.map(cb => ({
            category: cb.category || '',
            charge_type: cb.charge_type || '',
            bill_amt: Number(cb.bill_amt) || 0,
            advance: Number(cb.advance) || 0,
            amount: Number(cb.amount) || 0,
            rcm: Boolean(cb.rcm),
            cash_type: cb.cash_type || cb.payment_mode || 'Cash',
            paid_by: cb.paid_by || 'Company',
            payment_mode: cb.payment_mode || 'Cash',
            yard_id: cb.yard_id?._id || cb.yard_id || '',
            yard_name: cb.yard_name || '',
            paid_office: cb.paid_office?._id || cb.paid_office || '',
            paid_office_name: cb.paid_office_name || '',
            remarks: cb.remarks || '',
          }))
        : [{
            category: 'Port / Handling',
            charge_type: '',
            bill_amt: 0,
            advance: 0,
            amount: 0,
            rcm: false,
            cash_type: 'Cash',
            paid_by: 'Company',
            payment_mode: 'Cash',
            yard_id: '',
            yard_name: '',
            paid_office: '',
            paid_office_name: '',
            remarks: '',
          }],
      status: lr.status || 'Created',
      remarks: lr.remarks || ''
    });
  }, [isOpen, editingLR, defaultFinYear, user]);

  // Own or Contract Own vehicles DO NOT accrue per-trip purchase freight; only MARKET vehicles do
  const isMarketVehicle = useMemo(() => {
    if (formData.vehicle_ownership_snapshot) {
      return formData.vehicle_ownership_snapshot === 'MARKET';
    }
    return Boolean(formData.transporter_name && !formData.transporter_name.toLowerCase().includes('own'));
  }, [formData.vehicle_ownership_snapshot, formData.transporter_name]);

  const canViewSalesBilling = useMemo(() => {
    if (isAdmin) return true;
    const roleUpper = String(user?.role || '').toUpperCase();
    if (['ACCOUNTS', 'MANAGER'].includes(roleUpper)) return true;
    return Boolean(user?.permissions?.billing?.view || user?.permissions?.admin_controls?.can_manage_quotations);
  }, [isAdmin, user]);

  // Multi-row Fuel Totals (Sum across all + Add pump entries)
  const calculatedDieselLtr = useMemo(() => {
    const entries = Array.isArray(formData.fuel_entries) ? formData.fuel_entries : [];
    if (entries.length === 0) return parseFloat(formData.diesel_ltr) || 0;
    const sum = entries.reduce((acc, fe) => acc + (parseFloat(fe.diesel_ltr) || 0), 0);
    return Math.round(sum * 100) / 100;
  }, [formData.fuel_entries, formData.diesel_ltr]);

  const calculatedDiesel = useMemo(() => {
    const entries = Array.isArray(formData.fuel_entries) ? formData.fuel_entries : [];
    if (entries.length === 0) {
      const ltr = parseFloat(formData.diesel_ltr) || 0;
      const rate = parseFloat(formData.diesel_rate) || 0;
      return Math.round(ltr * rate * 100) / 100;
    }
    const sum = entries.reduce((acc, fe) => {
      const fLtr = parseFloat(fe.diesel_ltr) || 0;
      const fRate = parseFloat(fe.diesel_rate) || 0;
      const amt = fLtr > 0 && fRate > 0 ? fLtr * fRate : (parseFloat(fe.amount) || 0);
      return acc + amt;
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [formData.fuel_entries, formData.diesel_ltr, formData.diesel_rate]);

  // Live Auto Calculations: Net Balance = Freight - Cash Advance - Diesel
  const calculatedBalance = useMemo(() => {
    const freight = parseFloat(formData.truck_freight) || 0;
    const adv = parseFloat(formData.driver_advance) || 0;
    const diesel = calculatedDiesel || parseFloat(formData.diesel_amount) || 0;
    return Math.round((freight - adv - diesel) * 100) / 100;
  }, [formData.truck_freight, formData.driver_advance, calculatedDiesel, formData.diesel_amount]);

  // Market Vehicle Hire Owner Settlement: Net Payable = Agreed Hire - Company Paid Deductions
  const marketSettlement = useMemo(() => {
    const hireAmt = parseFloat(formData.hire_charge) || 0;
    const entries = Array.isArray(formData.fuel_entries) ? formData.fuel_entries : [];
    const paidBy = formData.expense_paid_by || {};
    let coDeductions = 0;

    for (const fe of entries) {
      if ((fe.paid_by || 'Company') === 'Company') {
        const fLtr = parseFloat(fe.diesel_ltr) || 0;
        const fRate = parseFloat(fe.diesel_rate) || 0;
        coDeductions += fLtr > 0 && fRate > 0 ? fLtr * fRate : (parseFloat(fe.amount) || 0);
      }
    }

    const keys = [
      ['driver_advance', parseFloat(formData.driver_advance) || 0],
      ['detention_charge', parseFloat(formData.detention_charge) || 0],
      ['loading_charge', parseFloat(formData.loading_charge) || 0],
      ['weighment_charge', parseFloat(formData.weighment_charge) || 0],
      ['washing_charge', parseFloat(formData.washing_charge) || 0],
      ['handling_charge', parseFloat(formData.handling_charge) || 0],
      ['repair_charge', parseFloat(formData.repair_charge) || 0],
      ['kb_amount', parseFloat(formData.kb_amount) || 0],
      ['extra_charge', parseFloat(formData.extra_charge) || 0],
      ['toll_expense', parseFloat(formData.toll_expense) || 0],
    ];
    for (const [k, v] of keys) {
      if (v > 0 && (paidBy[k] || 'Company') === 'Company') {
        coDeductions += v;
      }
    }

    for (const cb of formData.charges_breakdown || []) {
      const cbAmt = parseFloat(cb.amount) || 0;
      if (cbAmt > 0 && (cb.paid_by || 'Company') === 'Company') {
        coDeductions += cbAmt;
      }
    }

    coDeductions = Math.round(coDeductions * 100) / 100;
    return {
      hireAmt,
      coDeductions,
      netPayableToOwner: Math.round((hireAmt - coDeductions) * 100) / 100,
    };
  }, [
    formData.hire_charge,
    formData.fuel_entries,
    formData.expense_paid_by,
    formData.driver_advance,
    formData.detention_charge,
    formData.loading_charge,
    formData.weighment_charge,
    formData.washing_charge,
    formData.handling_charge,
    formData.repair_charge,
    formData.kb_amount,
    formData.extra_charge,
    formData.toll_expense,
    formData.charges_breakdown,
  ]);

  // Live Auto Calculations: (Hand)+(Toll) indicator
  const calculatedHandToll = useMemo(() => {
    const handling = parseFloat(formData.handling_charge) || 0;
    const kbToll = parseFloat(formData.kb_amount) || 0;
    return Math.round((handling + kbToll) * 100) / 100;
  }, [formData.handling_charge, formData.kb_amount]);

  // Total Trip Surcharges + Dynamic Charges Breakdown
  const calculatedDynamicChargesTotal = useMemo(() => {
    return Math.round(
      (formData.charges_breakdown || []).reduce((acc, row) => acc + (parseFloat(row.amount) || 0), 0) * 100
    ) / 100;
  }, [formData.charges_breakdown]);

  const calculatedTotalSurcharges = useMemo(() => {
    return (
      (parseFloat(formData.detention_charge) || 0) +
      (parseFloat(formData.extra_charge) || 0) +
      (parseFloat(formData.loading_charge) || 0) +
      (parseFloat(formData.handling_charge) || 0) +
      (parseFloat(formData.washing_charge) || 0) +
      (parseFloat(formData.weighment_charge) || 0) +
      (parseFloat(formData.repair_charge) || 0) +
      (parseFloat(formData.kb_amount) || 0) +
      calculatedDynamicChargesTotal
    );
  }, [
    formData.detention_charge,
    formData.extra_charge,
    formData.loading_charge,
    formData.handling_charge,
    formData.washing_charge,
    formData.weighment_charge,
    formData.repair_charge,
    formData.kb_amount,
    calculatedDynamicChargesTotal,
  ]);

  const overlappingChargeHints = useMemo(() => {
    const fixedRules = [
      ['detention_charge', 'Detention (Sec. 03)', /detention|halt|waiting/i],
      ['loading_charge', 'Load/Unload (Sec. 03)', /load|unload/i],
      ['handling_charge', 'Handling (Sec. 03)', /\bhandling\b/i],
      ['kb_amount', 'KB Amt / Border (Sec. 03)', /\bkb\b|border|checkpost/i],
      ['weighment_charge', 'Weighment / Kanta (Sec. 03)', /weigh|kanta/i],
      ['washing_charge', 'Washing (Sec. 03)', /wash/i],
      ['repair_charge', 'Repair Chg (Sec. 03)', /repair|maint|tyre|puncture/i],
    ];
    const hits = [];
    for (const row of formData.charges_breakdown || []) {
      const amt = parseFloat(row.amount) || 0;
      const nm = String(row.charge_type || '').trim();
      if (amt <= 0 || !nm) continue;
      for (const [k, label, rx] of fixedRules) {
        if ((parseFloat(formData[k]) || 0) > 0 && rx.test(nm)) {
          hits.push(`"${nm}" (₹${amt}) & ${label}`);
        }
      }
    }
    return hits;
  }, [
    formData.charges_breakdown,
    formData.detention_charge,
    formData.loading_charge,
    formData.handling_charge,
    formData.kb_amount,
    formData.weighment_charge,
    formData.washing_charge,
    formData.repair_charge,
  ]);

  // Total Actual Company Trip Cost (Own = Advance + Fuel + Surcharges + Toll + ChargesBreakdown; Market = Agreed Hire)
  const calculatedActualTripCost = useMemo(() => {
    const toll = parseFloat(formData.toll_expense) || 0;
    if (isMarketVehicle) {
      return Math.round(((parseFloat(formData.hire_charge) || parseFloat(formData.truck_freight) || 0) + toll) * 100) / 100;
    }
    return Math.round(
      ((parseFloat(formData.driver_advance) || 0) + (calculatedDiesel || 0) + calculatedTotalSurcharges + toll) * 100
    ) / 100;
  }, [isMarketVehicle, formData.hire_charge, formData.truck_freight, formData.toll_expense, formData.driver_advance, calculatedDiesel, calculatedTotalSurcharges]);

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

  // Pick a specific Physical Container row from the Selected Booking
  const handlePickBookingContainerRow = useCallback((line, vehiclesSource = vehicles, driversSource = drivers) => {
    if (!line) return;
    const lineVehObj = typeof line.vehicle === 'object' && line.vehicle ? line.vehicle : null;
    const vNo = String(line.vehicle_number || lineVehObj?.vehicle_number || '').trim().toUpperCase();
    const matchedVeh =
      (lineVehObj?._id && (vehiclesSource || []).find((v) => v._id === lineVehObj._id)) ||
      (vNo ? (vehiclesSource || []).find((v) => String(v.vehicle_number || '').trim().toUpperCase() === vNo) : null) ||
      lineVehObj ||
      null;

    const linkedDriverObj = matchedVeh
      ? ((typeof matchedVeh.assigned_driver === 'object' && matchedVeh.assigned_driver) ||
         (driversSource || []).find((d) => d._id === (matchedVeh.assigned_driver || matchedVeh.current_driver)) ||
         null)
      : null;

    const rawLineWt = Number(line.cargo_weight) || 0;
    const wtMt = line.cargo_weight_unit === 'KG' && rawLineWt > 0
      ? String(Math.round((rawLineWt / 1000) * 1000) / 1000)
      : (rawLineWt > 0 ? String(rawLineWt) : '');

    setFormData((prev) => ({
      ...prev,
      booking_container_line_id: line._id || '',
      container_no: line.container_size === 'Loose' ? '' : (line.container_no || ''),
      container_location: line.container_location || prev.container_location || '',
      container_allocation_status: line.container_no || line.container_size === 'Loose' ? 'Allocated' : 'Pending',
      container_size: line.container_size || prev.container_size || '20 ft',
      container_type: line.container_type || prev.container_type || 'Dry',
      container_category: line.container_category || prev.container_category || 'IMP',
      container_status: (line.container_category || prev.container_category) === 'EX' ? 'Empty' : 'Loaded',
      truck_size:
        line.container_size === '40 ft' || line.container_size === '40 ft HC'
          ? '40 ft'
          : (matchedVeh?.truck_size || '20 ft'),
      payload_capacity: line.payload_capacity ? String(line.payload_capacity) : (line.max_gross_weight ? String(line.max_gross_weight) : prev.payload_capacity),
      tare_weight: line.tare_weight ? String(line.tare_weight) : prev.tare_weight,
      max_gross_weight: line.max_gross_weight ? String(line.max_gross_weight) : prev.max_gross_weight,
      actual_weight: wtMt || prev.actual_weight,
      cargo_weight_unit: line.cargo_weight_unit || prev.cargo_weight_unit || 'MT',
      loose_length: line.loose_length !== undefined && line.loose_length !== null ? String(line.loose_length) : prev.loose_length,
      loose_width: line.loose_width !== undefined && line.loose_width !== null ? String(line.loose_width) : prev.loose_width,
      loose_height: line.loose_height !== undefined && line.loose_height !== null ? String(line.loose_height) : prev.loose_height,
      loose_dim_unit: line.loose_dim_unit || prev.loose_dim_unit || 'ft',
      ...(line.repositioning_lr_no && !line.allocated_lr
        ? { lr_stage: 'Final LR' }
        : {}),
      ...(vNo
        ? {
            vehicle: matchedVeh?._id || (typeof line.vehicle === 'string' ? line.vehicle : prev.vehicle) || '',
            vehicle_number: vNo,
            vehicle_ownership_snapshot:
              matchedVeh?.ownership_mode ||
              (String(matchedVeh?.type || matchedVeh?.vehicle_type || '').toLowerCase() === 'market' ? 'MARKET' : prev.vehicle_ownership_snapshot || 'OWN'),
            vehicle_owner_company: matchedVeh?.owner_company?._id || matchedVeh?.owner_company || prev.vehicle_owner_company || '',
            vehicle_owner_company_name: matchedVeh?.owner_company_name || prev.vehicle_owner_company_name || '',
            transporter_name:
              matchedVeh?.owner_company_name || matchedVeh?.transporter_name || prev.transporter_name,
            ...(linkedDriverObj?._id || matchedVeh?.assigned_driver_name
              ? {
                  driver: linkedDriverObj?._id || matchedVeh?.assigned_driver || prev.driver,
                  driver_name: linkedDriverObj?.name || matchedVeh?.assigned_driver_name || prev.driver_name,
                  driver_mobile: linkedDriverObj?.mobile || matchedVeh?.assigned_driver_mobile || prev.driver_mobile,
                  driver_license: linkedDriverObj?.licence_number || linkedDriverObj?.license_number || prev.driver_license,
                }
              : {}),
          }
        : {}),
    }));
  }, [vehicles, drivers]);

  // Select Booking Handler (syncs 100% of Booking + Customer + Route + Container specs into LR)
  const handleSelectBooking = useCallback((bookingObj, preserveTripFields = false) => {
    setSelectedBooking(bookingObj);
    if (!bookingObj) return;
    setBookingSearchQuery('');
    setIsBookingDropdownOpen(false);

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

    const bkLow = String(bookingObj.book_type || '').toLowerCase();
    const resolvedOp =
      bookingObj.operation_type || (bkLow.includes('import') ? 'Import' : bkLow.includes('domestic') ? 'Domestic' : 'Export');
    const isImportBk = resolvedOp === 'Import';
    const isRepositionBk = bookingObj.book_type === 'Empty Repositioning' || bkLow.includes('repositioning');
    const resolvedCategory =
      bookingObj.container_category ||
      bookingObj.container_lines?.[0]?.container_category ||
      (resolvedOp === 'Export' || isRepositionBk ? 'EX' : 'IMP');
    const normalizedBkType = ['Container Export', 'Container Import'].includes(bookingObj.book_type)
      ? 'Containerized'
      : bookingObj.book_type;

    if (!preserveTripFields) {
      const hasPendingRepoOnly = Array.isArray(bookingObj.container_lines) && bookingObj.container_lines.some((l) => l.repositioning_lr_no && !l.allocated_lr);
      setSplitTwoLRs(isRepositionBk && !hasPendingRepoOnly);
    }

    const bkCustObj = typeof bookingObj.customer === 'object' && bookingObj.customer ? bookingObj.customer : null;
    const bkCustId = bkCustObj?._id || (typeof bookingObj.customer === 'string' ? bookingObj.customer : '');
    const bkCnorObj = typeof bookingObj.consignor_id === 'object' && bookingObj.consignor_id ? bookingObj.consignor_id : null;
    const bkCneeObj = typeof bookingObj.consignee_id === 'object' && bookingObj.consignee_id ? bookingObj.consignee_id : null;
    const bkBpObj =
      (typeof bookingObj.billing_party === 'object' && bookingObj.billing_party) ||
      (typeof bkCustObj?.billing_party === 'object' && bkCustObj.billing_party) ||
      (bkCustObj?.billing_mode === 'REFERRED_PARTY' && typeof bkCustObj?.referred_by === 'object' ? bkCustObj.referred_by : null) ||
      null;

    const bkFirstPending = Array.isArray(bookingObj.container_lines)
      ? bookingObj.container_lines.find(
          (l) => l.allocation_status !== 'Allocated' && !l.allocated_lr && (l.assigned_quantity || 0) < (l.quantity || 1)
        ) || bookingObj.container_lines[0]
      : null;

    const rawBkCargoWt = Number(bookingObj.actual_weight || bookingObj.estimated_weight_per_container || bkFirstPending?.cargo_weight) || 0;
    const bkCargoUnit = bkFirstPending?.cargo_weight_unit || 'MT';
    const resolvedActualWt = bkCargoUnit === 'KG' && rawBkCargoWt > 0
      ? String(Math.round((rawBkCargoWt / 1000) * 1000) / 1000)
      : (rawBkCargoWt > 0 ? String(rawBkCargoWt) : '');

    setFormData(prev => {
      const hasAnyChargeRow = Array.isArray(prev.charges_breakdown) && prev.charges_breakdown.some(r => (r.charge_type || '').trim() || Number(r.amount) > 0);
      const bkCharges = Array.isArray(bookingObj.charges_breakdown) && bookingObj.charges_breakdown.length > 0 && !preserveTripFields && !hasAnyChargeRow
        ? bookingObj.charges_breakdown.map(cb => ({
            category: cb.category || 'Port / Handling',
            charge_type: cb.charge_type || '',
            bill_amt: Number(cb.bill_amt) || 0,
            advance: Number(cb.advance) || 0,
            amount: Number(cb.amount) || 0,
            rcm: Boolean(cb.rcm),
            cash_type: 'Cash',
            paid_by: 'Company',
            payment_mode: 'Cash',
            yard_id: '',
            yard_name: '',
            paid_office: prev.dispatch_office || '',
            paid_office_name: prev.dispatch_office_name || '',
            remarks: '',
          }))
        : prev.charges_breakdown;

      return {
        ...prev,
        booking: bookingObj._id,
        entry_no: bookingObj.entry_no || prev.entry_no || '',
        book_type: normalizedBkType || prev.book_type,
        operation_type: resolvedOp,
        commercial_doc_type: resolvedOp === 'Import' ? 'BE' : resolvedOp === 'Domestic' ? 'DOM' : 'SB',
        ...(isRepositionBk && !preserveTripFields ? { lr_category: 'Shifter LR' } : {}),
        financial_year: bookingObj.financial_year || prev.financial_year,
        job_no: bookingObj.job_no || prev.job_no || '',
        sailing_date: bookingObj.sailing_date ? new Date(bookingObj.sailing_date).toISOString().split('T')[0] : prev.sailing_date,
        ...(!preserveTripFields && bookingObj.loading_date
          ? { loading_date: new Date(bookingObj.loading_date).toISOString().split('T')[0] }
          : {}),
        customer: bkCustId || prev.customer || '',
        customer_name: bkCustObj?.name || bookingObj.customer_name || prev.customer_name,
        consignor: bookingObj.consignor || bkCnorObj?.name || prev.consignor,
        consignor_id: bkCnorObj?._id || bookingObj.consignor_id || prev.consignor_id || '',
        consignor_address: bookingObj.consignor_address || (bkCnorObj ? [bkCnorObj.address, bkCnorObj.city, bkCnorObj.state].filter(Boolean).join(', ') : '') || prev.consignor_address || '',
        consignor_city: bookingObj.consignor_city || bkCnorObj?.city || prev.consignor_city || '',
        consignor_state: bookingObj.consignor_state || bkCnorObj?.state || prev.consignor_state || '',
        consignor_gstin: bookingObj.consignor_gstin || bkCnorObj?.gstin || prev.consignor_gstin || '',
        consignor_mobile: bookingObj.consignor_mobile || bkCnorObj?.mobile || prev.consignor_mobile || '',
        consignee: bookingObj.consignee || bkCneeObj?.name || prev.consignee,
        consignee_id: bkCneeObj?._id || bookingObj.consignee_id || prev.consignee_id || '',
        consignee_address: bookingObj.consignee_address || (bkCneeObj ? [bkCneeObj.address, bkCneeObj.city, bkCneeObj.state].filter(Boolean).join(', ') : '') || prev.consignee_address || '',
        consignee_city: bookingObj.consignee_city || bkCneeObj?.city || prev.consignee_city || '',
        consignee_state: bookingObj.consignee_state || bkCneeObj?.state || prev.consignee_state || '',
        consignee_gstin: bookingObj.consignee_gstin || bkCneeObj?.gstin || prev.consignee_gstin || '',
        consignee_mobile: bookingObj.consignee_mobile || bkCneeObj?.mobile || prev.consignee_mobile || '',
        factory_unit_number: preserveTripFields ? prev.factory_unit_number : (bookingObj.factory_unit_number || prev.factory_unit_number),
        factory_unit_name: preserveTripFields ? prev.factory_unit_name : (bookingObj.factory_unit_name || prev.factory_unit_name),
        factory_area_name: preserveTripFields ? prev.factory_area_name : (bookingObj.factory_area_name || prev.factory_area_name),
        factory_area_code: preserveTripFields ? prev.factory_area_code : (bookingObj.factory_area_code || prev.factory_area_code),
        factory_unit_address: preserveTripFields ? prev.factory_unit_address : (bookingObj.factory_unit_address || prev.factory_unit_address),
        billing_mode: preserveTripFields ? prev.billing_mode : (bookingObj.billing_mode || bkCustObj?.billing_mode || prev.billing_mode || 'DIRECT'),
        billing_party: preserveTripFields ? prev.billing_party : (bkBpObj?._id || bookingObj.billing_party || bkCustObj?.billing_party || prev.billing_party || ''),
        billing_party_name: bookingObj.billing_party_name || bkBpObj?.name || bkCustObj?.billing_party_name || bkCustObj?.name || bookingObj.consignor || prev.billing_party_name,
        billing_party_gstin: bookingObj.billing_party_gstin || bkBpObj?.gstin || bkCustObj?.billing_party_gstin || bkCustObj?.gstin || prev.billing_party_gstin || '',
        billing_party_pan: bookingObj.billing_party_pan || bkBpObj?.pan_no || bkCustObj?.billing_party_pan || bkCustObj?.pan_no || prev.billing_party_pan || '',
        billing_party_address: bookingObj.billing_party_address || bkBpObj?.address || bkCustObj?.billing_party_address || bkCustObj?.address || prev.billing_party_address || '',
        billing_party_state_code: bookingObj.billing_party_state_code || bkBpObj?.state_code || bkCustObj?.billing_party_state_code || bkCustObj?.state_code || prev.billing_party_state_code || '',
        company_account: bookingObj.company_account || prev.company_account,
        shipping_line: bookingObj.shipping_line?._id || bookingObj.shipping_line || prev.shipping_line,
        shipping_line_booking_ref_no: bookingObj.shipping_line_booking_ref_no || prev.shipping_line_booking_ref_no,
        shipping_line_seal_no: preserveTripFields ? prev.shipping_line_seal_no : (prev.shipping_line_seal_no || bookingObj.shipping_line_seal_no || bookingObj.seal_no || ''),
        seal_no: preserveTripFields ? prev.seal_no : (prev.seal_no || bookingObj.shipping_line_seal_no || bookingObj.seal_no || ''),
        e_seal_no: preserveTripFields ? prev.e_seal_no : (prev.e_seal_no || bookingObj.e_seal_no || ''),
        empty_start_location: preserveTripFields ? prev.empty_start_location : (bStage1 || prev.empty_start_location),
        empty_container_pickup_location: preserveTripFields ? prev.empty_container_pickup_location : (bStage2 || prev.empty_container_pickup_location),
        loaded_pickup_location: preserveTripFields ? prev.loaded_pickup_location : (bStage3 || prev.loaded_pickup_location),
        loaded_container_drop_location: preserveTripFields ? prev.loaded_container_drop_location : (bStage4 || prev.loaded_container_drop_location),
        from_location: preserveTripFields
          ? prev.from_location
          : (isImportBk ? (bStage3 || bStage4 || prev.from_location) : (bStage1 || bStage2 || prev.from_location)),
        to_location: preserveTripFields
          ? prev.to_location
          : (isImportBk ? (bStage2 || bStage1 || bStage4 || prev.to_location) : (bStage4 || bStage3 || prev.to_location)),
        pickup_locations: preserveTripFields ? prev.pickup_locations : nextBookingPickups,
        drop_locations: preserveTripFields ? prev.drop_locations : nextBookingDrops,
        destination: (isImportBk ? (bStage2 || bStage1 || bStage4) : bStage4) || bookingObj.destination || prev.destination,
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
        declared_value: bookingObj.declared_value ? String(bookingObj.declared_value) : prev.declared_value,
        particulars: bookingObj.particulars || bookingObj.commodity || prev.particulars,
        pallets_count: bookingObj.pallets_count ? String(bookingObj.pallets_count) : prev.pallets_count,
        actual_weight: preserveTripFields ? prev.actual_weight : (resolvedActualWt || prev.actual_weight),
        chargeable_weight: preserveTripFields ? prev.chargeable_weight : (bookingObj.chargeable_weight ? String(bookingObj.chargeable_weight) : prev.chargeable_weight),
        cargo_weight_unit: bkCargoUnit || prev.cargo_weight_unit || 'MT',
        loose_length: preserveTripFields ? prev.loose_length : (bkFirstPending?.loose_length ? String(bkFirstPending.loose_length) : prev.loose_length),
        loose_width: preserveTripFields ? prev.loose_width : (bkFirstPending?.loose_width ? String(bkFirstPending.loose_width) : prev.loose_width),
        loose_height: preserveTripFields ? prev.loose_height : (bkFirstPending?.loose_height ? String(bkFirstPending.loose_height) : prev.loose_height),
        loose_dim_unit: bkFirstPending?.loose_dim_unit || prev.loose_dim_unit || 'ft',
        container_size:
          bookingObj.book_type === 'Loose Cargo'
            ? 'Loose'
            : (bookingObj.container_size || bookingObj.container_lines?.[0]?.container_size || prev.container_size),
        container_type: bookingObj.container_type || bookingObj.container_lines?.[0]?.container_type || prev.container_type,
        container_location: bkFirstPending?.container_location || bookingObj.container_location || prev.container_location || '',
        container_category: resolvedCategory,
        container_status: resolvedCategory === 'EX' ? 'Empty' : 'Loaded',
        payload_capacity: bookingObj.payload_capacity || bookingObj.container_lines?.[0]?.payload_capacity || bookingObj.container_lines?.[0]?.max_gross_weight || prev.payload_capacity || '',
        tare_weight: bookingObj.tare_weight || bookingObj.container_lines?.[0]?.tare_weight || prev.tare_weight || '',
        max_gross_weight: bookingObj.container_lines?.[0]?.max_gross_weight ? String(bookingObj.container_lines[0].max_gross_weight) : prev.max_gross_weight,
        truck_size: bookingObj.container_size === '40 ft' || bookingObj.container_size === '40 ft HC' ? '40 ft' : '20 ft',
        ...(!preserveTripFields && bookingObj.transporter_name ? { transporter_name: bookingObj.transporter_name } : {}),
        ...(!preserveTripFields && bookingObj.vehicle_number && !bkFirstPending?.vehicle_number ? { vehicle_number: bookingObj.vehicle_number } : {}),
        ...(!preserveTripFields && bookingObj.driver_name ? { driver_name: bookingObj.driver_name } : {}),
        ...(!preserveTripFields && bookingObj.driver_mobile ? { driver_mobile: bookingObj.driver_mobile } : {}),
        ...(!preserveTripFields && bookingObj.driver_license ? { driver_license: bookingObj.driver_license } : {}),
        ...(!preserveTripFields && Number(bookingObj.truck_freight) > 0 && !prev.truck_freight ? { truck_freight: String(bookingObj.truck_freight) } : {}),
        ...(!preserveTripFields && Number(bookingObj.driver_advance) > 0 && !prev.driver_advance ? { driver_advance: String(bookingObj.driver_advance) } : {}),
        ...(!preserveTripFields && Number(bookingObj.detention_charge) > 0 && !prev.detention_charge ? { detention_charge: String(bookingObj.detention_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.extra_charge) > 0 && !prev.extra_charge ? { extra_charge: String(bookingObj.extra_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.loading_charge) > 0 && !prev.loading_charge ? { loading_charge: String(bookingObj.loading_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.handling_charge) > 0 && !prev.handling_charge ? { handling_charge: String(bookingObj.handling_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.washing_charge) > 0 && !prev.washing_charge ? { washing_charge: String(bookingObj.washing_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.weighment_charge) > 0 && !prev.weighment_charge ? { weighment_charge: String(bookingObj.weighment_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.repair_charge) > 0 && !prev.repair_charge ? { repair_charge: String(bookingObj.repair_charge) } : {}),
        ...(!preserveTripFields && Number(bookingObj.kb_amount) > 0 && !prev.kb_amount ? { kb_amount: String(bookingObj.kb_amount) } : {}),
        ...(!preserveTripFields && bookingObj.remarks && !prev.remarks ? { remarks: bookingObj.remarks } : {}),
        charges_breakdown: bkCharges,
        ...(bookingObj.voucher_slips && !preserveTripFields
          ? { voucher_slips: { ...(prev.voucher_slips || {}), ...Object.fromEntries(Object.entries(bookingObj.voucher_slips).filter(([, v]) => Boolean(v))) } }
          : {}),
      };
    });

    if (bkCustObj?._id) {
      setCustomers((prev) => (prev.some((c) => c._id === bkCustObj._id) ? prev : [bkCustObj, ...prev]));
    }

    // Ensure full nested Booking + Customer refs are loaded & synced into LR immediately when picking manually
    if (!preserveTripFields && bookingObj._id && !bookingObj.__deepFetched) {
      bookingService.getBookingById(bookingObj._id).then((res) => {
        const deepB = res?.data || res;
        if (deepB?._id) {
          deepB.__deepFetched = true;
          setConfirmedBookings((prev) => prev.map((x) => (x._id === deepB._id ? deepB : x)));
          handleSelectBooking(deepB, true);
        }
      }).catch(() => {});
    }

    // Auto-select first Pending physical container row if creating a new LR
    if (!preserveTripFields && Array.isArray(bookingObj.container_lines)) {
      const firstPending = bookingObj.container_lines.find(
        (l) => l.allocation_status !== 'Allocated' && !l.allocated_lr && (l.assigned_quantity || 0) < (l.quantity || 1)
      );
      if (firstPending) {
        setTimeout(() => handlePickBookingContainerRow(firstPending), 0);
      } else {
        setFormData((prev) => ({ ...prev, booking_container_line_id: '' }));
      }
    }
  }, [handlePickBookingContainerRow]);

  const handleSelectBookingRef = useRef(handleSelectBooking);
  handleSelectBookingRef.current = handleSelectBooking;

  // Load Dropdowns (Vehicles, Drivers, Offices, Fuel Pumps, Charge Heads, Bookings)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const fetchMasters = async () => {
      try {
        setDropdownsLoading(true);
        const companyFilter = showAllCompaniesBookings ? undefined : activeCompany?._id;
        const [dropdownsSettled, bookingsSettled, officesRes, pumpsRes, chargesRes] = await Promise.all([
          bookingService.getMasterDropdowns({ company: companyFilter }).catch((e) => ({ __err: e })),
          bookingService.getBookings({ limit: 500, ...(companyFilter ? { company: companyFilter } : {}) }).catch((e) => ({ __err: e })),
          officeService.getOffices({ activeOnly: 'true' }).catch(() => ({ data: [] })),
          (fuelPumpService.getFuelPumps ? fuelPumpService.getFuelPumps({ activeOnly: 'true' }) : Promise.resolve({ data: [] })).catch(() => ({ data: [] })),
          expenseHeadService.getExpenseHeads({ target_module: 'LR', activeOnly: 'true' }).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;

        if (!dropdownsSettled?.__err) {
          setVehicles(dropdownsSettled.vehicles || []);
          setDrivers(dropdownsSettled.drivers || []);
          setShippingLines(dropdownsSettled.shippingLines || []);
          setLocations(dropdownsSettled.locations || []);
          setCustomers(dropdownsSettled.customers || []);
          setConsignors(dropdownsSettled.consignors || []);
          if (dropdownsSettled.counts) {
            setMasterCounts(dropdownsSettled.counts);
          }
        } else {
          setError((prev) => prev || dropdownsSettled.__err?.message || 'Failed to load Master dropdowns.');
        }

        const offList = officesRes?.data || [];
        setOffices(Array.isArray(offList) ? offList : []);
        setFuelPumps(Array.isArray(pumpsRes?.data) ? pumpsRes.data : []);
        setExpenseHeads(Array.isArray(chargesRes?.data) ? chargesRes.data : []);

        // Ensure default dispatch office is populated for new LR
        if (!editingLR && Array.isArray(offList) && offList.length > 0) {
          setFormData(prev => {
            if (prev.dispatch_office) return prev;
            const preferred = offList.find(o => o._id === user?.default_office) || offList[0];
            return {
              ...prev,
              dispatch_office: preferred?._id || '',
              dispatch_office_name: preferred?.name || '',
            };
          });
        }

        if (bookingsSettled?.__err) {
          setError((prev) => prev || bookingsSettled.__err?.message || 'Failed to load Bookings list.');
          setConfirmedBookings([]);
        } else {
          const rawBookings = bookingsSettled?.data?.bookings || bookingsSettled?.data || [];
          const bList = (Array.isArray(rawBookings) ? rawBookings : []).filter(
            (b) => b.status !== 'Cancelled' || b._id === initialBookingId || b._id === (editingLR?.booking?._id || editingLR?.booking)
          );
          setConfirmedBookings(bList);

          const targetBookingId = initialBookingId || (editingLR?.booking?._id || editingLR?.booking);
          if (targetBookingId && Array.isArray(bList)) {
            const matched = bList.find(b => b._id === targetBookingId);
            if (matched) {
              handleSelectBookingRef.current?.(matched, Boolean(editingLR));
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error fetching LR master data in modal:', err);
          setError(err?.message || 'Unable to load Booking / Master dropdowns.');
        }
      } finally {
        if (!cancelled) {
          setDropdownsLoading(false);
        }
      }
    };

    fetchMasters();
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeCompany?._id, showAllCompaniesBookings, initialBookingId, editingLR?._id, user?.default_office]);

  // Auto-catch Customer Quotation Rate Card when Booking/Customer/Route/Size changes
  useEffect(() => {
    if (!isOpen || !selectedBooking) return;
    const customerId =
      formData.customer ||
      (typeof selectedBooking.customer === 'object' ? selectedBooking.customer?._id : selectedBooking.customer);
    if (!customerId) {
      setMatchedQuotationInfo(null);
      return;
    }

    // Check if manual override already set cleanly
    let cancelled = false;
    inquiryService
      .matchRateCard({
        customerId,
        from: formData.from_location || formData.empty_start_location || '',
        to: formData.to_location || formData.loaded_container_drop_location || '',
        containerSize: formData.container_size || '',
        operationType: formData.operation_type || '',
      })
      .then((res) => {
        if (cancelled) return;
        const quote = res?.data || null;
        setMatchedQuotationInfo(quote);
        if (quote && (!formData.sales_billing?.quotation || formData.sales_billing?.rate_source !== 'Manual Override')) {
          const matchedLine = Array.isArray(quote.rate_lines)
            ? quote.rate_lines.find(rl =>
                (!rl.container_size || rl.container_size === formData.container_size) &&
                (!rl.operation_type || rl.operation_type === formData.operation_type)
              ) || quote.rate_lines[0]
            : null;
          const agreedRate = Number(matchedLine?.rate_amount || quote.quoted_rate) || 0;
          setFormData(prev => {
            if (prev.sales_billing?.rate_source === 'Manual Override') return prev;
            const billableExtra = Number(prev.sales_billing?.billable_charges_total) || 0;
            return {
              ...prev,
              sales_billing: {
                ...(prev.sales_billing || {}),
                quotation: quote._id,
                quotation_no: quote.inquiry_no || quote.quotation_no || '',
                agreed_freight_rate: agreedRate,
                billable_charges_total: billableExtra,
                total_sales_billable: agreedRate + billableExtra,
                rate_source: 'Quotation Auto',
              },
            };
          });
        }
      })
      .catch(() => {
        if (!cancelled) setMatchedQuotationInfo(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    selectedBooking,
    formData.from_location,
    formData.to_location,
    formData.empty_start_location,
    formData.loaded_container_drop_location,
    formData.container_size,
    formData.operation_type,
  ]);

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

      const ownershipMode =
        v.ownership_mode || (String(v.vehicle_type || '').toLowerCase() === 'market' ? 'MARKET' : 'OWN');

      setFormData(prev => ({
        ...prev,
        vehicle: v._id,
        vehicle_number: v.vehicle_number || '',
        truck_size: v.truck_size || prev.truck_size,
        vehicle_ownership_snapshot: ownershipMode,
        vehicle_owner_company: v.owner_company?._id || v.owner_company || '',
        vehicle_owner_company_name: v.owner_company_name || v.transporter_name || '',
        transporter_name:
          v.owner_company_name || v.transporter_name || (ownershipMode === 'MARKET' ? '' : (activeCompany?.name ? `${activeCompany.name} (Own Fleet)` : 'Own Fleet')),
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

  // Fuel Multi-Row Handlers (Master-linked + Munikrupa Combined Mode)
  const handleAddFuelRow = () => {
    setFormData(prev => ({
      ...prev,
      fuel_entries: [
        ...(Array.isArray(prev.fuel_entries) ? prev.fuel_entries : []),
        {
          fuel_pump: '',
          pump_name: '',
          entry_mode: 'DETAILED_LTR_RATE',
          diesel_slip_no: '',
          diesel_ltr: '',
          diesel_rate: '',
          amount: 0,
          diesel_component_amt: '',
          cash_component_amt: '',
          paid_by: 'Company',
          payment_mode: 'Pump Credit Bill',
          paid_office: prev.dispatch_office || '',
          paid_office_name: prev.dispatch_office_name || '',
        },
      ],
    }));
  };

  const handleRemoveFuelRow = (idx) => {
    setFormData(prev => {
      if (!Array.isArray(prev.fuel_entries) || prev.fuel_entries.length <= 1) return prev;
      return {
        ...prev,
        fuel_entries: prev.fuel_entries.filter((_, i) => i !== idx),
      };
    });
  };

  const handleSelectFuelPump = (idx, pumpId) => {
    const pObj = fuelPumps.find(p => p._id === pumpId);
    setFormData(prev => {
      const updated = [...(prev.fuel_entries || [])];
      const cur = updated[idx] || {};
      if (pObj) {
        const isCombined = pObj.entry_mode === 'COMBINED_AMOUNT_ONLY';
        const defRate = pObj.default_diesel_rate ? String(pObj.default_diesel_rate) : (cur.diesel_rate || '');
        const nextRow = {
          ...cur,
          fuel_pump: pObj._id,
          pump_name: pObj.name,
          entry_mode: pObj.entry_mode || 'DETAILED_LTR_RATE',
          diesel_rate: isCombined ? '' : defRate,
          diesel_ltr: isCombined ? '' : cur.diesel_ltr,
          paid_office: pObj.office?._id || pObj.office || cur.paid_office || prev.dispatch_office || '',
          paid_office_name: pObj.office_name || pObj.office?.name || cur.paid_office_name || prev.dispatch_office_name || '',
        };
        if (!isCombined && parseFloat(nextRow.diesel_ltr) > 0 && parseFloat(nextRow.diesel_rate) > 0) {
          nextRow.amount = Math.round(parseFloat(nextRow.diesel_ltr) * parseFloat(nextRow.diesel_rate) * 100) / 100;
        }
        updated[idx] = nextRow;
      } else {
        updated[idx] = { ...cur, fuel_pump: '', pump_name: pumpId ? cur.pump_name : '' };
      }
      return { ...prev, fuel_entries: updated };
    });
  };

  const handleFuelRowChange = (idx, field, value) => {
    setFormData(prev => {
      const updated = [...(prev.fuel_entries || [])];
      const next = { ...updated[idx], [field]: value };
      if (field === 'paid_office') {
        const offObj = offices.find(o => o._id === value);
        next.paid_office_name = offObj?.name || '';
      }
      const isCombined = next.entry_mode === 'COMBINED_AMOUNT_ONLY';
      if (!isCombined && (field === 'diesel_ltr' || field === 'diesel_rate')) {
        const l = parseFloat(field === 'diesel_ltr' ? value : next.diesel_ltr) || 0;
        const r = parseFloat(field === 'diesel_rate' ? value : next.diesel_rate) || 0;
        if (l > 0 && r > 0) {
          next.amount = Math.round(l * r * 100) / 100;
        }
      }
      if (field === 'entry_mode' && value === 'COMBINED_AMOUNT_ONLY') {
        next.diesel_ltr = '';
        next.diesel_rate = '';
      }
      updated[idx] = next;
      return { ...prev, fuel_entries: updated };
    });
  };

  // Toggle Paid By ('Company' | 'Market Owner') for Market Hire deduction tracking
  const toggleExpensePaidBy = (key) => {
    setFormData(prev => {
      const cur = prev.expense_paid_by?.[key] || 'Company';
      return {
        ...prev,
        expense_paid_by: {
          ...(prev.expense_paid_by || {}),
          [key]: cur === 'Company' ? 'Market Owner' : 'Company',
        },
      };
    });
  };

  // Payment Mode / Office / Yard setters for incidental & advance expenses
  const setExpensePaymentMode = (key, mode) => {
    setFormData(prev => ({
      ...prev,
      expense_payment_modes: {
        ...(prev.expense_payment_modes || {}),
        [key]: mode,
      },
      ...(mode === 'Cash' && !prev.expense_offices?.[key] && prev.dispatch_office
        ? { expense_offices: { ...(prev.expense_offices || {}), [key]: prev.dispatch_office } }
        : {}),
    }));
  };

  const setExpenseOffice = (key, officeId) => {
    setFormData(prev => ({
      ...prev,
      expense_offices: {
        ...(prev.expense_offices || {}),
        [key]: officeId,
      },
    }));
  };

  const setExpenseYard = (key, yardId) => {
    const locObj = locations.find(l => l._id === yardId);
    setFormData(prev => ({
      ...prev,
      expense_yard_ids: {
        ...(prev.expense_yard_ids || {}),
        [key]: yardId,
      },
      expense_yards: {
        ...(prev.expense_yards || {}),
        [key]: locObj?.name || '',
      },
      ...(key === 'loading_charge' ? { loading_unloading_location: locObj?.name || prev.loading_unloading_location } : {}),
    }));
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

  // Charges Breakdown Grid Handlers (Master-linked + Yard PD + Office Cash)
  const handleAddCharge = () => {
    setFormData(prev => ({
      ...prev,
      charges_breakdown: [
        ...prev.charges_breakdown,
        {
          category: 'Port / Handling',
          charge_type: '',
          bill_amt: 0,
          advance: 0,
          amount: 0,
          rcm: false,
          cash_type: 'Cash',
          paid_by: 'Company',
          payment_mode: 'Cash',
          yard_id: '',
          yard_name: '',
          paid_office: prev.dispatch_office || '',
          paid_office_name: prev.dispatch_office_name || '',
          remarks: '',
        }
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

  const handleSelectChargeHead = (index, headIdOrName) => {
    const matched = expenseHeads.find(h => h._id === headIdOrName || h.name === headIdOrName);
    setFormData(prev => {
      const updated = [...prev.charges_breakdown];
      const cur = updated[index] || {};
      if (matched) {
        updated[index] = {
          ...cur,
          charge_type: matched.name,
          category: matched.charge_category || cur.category || 'Port / Handling',
          payment_mode: matched.default_payment_mode || cur.payment_mode || 'Cash',
          cash_type: matched.default_payment_mode || cur.payment_mode || 'Cash',
          amount: Number(cur.amount) > 0 ? cur.amount : (Number(matched.default_amount) || 0),
        };
      } else {
        updated[index] = { ...cur, charge_type: headIdOrName };
      }
      return { ...prev, charges_breakdown: updated };
    });
  };

  const handleChargeChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...prev.charges_breakdown];
      const next = { ...updated[index], [field]: value };
      if (field === 'yard_id') {
        const yObj = locations.find(l => l._id === value);
        next.yard_name = yObj?.name || '';
      }
      if (field === 'paid_office') {
        const oObj = offices.find(o => o._id === value);
        next.paid_office_name = oObj?.name || '';
      }
      if (field === 'payment_mode') {
        next.cash_type = value;
      }
      if (field === 'bill_amt' || field === 'advance') {
        const b = parseFloat(field === 'bill_amt' ? value : next.bill_amt) || 0;
        const a = parseFloat(field === 'advance' ? value : next.advance) || 0;
        next.amount = Math.max(0, Math.round((b - a) * 100) / 100);
      }
      updated[index] = next;
      return { ...prev, charges_breakdown: updated };
    });
  };

  // Filtered bookings for Searchable Booking Selector (Booking No / Container No / Customer / Job No)
  const filteredBookingsForPicker = useMemo(() => {
    const q = bookingSearchQuery.trim().toLowerCase();
    if (!q) return confirmedBookings;
    return (confirmedBookings || []).filter((b) => {
      const custName = String(b.customer?.name || b.customer_name || b.consignor || '').toLowerCase();
      const bNo = String(b.booking_no || '').toLowerCase();
      const refNo = String(b.shipping_line_booking_ref_no || '').toLowerCase();
      const jobNo = String(b.job_no || '').toLowerCase();
      const entryNo = String(b.entry_no || '').toLowerCase();
      const topCont = String(b.container_no || '').toLowerCase();
      const lineContMatch = Array.isArray(b.container_lines)
        && b.container_lines.some((l) => String(l.container_no || '').toLowerCase().includes(q) || String(l.vehicle_number || '').toLowerCase().includes(q));
      return bNo.includes(q) || refNo.includes(q) || custName.includes(q) || jobNo.includes(q) || entryNo.includes(q) || topCont.includes(q) || lineContMatch;
    });
  }, [confirmedBookings, bookingSearchQuery]);

  const pendingBookingsCount = useMemo(() => {
    return (confirmedBookings || []).filter((b) =>
      Array.isArray(b.container_lines)
        ? b.container_lines.some((l) => l.allocation_status !== 'Allocated' && !l.allocated_lr)
        : true
    ).length;
  }, [confirmedBookings]);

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

  const selectedCustomerObj = useMemo(() => {
    if (formData.customer) {
      const hit = customers.find((c) => c._id === formData.customer);
      if (hit) return hit;
    }
    if (typeof selectedBooking?.customer === 'object' && selectedBooking.customer?._id) {
      return selectedBooking.customer;
    }
    return null;
  }, [formData.customer, customers, selectedBooking]);

  // Container Fulfillment Stats for Selected Booking
  const containerStats = useMemo(() => {
    if (!selectedBooking?.container_lines || !Array.isArray(selectedBooking.container_lines)) {
      return { total: 1, assigned: 0, pending: 1 };
    }
    const total = selectedBooking.container_lines.reduce((acc, l) => acc + (Number(l.quantity) || 1), 0);
    const assigned = selectedBooking.container_lines.reduce((acc, l) => {
      const isRowDone = l.allocation_status === 'Allocated' || Boolean(l.allocated_lr);
      return acc + (isRowDone ? Math.max(1, Number(l.quantity) || 1) : (Number(l.assigned_quantity) || 0));
    }, 0);
    const pending = Math.max(0, total - assigned);
    return { total, assigned, pending };
  }, [selectedBooking]);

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

  // Live KYC & Owner Compliance Check (non-blocking warning for CreateLRModal)
  // Own / Contract Own Fleet: checks statutory RC Book, Insurance, Fitness, Permit, PUC, Road Tax + Driver KYC.
  // Market / Walk-in Vehicles: checks ONLY Owner / Transporter ownership & basic Driver Contact (per client spec).
  const kycEvaluation = useMemo(() => {
    const plate = (formData.vehicle_number || '').trim().toUpperCase();
    if (!plate && !formData.vehicle) {
      return { issues: [], matchedVehicle: null, matchedDriver: null, isMarketCheck: false };
    }

    const issues = [];
    const matchedVehicle =
      vehicles.find((v) => v._id === formData.vehicle) ||
      vehicles.find((v) => (v.vehicle_number || '').trim().toUpperCase() === plate) ||
      null;

    const isMarketCheck = matchedVehicle
      ? matchedVehicle.ownership_mode === 'MARKET' || String(matchedVehicle.type || '').toLowerCase() === 'market'
      : formData.vehicle_ownership_snapshot === 'MARKET' ||
        Boolean(formData.transporter_name && !formData.transporter_name.toLowerCase().includes('own'));

    if (!matchedVehicle) {
      issues.push(`Vehicle ${plate} is NOT registered in Vehicle Master (New / Walk-in Truck)`);
      if (!formData.transporter_name?.trim() || formData.transporter_name.toLowerCase().includes('own fleet')) {
        issues.push('Vehicle Owner / Transporter details missing');
      }
    } else {
      if (!matchedVehicle.owner_company && !matchedVehicle.owner_company_name && !matchedVehicle.transporter_name && !matchedVehicle.owner_details) {
        issues.push('Vehicle Owner Company / Transporter details missing');
      }
      if (!isMarketCheck) {
        const vDocs = Array.isArray(matchedVehicle.documents) ? matchedVehicle.documents : [];
        const hasRcBook = vDocs.some(
          (d) => String(d.doc_type || '').toUpperCase() === 'RC_BOOK' && (d.file_url || d.issue_date)
        );
        if (!hasRcBook) issues.push('Vehicle RC Book KYC not uploaded');

        const now = new Date();
        const checkExp = (field, label) => {
          if (!matchedVehicle[field]) issues.push(`${label} expiry date missing`);
          else if (new Date(matchedVehicle[field]) < now) issues.push(`${label} expired`);
        };
        checkExp('insurance_expiry', 'Insurance');
        checkExp('fitness_expiry', 'Fitness Certificate');
        checkExp('permit_expiry', 'Permit');
        checkExp('puc_expiry', 'PUC');
        checkExp('tax_expiry', 'Road Tax');
      }
    }

    const matchedDriver = drivers.find((d) => d._id === formData.driver) || null;
    if (!formData.driver && !formData.driver_name?.trim()) {
      issues.push('Driver not assigned / details missing');
    } else {
      if (!formData.driver_mobile?.trim()) issues.push('Driver Mobile missing');
      if (!isMarketCheck) {
        if (!formData.driver_license?.trim()) issues.push('Driver Licence (DL) number missing');
        if (matchedDriver) {
          if (!matchedDriver.aadhaar_number?.trim()) issues.push('Driver Aadhaar Card KYC missing');
          if (!matchedDriver.pan_number?.trim()) issues.push('Driver PAN Card KYC missing');
          if (!matchedDriver.bank_account_no?.trim()) issues.push('Driver Bank Account details missing');
          if (matchedDriver.licence_expiry && new Date(matchedDriver.licence_expiry) < new Date()) {
            issues.push('Driver Licence expired');
          }
        }
      }
    }

    return { issues, matchedVehicle, matchedDriver, isMarketCheck };
  }, [formData.vehicle, formData.vehicle_number, formData.vehicle_ownership_snapshot, formData.transporter_name, formData.driver, formData.driver_name, formData.driver_mobile, formData.driver_license, vehicles, drivers]);

  // Submit Handler (opens Red KYC confirmation popup when incomplete unless bypassed)
  const handleSubmit = async (e, saveAndAddNext = false, bypassKycPopup = false) => {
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
    const negFields = [
      ['Truck Freight', formData.truck_freight],
      ['Market Hire Charge', formData.hire_charge],
      ['Driver Advance', formData.driver_advance],
      ['Payload Capacity', formData.payload_capacity],
      ['Tare Weight', formData.tare_weight],
      ['Actual Weight', formData.actual_weight],
    ];
    for (const [label, val] of negFields) {
      if (val !== '' && val !== undefined && val !== null && Number(val) < 0) {
        setError(`${label} cannot be negative.`);
        return;
      }
    }
    if ((parseFloat(formData.payload_capacity) || 0) > 0 && (parseFloat(formData.actual_weight) || 0) > (parseFloat(formData.payload_capacity) || 0)) {
      setError(`Actual Cargo Weight (${formData.actual_weight} MT) cannot exceed Container Payload Capacity (${formData.payload_capacity} MT).`);
      return;
    }

    if (!bypassKycPopup && kycEvaluation.issues.length > 0) {
      setKycAlertModal({ open: true, saveAndAddNext });
      return;
    }
    setKycAlertModal({ open: false, saveAndAddNext: false });
    const isLooseLR =
      formData.book_type === 'Loose Cargo' ||
      formData.container_size === 'Loose';
    const rawContNo = isLooseLR ? '' : (formData.container_no || '').trim().toUpperCase();
    if (rawContNo) {
      const cCheck = validateContainerFormat(rawContNo);
      if (!cCheck.isValid) {
        setError(`Invalid Container Number: ${cCheck.error}`);
        return;
      }
    } else if (!isLooseLR && formData.container_allocation_status !== 'Pending') {
      setError('Container Number is required (4 letters + 7 digits, e.g. ABCD1234567). Change Allocation Status to "Pending" if container number is awaited.');
      return;
    }
    if (isMarketVehicle) {
      const effectiveHire = parseFloat(formData.hire_charge) || parseFloat(formData.truck_freight) || 0;
      if (effectiveHire <= 0) {
        setError('Market Vehicle Hire / Freight Amount (₹) is required.');
        return;
      }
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
        lr_entry_no: (formData.lr_entry_no || '').trim().toUpperCase(),
        booking_container_line_id: formData.booking_container_line_id || null,
        shipping_line: formData.shipping_line || null,
        consignor_id: formData.consignor_id || null,
        consignee_id: formData.consignee_id || null,
        billing_party: formData.billing_party || null,
        vehicle: formData.vehicle || null,
        driver: formData.driver || null,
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
        container_allocation_status: isLooseLR ? 'Allocated' : (rawContNo ? 'Allocated' : 'Pending'),
        container_category: formData.container_category || 'IMP',
        container_status: (formData.container_category || 'IMP') === 'EX' ? 'Empty' : (formData.container_status || 'Loaded'),
        payload_capacity: parseFloat(formData.payload_capacity) || 0,
        tare_weight: parseFloat(formData.tare_weight) || 0,
        seal_no: slSealTrimmed,
        shipping_line_seal_no: slSealTrimmed,
        e_seal_no: eSealTrimmed,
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
        job_no: (formData.job_no || '').trim().toUpperCase(),
        driver_licence_number: formData.driver_license || formData.driver_licence_number || '',
        driver_license: formData.driver_license || formData.driver_licence_number || '',
        driver_licence_expiry: formData.driver_licence_expiry || null,
        driver_pilot_name: (formData.driver_pilot_name || '').trim(),
        driver_pilot_mobile: (formData.driver_pilot_mobile || '').trim(),
        kyc_override: true,
        truck_freight: isMarketVehicle ? (parseFloat(formData.truck_freight) || parseFloat(formData.hire_charge) || 0) : (parseFloat(formData.truck_freight) || 0),
        freight_amount: isMarketVehicle ? (parseFloat(formData.freight_amount) || parseFloat(formData.hire_charge) || parseFloat(formData.truck_freight) || 0) : (parseFloat(formData.truck_freight) || 0),
        dispatch_office: formData.dispatch_office || null,
        dispatch_office_name: formData.dispatch_office_name || '',
        vehicle_ownership_snapshot: formData.vehicle_ownership_snapshot || (isMarketVehicle ? 'MARKET' : 'OWN'),
        driver_advance: parseFloat(formData.driver_advance) || 0,
        kick_off_money: parseFloat(formData.driver_advance) || 0,
        diesel_ltr: calculatedDieselLtr || parseFloat(formData.diesel_ltr) || 0,
        diesel_rate: calculatedDieselLtr > 0 ? Math.round((calculatedDiesel / calculatedDieselLtr) * 100) / 100 : (parseFloat(formData.diesel_rate) || 0),
        diesel_amount: calculatedDiesel || parseFloat(formData.diesel_amount) || 0,
        fuel_expense: calculatedDiesel || parseFloat(formData.diesel_amount) || 0,
        fuel_entries: (Array.isArray(formData.fuel_entries) ? formData.fuel_entries : [])
          .filter(fe => (fe.pump_name || '').trim() || (fe.diesel_slip_no || '').trim() || (parseFloat(fe.diesel_ltr) || 0) > 0 || (parseFloat(fe.amount) || 0) > 0)
          .map(fe => {
            const isCombined = fe.entry_mode === 'COMBINED_AMOUNT_ONLY';
            const fLtr = isCombined ? (parseFloat(fe.diesel_ltr) || 0) : (parseFloat(fe.diesel_ltr) || 0);
            const fRate = isCombined ? (parseFloat(fe.diesel_rate) || 0) : (parseFloat(fe.diesel_rate) || 0);
            return {
              fuel_pump: fe.fuel_pump || null,
              pump_name: String(fe.pump_name || '').trim(),
              entry_mode: fe.entry_mode || 'DETAILED_LTR_RATE',
              diesel_slip_no: String(fe.diesel_slip_no || '').trim().toUpperCase(),
              diesel_ltr: fLtr,
              diesel_rate: fRate,
              amount: !isCombined && fLtr > 0 && fRate > 0 ? Math.round(fLtr * fRate * 100) / 100 : (parseFloat(fe.amount) || 0),
              diesel_component_amt: parseFloat(fe.diesel_component_amt) || 0,
              cash_component_amt: parseFloat(fe.cash_component_amt) || 0,
              paid_by: ['Company', 'Market Owner', 'Driver'].includes(fe.paid_by) ? fe.paid_by : 'Company',
              payment_mode: ['Pump Credit Bill', 'Cash', 'Online / Bank'].includes(fe.payment_mode) ? fe.payment_mode : 'Pump Credit Bill',
              paid_office: fe.paid_office || formData.dispatch_office || null,
              paid_office_name: fe.paid_office_name || formData.dispatch_office_name || '',
            };
          }),
        hire_charge: isMarketVehicle ? (parseFloat(formData.hire_charge) || parseFloat(formData.truck_freight) || 0) : 0,
        expense_paid_by: formData.expense_paid_by || undefined,
        expense_payment_modes: formData.expense_payment_modes || undefined,
        expense_offices: formData.expense_offices || undefined,
        expense_yards: formData.expense_yards || undefined,
        expense_yard_ids: formData.expense_yard_ids || undefined,
        charges_breakdown: (Array.isArray(formData.charges_breakdown) ? formData.charges_breakdown : [])
          .filter(cb => (cb.charge_type || '').trim() || (parseFloat(cb.amount) || 0) > 0)
          .map(cb => ({
            category: String(cb.category || '').trim(),
            charge_type: String(cb.charge_type || '').trim(),
            bill_amt: parseFloat(cb.bill_amt) || 0,
            advance: parseFloat(cb.advance) || 0,
            amount: parseFloat(cb.amount) || 0,
            rcm: Boolean(cb.rcm),
            cash_type: String(cb.payment_mode || cb.cash_type || 'Cash'),
            paid_by: ['Company', 'Market Owner'].includes(cb.paid_by) ? cb.paid_by : 'Company',
            payment_mode: ['Cash', 'PD Account', 'Online / Bank'].includes(cb.payment_mode) ? cb.payment_mode : 'Cash',
            yard_id: cb.yard_id || null,
            yard_name: String(cb.yard_name || '').trim(),
            paid_office: cb.paid_office || formData.dispatch_office || null,
            paid_office_name: String(cb.paid_office_name || formData.dispatch_office_name || '').trim(),
            remarks: String(cb.remarks || '').trim(),
          })),
        sales_billing: formData.sales_billing?.agreed_freight_rate > 0 || formData.sales_billing?.quotation
          ? {
              ...formData.sales_billing,
              quotation: formData.sales_billing.quotation || null,
              agreed_freight_rate: parseFloat(formData.sales_billing.agreed_freight_rate) || 0,
              billable_charges_total: parseFloat(formData.sales_billing.billable_charges_total) || 0,
              total_sales_billable:
                (parseFloat(formData.sales_billing.agreed_freight_rate) || 0) +
                (parseFloat(formData.sales_billing.billable_charges_total) || 0),
            }
          : undefined,
        revision_reason: editingLR?._id ? String(formData.revision_reason || '').trim() : '',
        balance_freight: calculatedBalance,
        detention_days: parseFloat(formData.detention_days) || 0,
        detention_rate_per_day: parseFloat(formData.detention_rate_per_day) || 0,
        detention_charge: parseFloat(formData.detention_charge) || 0,
        extra_charge: parseFloat(formData.extra_charge) || 0,
        loading_charge: parseFloat(formData.loading_charge) || 0,
        loading_unloading_location: (formData.loading_unloading_location || '').trim(),
        handling_charge: parseFloat(formData.handling_charge) || 0,
        washing_charge: parseFloat(formData.washing_charge) || 0,
        weighment_charge: parseFloat(formData.weighment_charge) || 0,
        repair_charge: parseFloat(formData.repair_charge) || 0,
        kb_amount: parseFloat(formData.kb_amount) || 0,
        actual_weight: parseFloat(formData.actual_weight) || 0,
        cargo_weight_unit: formData.cargo_weight_unit || 'MT',
        chargeable_weight: parseFloat(formData.chargeable_weight) || 0,
        max_gross_weight: parseFloat(formData.max_gross_weight) || 0,
        loose_length: formData.loose_length !== '' && formData.loose_length !== null ? parseFloat(formData.loose_length) : null,
        loose_width: formData.loose_width !== '' && formData.loose_width !== null ? parseFloat(formData.loose_width) : null,
        loose_height: formData.loose_height !== '' && formData.loose_height !== null ? parseFloat(formData.loose_height) : null,
        loose_dim_unit: formData.loose_dim_unit || 'ft',
        pallets_count: parseInt(formData.pallets_count, 10) || 0,
        declared_value: parseFloat(formData.declared_value) || 0,
        vehicle_type: isMarketVehicle ? 'Market' : 'Own',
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
        const baseEntryNo = (payload.lr_entry_no || '').trim().toUpperCase();
        const repoRes = await bookingService.addLRToBooking(formData.booking, {
          ...payload,
          lr_no: baseNo ? `${baseNo}-R` : '',
          lr_entry_no: baseEntryNo ? `${baseEntryNo}-R` : '',
          lr_stage: 'Repositioning LR',
          lr_category: payload.lr_category || 'Shifter LR',
          container_category: 'EX',
          container_status: 'Empty',
          from_location: isImportOp ? s3 : s1,
          to_location: isImportOp ? s4 : (s2 || s3),
          remarks: `${payload.remarks ? `${payload.remarks} • ` : ''}Repositioning LR (Leg 1)`,
        });
        const repoObj = repoRes?.data || repoRes;
        if (onLRCreated) onLRCreated(repoObj);

        const finalRes = await bookingService.addLRToBooking(formData.booking, {
          ...payload,
          lr_no: baseNo || '',
          lr_entry_no: baseEntryNo || '',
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
        // Refresh booking snapshot so the just-dispatched container shows locked immediately
        if (formData.booking) {
          bookingService.getBookingById(formData.booking).then((bRes) => {
            const refreshedB = bRes?.data || bRes;
            if (refreshedB?._id) {
              setSelectedBooking(refreshedB);
              setConfirmedBookings((prev) => prev.map((x) => (x._id === refreshedB._id ? refreshedB : x)));
            }
          }).catch(() => {});
        }

        // Reset trip-specific fields for next truck while keeping booking
        setFormData(prev => ({
          ...prev,
          lr_no: nextLrVal,
          lr_entry_no: '',
          booking_container_line_id: '',
          vehicle: '',
          vehicle_number: '',
          driver: '',
          driver_name: '',
          driver_mobile: '',
          driver_license: '',
          driver_pilot_name: '',
          driver_pilot_mobile: '',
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
          fuel_entries: [
            {
              fuel_pump: '',
              pump_name: '',
              entry_mode: 'DETAILED_LTR_RATE',
              diesel_slip_no: '',
              diesel_ltr: '',
              diesel_rate: '',
              amount: 0,
              diesel_component_amt: '',
              cash_component_amt: '',
              paid_by: 'Company',
              payment_mode: 'Pump Credit Bill',
              paid_office: prev.dispatch_office || '',
              paid_office_name: prev.dispatch_office_name || '',
            }
          ],
          hire_charge: '',
          balance_freight: '',
          detention_days: '',
          detention_rate_per_day: '',
          detention_charge: '',
          extra_charge: '',
          loading_charge: '',
          loading_unloading_location: '',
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
      if (!isOpen || kycAlertModal.open || isQuickVehicleModalOpen || isQuickDriverModalOpen || Boolean(portQuickTarget) || showConsignorModal || showFuelPumpModal || showChargeHeadModal) return;
      if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit(null, false);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, kycAlertModal.open, isQuickVehicleModalOpen, isQuickDriverModalOpen, portQuickTarget, showConsignorModal, formData]);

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
                {(formData.lr_entry_no || nextLrEntryPreview) && (
                  <span
                    className="console-finyear-badge font-mono"
                    style={{ background: '#ECFDF5', color: '#065F46', borderColor: '#A7F3D0', fontWeight: 800 }}
                    title="Independent LR Entry Serial (counts LR dispatches separately from Booking Entry No)"
                  >
                    LR ENTRY #: {formData.lr_entry_no || nextLrEntryPreview}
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
                <span className="header-calc-lbl">{isMarketVehicle ? 'Hire' : 'Fleet Mode'}</span>
                <span className="header-calc-val font-mono font-bold">
                  {isMarketVehicle
                    ? `₹${(parseFloat(formData.hire_charge) || parseFloat(formData.truck_freight) || 0).toLocaleString('en-IN')}`
                    : formData.vehicle_ownership_snapshot === 'CONTRACT_OWN'
                      ? 'CONTRACT'
                      : 'OWN'}
                </span>
              </div>
              <div className="header-calc-sep">•</div>
              <div className="header-calc-item">
                <span className="header-calc-lbl">Adv</span>
                <span className="header-calc-val font-mono font-bold">
                  ₹{(parseFloat(formData.driver_advance) || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="header-calc-sep">•</div>
              <div className="header-calc-item">
                <span className="header-calc-lbl">Fuel ({calculatedDieselLtr || 0}L)</span>
                <span className="header-calc-val font-mono font-bold font-orange">
                  ₹{calculatedDiesel.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="header-calc-sep">=</div>
              <div className="header-calc-item balance-pill is-positive" style={{ background: '#F0FDF4', borderColor: '#86EFAC' }}>
                <span className="header-calc-lbl">{isMarketVehicle ? 'Owner Net' : 'Trip Cost'}</span>
                <span className="header-calc-val font-mono font-bold">
                  ₹{(isMarketVehicle ? marketSettlement.netPayableToOwner : calculatedActualTripCost).toLocaleString('en-IN')}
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

            {/* ── QUICK FIELD LEGEND & WORKFLOW STRIP ── */}
            <div className="lr-legend-bar">
              <div className="lr-legend-items">
                <span className="lr-legend-item">
                  <span className="lr-legend-swatch" style={{ background: '#EA580C' }} />
                  <span><strong>Req *</strong> Mandatory Manual Entry</span>
                </span>
                <span className="lr-legend-item">
                  <span className="lr-legend-swatch" style={{ background: '#BAE6FD', border: '1px solid #0284C7' }} />
                  <span><strong>From Booking</strong> Auto-Fetched</span>
                </span>
                <span className="lr-legend-item">
                  <span className="lr-legend-swatch" style={{ background: '#A7F3D0', border: '1px solid #059669' }} />
                  <span><strong>Auto / Calc</strong> System Generated</span>
                </span>
                <span className="lr-legend-item">
                  <span className="lr-legend-swatch" style={{ background: '#FAFBFD', border: '1px dashed #94A3B8' }} />
                  <span><strong>Opt</strong> Optional Field</span>
                </span>
              </div>
              <span style={{ color: '#0369A1', fontWeight: 750 }}>
                1. Pick Booking &amp; Container → 2. Truck &amp; Driver → 3. Route &amp; Cargo → 4. Fuel &amp; Expenses
              </span>
            </div>

            {/* ── BOOKING LINKER CARD ── */}
            <div className="form-section-card console-card sec-amber">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-amber">
                    <Package size={11} />
                    <span>REF</span>
                  </span>
                  <span>Linked Booking Order <FieldHelp text={FIELD_HELP.lr.booking} /></span>
                  <span className="req">*</span>
                </div>

                {selectedBooking && (() => {
                  const valExp = (() => {
                    if (!selectedBooking.booking_validation_date) return null;
                    const vd = new Date(selectedBooking.booking_validation_date);
                    if (isNaN(vd.getTime())) return null;
                    const eod = new Date(vd);
                    eod.setHours(23, 59, 59, 999);
                    return {
                      expired: eod.getTime() < Date.now(),
                      fmt: vd.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
                    };
                  })();
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {valExp?.expired && (
                        <span
                          className="font-mono"
                          style={{
                            background: '#FEF2F2',
                            color: '#DC2626',
                            border: '1px solid #FECACA',
                            padding: '2px 8px',
                            borderRadius: '5px',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                          }}
                          title="Booking Validation Date passed — Booking remains dispatchable until all LRs close"
                        >
                          ⚠ Validity Expired ({valExp.fmt})
                        </span>
                      )}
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
                  );
                })()}
              </div>

              <div className="console-grid-3">
                <div className="form-field-group" style={{ position: 'relative' }}>
                  <div className="lr-field-label-row">
                    <label className="form-label mb-0">
                      Search &amp; Select Booking <span className="req">*</span>{' '}
                      <FieldHelp text={FIELD_HELP.lr.booking} />
                    </label>
                    <span
                      className="lr-tag lr-tag-booking"
                      title="Active Confirmed Bookings in Company • Bookings with Pending Containers"
                    >
                      {confirmedBookings.length} Total • {pendingBookingsCount} Pending
                    </span>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', pointerEvents: 'none' }} />
                    <input
                      type="text"
                      className="form-input font-mono font-bold lr-field-manual-req"
                      style={{ paddingLeft: '30px', paddingRight: '28px', background: selectedBooking && !isBookingDropdownOpen ? '#EFF6FF' : '#FFFFFF' }}
                      value={
                        isBookingDropdownOpen
                          ? bookingSearchQuery
                          : selectedBooking
                            ? `${selectedBooking.shipping_line_booking_ref_no || selectedBooking.booking_no} — ${selectedBooking.customer?.name || selectedBooking.customer_name || 'Customer'}`
                            : bookingSearchQuery
                      }
                      onFocus={() => {
                        setBookingSearchQuery('');
                        setIsCustomerPickerOpen(false);
                        setIsBookingDropdownOpen(true);
                      }}
                      onClick={() => {
                        setBookingSearchQuery('');
                        setIsCustomerPickerOpen(false);
                        setIsBookingDropdownOpen(true);
                      }}
                      onChange={e => {
                        setBookingSearchQuery(e.target.value);
                        setIsCustomerPickerOpen(false);
                        setIsBookingDropdownOpen(true);
                      }}
                      placeholder={`Click to pick (${confirmedBookings.length} Bookings) or search...`}
                      required={!formData.booking}
                    />
                    {!editingLR && (
                      <button
                        type="button"
                        onClick={() => {
                          setBookingSearchQuery('');
                          setIsCustomerPickerOpen(false);
                          setIsBookingDropdownOpen(prev => !prev);
                        }}
                        style={{
                          position: 'absolute',
                          right: '6px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          border: 'none',
                          background: 'transparent',
                          color: '#64748B',
                          cursor: 'pointer',
                          padding: '2px',
                        }}
                        title="Toggle Bookings List"
                      >
                        <ChevronDown size={14} />
                      </button>
                    )}

                    {isBookingDropdownOpen && (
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
                          maxHeight: '280px',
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
                            {dropdownsLoading
                              ? 'Loading Bookings...'
                              : `Showing ${filteredBookingsForPicker.length} of ${confirmedBookings.length} Bookings (${pendingBookingsCount} Pending)`}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => setShowAllCompaniesBookings((v) => !v)}
                              style={{
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid #93C5FD',
                                background: showAllCompaniesBookings ? '#2563EB' : '#FFFFFF',
                                color: showAllCompaniesBookings ? '#FFFFFF' : '#1D4ED8',
                                cursor: 'pointer',
                              }}
                              title="Toggle between Active Company Bookings and All Companies Bookings"
                            >
                              {showAllCompaniesBookings ? 'All Co.' : 'This Co.'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsBookingDropdownOpen(false)}
                              style={{ fontSize: '0.67rem', fontWeight: 800, color: '#475569', border: 'none', background: 'transparent', cursor: 'pointer' }}
                            >
                              ✕ Close
                            </button>
                          </div>
                        </div>
                        {filteredBookingsForPicker.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: '0.75rem', color: '#64748B' }}>
                            {dropdownsLoading ? 'Loading bookings...' : 'No matching bookings found in this company.'}
                            {!dropdownsLoading && !showAllCompaniesBookings && (
                              <button
                                type="button"
                                onClick={() => setShowAllCompaniesBookings(true)}
                                style={{
                                  marginLeft: '6px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#1D4ED8',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  textDecoration: 'underline',
                                }}
                              >
                                Check All Companies
                              </button>
                            )}
                          </div>
                        ) : (
                          filteredBookingsForPicker.map((b) => {
                            const bConts = (b.container_lines || []).map((l) => l.container_no).filter(Boolean);
                            const totalCnt = (b.container_lines || []).length;
                            const pendingCnt = (b.container_lines || []).filter(
                              (l) => l.allocation_status !== 'Allocated' && !l.allocated_lr
                            ).length;
                            const isValExpired = (() => {
                              if (!b.booking_validation_date) return false;
                              const eod = new Date(b.booking_validation_date);
                              eod.setHours(23, 59, 59, 999);
                              return eod.getTime() < Date.now();
                            })();
                            return (
                              <button
                                key={b._id}
                                type="button"
                                onClick={() => handleSelectBooking(b)}
                                style={{
                                  width: '100%',
                                  textAlign: 'left',
                                  padding: '8px 10px',
                                  border: 'none',
                                  borderBottom: '1px solid #F1F5F9',
                                  background: formData.booking === b._id ? '#EFF6FF' : '#FFFFFF',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', gap: '6px' }}>
                                  <span className="font-mono font-bold" style={{ color: '#0F172A' }}>
                                    {b.shipping_line_booking_ref_no || b.booking_no}{' '}
                                    <span style={{ color: '#64748B', fontWeight: 600 }}>({b.booking_no}{b.entry_no ? ` • ${b.entry_no}` : ''})</span>
                                  </span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    {b.status === 'Draft' && (
                                      <span
                                        className="font-mono"
                                        style={{
                                          fontSize: '0.6rem',
                                          fontWeight: 800,
                                          padding: '1px 5px',
                                          borderRadius: '4px',
                                          background: '#F1F5F9',
                                          color: '#475569',
                                          border: '1px solid #CBD5E1',
                                        }}
                                        title="Draft Booking (will auto-activate on LR creation)"
                                      >
                                        DRAFT
                                      </span>
                                    )}
                                    {isValExpired && (
                                      <span
                                        className="font-mono"
                                        style={{
                                          fontSize: '0.6rem',
                                          fontWeight: 800,
                                          padding: '1px 5px',
                                          borderRadius: '4px',
                                          background: '#FEF2F2',
                                          color: '#DC2626',
                                          border: '1px solid #FECACA',
                                        }}
                                        title="Booking Validity Expired — remains active until all LRs close"
                                      >
                                        ⚠ Validity Expired
                                      </span>
                                    )}
                                    <span
                                      className="font-mono"
                                      style={{
                                        fontSize: '0.65rem',
                                        fontWeight: 800,
                                        padding: '1px 6px',
                                        borderRadius: '4px',
                                        background: pendingCnt > 0 ? '#FEF3C7' : '#DCFCE7',
                                        color: pendingCnt > 0 ? '#B45309' : '#15803D',
                                      }}
                                    >
                                      {pendingCnt > 0 ? `${pendingCnt}/${totalCnt} Pending` : `All ${totalCnt} Dispatched`}
                                    </span>
                                  </div>
                                </div>
                                <div style={{ fontSize: '0.71rem', color: '#334155', fontWeight: 700 }}>
                                  {b.customer?.name || b.customer_name || 'Customer'} • {b.shipping_line?.name || 'Line'}
                                  {b.operation_type ? ` • ${b.operation_type}` : ''}
                                  {b.job_no ? ` • Job: ${b.job_no}` : ''}
                                </div>
                                {(b.loaded_pickup_location || b.loaded_container_drop_location || b.port) && (
                                  <div style={{ fontSize: '0.65rem', color: '#64748B' }}>
                                    {[b.empty_start_location, b.loaded_pickup_location, b.loaded_container_drop_location || b.port].filter(Boolean).join(' → ')}
                                  </div>
                                )}
                                {bConts.length > 0 && (
                                  <div className="font-mono" style={{ fontSize: '0.66rem', color: '#0369A1' }}>
                                    Boxes: {bConts.slice(0, 4).join(', ')}{bConts.length > 4 ? ` +${bConts.length - 4}` : ''}
                                  </div>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="form-field-group" style={{ position: 'relative' }}>
                  <div className="lr-field-label-row">
                    <label className="form-label mb-0">
                      Customer / Shipper{' '}
                      <FieldHelp text="Main customer/shipper account for this LR (auto-filled from the selected Booking or picked manually)." />
                    </label>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      <span className="lr-tag lr-tag-booking">
                        {Math.max(masterCounts.customers || 0, customers.length)} Total
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerModalTarget('customer');
                          setIsCustomerModalOpen(true);
                        }}
                        className="btn-customer-new-badge"
                        title="Register a brand-new Customer right from LR & auto-catch its details"
                      >
                        <Plus size={10} /> New
                      </button>
                    </div>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', pointerEvents: 'none' }} />
                    <input
                      type="text"
                      className="form-input font-bold"
                      style={{ paddingLeft: '30px', paddingRight: '28px', background: selectedCustomerObj && !isCustomerPickerOpen ? '#F0F9FF' : '#FFFFFF' }}
                      value={
                        isCustomerPickerOpen
                          ? customerSearchQuery
                          : (formData.customer_name || selectedCustomerObj?.name || '')
                      }
                      onFocus={() => {
                        setCustomerSearchQuery('');
                        setIsBookingDropdownOpen(false);
                        setIsCustomerPickerOpen(true);
                      }}
                      onClick={() => {
                        setCustomerSearchQuery('');
                        setIsBookingDropdownOpen(false);
                        setIsCustomerPickerOpen(true);
                      }}
                      onChange={(e) => {
                        setCustomerSearchQuery(e.target.value);
                        setIsBookingDropdownOpen(false);
                        setIsCustomerPickerOpen(true);
                      }}
                      placeholder={`Auto from Booking / Pick (${masterCounts.customers || customers.length} Customers)`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerSearchQuery('');
                        setIsBookingDropdownOpen(false);
                        setIsCustomerPickerOpen((prev) => !prev);
                      }}
                      style={{
                        position: 'absolute',
                        right: '6px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'transparent',
                        color: '#64748B',
                        cursor: 'pointer',
                        padding: '2px',
                      }}
                      title="Show All Customers from Master"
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
                            Showing {filteredCustomersForPicker.length} of {Math.max(masterCounts.customers || 0, customers.length)} Customers
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setIsCustomerPickerOpen(false);
                                setCustomerModalTarget('customer');
                                setIsCustomerModalOpen(true);
                              }}
                              style={{
                                border: 'none',
                                background: '#2563EB',
                                color: '#FFFFFF',
                                borderRadius: '4px',
                                padding: '2px 7px',
                                fontSize: '0.63rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              + New
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsCustomerPickerOpen(false)}
                              style={{ border: 'none', background: 'transparent', color: '#475569', cursor: 'pointer', fontSize: '0.67rem', fontWeight: 800 }}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                        {filteredCustomersForPicker.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: '0.74rem', color: '#64748B' }}>
                            No matching customers found.
                          </div>
                        ) : (
                          filteredCustomersForPicker.map((cObj) => {
                            const uCnt = Array.isArray(cObj.factory_addresses) ? cObj.factory_addresses.length : 0;
                            return (
                              <button
                                key={`lr-cust-${cObj._id}`}
                                type="button"
                                onClick={() => {
                                  const linkedCnor = allUnifiedParties.find(
                                    (p) =>
                                      (p.party_roles?.is_consignor || p.party_role === 'Consignor' || p.party_role === 'Both') &&
                                      Array.isArray(p.linked_customers) &&
                                      p.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === cObj._id)
                                  );
                                  const linkedCnee = allUnifiedParties.find(
                                    (p) =>
                                      (p.party_roles?.is_consignee || p.party_role === 'Consignee' || p.party_role === 'Both') &&
                                      Array.isArray(p.linked_customers) &&
                                      p.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === cObj._id)
                                  );
                                  const refObj =
                                    typeof cObj.referred_by === 'object' && cObj.referred_by
                                      ? cObj.referred_by
                                      : customers.find((x) => x._id === cObj.referred_by);
                                  const useRefBilling = cObj.billing_mode === 'REFERRED_PARTY' && (refObj || cObj.ref_company_name || cObj.referred_by_name);
                                  const bpId = useRefBilling ? (refObj?._id || '') : (cObj.billing_party?._id || cObj.billing_party || cObj._id);
                                  const bpName = useRefBilling
                                    ? (refObj?.name || cObj.ref_company_name || cObj.referred_by_name || cObj.billing_party_name || cObj.name || '')
                                    : (cObj.billing_party_name || cObj.name || '');
                                  const bpGstin = useRefBilling ? (refObj.gstin || '') : (cObj.billing_party_gstin || cObj.gstin || '');
                                  const bpPan = useRefBilling ? (refObj.pan_no || '') : (cObj.billing_party_pan || cObj.pan_no || '');
                                  const bpAddr = useRefBilling ? (refObj.address || '') : (cObj.billing_party_address || cObj.address || '');
                                  const bpStateCode = useRefBilling ? (refObj.state_code || '') : (cObj.billing_party_state_code || cObj.state_code || '');

                                  setFormData((prev) => ({
                                    ...prev,
                                    customer: cObj._id,
                                    customer_name: cObj.name,
                                    consignor_id: linkedCnor?._id || cObj._id,
                                    consignor: linkedCnor?.name || cObj.name,
                                    consignor_address: [
                                      (linkedCnor || cObj).address,
                                      (linkedCnor || cObj).city,
                                      (linkedCnor || cObj).state,
                                      (linkedCnor || cObj).pincode,
                                    ].filter(Boolean).join(', '),
                                    consignor_city: (linkedCnor || cObj).city || '',
                                    consignor_state: (linkedCnor || cObj).state || '',
                                    consignor_gstin: (linkedCnor || cObj).gstin || '',
                                    consignor_mobile: (linkedCnor || cObj).mobile || (linkedCnor || cObj).phone || '',
                                    ...(linkedCnee
                                      ? {
                                          consignee_id: linkedCnee._id,
                                          consignee: linkedCnee.name,
                                          consignee_address: [linkedCnee.address, linkedCnee.city, linkedCnee.state, linkedCnee.pincode].filter(Boolean).join(', '),
                                          consignee_city: linkedCnee.city || '',
                                          consignee_state: linkedCnee.state || '',
                                          consignee_gstin: linkedCnee.gstin || '',
                                          consignee_mobile: linkedCnee.mobile || linkedCnee.phone || '',
                                        }
                                      : {}),
                                    billing_mode: cObj.billing_mode || 'DIRECT',
                                    billing_party: bpId,
                                    billing_party_name: bpName,
                                    billing_party_gstin: bpGstin,
                                    billing_party_pan: bpPan,
                                    billing_party_address: bpAddr,
                                    billing_party_state_code: bpStateCode,
                                  }));
                                  setCustomerSearchQuery('');
                                  setIsCustomerPickerOpen(false);
                                }}
                                style={{
                                  width: '100%',
                                  textAlign: 'left',
                                  padding: '7px 10px',
                                  border: 'none',
                                  borderBottom: '1px solid #F1F5F9',
                                  background: formData.customer === cObj._id ? '#EFF6FF' : '#FFFFFF',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>{cObj.name}</span>
                                  <span className="font-mono" style={{ fontSize: '0.62rem', fontWeight: 700, color: '#1D4ED8' }}>
                                    {cObj.code || cObj.customer_category || 'CUST'}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.66rem', color: '#475569' }}>
                                  {[
                                    cObj.gstin ? `GST: ${cObj.gstin}` : 'No GSTIN',
                                    cObj.city || '',
                                    cObj.phone || cObj.contact_no ? `Mob: ${cObj.phone || cObj.contact_no}` : '',
                                    uCnt > 0 ? `${uCnt} Units` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label"><span>Booking No (Line Ref) <FieldHelp title="Booking Reference" text={FIELD_HELP.lr.booking} /></span></label>
                    <span className="lr-tag lr-tag-booking">Booking</span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono font-bold lr-field-booking"
                    value={formData.shipping_line_booking_ref_no || selectedBooking?.booking_no || ''}
                    readOnly
                    placeholder="Auto-populated from Booking"
                  />
                </div>
              </div>

              {/* ── COMPLETE BOOKING & CUSTOMER MASTER DETAILS SNAPSHOT ── */}
              {(selectedBooking || selectedCustomerObj) && (
                <div
                  style={{
                    marginTop: '8px',
                    padding: '7px 11px',
                    background: '#F0F9FF',
                    border: '1px solid #BAE6FD',
                    borderRadius: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '0.69rem',
                  }}
                >
                  {selectedBooking && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      <strong style={{ color: '#0369A1', fontSize: '0.7rem' }}>Booking Snapshot:</strong>
                      <span className="font-mono" style={{ background: '#FFFFFF', border: '1px solid #BAE6FD', padding: '1px 6px', borderRadius: '4px', fontWeight: 800, color: '#0F172A' }}>
                        {selectedBooking.booking_no}{selectedBooking.entry_no ? ` • Entry: ${selectedBooking.entry_no}` : ''}
                      </span>
                      {selectedBooking.shipping_line?.name && (
                        <span style={{ background: '#FFFFFF', border: '1px solid #BAE6FD', padding: '1px 6px', borderRadius: '4px', fontWeight: 700, color: '#1E3A8A' }}>
                          Line: {selectedBooking.shipping_line.name}
                        </span>
                      )}
                      {selectedBooking.booking_date && (
                        <span className="font-mono" style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Bk Dt: {new Date(selectedBooking.booking_date).toLocaleDateString('en-IN')}
                        </span>
                      )}
                      {selectedBooking.booking_validation_date && (
                        <span className="font-mono" style={{ background: '#FFFBEB', border: '1px solid #FDE68A', padding: '1px 6px', borderRadius: '4px', fontWeight: 700, color: '#92400E' }}>
                          Valid Till: {new Date(selectedBooking.booking_validation_date).toLocaleDateString('en-IN')}
                        </span>
                      )}
                      {(selectedBooking.vessel_name || selectedBooking.voyage_no) && (
                        <span style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Vessel: {[selectedBooking.vessel_name, selectedBooking.voyage_no].filter(Boolean).join(' / ')}
                        </span>
                      )}
                    </div>
                  )}

                  {selectedCustomerObj && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', color: '#334155', fontWeight: 650 }}>
                      <strong style={{ color: '#1E40AF', fontSize: '0.7rem' }}>Customer Master:</strong>
                      <span>{selectedCustomerObj.name}</span>
                      {selectedCustomerObj.code && <span className="font-mono">[{selectedCustomerObj.code}]</span>}
                      {selectedCustomerObj.gstin && (
                        <span className="font-mono" style={{ background: '#ECFDF5', color: '#065F46', padding: '1px 6px', borderRadius: '4px', fontWeight: 800 }}>
                          GSTIN: {selectedCustomerObj.gstin}
                        </span>
                      )}
                      {selectedCustomerObj.pan_no && <span className="font-mono">• PAN: {selectedCustomerObj.pan_no}</span>}
                      {(selectedCustomerObj.phone || selectedCustomerObj.contact_no) && (
                        <span>• Mob: {selectedCustomerObj.phone || selectedCustomerObj.contact_no}</span>
                      )}
                      {(selectedCustomerObj.address || selectedCustomerObj.city) && (
                        <span>• {[selectedCustomerObj.address, selectedCustomerObj.city, selectedCustomerObj.state].filter(Boolean).join(', ')}</span>
                      )}
                      {Array.isArray(selectedCustomerObj.factory_addresses) && selectedCustomerObj.factory_addresses.length > 0 && (
                        <span style={{ color: '#15803D', fontWeight: 800 }}>
                          • {selectedCustomerObj.factory_addresses.length} Factory Units
                        </span>
                      )}
                      {(selectedCustomerObj.ref_company_name || selectedCustomerObj.referred_by?.name) && (
                        <span style={{ color: '#6B21A8', fontWeight: 800 }}>
                          • Ref: {selectedCustomerObj.ref_company_name || selectedCustomerObj.referred_by?.name}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ── BOOKING PHYSICAL CONTAINER PICKER (PENDING SELECTABLE / ALLOCATED LOCKED) ── */}
              {selectedBooking && Array.isArray(selectedBooking.container_lines) && selectedBooking.container_lines.length > 0 && (
                <div
                  style={{
                    marginTop: '8px',
                    padding: '8px 10px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase' }}>
                      Pick Container from Booking ({selectedBooking.container_lines.length} Units Total • {containerStats.pending} Pending / {containerStats.assigned} Dispatched)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {selectedBooking.container_lines.length > 4 && (
                        <input
                          type="text"
                          className="form-input font-mono"
                          style={{ height: '26px', minHeight: '26px', width: '185px', fontSize: '0.7rem', padding: '2px 8px' }}
                          value={containerLineSearch}
                          onChange={e => setContainerLineSearch(e.target.value)}
                          placeholder="Filter box / truck #..."
                        />
                      )}
                      {formData.booking_container_line_id && (
                        <span className="font-mono" style={{ fontSize: '0.67rem', fontWeight: 800, color: '#059669' }}>
                          ✓ Container Row Linked
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxHeight: '175px', overflowY: 'auto' }}>
                    {selectedBooking.container_lines
                      .map((line, lIdx) => ({ line, lIdx }))
                      .filter(({ line }) => {
                        const cq = containerLineSearch.trim().toLowerCase();
                        if (!cq) return true;
                        return [line.container_no, line.vehicle_number, line.container_size, line.container_type]
                          .filter(Boolean)
                          .join(' ')
                          .toLowerCase()
                          .includes(cq);
                      })
                      .map(({ line, lIdx }) => {
                      const isLockedDispatched =
                        (line.allocation_status === 'Allocated' || Boolean(line.allocated_lr)) &&
                        (!editingLR?._id || String(line.allocated_lr || '') !== String(editingLR._id));
                      const isSelected = Boolean(line._id) && String(formData.booking_container_line_id) === String(line._id);
                      const vDt = line.container_validity_date
                        ? new Date(line.container_validity_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                        : '';
                      const looseDimText =
                        line.container_size === 'Loose' && (line.loose_length || line.loose_width || line.loose_height)
                          ? ` • ${line.loose_length || 0}×${line.loose_width || 0}×${line.loose_height || 0} ${line.loose_dim_unit || 'ft'}`
                          : '';
                      return (
                        <button
                          key={line._id || `pick-${lIdx}`}
                          type="button"
                          disabled={isLockedDispatched}
                          onClick={() => handlePickBookingContainerRow(line)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '7px',
                            border: isSelected
                              ? '2px solid #2563EB'
                              : isLockedDispatched
                                ? '1px solid #A7F3D0'
                                : '1px solid #CBD5E1',
                            background: isSelected
                              ? '#EFF6FF'
                              : isLockedDispatched
                                ? '#F0FDF4'
                                : '#FFFFFF',
                            opacity: isLockedDispatched ? 0.72 : 1,
                            cursor: isLockedDispatched ? 'not-allowed' : 'pointer',
                            textAlign: 'left',
                            minWidth: '185px',
                          }}
                          title={
                            isLockedDispatched
                              ? `Locked — Already dispatched on LR #${line.allocated_lr_no || ''}`
                              : 'Click to populate this container, weight, loose dimensions & vehicle into LR'
                          }
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                            <span className="font-mono font-bold" style={{ fontSize: '0.73rem', color: '#0F172A' }}>
                              #{lIdx + 1}{' '}
                              {line.container_size === 'Loose'
                                ? 'LOOSE'
                                : (line.container_no || 'Box Pending')}
                            </span>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: '4px',
                                background: isLockedDispatched ? '#DCFCE7' : isSelected ? '#DBEAFE' : '#FEF3C7',
                                color: isLockedDispatched ? '#15803D' : isSelected ? '#1D4ED8' : '#B45309',
                              }}
                            >
                              {isLockedDispatched
                                ? `🔒 ${line.allocated_lr_no || 'Done'}`
                                : isSelected
                                  ? 'Selected'
                                  : line.repositioning_lr_no
                                    ? `⏳ Repo: ${line.repositioning_lr_no}`
                                    : 'Pending'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.66rem', color: '#475569', marginTop: '2px' }}>
                            {line.container_size} {line.container_type}
                            {line.cargo_weight ? ` • ${line.cargo_weight} ${line.cargo_weight_unit || 'MT'}` : ''}
                            {looseDimText}
                            {line.vehicle_number ? ` • 🚛 ${line.vehicle_number}` : ''}
                            {vDt ? ` • Val: ${vDt}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>

            {/* ══════════════ 1. MOVEMENT, FLEET & TRANSIT ROUTE ══════════════ */}
            <div className="form-section-card console-card section-movement sec-blue">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-blue">
                    <Truck size={11} />
                    <span>01</span>
                  </span>
                  <span>Movement, Fleet &amp; Transit Route <FieldHelp text="Assign the LR number, vehicle, driver, and 4-stage pickup/drop route for this dispatch." /></span>
                </div>
              </div>

              {/* Row 1: Document Serial, Dates & Container Status (8 columns) */}
              {/* Sub-Row 1A: LR Identity & Booking Classification (6 columns) */}
              <div className="console-grid-6">
                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="LR / Bilty Document Number">
                      LR No / Bilty #{(editingLR || manualLrOverride) && <span className="req">*</span>}{' '}
                      <FieldHelp text={FIELD_HELP.lr.lrNo} />
                    </label>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      {!editingLR && !manualLrOverride && (
                        <span className="lr-tag lr-tag-auto">Auto</span>
                      )}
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
                            fontSize: '0.62rem',
                            fontWeight: 750,
                            padding: '1px 5px',
                            borderRadius: '4px',
                            border: '1px solid #CBD5E1',
                            background: manualLrOverride ? '#FEF3C7' : '#F8FAFC',
                            color: manualLrOverride ? '#92400E' : '#475569',
                            cursor: 'pointer',
                            lineHeight: 1.2,
                          }}
                          title={
                            manualLrOverride
                              ? 'Switch back to Automatic Concurrency-Safe LR Numbering'
                              : 'Click to enter a manual pre-printed Bilty number'
                          }
                        >
                          {manualLrOverride ? 'Auto' : 'Manual'}
                        </button>
                      )}
                    </div>
                  </div>
                  {editingLR || manualLrOverride ? (
                    <input
                      type="text"
                      className="form-input font-mono font-bold lr-field-manual-req"
                      value={formData.lr_no}
                      onChange={e => setFormData({ ...formData, lr_no: e.target.value.toUpperCase() })}
                      placeholder={nextLrPreview ? `e.g. ${nextLrPreview}` : 'Enter Manual LR No.'}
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
                        fontSize: '0.76rem',
                      }}
                      title="Assigned atomically per Company when saved (multi-user safe)"
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {nextLrPreview ? `Next: ${nextLrPreview}` : 'Auto on Save'}
                      </span>
                      <span className="lr-tag lr-tag-auto">LIVE</span>
                    </div>
                  )}
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Independent LR Dispatch Serial">LR Entry No <FieldHelp text="Independent internal LR dispatch serial number generated automatically per company." /></label>
                    <span className="lr-tag lr-tag-auto">Auto</span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    style={{ background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46' }}
                    value={formData.lr_entry_no}
                    onChange={e => setFormData({ ...formData, lr_entry_no: e.target.value.toUpperCase() })}
                    placeholder={nextLrEntryPreview ? `Auto: ${nextLrEntryPreview}` : 'Auto Serial on Save'}
                    title="Independent LR Entry Serial (counts dispatched LRs separately from Booking Entry No)"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Movement Book Type"><span>Book Type <FieldHelp title="Book Type" text={FIELD_HELP.booking.bookType} /></span></label>
                    <span className="lr-tag lr-tag-booking">Booking</span>
                  </div>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.book_type}
                    inputPlaceholder="Type book type..."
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
                      const nextCat = nextOp === 'Export' || low.includes('repositioning') ? 'EX' : 'IMP';
                      setFormData({
                        ...formData,
                        book_type: val,
                        operation_type: nextOp,
                        container_category: nextCat,
                        container_status: nextCat === 'EX' ? 'Empty' : 'Loaded',
                        commercial_doc_type: nextOp === 'Import' ? 'BE' : nextOp === 'Domestic' ? 'DOM' : 'SB',
                        ...(val === 'Loose Cargo' ? { container_allocation_status: 'Pending', container_size: 'Loose', container_no: '' } : {}),
                      });
                      if (!editingLR && (val === 'Empty Repositioning' || low.includes('repositioning'))) {
                        setSplitTwoLRs(true);
                      }
                    }}
                  >
                    <option value="Containerized">Containerized</option>
                    <option value="Loose Cargo">Loose Cargo</option>
                    <option value="Empty Repositioning">Empty Repositioning</option>
                    <option value="Domestic Cargo">Domestic Cargo</option>
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Export / Import / Domestic"><span>Operation Type <FieldHelp title="Operation Type" text={FIELD_HELP.booking.operationType} /></span></label>
                    <span className="lr-tag lr-tag-booking">Booking</span>
                  </div>
                  <select
                    className="form-select font-bold"
                    value={formData.operation_type}
                    onChange={e => {
                      const op = e.target.value;
                      const nextCat = op === 'Export' || String(formData.book_type || '').toLowerCase().includes('repositioning') ? 'EX' : 'IMP';
                      setFormData({
                        ...formData,
                        operation_type: op,
                        container_category: nextCat,
                        container_status: nextCat === 'EX' ? 'Empty' : 'Loaded',
                        commercial_doc_type: op === 'Import' ? 'BE' : op === 'Domestic' ? 'DOM' : 'SB',
                      });
                    }}
                  >
                    <option value="Export">Export (SB)</option>
                    <option value="Import">Import (BE)</option>
                    <option value="Domestic">Domestic (Inv / E-Way)</option>
                  </select>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="LR Category & Trip Stage">LR Category &amp; Stage <FieldHelp text="Operational LR type (Standard, Shifter, Purchase, Hiring) and trip leg stage (Full Trip, Repositioning, Final)." /></label>
                  </div>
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
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Accounting Financial Year"><span>Fin. Year <FieldHelp title="Financial Year" text={FIELD_HELP.booking.fy} /></span></label>
                  </div>
                  <SelectWithOther
                    className="form-select font-mono font-bold"
                    value={formData.financial_year}
                    onChange={e => setFormData({ ...formData, financial_year: e.target.value })}
                    inputPlaceholder="YY-YY"
                  >
                    {getFinancialYearOptions(formData.financial_year).map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </SelectWithOther>
                </div>
              </div>

              {/* Sub-Row 1B: Dates, Booking Reference, Ownership & Cash Office (8 columns) */}
              <div className="console-grid-8 mt-2">
                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Official LR Document Date">LR Date <span className="req">*</span> <FieldHelp text={FIELD_HELP.lr.lrDate} /></label>
                    <span className="lr-tag lr-tag-req">Req</span>
                  </div>
                  <input
                    type="date"
                    className="form-input font-bold lr-field-manual-req"
                    value={formData.lr_date}
                    onChange={e => setFormData({ ...formData, lr_date: e.target.value })}
                    title="Official LR Document Date (independent from Loading Date)"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Actual Physical Loading Date">Loading Date <span className="req">*</span> <FieldHelp text="Actual date the cargo/container was physically loaded onto the truck." /></label>
                    <span className="lr-tag lr-tag-req">Req</span>
                  </div>
                  <input
                    type="date"
                    className="form-input font-bold lr-field-manual-req"
                    value={formData.loading_date}
                    onChange={e => setFormData({ ...formData, loading_date: e.target.value })}
                    title="Actual Physical Loading Date (independent from LR Date)"
                    required
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Vessel Sailing Date">Sailing Date <FieldHelp text={FIELD_HELP.booking.sailingDate} /></label>
                    <span className="lr-tag lr-tag-opt">Opt</span>
                  </div>
                  <input
                    type="date"
                    className="form-input lr-field-optional"
                    value={formData.sailing_date}
                    onChange={e => setFormData({ ...formData, sailing_date: e.target.value })}
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Booking Entry Reference">Booking Entry # <FieldHelp text="Internal Booking Entry serial number linked to this LR." /></label>
                    <span className="lr-tag lr-tag-booking">Booking</span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono lr-field-booking"
                    value={formData.entry_no}
                    onChange={e => setFormData({ ...formData, entry_no: e.target.value })}
                    placeholder="From Booking"
                    title="Booking Entry No snapshot for reference"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="CHA / Forwarder Job Number">Job No <FieldHelp text="Optional CHA or Forwarder job reference number for tracking." /></label>
                    <span className="lr-tag lr-tag-opt">Opt</span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono text-uppercase lr-field-optional"
                    value={formData.job_no}
                    onChange={e => setFormData({ ...formData, job_no: e.target.value.toUpperCase() })}
                    placeholder="Job Ref (Opt)"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Fleet Ownership / Transporter Name">Transporter / Fleet <FieldHelp text={FIELD_HELP.vehicle.vehicleType} /></label>
                    <span
                      className="lr-tag"
                      style={{
                        background: formData.vehicle_ownership_snapshot === 'MARKET'
                          ? '#FFF7ED'
                          : formData.vehicle_ownership_snapshot === 'CONTRACT_OWN'
                            ? '#EEF2FF'
                            : '#ECFDF5',
                        color: formData.vehicle_ownership_snapshot === 'MARKET'
                          ? '#C2410C'
                          : formData.vehicle_ownership_snapshot === 'CONTRACT_OWN'
                            ? '#4338CA'
                            : '#047857',
                        border: '1px solid currentColor',
                      }}
                      title="Fleet ownership is governed by Vehicle Master"
                    >
                      {formData.vehicle_ownership_snapshot === 'MARKET'
                        ? 'MARKET'
                        : formData.vehicle_ownership_snapshot === 'CONTRACT_OWN'
                          ? 'CONTRACT'
                          : 'OWN'}
                    </span>
                  </div>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.transporter_name}
                    onChange={e => setFormData({ ...formData, transporter_name: e.target.value })}
                    placeholder="Auto from Truck Master"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Branch Issuing Cash & Expenses">Cash Office <FieldHelp text="Branch office cashbook issuing driver advance and trip petty expenses." /></label>
                    <span className="lr-tag lr-tag-req">Branch</span>
                  </div>
                  <select
                    className="form-select font-bold"
                    value={formData.dispatch_office || ''}
                    onChange={e => {
                      const oId = e.target.value;
                      const oObj = offices.find(o => o._id === oId);
                      setFormData(prev => ({
                        ...prev,
                        dispatch_office: oId,
                        dispatch_office_name: oObj?.name || '',
                      }));
                    }}
                    title="Default cashbook office issuing driver cash & petty expenses for this LR"
                  >
                    <option value="">-- Pick Office --</option>
                    {offices.map(o => (
                      <option key={o._id} value={o._id}>
                        {o.name} ({o.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Container Status"><span>Cont. Status <FieldHelp title="Container Status" text={FIELD_HELP.lr.containerStatus} /></span></label>
                  </div>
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

              {/* Sub-Row 1C: Truck & Primary Driver Selection (6 columns) */}
              <div className="console-grid-6 mt-2">
                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Pick Vehicle from Master">
                      Select Truck ({Math.max(masterCounts.vehicles || 0, vehicles.length)}){' '}
                      <FieldHelp text={FIELD_HELP.lr.vehicle} />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickVehicleToEdit(kycEvaluation.matchedVehicle || null);
                        setIsQuickVehicleModalOpen(true);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#EA580C',
                        fontSize: '0.67rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        padding: 0,
                        flexShrink: 0,
                      }}
                      title="Register new truck or complete vehicle KYC"
                    >
                      {kycEvaluation.matchedVehicle ? 'Edit' : '+ New'}
                    </button>
                  </div>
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
                    <option value="">-- Pick ({vehicles.length} Trucks) --</option>
                    {vehicles.map(v => (
                      <option key={v._id} value={v._id}>
                        {v.vehicle_number} • {v.ownership_mode || v.type || 'Own'} ({v.truck_size || '20 ft'})
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Vehicle Registration Number"><span>Truck No <span className="req">*</span> <FieldHelp title="Truck Plate No." text={FIELD_HELP.vehicle.regNo} /></span></label>
                    <span className="lr-tag lr-tag-req">Req</span>
                  </div>
                  <input
                    type="text"
                    className="form-input text-uppercase font-mono font-bold lr-field-manual-req"
                    value={formData.vehicle_number}
                    onChange={e => setFormData({ ...formData, vehicle_number: e.target.value.toUpperCase() })}
                    placeholder="Vehicle Reg. No."
                    required
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Vehicle Axle / Size Class"><span>Truck Size <FieldHelp title="Truck Size" text={FIELD_HELP.vehicle.truckSize} /></span></label>
                  </div>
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
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Pick Driver from Master">
                      Pick Driver ({Math.max(masterCounts.drivers || 0, drivers.length)}){' '}
                      <FieldHelp text={FIELD_HELP.lr.driver} />
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsQuickDriverModalOpen(true)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#EA580C',
                        fontSize: '0.67rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        padding: 0,
                        flexShrink: 0,
                      }}
                      title="Register new driver on the fly"
                    >
                      + Add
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
                    <option value="">-- Pick ({drivers.length} Drivers) --</option>
                    {drivers.map(d => (
                      <option key={d._id} value={d._id}>
                        {d.driver_id ? `[${d.driver_id}] ` : ''}{d.name} ({d.mobile || 'No Mobile'})
                      </option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Primary Driver Full Name">Primary Driver Name <FieldHelp text={FIELD_HELP.driver.name} /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.driver_name}
                    onChange={e => setFormData({ ...formData, driver_name: e.target.value })}
                    placeholder="Auto from Master / Type"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Primary Driver Contact Number">Driver Mobile <FieldHelp text={FIELD_HELP.driver.mobile} /></label>
                  </div>
                  <input
                    type="tel"
                    className="form-input font-mono"
                    value={formData.driver_mobile}
                    onChange={e => setFormData({ ...formData, driver_mobile: e.target.value })}
                    placeholder="10-digit Mobile No."
                  />
                </div>
              </div>

              {/* Sub-Row 1D: Licence, Co-Driver (Pilot) & Container Seals (5 columns) */}
              <div className="console-grid-5 mt-2">
                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Primary Driver Driving Licence No.">Driver Licence No <FieldHelp text={FIELD_HELP.driver.licenceNo} /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono text-uppercase"
                    value={formData.driver_license}
                    onChange={e => setFormData({ ...formData, driver_license: e.target.value.toUpperCase() })}
                    placeholder="Driving Licence No."
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="2nd Driver / Pilot Name (Long-Haul)">2nd Driver / Pilot <FieldHelp text="Optional co-driver or pilot name for long-haul trips." /></label>
                    <span className="lr-tag lr-tag-opt">Opt</span>
                  </div>
                  <input
                    type="text"
                    className="form-input lr-field-optional"
                    value={formData.driver_pilot_name}
                    onChange={e => setFormData({ ...formData, driver_pilot_name: e.target.value })}
                    placeholder="Co-driver Name (Opt)"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="2nd Driver / Pilot Contact">2nd Driver Mobile <FieldHelp text="Optional mobile number of the co-driver / pilot." /></label>
                    <span className="lr-tag lr-tag-opt">Opt</span>
                  </div>
                  <input
                    type="tel"
                    className="form-input font-mono lr-field-optional"
                    value={formData.driver_pilot_mobile}
                    onChange={e => setFormData({ ...formData, driver_pilot_mobile: e.target.value })}
                    placeholder="Co-driver Mobile (Opt)"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Shipping Line Physical Seal">Line Seal No <FieldHelp text={FIELD_HELP.booking.sealNo} /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    value={formData.shipping_line_seal_no || formData.seal_no}
                    onChange={e => {
                      const val = e.target.value.toUpperCase();
                      setFormData({ ...formData, shipping_line_seal_no: val, seal_no: val });
                    }}
                    placeholder="Shipping Line Seal No."
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label" title="Electronic Customs Seal">Customs E-Seal <FieldHelp text={FIELD_HELP.booking.eSeal} /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input font-mono font-bold"
                    style={{ borderColor: formData.e_seal_no ? '#86EFAC' : undefined, background: formData.e_seal_no ? '#F0FDF4' : undefined }}
                    value={formData.e_seal_no}
                    onChange={e => setFormData({ ...formData, e_seal_no: e.target.value.toUpperCase() })}
                    placeholder="Electronic E-Seal No."
                    title="Electronic Customs Seal (kept strictly separate from Shipping Line Seal)"
                  />
                </div>
              </div>

              {/* Selected Truck & Driver Master Details Snapshot */}
              {(kycEvaluation.matchedVehicle || kycEvaluation.matchedDriver) && (
                <div
                  style={{
                    marginTop: '7px',
                    padding: '6px 10px',
                    borderRadius: '7px',
                    background: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: '#334155',
                  }}
                >
                  {kycEvaluation.matchedVehicle && (
                    <>
                      <span className="font-mono" style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '1px 6px', borderRadius: '4px' }}>
                        🚛 {kycEvaluation.matchedVehicle.vehicle_number} ({kycEvaluation.matchedVehicle.ownership_mode || kycEvaluation.matchedVehicle.type || 'Own'})
                      </span>
                      {(kycEvaluation.matchedVehicle.owner_company_name || kycEvaluation.matchedVehicle.owner_customer_name || kycEvaluation.matchedVehicle.transporter_name) && (
                        <span>
                          Owner: {kycEvaluation.matchedVehicle.owner_company_name || kycEvaluation.matchedVehicle.owner_customer_name || kycEvaluation.matchedVehicle.transporter_name}
                        </span>
                      )}
                      {kycEvaluation.issues.length === 0 ? (
                        <span style={{ color: '#047857' }}>✓ Master KYC Ready</span>
                      ) : (
                        <span style={{ color: '#B45309' }}>⚠ {kycEvaluation.issues.length} KYC Alert(s)</span>
                      )}
                    </>
                  )}
                  {kycEvaluation.matchedDriver && (
                    <span style={{ color: '#0F172A' }}>
                      👤 Driver: {kycEvaluation.matchedDriver.name}
                      {kycEvaluation.matchedDriver.mobile ? ` • ${kycEvaluation.matchedDriver.mobile}` : ''}
                      {kycEvaluation.matchedDriver.licence_number ? ` • DL: ${kycEvaluation.matchedDriver.licence_number}` : ''}
                    </span>
                  )}
                </div>
              )}

              {/* Row 3: Structured 4-Stage Empty Location & Loaded Drop (+ Dynamic Stops) */}
              <div style={{ marginTop: '10px' }}>
                <RouteMovementFields formData={formData} setFormData={setFormData} />
              </div>

              {/* Row 4: Terminal, Port & POD (8 columns balanced 4+2+2) */}
              <div className="console-grid-8 mt-2">
                <div className="form-field-group span-4">
                  <div className="lr-field-label-row">
                    <label className="form-label">Destination Terminal / Yard <FieldHelp text="Final drop terminal, CFS, or ICD yard for the container." /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.destination}
                    onChange={e => setFormData({ ...formData, destination: e.target.value })}
                    placeholder="Drop Terminal / CFS / ICD Yard"
                  />
                </div>

                <div className="form-field-group span-2">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <label className="form-label mb-0">Port of Loading (POL) <span style={{ color: '#64748B', fontWeight: 700 }}>({portOptions.length})</span> <FieldHelp text="Sea port or ICD where export cargo is loaded onto the vessel." /></label>
                    <button
                      type="button"
                      className="btn-customer-new-badge"
                      onClick={() => setPortQuickTarget('port')}
                      title="Add Port to Location Master"
                    >
                      <Plus size={11} />
                      <span>Add</span>
                    </button>
                  </div>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.port}
                    onChange={e => setFormData({ ...formData, port: e.target.value })}
                    otherLabel="Other (Type POL)..."
                    inputPlaceholder="Type loading port..."
                  >
                    <option value="">-- Select POL --</option>
                    {portOptions.map(p => (
                      <option key={`lr-pol-${p.value}`} value={p.value}>{p.label}</option>
                    ))}
                  </SelectWithOther>
                </div>

                <div className="form-field-group span-2">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <label className="form-label mb-0">Port of Discharge (POD) <span style={{ color: '#64748B', fontWeight: 700 }}>({portOptions.length})</span> <FieldHelp text="Destination sea port or ICD where cargo is discharged." /></label>
                    <button
                      type="button"
                      className="btn-customer-new-badge"
                      onClick={() => setPortQuickTarget('pod')}
                      title="Add Port to Location Master"
                    >
                      <Plus size={11} />
                      <span>Add</span>
                    </button>
                  </div>
                  <SelectWithOther
                    className="form-select font-bold"
                    value={formData.pod}
                    onChange={e => setFormData({ ...formData, pod: e.target.value })}
                    otherLabel="Other (Type POD)..."
                    inputPlaceholder="Type discharge port..."
                  >
                    <option value="">-- Select POD --</option>
                    {portOptions.map(p => (
                      <option key={`lr-pod-${p.value}`} value={p.value}>{p.label}</option>
                    ))}
                  </SelectWithOther>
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
                  <span>Container Specifications, Customs &amp; Cargo Specs <FieldHelp text="Container number, size/type, weights, customs SB/BE details, and Consignor/Consignee/Billing Party." /></span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Alloc. Status <FieldHelp text="Allocated = container number confirmed; Pending = container number awaited." /></label>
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
                  {(() => {
                    const isLooseInput = formData.book_type === 'Loose Cargo' || formData.container_size === 'Loose';
                    return (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                          <label className="form-label mb-0" style={{ whiteSpace: 'nowrap' }}>
                            Container No {isLooseInput || formData.container_allocation_status === 'Pending' ? '' : <span className="req">*</span>}{' '}
                            <FieldHelp text={FIELD_HELP.booking.containerNo} />
                          </label>
                          {isLooseInput ? (
                            <span style={{ fontSize: '0.62rem', color: '#0369A1', fontWeight: 800, whiteSpace: 'nowrap' }}>Loose / LCL</span>
                          ) : (
                            <>
                              {isContainerValid === true && (
                                <span style={{ fontSize: '0.62rem', color: '#16A34A', fontWeight: 800, whiteSpace: 'nowrap' }}>✓ 4A+7N</span>
                              )}
                              {isContainerValid === false && (
                                <span style={{ fontSize: '0.62rem', color: '#DC2626', fontWeight: 800, whiteSpace: 'nowrap' }}>✗ Invalid</span>
                              )}
                              {!formData.container_no && formData.container_allocation_status === 'Pending' && (
                                <span style={{ fontSize: '0.62rem', color: '#D97706', fontWeight: 800, whiteSpace: 'nowrap' }}>⏳ Optional</span>
                              )}
                            </>
                          )}
                        </div>
                        <input
                          type="text"
                          disabled={isLooseInput}
                          className="form-input text-uppercase font-mono font-bold"
                          style={
                            isLooseInput
                              ? { borderColor: '#CBD5E1', background: '#F1F5F9', color: '#64748B', cursor: 'not-allowed' }
                              : isContainerValid === false
                              ? { borderColor: '#EF4444', background: '#FEF2F2' }
                              : isContainerValid === true
                              ? { borderColor: '#10B981' }
                              : formData.container_allocation_status === 'Pending'
                              ? { borderColor: '#F59E0B', background: '#FFFBEB' }
                              : undefined
                          }
                          value={isLooseInput ? '' : formData.container_no}
                          onChange={e => {
                            if (isLooseInput) return;
                            const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                            setFormData({
                              ...formData,
                              container_no: val,
                              container_allocation_status: val.length > 0 ? 'Allocated' : formData.container_allocation_status,
                            });
                          }}
                          placeholder={isLooseInput ? 'LOOSE (No Container No)' : formData.container_allocation_status === 'Pending' ? 'Awaited (Pending)' : 'ABCD1234567'}
                          maxLength={11}
                        />
                        {!isLooseInput && isContainerValid === false && containerValidation.error && (
                          <span style={{ fontSize: '0.65rem', color: '#DC2626', fontWeight: 600, marginTop: '2px', display: 'block' }}>
                            {containerValidation.error}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Category (EX / IMP) <FieldHelp text="EX = Empty container movement; IMP = Loaded container movement." /></label>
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
                  <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Container Size &amp; Type <FieldHelp text="Container length (20 FT, 40 FT, 40 HC, Loose) and equipment type (Dry, Reefer, etc.)." /></label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <SelectWithOther
                      className="form-select font-bold"
                      value={formData.container_size}
                      onChange={e => setFormData({ ...formData, container_size: e.target.value, ...(e.target.value === 'Loose' ? { container_no: '' } : {}) })}
                      inputPlaceholder="e.g. 22 ft / Loose"
                    >
                      <option value="20 ft">20 FT</option>
                      <option value="40 ft">40 FT</option>
                      <option value="40 ft HC">40 HC</option>
                      <option value="Loose">Loose Cargo</option>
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
                  <div className="lr-field-label-row">
                    <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Payload Cap. (MT) <FieldHelp text="Maximum cargo weight capacity of the container in Metric Tons." /></label>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input font-mono font-bold"
                    value={formData.payload_capacity}
                    onChange={e => setFormData({ ...formData, payload_capacity: e.target.value })}
                    placeholder="Max Payload MT"
                    title="Maximum cargo payload capacity of container"
                  />
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <div className="lr-field-label-row">
                    <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Tare Weight (MT) <FieldHelp text="Empty weight of the container itself in Metric Tons." /></label>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input font-mono font-bold"
                    value={formData.tare_weight}
                    onChange={e => setFormData({ ...formData, tare_weight: e.target.value })}
                    placeholder="Empty Tare MT"
                    title="Empty container tare weight"
                  />
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <div className="lr-field-label-row">
                    <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Pallets &amp; Actual Wt (MT) <FieldHelp text="Number of pallets and actual loaded cargo weight in Metric Tons." /></label>
                  </div>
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
                      placeholder="Act Wt (MT)"
                      title="Actual Cargo Weight (MT)"
                    />
                  </div>
                </div>

                <div className="form-field-group" style={{ minWidth: 0 }}>
                  <div className="lr-field-label-row">
                    <label className="form-label" style={{ whiteSpace: 'nowrap' }}>Chargeable Wt (MT) <FieldHelp text="Billable weight in Metric Tons used for freight calculation." /></label>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input font-mono font-bold"
                    value={formData.chargeable_weight}
                    onChange={e => setFormData({ ...formData, chargeable_weight: e.target.value })}
                    placeholder="Billable Wt MT"
                  />
                </div>
              </div>

              {(formData.book_type === 'Loose Cargo' || formData.container_size === 'Loose') && (
                <div
                  className="console-grid-4 mt-2"
                  style={{
                    background: '#F0F9FF',
                    border: '1px solid #BAE6FD',
                    borderRadius: '8px',
                    padding: '8px 10px',
                  }}
                >
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Loose Length (L)</label>
                      <span className="lr-tag lr-tag-booking">Loose</span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="form-input font-mono font-bold"
                      value={formData.loose_length}
                      onChange={e => setFormData({ ...formData, loose_length: e.target.value })}
                      placeholder="Length"
                    />
                  </div>
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Loose Width (W)</label>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="form-input font-mono font-bold"
                      value={formData.loose_width}
                      onChange={e => setFormData({ ...formData, loose_width: e.target.value })}
                      placeholder="Width"
                    />
                  </div>
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Loose Height (H)</label>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="form-input font-mono font-bold"
                      value={formData.loose_height}
                      onChange={e => setFormData({ ...formData, loose_height: e.target.value })}
                      placeholder="Height"
                    />
                  </div>
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Dimension Unit</label>
                    </div>
                    <select
                      className="form-select font-bold"
                      value={formData.loose_dim_unit || 'ft'}
                      onChange={e => setFormData({ ...formData, loose_dim_unit: e.target.value })}
                    >
                      <option value="ft">Feet (ft)</option>
                      <option value="in">Inches (in)</option>
                      <option value="cm">Centimeters (cm)</option>
                      <option value="m">Meters (m)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Row C: Customs Doc & Commodity Particulars (8/8 full columns) */}
              <div className="console-grid-8 mt-2">
                <div className="form-field-group span-2">
                  <div className="lr-field-label-row">
                    <label className="form-label mb-0">
                      {formData.operation_type === 'Import' ? 'BE No (Bill of Entry)' : 'SB No (Shipping Bill)'}{' '}
                      <FieldHelp text={FIELD_HELP.booking.sbBeNo} />
                    </label>
                    <span
                      className="lr-tag font-mono"
                      style={{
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
                    placeholder={formData.operation_type === 'Import' ? 'Bill of Entry No.' : 'Shipping Bill No.'}
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label">
                      {formData.operation_type === 'Import' ? 'BE Date' : 'SB Date'}{' '}
                      <FieldHelp text={FIELD_HELP.booking.sbBeDate} />
                    </label>
                  </div>
                  <input
                    type="date"
                    className="form-input font-mono"
                    value={formData.commercial_doc_date}
                    onChange={e => setFormData({ ...formData, commercial_doc_date: e.target.value })}
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label">Value (₹) <FieldHelp text={FIELD_HELP.booking.declaredValue} /></label>
                  </div>
                  <input
                    type="number"
                    className="form-input font-mono"
                    value={formData.declared_value}
                    onChange={e => setFormData({ ...formData, declared_value: e.target.value })}
                    placeholder="Cargo Value ₹"
                  />
                </div>

                <div className="form-field-group span-4">
                  <div className="lr-field-label-row">
                    <label className="form-label">Particulars (Commodity / Goods Description) <FieldHelp text={FIELD_HELP.booking.commodity} /></label>
                  </div>
                  <input
                    type="text"
                    className="form-input font-bold"
                    value={formData.particulars}
                    onChange={e => setFormData({ ...formData, particulars: e.target.value })}
                    placeholder="Describe cargo / commodity..."
                  />
                </div>
              </div>

              {/* Row D: Consignor & Consignee (2 balanced columns with full address visibility) */}
              <div className="console-grid-2 mt-2">
                {['consignor', 'consignee'].map((prefix) => {
                  const roleLabel = prefix === 'consignor' ? 'Consignor' : 'Consignee';
                  const bkCustId =
                    typeof selectedBooking?.customer === 'object'
                      ? selectedBooking.customer?._id
                      : selectedBooking?.customer;
                  const roleFilter = (c) =>
                    prefix === 'consignor'
                      ? (c.party_roles?.is_consignor || c.party_role === 'Consignor' || c.party_role === 'Both')
                      : (c.party_roles?.is_consignee || c.party_role === 'Consignee' || c.party_role === 'Both');
                  const linked = allUnifiedParties.filter(
                    (c) =>
                      roleFilter(c) &&
                      bkCustId &&
                      Array.isArray(c.linked_customers) &&
                      c.linked_customers.some((lc) => (typeof lc === 'object' ? lc._id : lc) === bkCustId)
                  );
                  const linkedIds = new Set(linked.map((x) => x._id));
                  const others = allUnifiedParties.filter((c) => roleFilter(c) && !linkedIds.has(c._id));
                  const selectVal = formData[`${prefix}_id`] || formData[prefix] || '';
                  return (
                    <div className="form-field-group" key={`lr-${prefix}`}>
                      <div className="lr-field-label-row">
                        <label className="form-label mb-0">
                          {roleLabel} ({prefix === 'consignor' ? 'Shipper / Dispatch From' : 'Receiver / Deliver To'}){' '}
                          <FieldHelp text={prefix === 'consignor' ? FIELD_HELP.lr.consignor : FIELD_HELP.lr.consignee} />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setConsignorModalRole(roleLabel);
                            setShowConsignorModal(true);
                          }}
                          className="btn-customer-new-badge"
                          title={`Add new ${roleLabel} directly to Master (with Address & GSTIN)`}
                        >
                          <Plus size={10} /> Add {roleLabel}
                        </button>
                      </div>
                      <SelectWithOther
                        className="form-select font-bold"
                        value={selectVal}
                        otherLabel={`Other (Type ${roleLabel} Manually)...`}
                        inputPlaceholder={prefix === 'consignor' ? 'Shipper Firm Name' : 'Receiver Firm Name'}
                        isEntitySelect
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = allUnifiedParties.find(
                            (c) => c._id === val || String(c.name || '').toLowerCase() === String(val || '').trim().toLowerCase()
                          );
                          if (matched) {
                            const formattedAddr = [matched.address, matched.city, matched.state, matched.pincode].filter(Boolean).join(', ');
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
                              [`${prefix}_address`]: formattedAddr,
                              [`${prefix}_city`]: matched.city || '',
                              [`${prefix}_state`]: matched.state || '',
                              [`${prefix}_gstin`]: matched.gstin || '',
                              [`${prefix}_mobile`]: matched.mobile || '',
                              ...chaBillingPatch,
                            }));
                          } else {
                            setFormData((prev) => ({
                              ...prev,
                              [`${prefix}_id`]: '',
                              [prefix]: val,
                            }));
                          }
                        }}
                      >
                        <option value="">-- Select {roleLabel} --</option>
                        {selectVal &&
                          !linked.some((c) => c._id === selectVal) &&
                          !others.some((c) => c._id === selectVal) && (
                            <option value={selectVal}>
                              {formData[prefix] || selectVal}
                            </option>
                          )}
                        {linked.length > 0 && (
                          <optgroup label="Linked to Customer">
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
                        <div className="lr-sub-help" style={{ color: '#334155' }}>
                          {[formData[`${prefix}_address`], formData[`${prefix}_gstin`] ? `GST: ${formData[`${prefix}_gstin`]}` : ''].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Factory Unit (Unit 1, Unit 2...) Auto-Address Pickup + Billing Party Credentials */}
              {(() => {
                const bkCustId =
                  typeof selectedBooking?.customer === 'object'
                    ? selectedBooking.customer?._id
                    : selectedBooking?.customer || formData.customer;
                const linkedCust =
                  customers.find((c) => c._id === bkCustId) ||
                  (typeof selectedBooking?.customer === 'object' ? selectedBooking.customer : null);
                const linkedCnor = allUnifiedParties.find((p) => p._id === formData.consignor_id);
                const linkedCnee = allUnifiedParties.find((p) => p._id === formData.consignee_id);
                const units = [
                  ...(Array.isArray(linkedCust?.factory_addresses) ? linkedCust.factory_addresses.map((u) => ({ ...u, _source: linkedCust.name })) : []),
                  ...(linkedCnor && linkedCnor._id !== linkedCust?._id && Array.isArray(linkedCnor.factory_addresses)
                    ? linkedCnor.factory_addresses.map((u) => ({ ...u, _source: linkedCnor.name }))
                    : []),
                  ...(linkedCnee && linkedCnee._id !== linkedCust?._id && linkedCnee._id !== linkedCnor?._id && Array.isArray(linkedCnee.factory_addresses)
                    ? linkedCnee.factory_addresses.map((u) => ({ ...u, _source: linkedCnee.name }))
                    : []),
                ];

                const handleLRUnitPick = (e) => {
                  const unitNo = e.target.value;
                  const u = units.find(
                    (fa) => String(fa.unit_number || '').toLowerCase() === String(unitNo || '').toLowerCase()
                  );
                  if (!u) {
                    setFormData((prev) => ({
                      ...prev,
                      factory_unit_number: '',
                      factory_unit_name: '',
                      factory_area_name: '',
                      factory_area_code: '',
                      factory_unit_address: '',
                    }));
                    return;
                  }
                  const fullAddr = [
                    u.address,
                    u.area_name,
                    u.area_code ? `[${u.area_code}]` : '',
                    u.city,
                    u.state,
                    u.pincode,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  const cityOrArea = u.city || u.area_name || u.unit_name || '';
                  const noteStr = [u.unit_number, u.unit_name, u.area_code ? `Area: ${u.area_code}` : '', fullAddr]
                    .filter(Boolean)
                    .join(' • ');
                  const isImp = String(formData.operation_type || '').toLowerCase() === 'import';

                  setFormData((prev) => {
                    const nextDrops = Array.isArray(prev.drop_locations) ? [...prev.drop_locations] : [{ location: '', address: '', notes: 'Loaded Pickup' }, { location: '', address: '', notes: 'Loaded Container Drop' }];
                    if (isImp) {
                      nextDrops[1] = { ...(nextDrops[1] || {}), location: cityOrArea, address: noteStr, notes: 'Loaded Container Drop' };
                    } else {
                      nextDrops[0] = { ...(nextDrops[0] || {}), location: cityOrArea, address: noteStr, notes: 'Loaded Pickup' };
                    }
                    return {
                      ...prev,
                      factory_unit_number: u.unit_number || '',
                      factory_unit_name: u.unit_name || '',
                      factory_area_name: u.area_name || '',
                      factory_area_code: u.area_code || '',
                      factory_unit_address: fullAddr,
                      drop_locations: nextDrops,
                      ...(isImp
                        ? { loaded_container_drop_location: cityOrArea, destination: cityOrArea }
                        : { loaded_pickup_location: cityOrArea, loading_location: cityOrArea }),
                    };
                  });
                };

                return (
                  <div className="console-grid-8 mt-2" style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '9px 11px' }}>
                    <div className="form-field-group span-3">
                      <div className="lr-field-label-row">
                        <label className="form-label" style={{ color: '#166534' }}>
                          Factory Unit ({units.length} Registered) <FieldHelp text="Pick a registered factory unit to auto-fill its full address and area code into the route." />
                        </label>
                      </div>
                      {units.length > 0 ? (
                        <select
                          className="form-select font-bold"
                          value={formData.factory_unit_number || ''}
                          onChange={handleLRUnitPick}
                        >
                          <option value="">-- Select Customer Unit (Unit 1, Unit 2...) --</option>
                          {units.map((u, uIdx) => (
                            <option key={`lr-u-${uIdx}`} value={u.unit_number}>
                              {u.unit_number}{u.unit_name ? ` — ${u.unit_name}` : ''}
                              {u.area_code ? ` [${u.area_code}]` : ''}
                              {u.city ? ` • ${u.city}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          className="form-input"
                          value={formData.factory_unit_number || ''}
                          onChange={(e) => setFormData({ ...formData, factory_unit_number: e.target.value })}
                          placeholder="Unit / Plant Name"
                        />
                      )}
                      {formData.factory_unit_address && (
                        <div className="lr-sub-help" style={{ color: '#15803D', fontWeight: 700 }}>
                          Auto Address: {formData.factory_unit_address}
                        </div>
                      )}
                    </div>

                    <div className="form-field-group span-2">
                      <div className="lr-field-label-row">
                        <label className="form-label">Billing Mode <FieldHelp text={FIELD_HELP.booking.billingMode} /></label>
                        <span className="lr-tag lr-tag-booking">Invoice</span>
                      </div>
                      <select
                        className="form-select font-bold"
                        value={formData.billing_mode || 'DIRECT'}
                        onChange={(e) => {
                          const m = e.target.value;
                          const selCust =
                            customers.find((c) => c._id === (formData.customer || bkCustId)) ||
                            (typeof selectedBooking?.customer === 'object' ? selectedBooking.customer : null);
                          if (m === 'DIRECT' && selCust) {
                            setFormData((prev) => ({
                              ...prev,
                              billing_mode: 'DIRECT',
                              billing_party: selCust._id || '',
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
                        <option value="REFERRED_PARTY">Referred (CHA/Fwd)</option>
                        <option value="CUSTOM_BILLING_PARTY">Custom Billing Party</option>
                      </select>
                    </div>

                    <div className="form-field-group span-3">
                      <div className="lr-field-label-row">
                        <label className="form-label mb-0">Bill-To Party &amp; GSTIN / PAN <FieldHelp text={FIELD_HELP.booking.billParty} /></label>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerModalTarget('billing');
                            setIsCustomerModalOpen(true);
                          }}
                          className="btn-customer-new-badge"
                          title="Register & select a New Billing Party in Master"
                        >
                          <Plus size={10} /> New Bill Party
                        </button>
                      </div>
                      {formData.billing_mode === 'CUSTOM_BILLING_PARTY' && (
                        <select
                          className="form-select font-bold"
                          style={{ marginBottom: '4px', fontSize: '0.74rem' }}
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
                                billing_party_address: [bp.address, bp.city, bp.state].filter(Boolean).join(', '),
                                billing_party_state_code: bp.state_code || '',
                              }));
                            } else {
                              setFormData((prev) => ({ ...prev, billing_party: '' }));
                            }
                          }}
                        >
                          <option value="">-- Pick Billing Party from Master ({customers.length}) --</option>
                          {customers.map((c) => (
                            <option key={`lr-bp-${c._id}`} value={c._id}>
                              {c.name}{c.gstin ? ` (${c.gstin})` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 0.8fr', gap: '4px' }}>
                        <input
                          type="text"
                          className="form-input font-bold"
                          value={formData.billing_party_name || ''}
                          onChange={(e) => setFormData({ ...formData, billing_party_name: e.target.value })}
                          placeholder="Billing Party Name"
                        />
                        <input
                          type="text"
                          maxLength={15}
                          className="form-input font-mono text-uppercase"
                          value={formData.billing_party_gstin || ''}
                          onChange={(e) => setFormData({ ...formData, billing_party_gstin: e.target.value.toUpperCase() })}
                          placeholder="GSTIN"
                        />
                        <input
                          type="text"
                          maxLength={10}
                          className="form-input font-mono text-uppercase"
                          value={formData.billing_party_pan || ''}
                          onChange={(e) => setFormData({ ...formData, billing_party_pan: e.target.value.toUpperCase() })}
                          placeholder="PAN"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* ══════════════ 3. FLEET COST, FUEL PUMP SLIPS & INCIDENTAL SURCHARGES ══════════════ */}
            <div className="form-section-card console-card section-freight sec-amber">
              <div className="form-section-title">
                <div className="flex-align-gap" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div className="flex-align-gap">
                    <span className="section-pill-badge sec-amber">
                      <Fuel size={11} />
                      <span>03</span>
                    </span>
                    <span>
                      {isMarketVehicle
                        ? 'Market Vehicle Hire, Fuel Slips & Incidental Deductions'
                        : `${formData.vehicle_ownership_snapshot === 'CONTRACT_OWN' ? 'Contract Own Fleet' : 'Own Fleet'} — Advance, Fuel Pump & Trip Expenses (No Per-Trip Purchase Freight)`}{' '}
                      <FieldHelp text="Track driver advance, fuel pump slips, and incidental trip expenses (detention, loading, handling, border, weighment)." />
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="font-mono" style={{ fontSize: '0.72rem', background: '#FEF3C7', color: '#92400E', padding: '2px 7px', borderRadius: '5px', fontWeight: 800 }}>
                      (Hand)+(KB): ₹{calculatedHandToll.toLocaleString('en-IN')}
                    </span>
                    <span className="font-mono" style={{ fontSize: '0.72rem', background: '#F1F5F9', color: '#334155', padding: '2px 7px', borderRadius: '5px', fontWeight: 800 }}>
                      Surcharges + Charges: ₹{calculatedTotalSurcharges.toLocaleString('en-IN')}
                    </span>
                    <span className="font-mono" style={{ fontSize: '0.72rem', background: '#ECFDF5', color: '#065F46', padding: '2px 7px', borderRadius: '5px', fontWeight: 800 }}>
                      Total Trip Cost: ₹{calculatedActualTripCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 1: Conditional Freight (Market only) + Driver Advance with Cash Mode/Office + Fuel Totals */}
              <div style={{ display: 'grid', gridTemplateColumns: isMarketVehicle ? '1.1fr 1.8fr 0.75fr 0.85fr 1fr' : '1.25fr 1.85fr 0.75fr 0.85fr 1fr', gap: '10px', alignItems: 'start' }}>
                {isMarketVehicle ? (
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label" style={{ color: '#9A3412' }}>
                        Agreed Market Hire (₹) <span className="req">*</span> <FieldHelp text="Total freight rate agreed with the market truck owner/transporter in ₹." />
                      </label>
                      <span className="lr-tag lr-tag-req">Req</span>
                    </div>
                    <input
                      type="number"
                      className="form-input font-mono font-bold lr-field-manual-req"
                      style={{ background: '#FFF7ED', borderColor: '#FDBA74' }}
                      value={formData.hire_charge || formData.truck_freight}
                      onChange={e => setFormData({ ...formData, hire_charge: e.target.value, truck_freight: e.target.value })}
                      placeholder="Agreed Owner Rate ₹"
                      required
                    />
                  </div>
                ) : (
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Own / Contract Fleet Mode <FieldHelp text="Own Fleet records actual trip expenses only; Contract Own uses fixed monthly hire." /></label>
                      <span className="lr-tag lr-tag-auto">Auto</span>
                    </div>
                    <div
                      className="form-input font-bold"
                      style={{
                        background: formData.vehicle_ownership_snapshot === 'CONTRACT_OWN' ? '#EEF2FF' : '#ECFDF5',
                        borderColor: formData.vehicle_ownership_snapshot === 'CONTRACT_OWN' ? '#C7D2FE' : '#A7F3D0',
                        color: formData.vehicle_ownership_snapshot === 'CONTRACT_OWN' ? '#3730A3' : '#065F46',
                        fontSize: '0.74rem',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                      title="No per-trip purchase freight required for Own or Monthly Contract trucks."
                    >
                      {formData.vehicle_ownership_snapshot === 'CONTRACT_OWN'
                        ? 'Contract Own (Fixed Monthly Hire)'
                        : 'Own Fleet (Actual Expense Only)'}
                    </div>
                  </div>
                )}

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label mb-0">Driver Advance (₹) • Mode &amp; Office <FieldHelp text={FIELD_HELP.lr.advance} /></label>
                    {isMarketVehicle && (
                      <button
                        type="button"
                        onClick={() => toggleExpensePaidBy('driver_advance')}
                        style={{
                          fontSize: '0.6rem',
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          border: '1px solid #CBD5E1',
                          cursor: 'pointer',
                          flexShrink: 0,
                          background: (formData.expense_paid_by?.driver_advance || 'Company') === 'Company' ? '#FEF3C7' : '#F1F5F9',
                          color: (formData.expense_paid_by?.driver_advance || 'Company') === 'Company' ? '#92400E' : '#475569',
                        }}
                      >
                        {(formData.expense_paid_by?.driver_advance || 'Company') === 'Company' ? 'Co. Deduct' : 'Owner Paid'}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '0.95fr 0.9fr 1.15fr', gap: '4px' }}>
                    <input
                      type="number"
                      className="form-input font-mono font-bold"
                      value={formData.driver_advance}
                      onChange={e => setFormData({ ...formData, driver_advance: e.target.value })}
                      placeholder="Advance ₹"
                    />
                    <select
                      className="form-select"
                      style={{ fontSize: '0.72rem', padding: '4px' }}
                      value={formData.expense_payment_modes?.driver_advance || 'Cash'}
                      onChange={e => setExpensePaymentMode('driver_advance', e.target.value)}
                    >
                      <option value="Cash">Cash</option>
                      <option value="Online / Bank">Online / Bank</option>
                    </select>
                    <select
                      className="form-select"
                      style={{ fontSize: '0.72rem', padding: '4px' }}
                      value={formData.expense_offices?.driver_advance || formData.dispatch_office || ''}
                      onChange={e => setExpenseOffice('driver_advance', e.target.value)}
                      disabled={(formData.expense_payment_modes?.driver_advance || 'Cash') !== 'Cash'}
                      title="Office Petty Cash source when Mode = Cash"
                    >
                      <option value="">-- Office --</option>
                      {offices.map(o => (
                        <option key={o._id} value={o._id}>{o.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label">Fuel (Ltr) <FieldHelp text="Total diesel litres auto-summed from all Fuel Pump entries below." /></label>
                    <span className="lr-tag lr-tag-auto">Calc</span>
                  </div>
                  <input
                    type="number"
                    className="form-input font-mono font-bold lr-field-auto-readonly"
                    value={calculatedDieselLtr}
                    readOnly
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label">Fuel Total (₹) <FieldHelp text={FIELD_HELP.lr.diesel} /></label>
                    <span className="lr-tag lr-tag-auto">Calc</span>
                  </div>
                  <input
                    type="number"
                    className="form-input font-mono font-bold auto-calc-diesel"
                    value={calculatedDiesel}
                    readOnly
                    title="Auto-summed from all Fuel Pump entries below"
                  />
                </div>

                <div className="form-field-group">
                  <div className="lr-field-label-row">
                    <label className="form-label">{isMarketVehicle ? 'Owner Net Balance (₹)' : 'Total Trip Cost (₹)'} <FieldHelp text={FIELD_HELP.lr.balance} /></label>
                    <span className="lr-tag lr-tag-auto">Calc</span>
                  </div>
                  <input
                    type="number"
                    className="form-input font-mono font-bold auto-calc-positive"
                    value={isMarketVehicle ? marketSettlement.netPayableToOwner : calculatedActualTripCost}
                    readOnly
                  />
                </div>
              </div>

              {/* Market Owner Settlement Summary Banner (Visible when Market Vehicle) */}
              {isMarketVehicle && (
                <div
                  style={{
                    marginTop: '8px',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    background: '#FFF7ED',
                    border: '1px solid #FDBA74',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    fontSize: '0.74rem',
                  }}
                >
                  <div style={{ fontWeight: 800, color: '#9A3412' }}>
                    Market Vehicle Ledger ({formData.transporter_name}):
                  </div>
                  <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                    <span>Hire: <strong>₹{marketSettlement.hireAmt.toLocaleString('en-IN')}</strong></span>
                    <span style={{ color: '#DC2626' }}>
                      (-) Co. Paid Deductions: <strong>₹{marketSettlement.coDeductions.toLocaleString('en-IN')}</strong>
                    </span>
                    <span
                      style={{
                        background: marketSettlement.netPayableToOwner >= 0 ? '#DCFCE7' : '#FEE2E2',
                        color: marketSettlement.netPayableToOwner >= 0 ? '#15803D' : '#B91C1C',
                        padding: '2px 8px',
                        borderRadius: '5px',
                        fontWeight: 800,
                      }}
                    >
                      Net Payable to Owner: ₹{marketSettlement.netPayableToOwner.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              )}

              {/* Multi-Row Fuel Pump Entries Table (Master Dropdown + Munikrupa Combined Mode + Office) */}
              <div
                style={{
                  marginTop: '8px',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase' }}>
                    Fuel Pump Entries ({(formData.fuel_entries || []).length} Slips • {calculatedDieselLtr} Ltr • ₹{calculatedDiesel.toLocaleString('en-IN')}){' '}
                    <FieldHelp text="Log one or more diesel/cash fuel pump slips for this trip." />
                  </span>
                  <button
                    type="button"
                    className="btn-customer-new-badge"
                    onClick={handleAddFuelRow}
                    title="Add another Fuel Pump refill slip"
                  >
                    <Plus size={11} />
                    <span>Add Fuel Entry</span>
                  </button>
                </div>
                <table className="pro-containers-table">
                  <thead>
                    <tr>
                      <th style={{ width: '21%' }}>Fuel Pump (+ Quick Add) <FieldHelp text="Select fuel pump from master or type a pump name." /></th>
                      <th style={{ width: '11%' }}>Mode <FieldHelp text="Ltr × Rate calculates total automatically; Combined ₹ allows entering a single lump-sum slip." /></th>
                      <th style={{ width: '12%' }}>Slip No <FieldHelp text="Physical fuel slip or voucher reference number." /></th>
                      <th style={{ width: '9%' }}>Litres <FieldHelp text="Diesel quantity filled in litres." /></th>
                      <th style={{ width: '9%' }}>Rate <FieldHelp text="Diesel price per litre in ₹." /></th>
                      <th style={{ width: '13%' }}>Total ₹ (Diesel+Cash) <FieldHelp text="Total slip amount (auto-calculated or combined diesel + driver cash)." /></th>
                      <th style={{ width: '11%' }}>Pay / Office <FieldHelp text="Payment mode (Pump Account, Office Cash, Online) and paying branch office." /></th>
                      <th style={{ width: '10%' }}>Paid By <FieldHelp text="Who paid for this fuel slip (Company, Market Owner, or Driver)." /></th>
                      <th style={{ width: '4%' }} className="text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(formData.fuel_entries || []).map((fe, fIdx) => {
                      const isCombined = fe.entry_mode === 'COMBINED_AMOUNT_ONLY';
                      const rowL = parseFloat(fe.diesel_ltr) || 0;
                      const rowR = parseFloat(fe.diesel_rate) || 0;
                      const rowAmt = !isCombined && rowL > 0 && rowR > 0
                        ? Math.round(rowL * rowR * 100) / 100
                        : (fe.amount ?? '');
                      return (
                        <tr key={`fe-${fIdx}`}>
                          <td>
                            <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                              <select
                                className="table-input"
                                value={fe.fuel_pump || ''}
                                onChange={e => handleSelectFuelPump(fIdx, e.target.value)}
                                style={{ flex: 1, fontWeight: 700 }}
                              >
                                <option value="">-- Pick Pump --</option>
                                {fuelPumps.map(p => (
                                  <option key={p._id} value={p._id}>
                                    {p.name} {p.entry_mode === 'COMBINED_AMOUNT_ONLY' ? '(Combined ₹)' : ''}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  setFuelPumpTargetIdx(fIdx);
                                  setShowFuelPumpModal(true);
                                }}
                                style={{
                                  border: '1px solid #FDBA74',
                                  background: '#FFF7ED',
                                  color: '#C2410C',
                                  borderRadius: '4px',
                                  padding: '3px 6px',
                                  fontWeight: 800,
                                  fontSize: '0.68rem',
                                  cursor: 'pointer',
                                }}
                                title="Quick Add Fuel Pump to Master"
                              >
                                +
                              </button>
                            </div>
                            {!fe.fuel_pump && (
                              <input
                                type="text"
                                className="table-input"
                                style={{ marginTop: '3px', fontSize: '0.7rem' }}
                                value={fe.pump_name || ''}
                                onChange={e => handleFuelRowChange(fIdx, 'pump_name', e.target.value)}
                                placeholder="Or type pump name..."
                              />
                            )}
                          </td>
                          <td>
                            <select
                              className="table-input"
                              style={{ fontSize: '0.68rem', fontWeight: 700, background: isCombined ? '#FEF3C7' : '#FFFFFF' }}
                              value={fe.entry_mode || 'DETAILED_LTR_RATE'}
                              onChange={e => handleFuelRowChange(fIdx, 'entry_mode', e.target.value)}
                            >
                              <option value="DETAILED_LTR_RATE">Ltr × Rate</option>
                              <option value="COMBINED_AMOUNT_ONLY">Combined ₹</option>
                            </select>
                          </td>
                          <td>
                            <input
                              type="text"
                              className="table-input font-mono text-uppercase"
                              value={fe.diesel_slip_no || ''}
                              onChange={e => handleFuelRowChange(fIdx, 'diesel_slip_no', e.target.value.toUpperCase())}
                              placeholder="SLIP#"
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              className="table-input font-mono font-bold text-center"
                              value={isCombined ? '' : (fe.diesel_ltr ?? '')}
                              onChange={e => handleFuelRowChange(fIdx, 'diesel_ltr', e.target.value)}
                              disabled={isCombined}
                              placeholder={isCombined ? 'N/A' : '0.0'}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="table-input font-mono text-center"
                              value={isCombined ? '' : (fe.diesel_rate ?? '')}
                              onChange={e => handleFuelRowChange(fIdx, 'diesel_rate', e.target.value)}
                              disabled={isCombined}
                              placeholder={isCombined ? 'N/A' : '₹/Ltr'}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              className="table-input font-mono font-bold text-center"
                              style={{ background: !isCombined && rowL > 0 && rowR > 0 ? '#F1F5F9' : '#FFFBEB' }}
                              value={rowAmt}
                              onChange={e => handleFuelRowChange(fIdx, 'amount', e.target.value)}
                              readOnly={!isCombined && rowL > 0 && rowR > 0}
                              placeholder="Total ₹"
                            />
                            {isCombined && (
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', marginTop: '2px' }}>
                                <input
                                  type="number"
                                  className="table-input font-mono"
                                  style={{ fontSize: '0.64rem', padding: '2px 3px' }}
                                  value={fe.diesel_component_amt ?? ''}
                                  onChange={e => handleFuelRowChange(fIdx, 'diesel_component_amt', e.target.value)}
                                  placeholder="Dsl ₹"
                                  title="Optional Diesel Component ₹ (for later reconciliation)"
                                />
                                <input
                                  type="number"
                                  className="table-input font-mono"
                                  style={{ fontSize: '0.64rem', padding: '2px 3px' }}
                                  value={fe.cash_component_amt ?? ''}
                                  onChange={e => handleFuelRowChange(fIdx, 'cash_component_amt', e.target.value)}
                                  placeholder="Cash ₹"
                                  title="Optional Driver Cash given by Pump ₹"
                                />
                              </div>
                            )}
                          </td>
                          <td>
                            <select
                              className="table-input"
                              style={{ fontSize: '0.68rem', marginBottom: '2px' }}
                              value={fe.payment_mode || 'Pump Credit Bill'}
                              onChange={e => handleFuelRowChange(fIdx, 'payment_mode', e.target.value)}
                            >
                              <option value="Pump Credit Bill">Pump Account</option>
                              <option value="Cash">Office Cash</option>
                              <option value="Online / Bank">Online / Bank</option>
                            </select>
                            <select
                              className="table-input"
                              style={{ fontSize: '0.66rem' }}
                              value={fe.paid_office || formData.dispatch_office || ''}
                              onChange={e => handleFuelRowChange(fIdx, 'paid_office', e.target.value)}
                            >
                              <option value="">Office</option>
                              {offices.map(o => (
                                <option key={o._id} value={o._id}>{o.name}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              className="table-input font-bold"
                              value={fe.paid_by || 'Company'}
                              onChange={e => handleFuelRowChange(fIdx, 'paid_by', e.target.value)}
                            >
                              <option value="Company">Company</option>
                              <option value="Market Owner">Market Owner</option>
                              <option value="Driver">Driver</option>
                            </select>
                          </td>
                          <td className="text-center">
                            {(formData.fuel_entries || []).length > 1 && (
                              <button
                                type="button"
                                className="btn-table-del"
                                onClick={() => handleRemoveFuelRow(fIdx)}
                                title="Remove fuel slip"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Row 2: 8 Incidental Surcharges + Per-Day Detention + Payment Mode (Cash/PD/Online) & Office/Yard */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginTop: '10px' }}>
                <div className="form-field-group" style={{ background: '#FAFAFA', padding: '6px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                    <label className="form-label mb-0">Detention (Days × Rate = ₹) <FieldHelp text={FIELD_HELP.lr.detention} /></label>
                    {isMarketVehicle && (
                      <button type="button" onClick={() => toggleExpensePaidBy('detention_charge')} style={{ fontSize: '0.58rem', fontWeight: 800, border: '1px solid #CBD5E1', borderRadius: '4px', padding: '0 4px', cursor: 'pointer', background: (formData.expense_paid_by?.detention_charge || 'Company') === 'Company' ? '#FEF3C7' : '#F1F5F9' }}>
                        {(formData.expense_paid_by?.detention_charge || 'Company') === 'Company' ? 'Co.' : 'Own'}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '0.65fr 0.9fr 1fr', gap: '4px' }}>
                    <input
                      type="number" min="0" step="0.5" className="form-input font-mono"
                      value={formData.detention_days}
                      onChange={e => {
                        const d = e.target.value;
                        const r = parseFloat(formData.detention_rate_per_day) || 0;
                        const nextDet = (parseFloat(d) || 0) > 0 && r > 0 ? String(Math.round((parseFloat(d) || 0) * r * 100) / 100) : formData.detention_charge;
                        setFormData({ ...formData, detention_days: d, detention_charge: nextDet });
                      }}
                      placeholder="Days"
                    />
                    <input
                      type="number" min="0" className="form-input font-mono"
                      value={formData.detention_rate_per_day}
                      onChange={e => {
                        const r = e.target.value;
                        const d = parseFloat(formData.detention_days) || 0;
                        const nextDet = d > 0 && (parseFloat(r) || 0) > 0 ? String(Math.round(d * (parseFloat(r) || 0) * 100) / 100) : formData.detention_charge;
                        setFormData({ ...formData, detention_rate_per_day: r, detention_charge: nextDet });
                      }}
                      placeholder="₹/Day"
                    />
                    <input
                      type="number" className="form-input font-mono font-bold"
                      value={formData.detention_charge}
                      onChange={e => setFormData({ ...formData, detention_charge: e.target.value })}
                      placeholder="Total ₹"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '4px' }}>
                    <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_payment_modes?.detention_charge || 'Cash'} onChange={e => setExpensePaymentMode('detention_charge', e.target.value)}>
                      <option value="Cash">Cash</option>
                      <option value="PD Account">PD Account</option>
                      <option value="Online / Bank">Online / Bank</option>
                    </select>
                    <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_offices?.detention_charge || formData.dispatch_office || ''} onChange={e => setExpenseOffice('detention_charge', e.target.value)}>
                      <option value="">Office</option>
                      {offices.map(o => <option key={o._id} value={o._id}>{o.name}</option>)}
                    </select>
                  </div>
                </div>

                <div className="form-field-group" style={{ background: '#FAFAFA', padding: '6px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                    <label className="form-label mb-0">Load/Unload (₹) &amp; Yard PD <FieldHelp text={FIELD_HELP.lr.loadUnload} /></label>
                    {isMarketVehicle && (
                      <button type="button" onClick={() => toggleExpensePaidBy('loading_charge')} style={{ fontSize: '0.58rem', fontWeight: 800, border: '1px solid #CBD5E1', borderRadius: '4px', padding: '0 4px', cursor: 'pointer', background: (formData.expense_paid_by?.loading_charge || 'Company') === 'Company' ? '#FEF3C7' : '#F1F5F9' }}>
                        {(formData.expense_paid_by?.loading_charge || 'Company') === 'Company' ? 'Co.' : 'Own'}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '0.85fr 1.15fr', gap: '4px' }}>
                    <input
                      type="number" className="form-input font-mono font-bold"
                      value={formData.loading_charge}
                      onChange={e => setFormData({ ...formData, loading_charge: e.target.value })}
                      placeholder="₹ 0"
                    />
                    <select
                      className="form-select" style={{ fontSize: '0.7rem', padding: '3px 4px' }}
                      value={formData.expense_yard_ids?.loading_charge || ''}
                      onChange={e => setExpenseYard('loading_charge', e.target.value)}
                    >
                      <option value="">-- Pick Yard / Loc --</option>
                      {locations.map(l => (
                        <option key={l._id} value={l._id}>
                          {l.name} {l.has_pd_account ? `(PD ₹${Number(l.pd_current_balance || 0).toLocaleString('en-IN')})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '4px' }}>
                    <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_payment_modes?.loading_charge || 'Cash'} onChange={e => setExpensePaymentMode('loading_charge', e.target.value)}>
                      <option value="Cash">Cash</option>
                      <option value="PD Account">PD Account</option>
                      <option value="Online / Bank">Online / Bank</option>
                    </select>
                    <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_offices?.loading_charge || formData.dispatch_office || ''} onChange={e => setExpenseOffice('loading_charge', e.target.value)}>
                      <option value="">Office</option>
                      {offices.map(o => <option key={o._id} value={o._id}>{o.name}</option>)}
                    </select>
                  </div>
                </div>

                {[
                  ['handling_charge', 'Handling (₹)', 'Container or cargo handling charges at port/yard.'],
                  ['kb_amount', 'KB Amt / Border (₹)', 'Border checkpost, RTO, or KB entry charges.'],
                  ['weighment_charge', 'Weighment / Kanta (₹)', 'Dharamkanta / weighbridge slip charges.'],
                  ['washing_charge', 'Washing (₹)', 'Container interior/exterior washing charges.'],
                  ['repair_charge', 'Repair Chg (₹)', 'Container or vehicle minor repair charges.'],
                  ['extra_charge', 'Extra Misc (₹)', 'Any other miscellaneous trip expenses.'],
                ].map(([key, label, helpText]) => {
                  const pMode = formData.expense_payment_modes?.[key] || 'Cash';
                  return (
                    <div key={key} className="form-field-group" style={{ background: '#FAFAFA', padding: '6px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                        <label className="form-label mb-0">{label} <FieldHelp text={helpText} /></label>
                        {isMarketVehicle && (
                          <button type="button" onClick={() => toggleExpensePaidBy(key)} style={{ fontSize: '0.58rem', fontWeight: 800, border: '1px solid #CBD5E1', borderRadius: '4px', padding: '0 4px', cursor: 'pointer', background: (formData.expense_paid_by?.[key] || 'Company') === 'Company' ? '#FEF3C7' : '#F1F5F9' }}>
                            {(formData.expense_paid_by?.[key] || 'Company') === 'Company' ? 'Co.' : 'Own'}
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        className="form-input font-mono font-bold"
                        value={formData[key]}
                        onChange={e => setFormData({ ...formData, [key]: e.target.value })}
                        placeholder="0"
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '4px' }}>
                        <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={pMode} onChange={e => setExpensePaymentMode(key, e.target.value)}>
                          <option value="Cash">Cash</option>
                          <option value="PD Account">PD Account</option>
                          <option value="Online / Bank">Online / Bank</option>
                        </select>
                        {pMode === 'PD Account' ? (
                          <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_yard_ids?.[key] || ''} onChange={e => setExpenseYard(key, e.target.value)}>
                            <option value="">-- Yard PD --</option>
                            {locations.map(l => <option key={l._id} value={l._id}>{l.name}</option>)}
                          </select>
                        ) : (
                          <select className="form-select" style={{ fontSize: '0.68rem', padding: '2px 4px' }} value={formData.expense_offices?.[key] || formData.dispatch_office || ''} onChange={e => setExpenseOffice(key, e.target.value)}>
                            <option value="">Office</option>
                            {offices.map(o => <option key={o._id} value={o._id}>{o.name}</option>)}
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>

            {/* ══════════════ 4. DYNAMIC TRIP / YARD CHARGES, QUOTATION SALES PREVIEW & VOUCHERS ══════════════ */}
            <div className="console-split-layout" style={{ gridTemplateColumns: showAuditVouchers ? '1.35fr 0.9fr' : '1fr' }}>
              {/* Left: Dynamic Trip / Yard Charges & Admin Quotation Sales Preview */}
              <div className="form-section-card console-card section-billing sec-purple">
                <div className="form-section-title">
                  <div className="flex-align-gap">
                    <span className="section-pill-badge sec-purple">
                      <Receipt size={11} />
                      <span>04</span>
                    </span>
                    <span>Additional / Custom Yard &amp; Port Charges &amp; Bill Party <FieldHelp text="Sec 03 covers the 8 fixed charges (Detention, L/U, Handling, KB, Kanta, Washing, Repair). Use Sec 04 only for extra heads like LOLO, Gate Pass, Escort, Survey, or multiple yard slips." /></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn-add-line"
                      onClick={() => {
                        setChargeHeadTargetIdx((formData.charges_breakdown || []).length > 0 ? 0 : 0);
                        setShowChargeHeadModal(true);
                      }}
                      title="Create new Charge Head in Master"
                    >
                      <Plus size={11} />
                      <span>New Head</span>
                    </button>
                    <button
                      type="button"
                      className="btn-add-line"
                      onClick={handleAddCharge}
                    >
                      <Plus size={11} />
                      <span>Add Charge Row</span>
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: '0.70rem', color: '#475569', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '5px 9px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span>
                    <strong>Note:</strong> Sec. 03 handles the 8 standard charges (Detention, L/U, Handling, KB, Kanta, Washing, Repair, Extra). Add only <strong>extra / LOLO / Gate Pass / multi-yard</strong> rows here so totals don&apos;t double-count.
                  </span>
                </div>

                {overlappingChargeHints.length > 0 && (
                  <div style={{ fontSize: '0.72rem', color: '#92400E', background: '#FEF3C7', border: '1px solid #F59E0B', borderRadius: '6px', padding: '6px 10px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700 }}>
                    <AlertCircle size={14} color="#D97706" />
                    <span>
                      Possible double entry detected ({overlappingChargeHints.join('; ')}). Keep the amount in either Section 03 OR Section 04 — both are summed into Total Expense.
                    </span>
                  </div>
                )}

                <div className="console-grid-2 mb-2">
                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Synced Bill-To Party (Edit in Sec. 02) <FieldHelp text="Automatically synced from Section 02 Billing Mode & Bill-To Party." /></label>
                      <span className="lr-tag lr-tag-booking">Sec. 02</span>
                    </div>
                    <input
                      type="text"
                      className="form-input font-bold lr-field-booking"
                      value={formData.billing_party_name || formData.customer_name || formData.consignor || ''}
                      readOnly
                      placeholder="Select Booking / Bill-To Party in Section 02"
                      title="Automatically synced from Section 02 Billing Mode & Bill-To Party"
                    />
                  </div>

                  <div className="form-field-group">
                    <div className="lr-field-label-row">
                      <label className="form-label">Company A/c (Ledger) <FieldHelp text={FIELD_HELP.booking.companyAccount} /></label>
                    </div>
                    <input
                      type="text"
                      className="form-input font-bold"
                      value={formData.company_account}
                      onChange={e => setFormData({ ...formData, company_account: e.target.value })}
                      placeholder="Freight Operating A/c"
                    />
                  </div>
                </div>

                <div className="charges-table-wrapper" style={{ maxHeight: '190px' }}>
                  <table className="console-charges-table">
                    <thead>
                      <tr>
                        <th style={{ width: '24%' }}>Charge Head (+ Master) <FieldHelp text="Select an expense head from Master or type a custom charge name." /></th>
                        <th style={{ width: '13%' }}>Category <FieldHelp text="Expense category (e.g. Port / Handling, Yard, Transit)." /></th>
                        <th style={{ width: '17%' }}>Yard / Location <FieldHelp text="Select the yard/terminal if paid via Yard PD Account." /></th>
                        <th style={{ width: '11%' }}>Amount (₹) <FieldHelp text="Charge amount in ₹." /></th>
                        <th style={{ width: '13%' }}>Mode (Cash/PD) <FieldHelp text="Payment mode: Cash, Yard PD Account, or Online / Bank." /></th>
                        <th style={{ width: '12%' }}>Office <FieldHelp text="Branch office bearing this expense." /></th>
                        <th style={{ width: '6%' }}>PaidBy <FieldHelp text="Co. = Company expense; Own = Market Owner deduction." /></th>
                        <th style={{ width: '4%' }} className="text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.charges_breakdown.map((row, idx) => (
                        <tr key={idx}>
                          <td>
                            <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                              <select
                                className="table-input"
                                value={expenseHeads.find(h => h.name === row.charge_type)?._id || ''}
                                onChange={e => handleSelectChargeHead(idx, e.target.value)}
                                style={{ flex: 1, fontWeight: 700 }}
                              >
                                <option value="">-- Pick Head --</option>
                                {expenseHeads.map(h => (
                                  <option key={h._id} value={h._id}>
                                    {h.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  setChargeHeadTargetIdx(idx);
                                  setShowChargeHeadModal(true);
                                }}
                                style={{
                                  border: '1px solid #C4B5FD',
                                  background: '#F5F3FF',
                                  color: '#6D28D9',
                                  borderRadius: '4px',
                                  padding: '2px 5px',
                                  fontWeight: 800,
                                  fontSize: '0.68rem',
                                  cursor: 'pointer',
                                }}
                                title="Quick Add Charge Head to Master"
                              >
                                +
                              </button>
                            </div>
                            {!expenseHeads.some(h => h.name === row.charge_type) && (
                              <input
                                type="text"
                                className="table-input"
                                style={{ marginTop: '2px', fontSize: '0.7rem' }}
                                value={row.charge_type || ''}
                                onChange={e => handleChargeChange(idx, 'charge_type', e.target.value)}
                                placeholder="Or custom charge name..."
                              />
                            )}
                          </td>
                          <td>
                            <input
                              type="text"
                              className="table-input"
                              value={row.category || ''}
                              onChange={e => handleChargeChange(idx, 'category', e.target.value)}
                              placeholder="Port / Yard"
                            />
                          </td>
                          <td>
                            <select
                              className="table-input"
                              value={row.yard_id || ''}
                              onChange={e => handleChargeChange(idx, 'yard_id', e.target.value)}
                            >
                              <option value="">-- None / General --</option>
                              {locations.map(l => (
                                <option key={l._id} value={l._id}>
                                  {l.name} {l.has_pd_account ? `(PD ₹${Number(l.pd_current_balance || 0).toLocaleString('en-IN')})` : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              type="number"
                              className="table-input font-mono font-bold text-right"
                              value={row.amount || ''}
                              onChange={e => handleChargeChange(idx, 'amount', e.target.value)}
                              placeholder="0"
                            />
                          </td>
                          <td>
                            <select
                              className="table-input font-bold"
                              value={row.payment_mode || 'Cash'}
                              onChange={e => handleChargeChange(idx, 'payment_mode', e.target.value)}
                            >
                              <option value="Cash">Cash</option>
                              <option value="PD Account">PD Account</option>
                              <option value="Online / Bank">Online / Bank</option>
                            </select>
                          </td>
                          <td>
                            <select
                              className="table-input"
                              value={row.paid_office || formData.dispatch_office || ''}
                              onChange={e => handleChargeChange(idx, 'paid_office', e.target.value)}
                            >
                              <option value="">Office</option>
                              {offices.map(o => <option key={o._id} value={o._id}>{o.name}</option>)}
                            </select>
                          </td>
                          <td>
                            <select
                              className="table-input"
                              value={row.paid_by || 'Company'}
                              onChange={e => handleChargeChange(idx, 'paid_by', e.target.value)}
                            >
                              <option value="Company">Co.</option>
                              <option value="Market Owner">Own</option>
                            </select>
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

                {/* Admin / Accounts Sales Quotation Auto-Catch Preview (Strict Separation from Purchase Cost) */}
                {canViewSalesBilling && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: '#F0F9FF',
                      border: '1px solid #BAE6FD',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369A1', textTransform: 'uppercase' }}>
                        Customer Sales Rate Card Preview {matchedQuotationInfo?.inquiry_no ? `• Auto-Matched: ${matchedQuotationInfo.inquiry_no}` : ''}
                      </span>
                      <span className="font-mono" style={{ fontSize: '0.72rem', fontWeight: 800, color: (Number(formData.sales_billing?.total_sales_billable) || 0) - calculatedActualTripCost >= 0 ? '#047857' : '#DC2626' }}>
                        Est. Trip Margin: ₹{((Number(formData.sales_billing?.total_sales_billable) || 0) - calculatedActualTripCost).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1.2fr', gap: '6px' }}>
                      <div>
                        <label className="form-sub-label">Quotation Ref <FieldHelp text="Linked Customer Inquiry / Quotation number if matched." /></label>
                        <input
                          type="text"
                          className="form-input font-mono font-bold"
                          value={formData.sales_billing?.quotation_no || ''}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            sales_billing: { ...(prev.sales_billing || {}), quotation_no: e.target.value.toUpperCase() }
                          }))}
                          placeholder="Auto from Quote"
                        />
                      </div>
                      <div>
                        <label className="form-sub-label">Agreed Freight (₹) <FieldHelp text="Customer sales freight rate agreed in the quotation or overridden manually." /></label>
                        <input
                          type="number"
                          className="form-input font-mono font-bold"
                          value={formData.sales_billing?.agreed_freight_rate || ''}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setFormData(prev => {
                              const ext = Number(prev.sales_billing?.billable_charges_total) || 0;
                              return {
                                ...prev,
                                sales_billing: {
                                  ...(prev.sales_billing || {}),
                                  agreed_freight_rate: val,
                                  total_sales_billable: val + ext,
                                  rate_source: 'Manual Override',
                                },
                              };
                            });
                          }}
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label className="form-sub-label">Billable Add-Ons (₹) <FieldHelp text="Extra charges billable to the customer (detention, LOLO, etc.)." /></label>
                        <input
                          type="number"
                          className="form-input font-mono"
                          value={formData.sales_billing?.billable_charges_total || ''}
                          onChange={e => {
                            const ext = parseFloat(e.target.value) || 0;
                            setFormData(prev => {
                              const ag = Number(prev.sales_billing?.agreed_freight_rate) || 0;
                              return {
                                ...prev,
                                sales_billing: {
                                  ...(prev.sales_billing || {}),
                                  billable_charges_total: ext,
                                  total_sales_billable: ag + ext,
                                  rate_source: prev.sales_billing?.rate_source === 'Quotation Auto' ? 'Quotation Auto' : 'Manual Override',
                                },
                              };
                            });
                          }}
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label className="form-sub-label">Total Sales Billable <FieldHelp text="Total customer invoiceable amount (Agreed Freight + Billable Add-Ons)." /></label>
                        <input
                          type="number"
                          className="form-input font-mono font-bold"
                          style={{ background: '#E0F2FE', color: '#0369A1' }}
                          value={formData.sales_billing?.total_sales_billable || 0}
                          readOnly
                        />
                      </div>
                      <div>
                        <label className="form-sub-label">Rate Source <FieldHelp text="Shows whether the sales rate came from Quotation Auto or Manual Override." /></label>
                        <div className="form-input font-bold" style={{ background: '#FFFFFF', fontSize: '0.72rem' }}>
                          {formData.sales_billing?.rate_source || 'None'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => setShowAuditVouchers(v => !v)}
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: '1px solid #CBD5E1',
                      background: showAuditVouchers ? '#E2E8F0' : '#F8FAFC',
                      color: '#334155',
                      cursor: 'pointer',
                    }}
                  >
                    {showAuditVouchers ? 'Hide Section 05 Audit Voucher Slips' : '+ Show Optional Section 05 Audit Voucher Slips'}
                  </button>
                </div>
              </div>

              {/* Right: 10 Audit Voucher Slips (Collapsible) */}
              {showAuditVouchers && (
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
              )}

            </div>

            {/* ══════════════ 5. LIFECYCLE STAGE, REVISION REASON & REMARKS ══════════════ */}
            <div className="form-section-card console-card sec-indigo">
              <div className="form-section-title">
                <div className="flex-align-gap">
                  <span className="section-pill-badge sec-indigo">
                    <ShieldCheck size={11} />
                    <span>06</span>
                  </span>
                  <span>LR Status Stage{editingLR?._id ? ', Revision Note' : ''} &amp; Trip Remarks <FieldHelp text="Set the current trip lifecycle stage and add en-route instructions or driver remarks." /></span>
                </div>
              </div>

              <div className={editingLR?._id ? 'console-grid-4' : 'console-grid-3'}>
                <div className="form-field-group">
                  <label className="form-label">LR Status Stage <FieldHelp text="Current dispatch stage: Created → Loaded → In Transit → Delivered → Closed (POD)." /></label>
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

                {editingLR?._id && (
                  <div className="form-field-group">
                    <label className="form-label" style={{ color: '#B45309' }}>
                      Revision Reason (RE-{(editingLR.revision_count || 0) + 1})
                    </label>
                    <input
                      type="text"
                      className="form-input font-bold"
                      style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}
                      value={formData.revision_reason || ''}
                      onChange={e => setFormData({ ...formData, revision_reason: e.target.value })}
                      placeholder="e.g. Driver pump slip corrected..."
                    />
                  </div>
                )}

                <div className="form-field-group span-2">
                  <label className="form-label">LR / Trip Remarks <FieldHelp text="En-route instructions, fuel vouchers, driver remarks, or transit notes." /></label>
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

        {/* Live Red Warning Strip if Vehicle / Owner / Driver KYC is Incomplete */}
        {kycEvaluation.issues.length > 0 && (
          <div
            style={{
              margin: '0 22px 10px',
              padding: '10px 14px',
              background: '#FEF2F2',
              border: '1.5px solid #EF4444',
              borderRadius: '10px',
              color: '#991B1B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', minWidth: 0, flex: 1 }}>
              <AlertCircle size={18} color="#DC2626" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '0.76rem', lineHeight: 1.4 }}>
                <strong style={{ color: '#B91C1C', display: 'block' }}>
                  Red KYC Alert: Vehicle / Owner / Driver KYC Incomplete ({kycEvaluation.issues.length} pending)
                </strong>
                <span>{kycEvaluation.issues.slice(0, 4).join(' • ')}{kycEvaluation.issues.length > 4 ? ` • +${kycEvaluation.issues.length - 4} more` : ''}</span>
              </div>

            </div>
            <button
              type="button"
              onClick={() => {
                setQuickVehicleToEdit(kycEvaluation.matchedVehicle || null);
                setIsQuickVehicleModalOpen(true);
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #DC2626',
                background: '#DC2626',
                color: '#FFFFFF',
                fontSize: '0.73rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {kycEvaluation.matchedVehicle ? 'Complete Vehicle KYC' : 'Register Truck KYC'}
            </button>
          </div>
        )}

        {/* Quick Driver Add Modal */}
        <DriverFormModal
          isOpen={isQuickDriverModalOpen}
          isNested={true}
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
                driver_licence_expiry: saved.licence_expiry ? new Date(saved.licence_expiry).toISOString().split('T')[0] : '',
              }));
            }
          }}
        />

        {/* Quick Vehicle Register / Complete KYC Modal */}
        <VehicleFormModal
          isOpen={isQuickVehicleModalOpen}
          isNested={true}
          vehicleToEdit={quickVehicleToEdit}
          defaultDriverId={formData.driver || ''}
          defaultVehicleNumber={formData.vehicle_number || ''}
          onClose={() => {
            setIsQuickVehicleModalOpen(false);
            setQuickVehicleToEdit(null);
          }}
          onSuccess={(saved) => {
            const vObj = saved?.data || saved;
            if (vObj?._id) {
              setVehicles((prev) => [vObj, ...prev.filter((v) => v._id !== vObj._id)]);
              const ownershipMode = vObj.ownership_mode || (String(vObj.type || '').toLowerCase() === 'market' ? 'MARKET' : 'OWN');
              setFormData((prev) => ({
                ...prev,
                vehicle: vObj._id,
                vehicle_number: vObj.vehicle_number || prev.vehicle_number,
                truck_size: vObj.truck_size || prev.truck_size,
                vehicle_ownership_snapshot: ownershipMode,
                vehicle_owner_company: vObj.owner_company?._id || vObj.owner_company || prev.vehicle_owner_company || '',
                vehicle_owner_company_name: vObj.owner_company_name || vObj.transporter_name || prev.vehicle_owner_company_name || '',
                transporter_name: vObj.owner_company_name || vObj.transporter_name || (ownershipMode === 'MARKET' ? '' : (activeCompany?.name ? `${activeCompany.name} (Own Fleet)` : 'Own Fleet')),
                ...(vObj.assigned_driver ? { driver: vObj.assigned_driver?._id || vObj.assigned_driver } : {}),
                ...(vObj.assigned_driver_name ? { driver_name: vObj.assigned_driver_name } : {}),
                ...(vObj.assigned_driver_mobile ? { driver_mobile: vObj.assigned_driver_mobile } : {}),
              }));
            }
          }}
        />

        {/* Red Confirmation Pop-up Modal Before Creating LR with Incomplete Vehicle / Owner KYC */}
        {kycAlertModal.open && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10060,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(3px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
            onClick={() => setKycAlertModal({ open: false, saveAndAddNext: false })}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '500px',
                background: '#FFFFFF',
                borderRadius: '18px',
                border: '2px solid #EF4444',
                boxShadow: '0 24px 55px rgba(185, 28, 28, 0.28)',
                overflow: 'hidden',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  background: '#DC2626',
                  color: '#FFFFFF',
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={20} />
                  <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 850 }}>
                    {kycEvaluation.isMarketCheck
                      ? 'Market Vehicle: Owner / Dispatch KYC Alert'
                      : 'Own Fleet: Statutory / Driver KYC Alert'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setKycAlertModal({ open: false, saveAndAddNext: false })}
                  style={{ background: 'none', border: 'none', color: '#FFFFFF', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', lineHeight: 1.45, fontWeight: 600 }}>
                  Vehicle <strong className="font-mono" style={{ color: '#0F172A' }}>{formData.vehicle_number}</strong> has incomplete Owner, Vehicle, or Driver KYC details:
                </p>

                <ul
                  style={{
                    margin: 0,
                    padding: '10px 14px 10px 28px',
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    borderRadius: '10px',
                    color: '#991B1B',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  {kycEvaluation.issues.map((iss, i) => (
                    <li key={i}>{iss}</li>
                  ))}
                </ul>

                <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748B' }}>
                  You can complete KYC right now OR proceed anyway to generate the LR immediately (this LR will carry a Red <strong>KYC Pending</strong> badge until updated).
                </p>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setKycAlertModal({ open: false, saveAndAddNext: false });
                      setQuickVehicleToEdit(kycEvaluation.matchedVehicle || null);
                      setIsQuickVehicleModalOpen(true);
                    }}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '9px',
                      border: '1.5px solid #DC2626',
                      background: '#FEF2F2',
                      color: '#B91C1C',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Complete KYC Now
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSubmit(null, kycAlertModal.saveAndAddNext, true)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '9px',
                      border: 'none',
                      background: '#DC2626',
                      color: '#FFFFFF',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Proceed Anyway &amp; Generate LR
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* Quick-Add Customer / Billing Party from LR (Saves to Customer Master & auto-catches fields) */}
      {isCustomerModalOpen && (
        <CustomerFormModal
          isOpen={isCustomerModalOpen}
          isNested={true}
          onClose={() => setIsCustomerModalOpen(false)}
          onSuccess={(savedCust) => {
            const cObj = savedCust?.data || savedCust;
            if (!cObj?._id) return;
            setCustomers((prev) => [cObj, ...prev.filter((c) => c._id !== cObj._id)]);
            setConsignors((prev) => [cObj, ...prev.filter((c) => c._id !== cObj._id)]);
            const fullAddr = [cObj.address, cObj.city, cObj.state, cObj.pincode].filter(Boolean).join(', ');
            if (customerModalTarget === 'billing') {
              setFormData((prev) => ({
                ...prev,
                billing_mode: 'CUSTOM_BILLING_PARTY',
                billing_party: cObj._id,
                billing_party_name: cObj.name || '',
                billing_party_gstin: cObj.gstin || '',
                billing_party_pan: cObj.pan_no || '',
                billing_party_address: fullAddr,
                billing_party_state_code: cObj.state_code || '',
              }));
            } else {
              setFormData((prev) => ({
                ...prev,
                customer: cObj._id,
                customer_name: cObj.name || '',
                consignor_id: cObj._id,
                consignor: cObj.name || '',
                consignor_address: fullAddr,
                consignor_city: cObj.city || '',
                consignor_state: cObj.state || '',
                consignor_gstin: cObj.gstin || '',
                consignor_mobile: cObj.phone || cObj.contact_no || '',
                billing_mode: cObj.billing_mode || 'DIRECT',
                billing_party: cObj.billing_party?._id || cObj.billing_party || cObj._id,
                billing_party_name: cObj.billing_party_name || cObj.name || '',
                billing_party_gstin: cObj.billing_party_gstin || cObj.gstin || '',
                billing_party_pan: cObj.billing_party_pan || cObj.pan_no || '',
                billing_party_address: cObj.billing_party_address || fullAddr,
                billing_party_state_code: cObj.billing_party_state_code || cObj.state_code || '',
              }));
            }
            setIsCustomerModalOpen(false);
          }}
        />
      )}

      {/* Quick-Add Consignor / Consignee from LR (Saves to Master with Address) */}
      {showConsignorModal && (() => {
        const bkCustId =
          typeof selectedBooking?.customer === 'object'
            ? selectedBooking.customer?._id
            : selectedBooking?.customer;
        return (
          <ConsignorFormModal
            isOpen={showConsignorModal}
            isNested={true}
            defaultRole={consignorModalRole}
            defaultCustomerId={bkCustId || ''}
            defaultCustomerName={formData.customer_name || ''}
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
        );
      })()}

      {/* Quick Add Fuel Pump Modal */}
      {showFuelPumpModal && (
        <FuelPumpQuickModal
          isOpen={showFuelPumpModal}
          isNested={true}
          offices={offices}
          defaultOfficeId={formData.dispatch_office || user?.default_office || ''}
          onClose={() => setShowFuelPumpModal(false)}
          onSuccess={(savedPump) => {
            if (!savedPump?._id) return;
            setFuelPumps(prev => [savedPump, ...prev.filter(p => p._id !== savedPump._id)]);
            const isCombined = savedPump.entry_mode === 'COMBINED_AMOUNT_ONLY';
            setFormData(prev => {
              const updated = [...(prev.fuel_entries || [])];
              const cur = updated[fuelPumpTargetIdx] || {};
              updated[fuelPumpTargetIdx] = {
                ...cur,
                fuel_pump: savedPump._id,
                pump_name: savedPump.name,
                entry_mode: savedPump.entry_mode || 'DETAILED_LTR_RATE',
                diesel_rate: isCombined ? '' : (savedPump.default_diesel_rate ? String(savedPump.default_diesel_rate) : ''),
                paid_office: savedPump.office?._id || savedPump.office || cur.paid_office || prev.dispatch_office || '',
                paid_office_name: savedPump.office_name || savedPump.office?.name || '',
              };
              return { ...prev, fuel_entries: updated };
            });
          }}
        />
      )}

      {/* Quick Add Charge Head Modal */}
      {showChargeHeadModal && (
        <ExpenseHeadQuickModal
          isOpen={showChargeHeadModal}
          isNested={true}
          defaultModule="LR"
          onClose={() => setShowChargeHeadModal(false)}
          onSuccess={(savedHead) => {
            if (!savedHead?._id) return;
            setExpenseHeads(prev => [savedHead, ...prev.filter(h => h._id !== savedHead._id)]);
            setFormData(prev => {
              const updated = [...(prev.charges_breakdown || [])];
              if (updated[chargeHeadTargetIdx]) {
                updated[chargeHeadTargetIdx] = {
                  ...updated[chargeHeadTargetIdx],
                  charge_type: savedHead.name,
                  category: savedHead.charge_category || updated[chargeHeadTargetIdx].category || 'Port / Handling',
                  payment_mode: savedHead.default_payment_mode || 'Cash',
                  cash_type: savedHead.default_payment_mode || 'Cash',
                  amount: Number(updated[chargeHeadTargetIdx].amount) > 0
                    ? updated[chargeHeadTargetIdx].amount
                    : (Number(savedHead.default_amount) || 0),
                };
              }
              return { ...prev, charges_breakdown: updated };
            });
          }}
        />
      )}

      {/* Port (POL / POD) Quick Add Modal */}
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
    </div>
  );
};

export default CreateLRModal;
