# Web-Based Essential Goods Distribution and Inventory Management System
### North Shewa Zone Administration — Amhara National Regional State, Ethiopia

A full-stack, role-based inventory management and essential goods distribution platform built for the administrative offices (Zone, Woredas, Kebeles, and Cooperative Stores) of North Shewa Zone, Amhara Region, Ethiopia.

The system replaces legacy paper-based ledgers with a centralized, transparent platform providing multi-tier inventory tracking, First-Expiry-First-Out (FEFO) batch issuing, duplicate beneficiary prevention, family-based quota enforcement, and ACID transaction distribution recording with official printable receipts and transfer notes.

---

## Administrative Hierarchy & Role-Based Access Control (RBAC)

The system enforces strict multi-tier hierarchy and office-level scoping:

```
North Shewa Zone Administration (Zone Store & Oversight)
  │
  ├── Debre Berhan City Administration (Woreda Store & Approval)
  │     ├── Baso Kebele (Case Study) & Cooperative Store
  │     ├── Kebele 01 (Tegbared)
  │     ├── Kebele 02
  │     └── Kebele 03
  └── 27 Additional Woredas / City Administrations across North Shewa Zone
```

### System Actors & Permissions

| Role | Administrative Scope | Primary Responsibilities |
|---|---|---|
| **System Administrator (`SYSTEM_ADMIN` / `admin`)** | System-Wide | Dedicated Admin Console (`/admin`): user accounts, administrative offices, goods catalog, quota rules, alert thresholds, backup snapshots, and immutable audit logs. |
| **Zone Trade Expert (`ZONE_EXPERT` / `zone_officer`)** | Zone-Wide | Reviews & approves Woreda stock requests, sets price ceilings, allocates Woreda shares, monitors zone inventory, triggers alert scans. |
| **Woreda Trade Officer (`WOREDA_OFFICER` / `woreda_officer`)** | Woreda + Kebeles | Submits requests to Zone, approves Kebele requests, provisions Kebele/Storekeeper accounts, issues allocation letters. |
| **Kebele Record Officer (`KEBELE_OFFICER` / `kebele_officer`)** | Kebele Level | Registers & verifies household beneficiaries (Fayda ID duplicate prevention), schedules Got pickups, executes subsidized distributions, issues receipts. |
| **Cooperative Storekeeper (`STOREKEEPER` / `store_manager`)** | Warehouse / Store | Receives supplier shipments, dispatches transfers via FEFO, confirms receipts & logs discrepancies, operates POS handover & daily cash report. |

---

## Core Business Rules & Features

- **Duplicate Prevention (`FR-BEN-02`, `FR-BEN-03`)**: System-wide unique ID validation (Fayda / Kebele / Dependent IDs) and soft duplicate warnings for matching name + phone in the same Kebele.
- **Family Quota Allocation (`FR-QTA-01`, `FR-QTA-02`)**:
  `Allowed Quota = min(QuantityPerPerson * FamilySize, MaxPerHousehold)`
  `Remaining Quota = Allowed Quota - UsedInPeriod`
- **First-Expiry-First-Out (FEFO) (`FR-INV-05`)**: Earliest expiring available non-expired batch is automatically deducted first on transfers and distributions. Expired batches are blocked.
- **ACID Atomic Transactions (`FR-DST-03`)**: Kebele store inventory deduction, beneficiary quota balance update, and distribution record creation execute inside a single MongoDB replica-set transaction.
- **Official Printable Documents (`FR-DST-04`, `FR-TRF-04`)**: Generates unique receipt codes (e.g. `RC-NSZW01K04-2026-11-0001`), printable household booklets, allocation letters, Got notices, and Stock Transfer Notes.
- **Discrepancy Reporting & In-App Notifications (`FR-TRF-03`, `FR-ALT-01`)**: Detects sent vs. received mismatches upon arrival, alerts oversight officers, and pushes workflow notifications to the header bell.
- **Rule-Based Automated Alerts & Configurable Thresholds (`FR-ALT-01` to `FR-ALT-05`, `BR-14`)**: Daily cron job and manual scanner check low stock, expiring batches, and overdue in-transit transfers using configurable thresholds in Admin Settings.
- **Filterable Reports & CSV/PDF Exports (`FR-RPT-02`, `FR-RPT-03`)**: Filter by office, commodity, date range, status, and movement type across Inventory, Distribution, Beneficiaries, and Stock Movements reports with UTF-8 BOM CSV (Excel) and print/PDF export.
- **Bilingual Interface (`FR-I18N-01`)**: English and Amharic (`አማርኛ`) translation switcher.
- **Immutable Audit Trail & Security Hardening (`FR-AUD-01`, `FR-AUD-02`)**: Tamper-proof logging (including login and logout), account lockout after 5 failed attempts, `express-rate-limit` protection, strong password rules, and object-level office scoping.

---

## Technology Stack

- **Frontend**: React 18, React Router v7 (lazy route code splitting), Axios, Lucide React Icons, i18next & react-i18next, Vite.
- **Backend**: Node.js & Express.js, MongoDB (Mongoose with replica set transaction support), JWT authentication, bcryptjs, Helmet, `express-rate-limit`, Morgan, Node-Cron.
- **Testing**: Jest, Supertest, MongoDB-Memory-Server.

---

## Quick Start Guide

### Prerequisites
- Node.js (v18+)
- npm (v9+)

### 1. Backend Setup & Database Seeding

```bash
cd backend
npm install
npm run seed
```

### 2. Run Tests

```bash
cd backend
npm test
```

*(Note: Integration suites use `mongodb-memory-server`, which requires local loopback port binding.)*

### 3. Start Backend Server

```bash
cd backend
npm start
# Server starts at http://localhost:5000
# Health check: http://localhost:5000/api/v1/health
```

### 4. Start Frontend Client

```bash
cd frontend
npm install
npm run dev
# Vite dev server starts at http://localhost:5173
```

---

## Demo Credentials

All seeded demo accounts share the default password: **`Admin@123456`**

| Username | Role | Office Location |
|---|---|---|
| `admin` | System Administrator (`SYSTEM_ADMIN`) | North Shewa Zone Administration |
| `zone_expert` | Zone Trade Expert (`ZONE_EXPERT`) | North Shewa Zone Administration |
| `woreda_officer` | Woreda Trade Officer (`WOREDA_OFFICER`) | Debre Berhan City Administration |
| `kebele_officer` | Kebele Record Officer (`KEBELE_OFFICER`) | Baso Kebele |
| `storekeeper` | Cooperative Storekeeper (`STOREKEEPER`) | Baso Kebele Cooperative Store |

*(Legacy aliases `zone_officer` and `store_manager` are also seeded; quick-login buttons are available on `/login`.)*

---

## Key API Endpoints (`/api/v1`)

| Category | Endpoint | Method | Description |
|---|---|---|---|
| **Auth** | `/auth/login`, `/auth/logout` | POST | Authenticates user (JWT) and records login/logout audit logs |
| | `/auth/me` | GET | Returns authenticated user profile |
| | `/auth/change-password` | POST | Updates current user password with strength validation |
| **Inventory** | `/inventory`, `/inventory/movements`, `/inventory/expiring` | GET | Lists FEFO stock batches, immutable movements ledger, and expiring stock |
| | `/inventory/receive`, `/inventory/adjust`, `/inventory/write-off` | POST | Records supplier deliveries, audited adjustments, and expired write-offs |
| **Requests & Transfers** | `/stock-requests`, `/stock-requests/:id/decide`, `/stock-requests/:id/cancel` | GET, POST | Hierarchical stock requests, approvals, and cancellations |
| | `/transfers`, `/transfers/dispatch`, `/transfers/:id/receive` | GET, POST | Dispatches transfers via FEFO, confirms receipts, logs discrepancies |
| **Beneficiaries & Distribution** | `/beneficiaries`, `/beneficiaries/check-id`, `/beneficiaries/:id/verify` | GET, POST | Register, check global ID uniqueness, and verify households |
| | `/quota-rules/beneficiary/:id`, `/distributions`, `/distributions/:id/receipt` | GET, POST | Calculates monthly family quota, executes atomic distribution & receipt |
| **Enterprise Workstations** | `/distribution-management/zone/*`, `/woreda/*`, `/store/*`, `/schedules` | GET, POST, PUT | Zone allocations, price ceilings, Woreda dashboards, POS handover, Got schedules |
| **Monitoring & Admin** | `/dashboard/summary`, `/reports/inventory`, `/reports/distribution`, `/reports/beneficiaries`, `/reports/movements` | GET | Scoped dashboard metrics and filterable reports |
| | `/alerts`, `/alerts/:id/dismiss`, `/alerts/scan` | GET, PATCH, POST | Rule-based alerts and manual scan trigger |
| | `/notifications`, `/notifications/:id/read`, `/notifications/read-all` | GET, PATCH | In-app workflow notifications |
| | `/settings`, `/settings/:key` | GET, PUT | Configurable alert thresholds (`expiryWarningDays`, `transferOverdueDays`) |
| | `/audit-logs` | GET | Immutable audit log (`SYSTEM_ADMIN` only) |

---

## Architecture & UML Diagrams
See [docs/specification.md](docs/specification.md) for the full project specification and [docs/diagrams.md](docs/diagrams.md) for Mermaid architecture, use-case, sequence, and ER diagrams.
