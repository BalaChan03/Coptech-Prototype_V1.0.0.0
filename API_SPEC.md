# Coptech Access Portal — REST API Specification

This specification defines the REST API endpoints, request models, and response models corresponding to all modules, validation rules, and workflows in the `coptech-access-portal` frontend (`src/`).

---

## Table of Contents

1. [Conventions & Shared Models](#1-conventions--shared-models)
2. [Authentication & Password Reset](#2-authentication--password-reset)
3. [Company Profile & Onboarding](#3-company-profile--onboarding)
4. [User & Role Management](#4-user--role-management)
5. [Dashboard & Export](#5-dashboard--export)
6. [Master Management](#6-master-management)
   - [6.1 Supplier Master](#61-supplier-master)
   - [6.2 Division & Size Master](#62-division--size-master)
   - [6.3 Booking Strategy Master](#63-booking-strategy-master)
7. [Procurement Planning & Pricing](#7-procurement-planning--pricing)
   - [7.1 Monthly Requirements](#71-monthly-requirements)
   - [7.2 PNDL Bookings, Lifted Coils (DNPL) & AI Forecast](#72-pndl-bookings-lifted-coils-dnpl--ai-forecast)
8. [Market Prices (LME & SBI TT)](#8-market-prices-lme--sbi-tt)
9. [Payment Tracking & Supplier Ledger](#9-payment-tracking--supplier-ledger)
10. [Reports & Export](#10-reports--export)
11. [Notifications](#11-notifications)
12. [System Settings](#12-system-settings)

---

## 1. Conventions & Shared Models

- **Base URL:** `/api/v1`
- **Headers:**
  - `Authorization: Bearer <accessToken>` (required for all endpoints except `/auth/login` and `/auth/password-reset/*`)
  - `Content-Type: application/json`
- **Authorization Model:** Role-based module privilege matrix (`src/access.js`):
  - **Modules:** `master-management`, `procurement-planning`, `lifting`, `copper-pricing`, `ai`, `price-linking`, `payment`, `sales`, `settlement`, `notifications`, `reports`
  - **Permissions per module:** `view`, `create`, `edit`, `delete` (`create`/`edit`/`delete` imply `view: true`)

### `ErrorResponse` (`400` / `401` / `403` / `404` / `409` / `422`)

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Some answers are missing or invalid.",
  "errors": {
    "gstin": "This GSTIN fails the check-character test. Re-check each character."
  }
}
```

---

## 2. Authentication & Password Reset

Source: `src/App.jsx`

### 2.1 `POST /api/v1/auth/login`
- **Auth:** Public
- **Request Model (`LoginRequest`):**
  ```json
  {
    "email": "string (required, trimmed lowercase)",
    "password": "string (required)",
    "rememberMe": "boolean (optional, default true)"
  }
  ```
- **Response Model (`200 OK` — `LoginResponse`):**
  ```json
  {
    "accessToken": "eyJhbGciOi...",
    "tokenType": "Bearer",
    "expiresIn": 3600,
    "user": {
      "id": "coptech-admin",
      "email": "admin@coptech",
      "role": "admin",
      "name": "Kumar Joseph",
      "initials": "KJ",
      "active": true
    },
    "companyReady": true
  }
  ```
- **Error Responses:** `401` (invalid email or password), `403` (account inactive).

### 2.2 `POST /api/v1/auth/logout`
- **Auth:** Bearer token
- **Request Model:** Empty body
- **Response Model (`204 No Content`):** Empty body

### 2.3 `GET /api/v1/auth/me`
- **Auth:** Bearer token
- **Request Model:** None
- **Response Model (`200 OK` — `AuthUser`):**
  ```json
  {
    "id": "coptech-approver",
    "email": "approver@coptech",
    "role": "approver",
    "name": "MD",
    "initials": "MD",
    "active": true
  }
  ```

### 2.4 `POST /api/v1/auth/password-reset/request`
- **Auth:** Public
- **Request Model (`PasswordResetInitRequest`):**
  ```json
  {
    "email": "approver@coptech"
  }
  ```
- **Response Model (`200 OK` — `PasswordResetInitResponse`):**
  ```json
  {
    "email": "approver@coptech",
    "eligible": true,
    "resetToken": "rst_9f3a...",
    "message": "Account verified. Proceed to set a new password."
  }
  ```
- **Error Responses:** `404` (no matching user), `403` (account inactive).

### 2.5 `POST /api/v1/auth/password-reset/confirm`
- **Auth:** Public
- **Request Model (`PasswordResetConfirmRequest`):**
  ```json
  {
    "email": "approver@coptech",
    "resetToken": "rst_9f3a...",
    "newPassword": "string (min 8 chars, required)",
    "confirmPassword": "string (must match newPassword, required)"
  }
  ```
- **Response Model (`200 OK`):**
  ```json
  {
    "message": "Password updated. Sign in with your new password."
  }
  ```
- **Error Responses:** `422` (password < 8 chars or mismatch), `404` / `403`.

---

## 3. Company Profile & Onboarding

Source: `src/company.js`, `src/CompanyProfile.jsx`, `src/CompanyOnboarding.jsx`

### `Company` Model
```ts
interface Company {
  name: string;    // 2..120 chars
  email: string;   // valid email, max 254 chars
  phone: string;   // 10-digit Indian national number /^[2-9]\d{9}$/
  address: string; // 10..300 chars
  gstin: string;   // 15-char GSTIN: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, valid CBIC state code & mod-36 check char
  gstinInfo?: {
    stateCode: string;
    state: string;
    pan: string;
  };
  updatedAt: string;
  updatedBy: string;
}
```

### 3.1 `GET /api/v1/company`
- **Auth:** Bearer token
- **Request Model:** None
- **Response Model (`200 OK` — `CompanyResponse`):**
  ```json
  {
    "complete": true,
    "company": {
      "name": "Coptech Copper Pvt Ltd",
      "email": "accounts@coptech.in",
      "phone": "9876543210",
      "address": "Plot 14, Industrial Estate, Chennai 600001",
      "gstin": "33AABCU9603R1ZM",
      "gstinInfo": {
        "stateCode": "33",
        "state": "Tamil Nadu",
        "pan": "AABCU9603R"
      },
      "updatedAt": "2026-12-08T07:00:00.000Z",
      "updatedBy": "Kumar Joseph"
    }
  }
  ```
  *(Before onboarding is completed, returns `{ "complete": false, "company": null }`.)*

### 3.2 `PUT /api/v1/company`
- **Auth:** `admin` or `approver`
- **Request Model (`CompanyUpsertRequest`):**
  ```json
  {
    "name": "Coptech Copper Pvt Ltd",
    "email": "accounts@coptech.in",
    "phone": "9876543210",
    "address": "Plot 14, Industrial Estate, Chennai 600001",
    "gstin": "33AABCU9603R1ZM"
  }
  ```
- **Response Model (`200 OK` — `CompanyResponse`):** Same schema as `GET /api/v1/company`.
- **Error Responses:** `403`, `422` (field errors matching `validateCompany`).

---

## 4. User & Role Management

Source: `src/App.jsx`, `src/UserManagement.jsx`, `src/access.js`

### `User` & `Role` Models
```ts
interface User {
  id: string;
  email: string;
  name: string;
  initials: string;
  role: "approver" | "admin";
  active: boolean;
}

interface PrivilegeRow {
  view: boolean;
  create: boolean; // implies view=true
  edit: boolean;   // implies view=true
  delete: boolean; // implies view=true
}

interface Role {
  id: string;
  name: string;        // 1..60 chars
  description: string; // 0..240 chars
  system: boolean;     // true for "approver" and "admin"
  active: boolean;
  privileges: Record<string, PrivilegeRow>;
  createdAt?: string;
}
```

### 4.1 `GET /api/v1/users`
- **Auth:** `admin` or `approver`
- **Query Params:**
  - `search` (`string`, optional — matches name or email)
  - `role` (`all | approver | admin`, optional)
  - `status` (`all | active | inactive`, optional)
  - `page` (`integer`, default `1`)
  - `pageSize` (`integer`, default `5`)
- **Response Model (`200 OK` — `UserListResponse`):**
  ```json
  {
    "items": [
      {
        "id": "coptech-approver",
        "email": "approver@coptech",
        "name": "MD",
        "initials": "MD",
        "role": "approver",
        "active": true
      }
    ],
    "total": 2,
    "page": 1,
    "pageSize": 5,
    "summary": {
      "total": 2,
      "active": 2,
      "approvers": 1,
      "administrators": 1
    }
  }
  ```

### 4.2 `POST /api/v1/users`
- **Auth:** `admin` or `approver`
- **Request Model (`CreateUserRequest`):**
  ```json
  {
    "name": "Anita Rao",
    "email": "anita@coptech",
    "role": "approver",
    "password": "initialPassword123"
  }
  ```
- **Response Model (`201 Created` — `User`):**
  ```json
  {
    "id": "user-uuid",
    "email": "anita@coptech",
    "name": "Anita Rao",
    "initials": "AR",
    "role": "approver",
    "active": true
  }
  ```
- **Error Responses:** `409` (duplicate email), `422` (invalid email, password < 8 chars, invalid/inactive role).

### 4.3 `PUT /api/v1/users/{id}`
- **Auth:** `admin` or `approver`
- **Path Param:** `id` (`string`)
- **Request Model (`UpdateUserRequest`):**
  ```json
  {
    "name": "Anita Rao",
    "email": "anita@coptech",
    "role": "approver"
  }
  ```
- **Response Model (`200 OK` — `User`):** Updated `User` object.
- **Error Responses:** `404`, `409` (duplicate email or demoting the last active `admin`).

### 4.4 `PATCH /api/v1/users/{id}/status`
- **Auth:** `admin` or `approver`
- **Path Param:** `id` (`string`)
- **Request Model (`UpdateStatusRequest`):**
  ```json
  {
    "active": false
  }
  ```
- **Response Model (`200 OK` — `User`):** Updated `User` object.
- **Error Responses:** `409` (cannot deactivate current signed-in user, cannot deactivate last active `admin`, cannot reactivate user if assigned role is inactive/deleted).

### 4.5 `GET /api/v1/roles`
- **Auth:** `admin` or `approver`
- **Request Model:** None
- **Response Model (`200 OK` — `RoleListResponse`):**
  ```json
  {
    "items": [
      {
        "id": "approver",
        "name": "Approver",
        "description": "Reviews and approves procurement, pricing and payment decisions.",
        "system": true,
        "active": true,
        "privileges": {
          "master-management": { "view": true, "create": true, "edit": true, "delete": true },
          "procurement-planning": { "view": true, "create": true, "edit": true, "delete": true },
          "lifting": { "view": true, "create": true, "edit": true, "delete": true },
          "copper-pricing": { "view": true, "create": true, "edit": true, "delete": true },
          "ai": { "view": true, "create": true, "edit": true, "delete": true },
          "price-linking": { "view": true, "create": true, "edit": true, "delete": true },
          "payment": { "view": true, "create": true, "edit": true, "delete": true },
          "sales": { "view": true, "create": true, "edit": true, "delete": true },
          "settlement": { "view": true, "create": true, "edit": true, "delete": true },
          "notifications": { "view": true, "create": true, "edit": true, "delete": true },
          "reports": { "view": true, "create": true, "edit": true, "delete": true }
        }
      }
    ]
  }
  ```

### 4.6 `POST /api/v1/roles` & `PUT /api/v1/roles/{id}`
- **Auth:** `admin` or `approver`
- **Request Model (`RoleUpsertRequest`):**
  ```json
  {
    "name": "Procurement Analyst",
    "description": "Prepares monthly requirement sheets and monitors LME prices."
  }
  ```
- **Response Model (`201 Created` / `200 OK` — `Role`):** Full `Role` object.
- **Error Responses:** `409` (duplicate role name), `422` (name > 60 chars, description > 240 chars).

### 4.7 `PATCH /api/v1/roles/{id}/status`
- **Auth:** `admin` or `approver`
- **Request Model:** `{ "active": false }`
- **Response Model (`200 OK` — `Role`):** Updated `Role`.
- **Error Responses:** `409` if the role still has active users assigned.

### 4.8 `PUT /api/v1/roles/{id}/privileges`
- **Auth:** `admin` or `approver`
- **Request Model (`UpdatePrivilegesRequest`):**
  ```json
  {
    "privileges": {
      "master-management": { "view": true, "create": true, "edit": true, "delete": false },
      "reports": { "view": true, "create": false, "edit": false, "delete": false }
    }
  }
  ```
- **Response Model (`200 OK` — `Role`):** Updated `Role` with normalized `privileges`.

### 4.9 `DELETE /api/v1/roles/{id}`
- **Auth:** `admin` or `approver`
- **Response Model (`204 No Content`):** Empty body.
- **Error Responses:** `409` if `system === true` or active users are assigned.

---

## 5. Dashboard & Export

Source: `src/dashboard/data.js`, `src/CopperDashboard.jsx`

### 5.1 `GET /api/v1/dashboard`
- **Auth:** Bearer token
- **Query Params:**
  - `supplier`: `"Hindalco" | "Vedanta"` (required)
  - `period`: `"YYYY-MM"` (required, e.g., `"2026-04"`)
- **Response Model (`200 OK` — `DashboardViewModel`):**
  ```json
  {
    "supplier": "Hindalco",
    "period": { "year": 2026, "month": 3 },
    "market": {
      "close": 14322.5,
      "previous": 14300.2,
      "average3m": 13678.44,
      "tt": 94.01,
      "previousTt": 93.88,
      "ttCost": 1346.46,
      "previousTtCost": 1342.5,
      "landing": 1354.86,
      "previousLanding": 1350.9,
      "sparkline": [
        { "label": "Sep'25", "value": 13180 }
      ]
    },
    "pndl": { "pending": 40.57, "booked": 70, "lifted": 29.43, "required": 120, "progress": 42.04 },
    "dnpl": { "pending": 22.55, "lifted": 29.43, "booked": 70, "priced": 6.88, "required": 120, "progress": 23.38 },
    "purchase": {
      "total": 62.03,
      "rows": [
        { "key": "sd", "label": "SD", "value": 40000, "delta": 1200 },
        { "key": "fa", "label": "FA", "value": 3813920, "delta": 50000 },
        { "key": "provisional", "label": "Provisional price", "value": 30362673, "delta": -420000 }
      ],
      "previousPeriod": { "year": 2026, "month": 2 }
    },
    "blocked": { "total": 50, "securityDeposit": 24, "faRemaining": 26 },
    "ledger": { "available": 34.3, "opening": 42.4, "netPayment": 62.03, "utilization": 55.3 },
    "operating": { "booking": 70, "lifting": 29.43, "linking": 6.88, "purchase": 62.03, "ledger": 34.3 },
    "prices": {
      "day": { "labels": ["03 Apr", "08 Apr"], "landing": [1310.2, 1320.4], "ttCost": [1301.8, 1312.0] },
      "month": { "labels": ["Apr'26"], "landing": [1354.86], "ttCost": [1346.46] },
      "year": { "labels": ["2026-27"], "landing": [1354.86], "ttCost": [1346.46] }
    },
    "divisions": [
      { "name": "Wire", "requirement": 45.6, "booking": 25.2, "lifting": 11.77, "linking": 3.1 }
    ],
    "divisionTotals": { "requirement": 120, "booking": 70, "lifting": 29.43, "linking": 6.88 },
    "products": [
      { "name": "PP Wire", "booked": 24.085, "lifted": 12.36, "linked": 3.23, "blocked": 28, "linkedShare": 13.43 }
    ],
    "contract": { "fiscalYear": 2026, "quantity": 1924.295, "lifted": 211.615, "priced": 87.591, "pending": 1712.68, "progress": 10.997 },
    "charges": {
      "interest": 149375,
      "carryForward": 18522,
      "backwardation": 813148,
      "securityDeposit": 40000,
      "faCharges": 3813920
    },
    "alerts": [
      { "key": "landing", "label": "Landing cost", "value": 1354.86, "unit": "/kg", "status": { "label": "Stable", "tone": "good", "change": 0.29 } },
      { "key": "tt", "label": "TT cost", "value": 1346.46, "unit": "/kg", "status": { "label": "Stable", "tone": "good", "change": 0.29 } },
      { "key": "exposure", "label": "Exposure risk", "value": 1712.68, "unit": "MT", "status": { "label": "pending", "tone": "warn", "change": 0 } }
    ]
  }
  ```

### 5.2 `GET /api/v1/dashboard/export`
- **Auth:** Bearer token
- **Query Params:** `supplier`, `period` (`YYYY-MM`)
- **Response Model (`200 OK`):** `Content-Type: text/csv; charset=utf-8` (attachment download)

---

## 6. Master Management

### 6.1 Supplier Master
Source: `src/supplier.js`

#### `Supplier` Model
```ts
interface RateSchedule {
  unit: "USD/MT" | "INR/MT" | "";
  rows: Array<{ from: string; value: number }>; // from: YYYY-MM-DD within contractStart..contractEnd
}

interface Supplier {
  id: string;
  code: string; // /^[A-Z0-9][A-Z0-9-]{1,19}$/, unique
  name: string; // 2..120 chars
  type: "domestic" | "international";
  status: "active" | "on-hold" | "inactive";
  contactPerson: string; // 2..80 chars
  contactNumber: string; // E.164 /^\+[1-9]\d{6,14}$/
  email: string;         // valid email, <= 254 chars
  address: {
    line1: string;       // 3..120 chars
    line2: string;       // <= 120 chars
    city: string;        // >= 2 chars
    state: string;       // >= 2 chars when domestic
    postalCode: string;  // 6-digit PIN when domestic; 2..10 alphanumeric when international
    country: string;     // "India" when domestic
  };
  contractStart: string; // YYYY-MM-DD
  contractEnd: string;   // YYYY-MM-DD (> contractStart)
  currency: "USD" | "INR" | "EUR" | "GBP";
  uom: "MT" | "KG" | "LB";
  lmeCalendar: "lme" | "lme-india";
  annualQty: number;            // 0.001..10,000,000
  annualDiscount: number;       // 0..1,000,000
  monthlyDiscount: number;      // 0..1,000,000
  multiplicationFactor: RateSchedule;
  securityDeposit: number;      // 0..1,000,000,000
  financialArrangement: number; // 0..1,000,000,000
  carryForwardPenalty: number;  // 0..100,000,000 (USD/MT)
  backwardation: number | null; // optional 0..1,000,000; rolling window [today, today + 3 months]
  backwardationWindow?: { from: string; to: string };
  interest: number;             // 0..100 (% p.a.)
  taxPercent: number;           // 0..100 (%)
  freight: { value: number; unit: "USD/MT" | "INR/MT" };
  godown: { value: number; unit: "USD/MT" | "INR/MT" };
  transactionCost: number;      // 0..10,000,000 (USD/MT)
  premium: RateSchedule;        // -10,000,000..10,000,000
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}
```

#### `GET /api/v1/suppliers`
- **Permission:** `master-management.view`
- **Query Params:** `search` (`string`), `status` (`all | active | on-hold | inactive`)
- **Response Model (`200 OK` — `SupplierListResponse`):**
  ```json
  {
    "items": [
      {
        "id": "sup-1",
        "code": "SUP-0001",
        "name": "Konkan Metals Pvt Ltd",
        "type": "domestic",
        "status": "active",
        "contactPerson": "Rahul Deshmukh",
        "contactNumber": "+919822012345",
        "email": "rahul.d@konkanmetals.example",
        "address": {
          "line1": "Plot 14, MIDC Industrial Area",
          "line2": "Taloja",
          "city": "Navi Mumbai",
          "state": "Maharashtra",
          "postalCode": "410208",
          "country": "India"
        },
        "contractStart": "2026-04-01",
        "contractEnd": "2027-03-31",
        "currency": "USD",
        "uom": "MT",
        "lmeCalendar": "lme-india",
        "annualQty": 2400,
        "annualDiscount": 15,
        "monthlyDiscount": 4,
        "multiplicationFactor": { "unit": "", "rows": [{ "from": "2026-04-01", "value": 1 }] },
        "securityDeposit": 25000,
        "financialArrangement": 40000,
        "carryForwardPenalty": 1200,
        "backwardation": 18,
        "backwardationWindow": { "from": "2026-12-08", "to": "2027-03-08" },
        "interest": 9.5,
        "taxPercent": 18,
        "freight": { "value": 42, "unit": "USD/MT" },
        "godown": { "value": 6.5, "unit": "USD/MT" },
        "transactionCost": 66,
        "premium": { "unit": "USD/MT", "rows": [{ "from": "2026-04-01", "value": 95 }] },
        "createdAt": "2026-11-01T09:00:00.000Z",
        "createdBy": "System (sample data)",
        "updatedAt": "2026-11-01T09:00:00.000Z",
        "updatedBy": "System (sample data)"
      }
    ],
    "stats": {
      "total": 3,
      "active": 2,
      "onHold": 1,
      "endingSoon": 1
    }
  }
  ```

#### `GET /api/v1/suppliers/{id}`
- **Permission:** `master-management.view`
- **Response Model (`200 OK` — `Supplier`):** Single `Supplier` object.

#### `POST /api/v1/suppliers` & `PUT /api/v1/suppliers/{id}`
- **Permission:** `master-management.create` (`POST`) / `master-management.edit` (`PUT`)
- **Request Model (`SupplierUpsertRequest`):** All editable fields of `Supplier` (excluding `id`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `backwardationWindow`).
- **Response Model (`201 Created` / `200 OK` — `Supplier`):** Full `Supplier` record.
- **Error Responses:** `422` (field errors matching `validateSupplier`), `409` (duplicate `code`).

#### `DELETE /api/v1/suppliers/{id}` & `POST /api/v1/suppliers/{id}/restore`
- **Permission:** `master-management.delete`
- **Response Model:** `204 No Content` (`DELETE`) / `200 OK` `Supplier` (`restore`; `409` if `code` was reused).

---

### 6.2 Division & Size Master
Source: `src/DivisionMaster.jsx`

#### `GET /api/v1/masters/divisions`
- **Permission:** `master-management.view`
- **Response Model (`200 OK`):**
  ```json
  {
    "divisions": [{ "id": "div-1", "name": "Wire" }],
    "sizes": [{ "id": "sz-1", "name": "1.6MM", "discount": 25 }]
  }
  ```

#### `POST /api/v1/masters/divisions` & `PUT /api/v1/masters/divisions/{id}`
- **Permission:** `master-management.create` / `master-management.edit`
- **Request Model:** `{ "name": "string (1..40 chars, unique case-insensitive)" }`
- **Response Model (`201 Created` / `200 OK`):** `{ "id": "div-1", "name": "Wire" }`

#### `POST /api/v1/masters/sizes` & `PUT /api/v1/masters/sizes/{id}`
- **Permission:** `master-management.create` / `master-management.edit`
- **Request Model:** `{ "name": "string (/^\\d+(\\.\\d+)?MM$/, max 12 chars, unique)", "discount": "number (0..1000000, USD/MT)" }`
- **Response Model (`201 Created` / `200 OK`):** `{ "id": "sz-1", "name": "1.6MM", "discount": 25 }`

#### `DELETE /api/v1/masters/divisions/{id}` & `DELETE /api/v1/masters/sizes/{id}`
- **Permission:** `master-management.delete`
- **Response Model (`204 No Content`):** Empty body

---

### 6.3 Booking Strategy Master
Source: `src/BookingStrategy.jsx`

#### `GET /api/v1/masters/booking-strategy`
- **Permission:** `master-management.view`
- **Response Model (`200 OK` — `BookingStrategyConfig`):**
  ```json
  { "masp": 20, "fortnight1": 20, "fortnight2": 20, "spot": 20, "csp": 20 }
  ```

#### `PUT /api/v1/masters/booking-strategy`
- **Permission:** `master-management.edit`
- **Request Model (`BookingStrategyConfig`):** Each field `0..100` (max 2 decimals).
- **Response Model (`200 OK` — `BookingStrategyConfig`):** Updated object.

---

## 7. Procurement Planning & Pricing

Source: `src/procurement.js`, `src/RequirementGathering.jsx`, `src/BookingPage.jsx`, `src/BookingFlows.jsx`, `src/pricing.js`

### 7.1 Monthly Requirements

#### `Requirement` Model
```ts
interface RequirementRow {
  id: string;
  division: string;
  size: string;
  required: string;
  lifted: string;
  rev1: string;
  rev2: string;
  masp: string;
  fort1: string;
  fort2: string;
  spot: string;
  approvedFinal?: string;
}

interface Requirement {
  id: string;
  month: string; // YYYY-MM
  status: "draft" | "pending" | "approved" | "rejected";
  rows: RequirementRow[];
  note?: string;
  decidedBy?: string;
  decidedAt?: string;
  updatedAt: string;
  history: Array<{ at: string; by: string; action: string; note: string }>;
}
```

#### `GET /api/v1/requirements`
- **Permission:** `procurement-planning.view`
- **Query Params:** `month` (`YYYY-MM`), `status` (`draft | pending | approved | rejected`)
- **Response Model (`200 OK`):**
  ```json
  {
    "items": [
      {
        "id": "req-1",
        "month": "2026-04",
        "status": "approved",
        "updatedAt": "2026-04-02T09:30:00",
        "decidedBy": "MD",
        "decidedAt": "2026-04-03T11:05:00",
        "rows": [
          {
            "id": "row-1",
            "division": "Wire",
            "size": "",
            "required": "100",
            "lifted": "",
            "rev1": "",
            "rev2": "",
            "masp": "12",
            "fort1": "36",
            "fort2": "32",
            "spot": "34.36",
            "approvedFinal": "114.36"
          }
        ],
        "history": [
          { "at": "2026-04-02T09:30:00", "by": "Kumar", "action": "Submitted for approval", "note": "" }
        ]
      }
    ]
  }
  ```

#### `POST /api/v1/requirements` & `PUT /api/v1/requirements/{id}`
- **Permission:** `procurement-planning.create` / `procurement-planning.edit`
- **Request Model (`RequirementUpsertRequest`):**
  ```json
  {
    "month": "2026-05",
    "rows": [
      {
        "id": "optional-existing-id",
        "division": "Wire",
        "size": "",
        "required": "110",
        "lifted": "",
        "rev1": "",
        "rev2": "",
        "masp": "27.5",
        "fort1": "27.5",
        "fort2": "27.5",
        "spot": "27.5"
      }
    ]
  }
  ```
- **Response Model (`201 Created` / `200 OK`):** Full `Requirement` object.

#### Requirement Workflow Actions
- `POST /api/v1/requirements/{id}/submit` (`procurement-planning.edit`) — Empty body → `200 OK` `Requirement` (`status: "pending"`, notifies `approver`; `422` if no rows or any `required <= 0`).
- `POST /api/v1/requirements/{id}/approve` (role `approver`) — Empty body → `200 OK` `Requirement` (`status: "approved"`, stamps `approvedFinal` per row, notifies `admin`).
- `POST /api/v1/requirements/{id}/reject` (role `approver`) — Request: `{ "note": "string (1..300 chars, required)" }` → `200 OK` `Requirement` (`status: "rejected"`, notifies `admin`).
- `POST /api/v1/requirements/{id}/reopen` (`procurement-planning.edit`) — Empty body → `200 OK` `Requirement` (`status: "draft"`).
- `DELETE /api/v1/requirements/{id}` (`procurement-planning.delete`) — `204 No Content` (allowed only when `draft` or `rejected`).

---

### 7.2 PNDL Bookings, Lifted Coils (DNPL) & AI Forecast

#### `GET /api/v1/procurement/bookings`
- **Permission:** `procurement-planning.view`
- **Query Params:** `month` (`YYYY-MM`), `kind` (`pndl | dnpl`), `supplier` (`string`), `status` (`pending | approved | rejected`)
- **Response Model (`200 OK` — `ProcurementBookingsResponse`):**
  ```json
  {
    "month": "2026-04",
    "sd": "49.17",
    "bookings": [
      {
        "id": "bk-1",
        "month": "2026-04",
        "kind": "pndl",
        "supplier": "Hindalco",
        "division": "Wire",
        "size": "",
        "tons": "8.61",
        "pricingMonth": "2026-04",
        "pricingType": "MASP",
        "periodFrom": "",
        "periodTo": "",
        "period": "",
        "rate": "1281.2",
        "bookingDate": "2026-04-01",
        "deadline": "2026-04-30",
        "carryUntil": "2026-05-31",
        "status": "approved",
        "requestedBy": "Kumar Joseph",
        "requestedAt": "2026-04-01T09:00:00.000Z",
        "reviewedBy": "MD",
        "reviewedAt": "2026-04-01T10:00:00.000Z",
        "note": ""
      }
    ],
    "coils": [
      {
        "id": "coil-1",
        "month": "2026-04",
        "kind": "dnpl",
        "pndlId": "bk-1",
        "supplier": "Hindalco",
        "division": "Wire",
        "size": "",
        "coil": "26-13044068",
        "invoiceNo": "TNZCB2610000062",
        "invoiceDate": "2026-04-10",
        "kg": "4019",
        "tons": "4.019",
        "linkedOn": "2026-04-01",
        "provisionalPrice": "1281.2",
        "settledPrice": 1275.4,
        "settledProvisional": false,
        "sellingDate": "2026-04-12",
        "sellingPrice": 1290.0,
        "diffQty": "",
        "sdAmount": "40000",
        "remarks": "Apr'26 - MASP"
      }
    ],
    "totals": {
      "pndl": { "Wire|": 4.591 },
      "dnpl": {},
      "gross": { "Wire|": 8.61 },
      "awaiting": {},
      "liftedUnit": { "Wire|": 4.019 },
      "priced": {},
      "lifted": { "bk-1": 4.019 }
    }
  }
  ```

#### `POST /api/v1/procurement/bookings`
- **Permission:** `procurement-planning.create`
- **Request Model (`CreatePndlBookingsRequest`):**
  ```json
  {
    "month": "2026-04",
    "requests": [
      {
        "supplier": "Hindalco",
        "bookingDate": "2026-04-15",
        "pricingMonth": "2026-04",
        "pricingType": "MASP | 1st Fortnight | 2nd Fortnight | Spot | LME CSP | Period Average",
        "periodFrom": "YYYY-MM-DD (required when Period Average)",
        "periodTo": "YYYY-MM-DD (>= periodFrom, required when Period Average)",
        "rate": "string (optional INR unit rate)",
        "allocations": [
          { "division": "Wire", "size": "", "tons": "8.61" }
        ]
      }
    ]
  }
  ```
- **Response Model (`201 Created`):** `{ "items": [ /* PndlBooking[] */ ] }`

#### `PUT /api/v1/procurement/bookings/{id}`
- **Permission:** `procurement-planning.edit`
- **Request Model:** `{ "supplier", "bookingDate", "pricingMonth", "pricingType", "periodFrom", "periodTo", "rate", "tons" }`
- **Response Model (`200 OK`):** Updated `PndlBooking`.

#### `POST /api/v1/procurement/bookings/{id}/review`
- **Auth:** Role `approver`
- **Request Model:** `{ "status": "approved | rejected", "note": "string (required if rejected, max 300)" }`
- **Response Model (`200 OK`):** Updated `PndlBooking` (notifies `admin`).

#### `DELETE /api/v1/procurement/bookings/{id}`
- **Permission:** `procurement-planning.delete`
- **Response Model (`204 No Content`):** Empty body

#### `POST /api/v1/procurement/coils` & `PUT /api/v1/procurement/coils/{id}`
- **Permission:** `procurement-planning.create` / `procurement-planning.edit` (or `payment.edit` for `provisionalPrice` / `sdAmount`)
- **Request Model (`CoilUpsertRequest`):**
  ```json
  {
    "month": "2026-04",
    "pndlId": "bk-1 (optional; omit for unpriced DNPL coil)",
    "supplier": "Hindalco (required if pndlId omitted)",
    "division": "Wire (required if pndlId omitted)",
    "size": "string (optional)",
    "coil": "26-13044068",
    "invoiceNo": "TNZCB2610000062",
    "invoiceDate": "2026-04-10",
    "kg": 4019,
    "settledPrice": 1275.4,
    "sellingDate": "2026-04-12",
    "sellingPrice": 1290.0,
    "diffQty": "",
    "provisionalPrice": "1281.2",
    "sdAmount": "40000",
    "remarks": "Apr'26 - MASP"
  }
  ```
- **Response Model (`201 Created` / `200 OK`):** Full `DnplCoil` object.

#### `POST /api/v1/procurement/coils/link-price`
- **Permission:** `procurement-planning.edit`
- **Request Model (`LinkPriceRequest`):**
  ```json
  {
    "coilIds": ["coil-2", "coil-3"],
    "strategyType": "MASP | 1st Fortnight | 2nd Fortnight | Spot | LME CSP",
    "sellingDate": "2026-04-18",
    "sellingPrice": 1315.4
  }
  ```
- **Response Model (`200 OK`):** `{ "items": [ /* updated DnplCoil[] with settledPrice, settledProvisional, linkedOn */ ] }`

#### `POST /api/v1/procurement/coils/{id}/unlink-price`
- **Permission:** `procurement-planning.edit`
- **Request Model:** Empty body
- **Response Model (`200 OK`):** Updated `DnplCoil` with strategy fields cleared.

#### `DELETE /api/v1/procurement/coils/{id}`
- **Permission:** `procurement-planning.delete`
- **Response Model (`204 No Content`):** Empty body

#### `POST /api/v1/pricing/forecast`
- **Permission:** `procurement-planning.view`
- **Request Model (`ForecastRequest`):**
  ```json
  {
    "supplier": "Hindalco",
    "sellingDate": "2026-04-18",
    "sellingPrice": 1315.4
  }
  ```
- **Response Model (`200 OK` — `ForecastResponse`):**
  ```json
  {
    "previousFortnightPrice": 1312.85,
    "recommended": [{ "strategy": "MASP", "kind": "lower" }],
    "candidates": [
      { "strategy": "MASP", "price": 1298.12, "provisional": false },
      { "strategy": "1st Fortnight", "price": 1314.5, "provisional": false },
      { "strategy": "2nd Fortnight", "price": 1320.1, "provisional": true },
      { "strategy": "Spot", "price": 1325.4, "provisional": false },
      { "strategy": "LME CSP", "price": 1325.4, "provisional": false }
    ]
  }
  ```

---

## 8. Market Prices (LME & SBI TT)

Source: `src/market.js`, `src/MarketPrices.jsx`

### 8.1 `GET /api/v1/market/lme`
- **Permission:** `copper-pricing.view`
- **Query Params:** `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`)
- **Response Model (`200 OK`):**
  ```json
  {
    "items": [
      {
        "id": "lme-1",
        "date": "2026-11-26",
        "time": "18:30",
        "open": 12150,
        "high": 12210,
        "low": 12090,
        "close": 12185,
        "future3m": 12240
      }
    ]
  }
  ```

### 8.2 `POST /api/v1/market/lme` & `PUT /api/v1/market/lme/{id}`
- **Permission:** `copper-pricing.create` / `copper-pricing.edit`
- **Request Model (`LmeUpsertRequest`):**
  ```json
  {
    "date": "YYYY-MM-DD (required)",
    "time": "HH:mm (required)",
    "open": "number (> 0)",
    "high": "number (> 0, >= max(open, close))",
    "low": "number (> 0, <= min(open, close))",
    "close": "number (> 0)",
    "future3m": "number (> 0)"
  }
  ```
- **Response Model (`201 Created` / `200 OK`):** Full `LmeEntry`.

### 8.3 `DELETE /api/v1/market/lme/{id}`
- **Permission:** `copper-pricing.delete`
- **Response Model (`204 No Content`):** Empty body

### 8.4 `GET /api/v1/market/sbi-tt`
- **Permission:** `copper-pricing.view`
- **Query Params:** `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`)
- **Response Model (`200 OK`):**
  ```json
  {
    "items": [
      { "id": "sbi-1", "date": "2026-11-26", "time": "11:00", "rate": 93.85 }
    ]
  }
  ```

### 8.5 `POST /api/v1/market/sbi-tt` & `PUT /api/v1/market/sbi-tt/{id}`
- **Permission:** `copper-pricing.create` / `copper-pricing.edit`
- **Request Model (`SbiUpsertRequest`):**
  ```json
  { "date": "YYYY-MM-DD (required)", "time": "HH:mm (required)", "rate": "number (> 0)" }
  ```
- **Response Model (`201 Created` / `200 OK`):** Full `SbiRateEntry`.

### 8.6 `DELETE /api/v1/market/sbi-tt/{id}`
- **Permission:** `copper-pricing.delete`
- **Response Model (`204 No Content`):** Empty body

---

## 9. Payment Tracking & Supplier Ledger

Source: `src/PaymentTracking.jsx`, `src/ledger.js`, `src/LedgerPage.jsx`

### 9.1 `GET /api/v1/payments/set-off`
- **Permission:** `payment.view`
- **Query Params:** `supplier` (`string`), `asOn` (`YYYY-MM-DD`, default today)
- **Response Model (`200 OK` — `PaymentSetOffResponse`):**
  ```json
  {
    "supplier": "Hindalco",
    "asOn": "2026-04-30",
    "totals": {
      "kg": 4019,
      "meanDelay": 9,
      "interest": 395.84,
      "monthly": 1511.2,
      "annual": 5667.0,
      "diff": 12450.0,
      "sd": 40000,
      "fa": 160760
    },
    "rows": [
      {
        "coilId": "coil-1",
        "invoiceNo": "TNZCB2610000062",
        "invoiceDate": "2026-04-10",
        "linkedOn": "2026-04-01",
        "kg": 4019,
        "group": "Wire",
        "strategyText": "Apr'26 - Month Average",
        "balanceKg": 4591,
        "delay": 0,
        "interest": 0,
        "tt": 94.01,
        "monthly": 1511.2,
        "annual": 5667.0,
        "linkedPrice": 1275.4,
        "provisional": 1281.2,
        "diff": 27503.18,
        "sd": 40000,
        "faAmount": 160760,
        "total": 200760
      }
    ]
  }
  ```

### 9.2 `GET /api/v1/ledger`
- **Permission:** `payment.view`
- **Query Params:** `supplier` (`string`), `month` (`YYYY-MM`), `asOn` (`YYYY-MM-DD`)
- **Response Model (`200 OK` — `LedgerStatementResponse`):**
  ```json
  {
    "supplier": "Hindalco",
    "month": "2026-04",
    "asOn": "2026-04-30",
    "base": 14032099.39,
    "opening": 14032099.39,
    "closing": 18450210.12,
    "totalCredit": 265000000.0,
    "totalDebit": 260581889.27,
    "rows": [
      {
        "entry": {
          "id": "lg-1",
          "supplier": "Hindalco",
          "date": "2026-04-02",
          "cDiscount": "",
          "cPricing": "",
          "cTds": "17958",
          "cPayment": "17940377",
          "dDiscount": "",
          "dPricing": "",
          "dPurchase": "17473525.58",
          "dTdsDiff": ""
        },
        "opening": 14032099.39,
        "credit": 17958335.0,
        "debit": 17473525.58,
        "closing": 14516908.81
      }
    ],
    "blockage": {
      "total": 2500000.0,
      "items": [
        { "id": "pbnd", "name": "PBND", "hint": "Priced, not delivered", "qty": 40.57, "rate": 40000, "kind": "sd", "manual": false, "total": 1622800 },
        { "id": "dbnp", "name": "DBNP", "hint": "Delivered, not priced", "qty": 0, "rate": 40000, "kind": "fa", "manual": false, "total": 0 },
        { "id": "lbnf", "name": "DBNP - LBNF", "hint": "Enter quantity", "qty": 0, "rate": 40000, "kind": "fa", "manual": true, "total": 0 },
        { "id": "lbpp", "name": "DBNP - LBPP", "hint": "Enter quantity", "qty": 0, "rate": 40000, "kind": "fa", "manual": true, "total": 0 }
      ]
    },
    "rates": { "sd": "40000", "fa": "40000" }
  }
  ```

### 9.3 `POST /api/v1/ledger/entries` & `PUT /api/v1/ledger/entries/{id}`
- **Permission:** `payment.create` / `payment.edit`
- **Request Model (`LedgerEntryUpsertRequest`):**
  ```json
  {
    "supplier": "Hindalco",
    "date": "2026-04-02",
    "cDiscount": "",
    "cPricing": "",
    "cTds": "17958",
    "cPayment": "17940377",
    "dDiscount": "",
    "dPricing": "",
    "dPurchase": "17473525.58",
    "dTdsDiff": ""
  }
  ```
- **Response Model (`201 Created` / `200 OK`):** Full `LedgerEntry`.

### 9.4 `DELETE /api/v1/ledger/entries/{id}`
- **Permission:** `payment.delete`
- **Response Model (`204 No Content`):** Empty body

### 9.5 `PUT /api/v1/ledger/config`
- **Permission:** `payment.edit`
- **Request Model (`LedgerConfigRequest`):**
  ```json
  {
    "supplier": "Hindalco",
    "base": "14032099.39",
    "blockage": { "lbnf": "2.5", "lbpp": "1.0" },
    "rates": { "sd": "40000", "fa": "40000" }
  }
  ```
- **Response Model (`200 OK`):** Updated `{ base, blockage, rates }`.

---

## 10. Reports & Export

Source: `src/reports.js`, `src/ReportsPage.jsx`, `src/reportExport.js`

### 10.1 `GET /api/v1/reports`
- **Permission:** `reports.view`
- **Response Model (`200 OK` — `ReportCatalogResponse`):**
  ```json
  {
    "categories": [
      { "id": "all", "label": "All reports", "blurb": "..." },
      { "id": "pending", "label": "Pending quantities", "blurb": "..." },
      { "id": "purchase", "label": "Purchase & pricing", "blurb": "..." },
      { "id": "pl", "label": "Credit, debit & P&L", "blurb": "..." },
      { "id": "planning", "label": "Requirement & contract", "blurb": "..." },
      { "id": "market", "label": "Market trends", "blurb": "..." },
      { "id": "charges", "label": "Charges & blockage", "blurb": "..." },
      { "id": "alerts", "label": "Alerts & sales", "blurb": "..." }
    ],
    "reports": [
      {
        "id": 1,
        "category": "pending",
        "title": "Pending DBNP quantities",
        "short": "Delivered but not priced, by date, division and supplier.",
        "note": "...",
        "views": ["date", "division", "supplier"],
        "filters": ["period", "supplier", "division"]
      }
    ]
  }
  ```

### 10.2 `GET /api/v1/reports/{id}`
- **Permission:** `reports.view`
- **Path Param:** `id` (`1..20`)
- **Query Params:**
  - `view`: `date | month | year | division | supplier | invoice | coil | customer | price | detail`
  - `from`: `YYYY-MM-DD`
  - `to`: `YYYY-MM-DD`
  - `supplier`: `string`
  - `division`: `string`
  - `strategy`: `MASP | 1st Fortnight | 2nd Fortnight | Spot | LME CSP | Period Average`
  - `invoice`: `string` (matches invoice or coil substring)
  - `asOn`: `YYYY-MM-DD` (for report `13`)
- **Response Model (`200 OK` — `ReportResultResponse`):**
  ```json
  {
    "reportId": 5,
    "columns": [
      { "key": "month", "label": "Month", "type": "month" },
      { "key": "kg", "label": "Qty (KG)", "type": "kg" },
      { "key": "provisional", "label": "Provisional price (INR/KG)", "type": "price" },
      { "key": "linked", "label": "Linked price (INR/KG)", "type": "price" },
      { "key": "credit", "label": "Credit (INR)", "type": "inr" },
      { "key": "debit", "label": "Debit (INR)", "type": "inr" },
      { "key": "net", "label": "Net (INR)", "type": "inr" }
    ],
    "rows": [
      {
        "month": "2026-04",
        "kg": 7688,
        "provisional": 1281.2,
        "linked": 1294.08,
        "credit": 0,
        "debit": 116842.65,
        "net": -116842.65
      }
    ],
    "totals": {
      "month": "Total",
      "kg": 7688,
      "credit": 0,
      "debit": 116842.65,
      "net": -116842.65
    }
  }
  ```

### 10.3 `GET /api/v1/reports/{id}/export`
- **Permission:** `reports.view`
- **Query Params:** Same as `GET /api/v1/reports/{id}`
- **Response Model (`200 OK`):** `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (`.xlsx` workbook)

---

## 11. Notifications

Source: `src/notifications.js`

### 11.1 `GET /api/v1/notifications`
- **Auth:** Bearer token
- **Response Model (`200 OK` — `NotificationListResponse`):**
  ```json
  {
    "unreadCount": 1,
    "items": [
      {
        "id": "nt-1",
        "to": "approver",
        "title": "Booking waiting for approval",
        "message": "Kumar Joseph requested 8.610 MT of Hindalco (Apr'26 - MASP).",
        "view": "booking",
        "tone": "warn",
        "at": "2026-12-08T07:10:00.000Z",
        "read": false
      }
    ]
  }
  ```

### 11.2 `PATCH /api/v1/notifications/{id}/read`
- **Auth:** Bearer token
- **Request Model:** Empty body
- **Response Model (`200 OK`):** Updated `Notification` (`read: true`).

### 11.3 `POST /api/v1/notifications/read-all`
- **Auth:** Bearer token
- **Request Model:** Empty body
- **Response Model (`200 OK`):** `{ "updatedCount": 3 }`

---

## 12. System Settings

Source: `src/settings.js`, `src/SettingsPage.jsx`

### 12.1 `GET /api/v1/settings`
- **Auth:** `admin` or `approver`
- **Response Model (`200 OK` — `SettingsResponse`):**
  ```json
  {
    "password": { "expiryDays": 90, "reminderDays": 7 },
    "email": {
      "host": "smtp.office365.com",
      "port": "587",
      "security": "starttls",
      "username": "noreply@coptech.in",
      "passwordSet": true,
      "senderName": "Coptech",
      "senderEmail": "noreply@coptech.in",
      "replyTo": "",
      "verifiedAt": "2026-12-08T06:00:00.000Z"
    },
    "templates": [
      {
        "id": "welcome",
        "name": "Welcome / new account",
        "description": "Sent when an administrator creates a user.",
        "enabled": true,
        "subject": "Welcome to {{company_name}}, {{user_name}}",
        "body": "Hi {{user_name}},\n\nYour {{company_name}} account is ready..."
      }
    ]
  }
  ```

### 12.2 `PUT /api/v1/settings/password`
- **Auth:** `admin` or `approver`
- **Request Model (`PasswordPolicyRequest`):**
  ```json
  {
    "expiryDays": "integer (0..3650; 0 = never)",
    "reminderDays": "integer (0 <= reminderDays < expiryDays when expiryDays > 0)"
  }
  ```
- **Response Model (`200 OK`):** `{ "expiryDays": 90, "reminderDays": 7 }`

### 12.3 `PUT /api/v1/settings/email`
- **Auth:** `admin` or `approver`
- **Request Model (`EmailConfigRequest`):**
  ```json
  {
    "host": "smtp.office365.com",
    "port": "587",
    "security": "starttls | ssl | none",
    "username": "noreply@coptech.in",
    "password": "string (required on initial setup; optional on update)",
    "senderName": "Coptech",
    "senderEmail": "noreply@coptech.in",
    "replyTo": ""
  }
  ```
- **Response Model (`200 OK`):** `email` object (with `password` omitted and `passwordSet: true`).

### 12.4 `POST /api/v1/settings/email/test`
- **Auth:** `admin` or `approver`
- **Request Model:** `EmailConfigRequest` (optional `{ "testRecipient": "admin@coptech" }`)
- **Response Model (`200 OK`):**
  ```json
  {
    "verifiedAt": "2026-12-08T07:15:00.000Z",
    "message": "SMTP connection verified."
  }
  ```

### 12.5 `PUT /api/v1/settings/templates/{id}`
- **Auth:** `admin` or `approver`
- **Path Param:** `id` (`welcome | reset | expiry | booking | contract`)
- **Request Model (`MailTemplateUpdateRequest`):**
  ```json
  {
    "enabled": true,
    "subject": "Booking {{booking_no}} confirmed",
    "body": "Dear {{supplier_name}},\n\nWe confirm booking {{booking_no}}."
  }
  ```
- **Response Model (`200 OK`):** Updated `MailTemplate` object.
