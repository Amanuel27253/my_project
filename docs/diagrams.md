# System Architecture & UML Diagrams
**Essential Goods Distribution and Inventory Management System — North Shewa Zone**

---

## 1. Three-Tier System Architecture

```mermaid
flowchart LR
    Browser["Presentation Layer\nReact 18 + Vite SPA\n(English / Amharic i18n)"]
    API["Application Layer\nNode.js + Express REST API\n(JWT Auth, RBAC, Rate Limiting, FEFO, Cron Alerts)"]
    DB["Data Layer\nMongoDB Replica Set\n(ACID Multi-Document Transactions)"]

    Browser -->|"HTTPS / JSON (Bearer JWT)"| API
    API -->|"Mongoose ODM"| DB
```

---

## 2. Actors & Use Case Overview

```mermaid
flowchart TD
    Admin["System Administrator (SYSTEM_ADMIN)"]
    Zone["Zone Trade Expert (ZONE_EXPERT)"]
    Woreda["Woreda Trade Officer (WOREDA_OFFICER)"]
    Kebele["Kebele Record Officer (KEBELE_OFFICER)"]
    Store["Cooperative Storekeeper (STOREKEEPER)"]
    Cron["Daily Alert Scheduler"]

    Admin --> UC1["Manage Users, Offices, Goods, Quota Rules & Settings"]
    Admin --> UC2["Review Audit Logs & Trigger Database Backups"]
    Zone --> UC3["Review Woreda Stock Requests & Set Price Ceilings"]
    Zone --> UC4["Allocate Quota Shares & Trigger Alert Scans"]
    Woreda --> UC5["Submit Requests to Zone & Approve Kebele Requests"]
    Woreda --> UC6["Provision Kebele / Storekeeper Accounts & Issue Letters"]
    Kebele --> UC7["Register & Verify Households (Unique Fayda ID Check)"]
    Kebele --> UC8["Execute Distributions, View History & Schedule Gots"]
    Store --> UC9["Receive Supplier Stock, Dispatch Transfers (FEFO) & Confirm Arrival"]
    Store --> UC10["Execute Counter POS Handover & Daily Cash Report"]
    Cron --> UC11["Scan Low Stock, Expiring Batches & Overdue Transfers"]
```

---

## 3. Supply Chain & Atomic Distribution Sequence

```mermaid
sequenceDiagram
    actor KebeleOff as Kebele Officer
    actor WoredaOff as Woreda Officer
    actor StoreMgr as Storekeeper
    participant API as Express API & Services
    participant DB as MongoDB Replica Set

    KebeleOff->>API: POST /api/v1/stock-requests (Kebele -> Woreda)
    API->>DB: Create StockRequest + Notify Woreda Officers
    WoredaOff->>API: POST /api/v1/stock-requests/:id/decide (approve)
    API->>DB: Update approved qty + Notify Storekeepers

    StoreMgr->>API: POST /api/v1/transfers/dispatch
    API->>DB: Deduct earliest-expiry batches (FEFO) + Create StockTransfer (in_transit)
    StoreMgr->>API: POST /api/v1/transfers/:id/receive
    API->>DB: Credit receiving office + Flag discrepancy alert if mismatch

    KebeleOff->>API: POST /api/v1/beneficiaries (Unique Fayda ID check)
    API->>DB: Reject if global collision else save household
    KebeleOff->>API: POST /api/v1/distributions
    API->>DB: ACID Transaction (Check Quota -> FEFO Deduct -> Update QuotaBalance -> Save Distribution + Receipt)
    API-->>KebeleOff: Return Official Receipt (RC-KEB-YYYY-MM-XXXX)
```

---

## 4. Core Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    LOCATION ||--o{ LOCATION : "parentId (Zone->Woreda->Kebele)"
    LOCATION ||--o{ USER : "assigned office"
    LOCATION ||--o{ INVENTORY : "stores batches"
    LOCATION ||--o{ BENEFICIARY : "kebeleId / woredaId"
    GOODS ||--o{ INVENTORY : "batch item"
    GOODS ||--o{ QUOTA_RULE : "monthly limit"
    BENEFICIARY ||--o{ QUOTA_BALANCE : "tracks period usage"
    BENEFICIARY ||--o{ DISTRIBUTION : "receives goods"
    STOCK_REQUEST ||--o| STOCK_TRANSFER : "fulfilled by"
    USER ||--o{ AUDIT_LOG : "audited actions"
    USER ||--o{ NOTIFICATION : "in-app alerts"
```
