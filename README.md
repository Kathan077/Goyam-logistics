# Goyam Logistics - Enterprise Logistics Management System
> **Sanmora Project** | Production-Grade System Architecture & Blueprint

---

## 📋 Executive Overview

**Goyam Logistics** is an enterprise-grade web application built to streamline container logistics, from shipping line booking intake to delivery, Proof of Delivery (POD) upload, and container retention tracking.

The system is designed with a decoupled **MERN** (MongoDB, Express.js, React, Node.js) architecture with strict separation of concerns, enterprise security, and auditability.

---

## 🏛️ System Scope & Business Modules

### 1. Booking Management Module
- **Booking Intake & Auto-Numbering**: Automatic serial generation (`BK-YYYY-XXXXX`) with configurable prefix and yearly reset.
- **Order Details**: Captures shipping line, unique booking ref no, mail date/time, customer details, consignor/consignee, route (pickup yard, loading CFS/factory, destination ICD/port), cut-off time, vessel/voyage, cargo remarks, and container lines (20 ft & 40 ft, Dry/Reefer/Open Top).
- **Lifecycle Statuses**: `Draft` ➔ `Confirmed` ➔ `In Progress` ➔ `Completed` ➔ `Cancelled`.
- **Field Lock & Governance**: Upon confirmation, sensitive fields (customer, booking ref no, container lines) lock; edits require Admin approval and create immutable audit log entries.
- **Pending Counters**: Real-time counter per size (`Total`, `Assigned`, `Pending`) and automated modal prompts alerting operators of remaining unassigned containers.

### 2. Lorry Receipt (LR) Management Module
- **Trip Document Generation**: One LR = One truck trip. Auto-generated serial (`LR-YYYY-XXXXX`, never reused).
- **Vehicle & Driver Assignment**: Supports Own fleet and Market (hired) vehicles. Automatically syncs vehicle specs from Master; allows manual entry with option to save to master.
- **Container Allocation**: Holds 1 or 2 containers based on truck size. Validates container ISO 6346 format and check-digit.
- **Multi-Leg Route & Distance Tracking**: From ➔ Via (multiple stops) ➔ To with leg-wise KM calculation against Distance Master.
- **Trip Expenses & P&L**: Tracks Freight, Kick-off Money (driver cash advance), Fuel, Toll, Maintenance, Loading/Unloading, and Market Hire Charges. Calculates **Profit per LR** (`Freight - Total Expenses`).
- **Status Lifecycle**: `Created` ➔ `Loaded` ➔ `In Transit` (Departure date mandatory) ➔ `Delivered` ➔ `Closed` (POD uploaded & expenses finalised) ➔ `Cancelled`.
- **Dual PDF Generator (< 3 seconds)**:
  - **Company Copy**: Complete document including full pricing, advances, expenses, and margins.
  - **Driver Copy**: Route instructions, stops, KM, signatures, stamp area, and QR code (all commercial prices hidden).

### 3. Truck & Container Capacity Check Engine
- **Physical Capacity Rule**: $\sum \text{Container Length} \le \text{Truck Size}$
  - **20 ft Truck**: Exactly one 20 ft container allowed. (Two 20 ft or 40 ft blocked).
  - **40 ft Truck**: Exactly one 40 ft container OR two 20 ft containers allowed. (Two 40 ft or 40 ft + 20 ft blocked).
  - Treated: 40 ft HC counts as 40 ft.
- Real-time indicator displaying: `Capacity: X ft | Used: Y ft | Remaining: Z ft`.

### 4. Container Number Register & Retention Engine
- **The Problem**: Shipping lines legitimately cycle container numbers over time. Indefinite uniqueness checks cause false blocks.
- **Retention Window**:
  - `Effective Date` = Departure Date (if entered) or Planned Date.
  - `Removal Date` = Effective Date + Retention Days (default 30 days, configurable 30 to 60 days).
- **Daily Automated Purge Job**: Scheduled daily cron service purges expired register entries and logs details in `purge_logs`.
- **Safeguards**:
  - Delete only register entry; historical LR and POD records remain intact.
  - Open trips (`Created`, `Loaded`, `In Transit`) remain strictly blocked even past Removal Date.
  - Cancelled LRs instantly release the container number.
  - Same container cannot appear twice on the same LR.

### 5. Master Data Management
1. **Customer Master**: Name, billing address, contact person, phone, email.
2. **Shipping Line Master**: Carrier name, contact person, official email.
3. **Vehicle Master**: Vehicle no, truck size (20/40 ft), own/market, transporter, insurance/fitness/permit/PUC expiry.
4. **Driver Master**: Full name, contact mobile, licence number, licence expiry date.
5. **Location Master**: Hub name, city, location type (`yard`, `factory`, `port`, `ICD`).
6. **Distance Master**: Origin, destination, standard road distance (KM).
7. **Expense Head Master**: Expense name, status (`active`/`inactive`).

### 6. Role-Based Access Control (RBAC)
| Role | Permissions & Scope |
| :--- | :--- |
| **Admin** | Unrestricted access: Masters, retention config, user management, cancel confirmed bookings, unlock closed LRs, override blocks. |
| **Booking Executive** | Create, edit, and confirm bookings. |
| **Operations Executive** | Create & edit LRs, assign vehicles & drivers, update trip status, download LRs, upload PODs. |
| **Accounts** | Enter/audit LR trip expenses, driver advances, review P&L financial reports. |
| **Viewer** | Read-only access to bookings, LRs, and reports. |

### 7. Real-Time Alerts & Automated Notifications
- Pending containers prompt when navigating away or opening booking.
- Booking cut-off approaching within 24 hours with pending containers.
- Driver licence and vehicle document expiry warnings (< 30 days).
- LR Delivered but POD not uploaded alert.
- Stale Confirmed bookings without LR assignment.
- Container numbers scheduled for retention purge in upcoming days.

### 8. Analytics & Reporting (Excel & PDF Export)
1. Booking-wise summary (Total, Assigned, Pending containers by size).
2. Pending containers report.
3. Comprehensive LR operational report (by date, customer, vehicle, driver, status).
4. Vehicle-wise trip and expense analysis.
5. Driver-wise trip count and kick-off money ledger.
6. Customer-wise bookings and container volume.
7. Profitability report (per LR and per Booking).
8. Route-wise trips and cumulative kilometerage.
9. POD pending report.
10. Container register audit and retention tracking report.

### 9. Immutable Audit Logging
- Every mutation (create, update, cancel, status transition, date alteration, PDF download, admin override, purge) is logged.
- Schema stores: User ID, Timestamp (IST), Entity, Field, Old Value, New Value, Action.
- Audit records are strictly append-only and cannot be updated or deleted.

---

## 🗂️ Complete Directory & File Structure (Pro-Level)

```
Goyam logistics/
├── client/                                    # Frontend Web Application (React + Vite)
│   ├── public/
│   │   ├── favicon.ico                        # Application favicon
│   │   └── logo.svg                           # Goyam Logistics vector logo
│   ├── src/
│   │   ├── assets/
│   │   │   ├── icons/                         # SVG icons & symbols
│   │   │   └── images/                        # Illustrations & badges
│   │   ├── components/
│   │   │   ├── common/                        # Reusable atomic UI components
│   │   │   │   ├── AlertBanner.jsx
│   │   │   │   ├── Badge.jsx
│   │   │   │   ├── Breadcrumb.jsx
│   │   │   │   ├── Button.jsx
│   │   │   │   ├── Card.jsx
│   │   │   │   ├── ConfirmModal.jsx
│   │   │   │   ├── DataTable.jsx
│   │   │   │   ├── DatePicker.jsx
│   │   │   │   ├── Dropdown.jsx
│   │   │   │   ├── EmptyState.jsx
│   │   │   │   ├── FileUpload.jsx
│   │   │   │   ├── Input.jsx
│   │   │   │   ├── LoadingSpinner.jsx
│   │   │   │   ├── Modal.jsx
│   │   │   │   ├── Pagination.jsx
│   │   │   │   ├── QRCodeDisplay.jsx
│   │   │   │   ├── SearchBar.jsx
│   │   │   │   ├── StatCard.jsx
│   │   │   │   └── Toast.jsx
│   │   │   ├── feedback/                      # Logistics domain feedback components
│   │   │   │   ├── CapacityIndicator.jsx      # Truck 20ft/40ft visual meter
│   │   │   │   ├── ExpiryWarningBadge.jsx     # Document expiry indicator
│   │   │   │   └── PendingContainersModal.jsx # Pending container alert prompt
│   │   │   ├── layout/                        # App shell layouts
│   │   │   │   ├── AppLayout.jsx
│   │   │   │   ├── AuthLayout.jsx
│   │   │   │   ├── Footer.jsx
│   │   │   │   ├── Header.jsx
│   │   │   │   ├── Navbar.jsx
│   │   │   │   └── Sidebar.jsx
│   │   │   └── pdf/                           # PDF preview & print templates
│   │   │       ├── CompanyCopyPreview.jsx     # Full financial copy
│   │   │       └── DriverCopyPreview.jsx      # Gate/Driver instructions copy
│   │   ├── context/                           # React Context providers
│   │   │   ├── AlertContext.jsx
│   │   │   ├── AuthContext.jsx
│   │   │   └── ThemeContext.jsx
│   │   ├── hooks/                             # Custom React hooks
│   │   │   ├── useAlerts.js
│   │   │   ├── useAuth.js
│   │   │   ├── useCapacityCheck.js
│   │   │   ├── useDebounce.js
│   │   │   ├── useExport.js
│   │   │   └── usePermissions.js
│   │   ├── pages/                             # Screen views
│   │   │   ├── audit-logs/
│   │   │   │   └── AuditLogsPage.jsx
│   │   │   ├── auth/
│   │   │   │   ├── ForgotPasswordPage.jsx
│   │   │   │   └── LoginPage.jsx
│   │   │   ├── bookings/
│   │   │   │   ├── BookingCreatePage.jsx
│   │   │   │   ├── BookingDetailPage.jsx
│   │   │   │   ├── BookingEditPage.jsx
│   │   │   │   └── BookingListPage.jsx
│   │   │   ├── container-register/
│   │   │   │   └── ContainerRegisterPage.jsx
│   │   │   ├── dashboard/
│   │   │   │   └── DashboardPage.jsx
│   │   │   ├── lrs/
│   │   │   │   ├── LRCreatePage.jsx
│   │   │   │   ├── LRDetailPage.jsx
│   │   │   │   ├── LREditPage.jsx
│   │   │   │   └── LRListPage.jsx
│   │   │   ├── masters/
│   │   │   │   ├── CustomersPage.jsx
│   │   │   │   ├── DistancesPage.jsx
│   │   │   │   ├── DriversPage.jsx
│   │   │   │   ├── ExpenseHeadsPage.jsx
│   │   │   │   ├── LocationsPage.jsx
│   │   │   │   ├── ShippingLinesPage.jsx
│   │   │   │   └── VehiclesPage.jsx
│   │   │   ├── notifications/
│   │   │   │   └── NotificationsPage.jsx
│   │   │   ├── reports/
│   │   │   │   ├── BookingSummaryReportPage.jsx
│   │   │   │   ├── CustomerWiseReportPage.jsx
│   │   │   │   ├── DriverAdvanceReportPage.jsx
│   │   │   │   ├── LRReportPage.jsx
│   │   │   │   ├── PendingContainersReportPage.jsx
│   │   │   │   ├── PODPendingReportPage.jsx
│   │   │   │   ├── ProfitReportPage.jsx
│   │   │   │   ├── ReportsOverviewPage.jsx
│   │   │   │   ├── RouteDistanceReportPage.jsx
│   │   │   │   └── VehicleExpenseReportPage.jsx
│   │   │   ├── settings/
│   │   │   │   ├── RetentionSettingsPage.jsx
│   │   │   │   ├── SystemSettingsPage.jsx
│   │   │   │   └── UserManagementPage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── routes/
│   │   │   ├── AppRoutes.jsx
│   │   │   └── ProtectedRoute.jsx
│   │   ├── services/                          # API client connectors
│   │   │   ├── api.js                         # Axios / Fetch client instance
│   │   │   ├── audit.service.js
│   │   │   ├── auth.service.js
│   │   │   ├── booking.service.js
│   │   │   ├── containerRegister.service.js
│   │   │   ├── lr.service.js
│   │   │   ├── master.service.js
│   │   │   ├── notification.service.js
│   │   │   ├── report.service.js
│   │   │   └── setting.service.js
│   │   ├── styles/                            # Base CSS & Variables
│   │   │   ├── globals.css
│   │   │   └── variables.css
│   │   ├── utils/                             # Client-side utility helpers
│   │   │   ├── capacityCalculator.js
│   │   │   ├── currencyFormatter.js
│   │   │   ├── dateFormatter.js
│   │   │   ├── exportToExcel.js
│   │   │   ├── exportToPdf.js
│   │   │   └── isoContainerValidator.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── server/                                    # Backend REST API Service (Node.js + Express)
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js                    # MongoDB Mongoose connection
│   │   │   ├── env.js                         # Environment variables validator
│   │   │   ├── logger.js                      # Winston/Morgan logger
│   │   │   └── multer.js                      # File upload engine
│   │   ├── constants/
│   │   │   ├── errorCodes.js
│   │   │   ├── roles.js
│   │   │   └── statuses.js
│   │   ├── controllers/                       # HTTP request handlers
│   │   │   ├── alert.controller.js
│   │   │   ├── audit.controller.js
│   │   │   ├── auth.controller.js
│   │   │   ├── booking.controller.js
│   │   │   ├── containerRegister.controller.js
│   │   │   ├── lr.controller.js
│   │   │   ├── master.controller.js
│   │   │   ├── pdf.controller.js
│   │   │   ├── report.controller.js
│   │   │   ├── setting.controller.js
│   │   │   └── user.controller.js
│   │   ├── jobs/                              # Scheduled background cron jobs
│   │   │   ├── containerRetentionPurge.job.js # Daily purge of expired container entries
│   │   │   ├── databaseBackup.job.js          # Scheduled database backup
│   │   │   ├── docExpiryAlert.job.js          # Daily scanner for expiring licenses/docs
│   │   │   ├── pendingBookingCutoffAlert.job.js# 24hr cut-off reminder job
│   │   │   └── scheduler.js                   # Node-cron coordinator
│   │   ├── middlewares/                       # Express pipeline middlewares
│   │   │   ├── auditLogger.middleware.js      # Immutable audit trail capturer
│   │   │   ├── auth.middleware.js             # JWT bearer verifier
│   │   │   ├── errorHandler.middleware.js     # Global error responder
│   │   │   ├── rateLimiter.middleware.js      # API rate limiter
│   │   │   ├── roleCheck.middleware.js        # RBAC enforcer
│   │   │   └── validateRequest.middleware.js  # Joi / Zod validator runner
│   │   ├── models/                            # Mongoose ODM schemas
│   │   │   ├── AuditLog.model.js
│   │   │   ├── Booking.model.js
│   │   │   ├── ContainerRegister.model.js
│   │   │   ├── CustomerMaster.model.js
│   │   │   ├── DistanceMaster.model.js
│   │   │   ├── DriverMaster.model.js
│   │   │   ├── ExpenseHeadMaster.model.js
│   │   │   ├── LocationMaster.model.js
│   │   │   ├── LR.model.js
│   │   │   ├── Notification.model.js
│   │   │   ├── PurgeLog.model.js
│   │   │   ├── Setting.model.js
│   │   │   ├── ShippingLineMaster.model.js
│   │   │   ├── User.model.js
│   │   │   └── VehicleMaster.model.js
│   │   ├── routes/                            # Route routing tables
│   │   │   ├── alert.routes.js
│   │   │   ├── audit.routes.js
│   │   │   ├── auth.routes.js
│   │   │   ├── booking.routes.js
│   │   │   ├── containerRegister.routes.js
│   │   │   ├── index.routes.js
│   │   │   ├── lr.routes.js
│   │   │   ├── master.routes.js
│   │   │   ├── pdf.routes.js
│   │   │   ├── report.routes.js
│   │   │   ├── setting.routes.js
│   │   │   └── user.routes.js
│   │   ├── services/                          # Core business logic services
│   │   │   ├── audit.service.js
│   │   │   ├── auth.service.js
│   │   │   ├── booking.service.js
│   │   │   ├── capacityCheck.service.js
│   │   │   ├── containerRegister.service.js
│   │   │   ├── lr.service.js
│   │   │   ├── notification.service.js
│   │   │   ├── numberSequence.service.js
│   │   │   ├── pdfGenerator.service.js
│   │   │   └── report.service.js
│   │   ├── utils/                             # Server utilities
│   │   │   ├── apiResponse.js
│   │   │   ├── customError.js
│   │   │   ├── dateHelper.js
│   │   │   ├── isoContainerValidator.js
│   │   │   ├── qrCodeGenerator.js
│   │   │   └── sequenceGenerator.js
│   │   ├── validators/                        # Schema input validation
│   │   │   ├── auth.validator.js
│   │   │   ├── booking.validator.js
│   │   │   ├── lr.validator.js
│   │   │   ├── master.validator.js
│   │   │   └── setting.validator.js
│   │   ├── app.js
│   │   └── server.js
│   ├── uploads/                               # Secure file storage
│   │   ├── attachments/                       # Booking mail attachments
│   │   └── pods/                              # Proof of Delivery documents
│   ├── .env.example
│   └── package.json
│
├── masters/                                   # Standalone Master Seed Data & Management
│   ├── seeds/
│   │   ├── customers.seed.json
│   │   ├── distances.seed.json
│   │   ├── drivers.seed.json
│   │   ├── expenseHeads.seed.json
│   │   ├── locations.seed.json
│   │   ├── shippingLines.seed.json
│   │   └── vehicles.seed.json
│   └── scripts/
│       ├── seedMasters.js
│       └── validateMasters.js
│
├── shared/                                    # Shared Constants, Rules & Validators
│   ├── constants/
│   │   ├── containerSizes.js
│   │   ├── errorMessages.js
│   │   ├── expenseTypes.js
│   │   ├── locationTypes.js
│   │   ├── lrStatuses.js
│   │   ├── orderStatuses.js
│   │   ├── retentionLimits.js
│   │   ├── userRoles.js
│   │   └── vehicleTypes.js
│   ├── rules/
│   │   ├── capacityMatrix.js
│   │   └── statusFlowRules.js
│   └── validators/
│       ├── isoContainerRules.js
│       └── phoneLicenceRules.js
│
├── docs/                                      # System Architecture & Technical Specs
│   ├── architecture/
│   │   ├── SYSTEM_DESIGN.md
│   │   └── DATA_FLOW.md
│   ├── database/
│   │   ├── MONGO_SCHEMAS.md
│   │   └── INDEXING_STRATEGY.md
│   ├── business-rules/
│   │   ├── CAPACITY_CHECK_RULES.md
│   │   ├── CONTAINER_RETENTION_RULES.md
│   │   ├── LR_LIFECYCLE_RULES.md
│   │   └── ROLE_PERMISSIONS_MATRIX.md
│   ├── api/
│   │   ├── API_ENDPOINTS.md
│   │   └── ERROR_HANDLING.md
│   └── SRS_SUMMARY.md
│
├── scripts/                                   # Operational DevOps & Utility Scripts
│   ├── backupDatabase.sh
│   ├── purgeContainers.js
│   └── setupDev.js
│
├── .env.example
├── .gitignore
├── docker-compose.yml
└── package.json
```

---

## 🚦 Next Phase Implementation Roadmap

Now that the complete structural architecture is ready with **Zero Code**, implementation can proceed systematically step-by-step:

1. **Phase 1: Environment & Shared Primitives**
   - Configure dependencies (`package.json`), environment variables, and shared enums.
2. **Phase 2: Database Layer & Master Seeding**
   - Connect Mongoose to MongoDB and implement schemas with compound indexes.
   - Seed all master entities (`customers`, `shipping_lines`, `vehicles`, `drivers`, `locations`, `distances`, `expense_heads`).
3. **Phase 3: Core Backend Services & APIs**
   - Implement RBAC authentication (`JWT`, bcrypt).
   - Implement Booking & LR services with sequence generators (`BK-YYYY-XXXXX`, `LR-YYYY-XXXXX`).
   - Implement Truck Capacity Validation logic.
   - Implement Container Register, ISO validation, and Retention Purge Cron job.
   - Implement PDF Generator service (< 3s target).
4. **Phase 4: Frontend Development (React + Vite)**
   - Setup layout shells, theme tokens, and routing.
   - Implement interactive forms with real-time capacity meters and pending alerts.
   - Build Master data CRUD management interfaces.
   - Build Report dashboards with Excel and PDF export.
5. **Phase 5: End-to-End Testing & Deployment**
   - Multi-user concurrency testing, audit log validation, and automated DB backup verification.
