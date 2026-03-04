# Medical Tourism ERP

A Firebase-powered, multi-portal ERP system connecting international patients with hospitals, doctors, agents, and concierge services.

---

## Project Structure

```
medical-tourism-erp/
├── firestore.rules              # Task 1b — Security Rules
├── firestore.indexes.json
├── storage.rules
├── ANSWERS.md                   # Task 5 — Written answers
├── functions/                   # Firebase Cloud Functions (Node.js 20 / TypeScript)
│   └── src/
│       ├── index.ts             # Function exports
│       ├── patientFunctions.ts  # Task 2 — Patient Pipeline (onPatientStageChange)
│       ├── summariseMedicalDocument.ts  # Task 4 — Gemini AI summariser
│       ├── types.ts             # Shared admin-side TypeScript types
│       ├── constants/index.ts   # Collection names, status constants
│       ├── services/
│       │   ├── emailService.ts  # Email stub (Gmail API interface)
│       │   └── schedulerService.ts  # Scheduler stub (Cloud Scheduler)
│       └── __tests__/
│           └── onPatientStageChange.test.ts  # Task 2 tests
└── web/                         # React 19 + Vite + Tailwind CSS v4
    └── src/
        ├── types.ts             # Task 1a — TypeScript interfaces
        ├── firebase.ts          # Firebase app init
        ├── App.tsx              # Role-based routing
        ├── context/
        │   └── AuthContext.tsx  # Auth + role context (user, role, loading)
        ├── components/
        │   ├── Login.tsx        # Task 3 auth gate — friendly errors + forgot pw
        │   ├── PatientDashboard.tsx  # Task 3 — Patient portal
        │   └── AdminDashboard.tsx    # Staff/admin panel (Pipeline, Tasks, Invoices)
        └── constants/index.ts   # STAGES, STATUS_MAP, COLLECTIONS
```

---

## Quick Start

### Prerequisites
- Node.js 20+
- Firebase CLI: `npm install -g firebase-tools`
- A Firebase project with Firestore, Auth, Storage, and Functions enabled

### 1 — Clone & Install

```bash
# Web
cd web && npm install

# Functions
cd functions && npm install
```

### 2 — Environment Variables

Copy `web/.env.example` to `web/.env` and fill in your Firebase config:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

For Cloud Functions (Task 4 — Gemini), set the environment variable via Firebase Secret Manager or local `.env.local`:

```bash
firebase functions:secrets:set GEMINI_API_KEY
```

For local emulator testing, create `functions/.env.local`:
```
GEMINI_API_KEY=your-key-here
```

### 3 — Run Web Dev Server

```bash
cd web && npm run dev
# → http://localhost:5173
```

### 4 — Run Functions Locally (Emulator)

```bash
cd functions && npm run build
firebase emulators:start --only functions,firestore,auth,storage
```

### 5 — Run Tests

```bash
cd functions && npm test
```

---

## Firestore User Setup

Each Firebase Auth user must have a corresponding `/users/{uid}` document with a `role` field:

| Role | Access |
|------|--------|
| `admin` | Full access, all portals |
| `case_manager` | Admin Dashboard — Pipeline, Tasks, Invoices |
| `patient` | Patient Dashboard only |
| `hospital` | Assigned patient read access |
| `agent` | Referred patient read / invoice read |
| `doctor` | Assigned patient read / documents |

**Example Firestore document** at `/users/abc123`:
```json
{ "role": "case_manager", "name": "Dr. Ahmed", "email": "ahmed@clinic.com" }
```

---

## Architectural Decisions & Trade-offs

### 1. Role-based routing at the App level
Auth + role are fetched in `AuthContext` (single Firestore read on login), then used in `App.tsx` to route `admin/case_manager → AdminDashboard`, `patient → PatientDashboard`. **Trade-off**: A role change requires re-login. Acceptable for a CRM platform where role changes are rare.

### 2. 13-stage PatientStatus union (not a free string)
`PatientStatus` is a TypeScript union matching the exact `PATIENT_STATUS` constants object in functions. This gives compile-time safety across the client and server. **Trade-off**: Adding a new stage requires updating both the type and the constants — but this is desirable for a controlled ERP workflow.

### 3. Cloud Functions for automation, Security Rules for access control
Automation logic (stage transitions → tasks, notifications, emails) lives in Cloud Functions. Security Rules enforce least-privilege access for all direct Firestore reads/writes. This is defence-in-depth: if a function has a bug, the rules still prevent data exfiltration. (See ANSWERS.md Question B for full reasoning.)

### 4. No client-side state management library
React Context (`AuthContext`) + local `useState` is sufficient for the current feature set. The dashboard uses `onSnapshot` subscriptions directly in components, keeping data always fresh without a Redux store. **Trade-off**: As the app grows to 5+ portals, a `usePatient` / `useInvoices` custom hook layer should be extracted to avoid prop drilling and subscription duplication.

### 5. Gemini `responseMimeType: "application/json"`
Using the API's native JSON mode is more reliable than asking the model to wrap output in code fences and then stripping them. Combined with `temperature: 0.1`, this produces highly deterministic structured output.

---

## What I Would Improve Given More Time

1. **Firebase Emulator integration tests**: Replace Jest mocks with real Emulator calls for `onPatientStageChange` — mocks test code paths, not actual Firestore batch behaviour.
2. **Idempotency on Cloud Functions**: Add a `processedEvents` subcollection keyed by `event.id` to prevent duplicate automation on function retry.
3. **Patient Portal feature expansion**: Upload documents, mark messages as read (optimistic update), view invoice PDF download link.
4. **Shared types package**: Extract `types/index.ts` into a private NPM workspace package shared between `web/` and `functions/` to eliminate the current duplication.
5. **Gemini response validation with Zod**: Parse and validate the AI JSON response with a Zod schema instead of manual field checks — safer and self-documenting.
6. **Firebase App Check**: Enable App Check to prevent unauthorized API calls from outside the official web app.

---

## Assumptions Made

- Each Firebase Auth user maps 1:1 to a `/users/{uid}` Firestore document containing at least `{ role }`.
- Patients log in with their Firebase Auth UID matching their `/patients/{uid}` document ID.
- The `storageRef` on a document record is a GCS object path (not a download URL).
- "Upcoming appointments" are defined as scheduledAt within the next 7 days.
- The Gemini API key is provisioned via Firebase Secret Manager in production; `.env.local` is used for local development only.
