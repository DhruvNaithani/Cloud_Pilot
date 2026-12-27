# CloudPilot

**Mini IaaS Console · ABES Cloud Hackathon 2026**

A simulated cloud infrastructure management platform for virtual machine provisioning, resource orchestration, multi-tenant management, and usage-based billing.

<p align="center">
  <a href="https://cloudpilot-frontend-cqfr.onrender.com"><strong>🌐 Live Application</strong></a> &nbsp;|&nbsp;
  <a href="https://cloudpilot-backend-csdu.onrender.com"><strong>⚙️ Backend API</strong></a> &nbsp;|&nbsp;
  <a href="https://cloudpilot-backend-csdu.onrender.com/health"><strong>💚 API Health</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19"/>
  <img src="https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white" alt="Supabase"/>
  <img src="https://img.shields.io/badge/Deployment-Render-46E3B7?logo=render&logoColor=black" alt="Render"/>
  <img src="https://img.shields.io/badge/Cloud-Hackathon%202026-6366F1" alt="Cloud Hackathon 2026"/>
</p>

## Navigation

[Overview](#overview) · [Features](#features) · [Specifications](#specifications) · [Technology Stack](#technology-stack) · [Architecture](#architecture) · [Database Design](#database-design) · [Core Engineering](#core-engineering) · [API Reference](#api-reference) · [Security](#security) · [Billing](#billing) · [Testing](#testing) · [Scalability](#scalability) · [Local Setup](#local-setup) · [Deployment](#deployment) · [Project Structure](#project-structure)

---

## Overview

CloudPilot is a multi-tenant Infrastructure as a Service (IaaS) simulation platform developed for **ABES Cloud Hackathon 2026 — Problem 1: NimbusLab**.

It demonstrates how a cloud infrastructure provider can manage virtual resources across a shared pool of physical hosts. Users can provision virtual machines, manage their lifecycle, monitor resource consumption, and track usage-based billing through an interactive cloud management console.

### User Roles

| Capability | Administrator | Tenant |
| :--- | :---: | :---: |
| Monitor all physical hosts | ✅ | ❌ |
| Provision virtual machines | ✅ | ✅ |
| View all virtual machines | ✅ | ❌ |
| Manage owned virtual machines | ✅ | ✅ |
| Switch placement policies | ✅ | ❌ |
| Start and stop instances | ✅ | ✅ |
| Perform live VM migration | ✅ | ❌ |
| View personal usage and billing | ✅ | ✅ |
| Manage tenants | ✅ | ❌ |
| Inspect personal activity logs | ✅ | ✅ |
| Configure auto-scaling | ✅ | ❌ |
| Access tenant-scoped resources | ✅ | ✅ |
| Consolidate host resources | ✅ | ❌ |

### Live Links

| Resource | Access |
| :--- | :--- |
| Live Frontend | [Open CloudPilot](https://cloudpilot-frontend-cqfr.onrender.com) |
| Backend API | [Open Backend](https://cloudpilot-backend-csdu.onrender.com) |
| Health Check | [Check API Health](https://cloudpilot-backend-csdu.onrender.com/health) |

---

## Features

### Infrastructure Management
- **Host Monitoring:** Dashboard displaying physical capacity, virtual CPU capacity, allocated resources, and available resources.
- **Resource Pooling:** Centralized management of four simulated physical hosts.
- **Placement Policies:** Switch between Best-Fit and First-Fit allocation strategies.
- **Host Utilization Heatmap:** Visualize resource utilization across hosts over time.

### Virtual Machine Management
- **VM Provisioning:** Create instances using a name, tenant, vCPU, RAM, and operating system.
- **OS Catalogue:** Ubuntu Server, Debian, Windows Server, and CentOS.
- **Lifecycle Management:** Running, Stopped, and Terminated states.
- **Automatic Restart Migration:** Move a stopped VM to another suitable host if its original host lacks capacity.
- **Live Migration:** Administrators can migrate running VMs between eligible hosts.
- **Resource Validation:** Reject allocations exceeding available CPU or RAM with specific failure reasons.

### Multi-Tenant Management
- Separate tenant environments and resource visibility.
- Role-based access for administrators and tenants.
- Tenant-scoped VM listings, activity logs, and billing.
- Backend authorization and PostgreSQL Row Level Security (RLS).

### Metering and Billing
- Event-sourced usage tracking.
- CPU billing based on vCPU-hours.
- RAM billing based on GB-hours.
- Accurate accounting across multiple Running periods.
- Migration events do not create duplicate billing periods.

### Advanced Capabilities
- **Host Consolidation:** Pack workloads onto fewer hosts, power off empty hosts, and calculate simulated energy savings.
- **Auto-Scaling:** Evaluate configured CPU thresholds and simulate additional VM provisioning.
- **VM Sizing Advisor:** Deterministic VM sizing recommendations based on workload requirements.
- **Activity Logs:** Auditable history of VM lifecycle and infrastructure operations.

---

## Specifications

All infrastructure parameters are centralized in `backend/config/systemConfig.js`.

| Parameter | Configuration |
| :--- | :--- |
| Physical hosts | 4 |
| Physical CPU cores per host | 16 |
| CPU overcommit ratio | 1.5× |
| Virtual CPU capacity per host | 24 vCPU |
| Physical RAM per host | 32 GB |
| RAM overcommit | Not allowed |
| Default placement policy | Best-Fit |
| Alternative placement policy | First-Fit |
| CPU billing | ₹3.00 / vCPU-hour |
| RAM billing | ₹0.50 / GB-hour |

### Host Capacity

| Resource | Per Host | Entire Cluster |
| :--- | :---: | :---: |
| Physical CPU | 16 cores | 64 cores |
| Virtual CPU limit | 24 vCPU | 96 vCPU |
| RAM | 32 GB | 128 GB |

Resource allocation rules:
- CPU can be overcommitted up to the configured 1.5× ratio.
- RAM allocation must never exceed physical RAM capacity.
- Only active hosts are eligible for new VM placement.
- Allocation failures must not leave partial resource reservations.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React 19, Vite, JavaScript |
| Styling | Tailwind CSS v4 |
| Routing | React Router v7 |
| UI Components | Lucide React |
| Data Visualization | Recharts |
| HTTP Client | Axios |
| Backend | Node.js, Express.js |
| Validation & Security | Zod, Helmet, CORS |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Database Security | PostgreSQL Row Level Security |
| Atomic Operations | PL/pgSQL RPC functions |
| Source Control | GitHub |
| Hosting | Render |

---

## Architecture

CloudPilot follows a layered architecture with a stateless backend and a centralized persistent database.

<p align="center">
  <img src="docs/architecture.png" alt="CloudPilot Architecture Diagram" width="850"/>
</p>

### Architecture Layers

| Layer | Responsibility |
| :--- | :--- |
| Presentation Layer | React-based cloud management dashboard |
| API Layer | Express REST APIs, authentication, validation, and authorization |
| Business Logic Layer | Placement, lifecycle, migration, metering, and billing services |
| Persistence Layer | Supabase PostgreSQL, transactional operations, and event records |

### Infrastructure Flow

1. Users interact with the React frontend.
2. The frontend sends authenticated requests to the Express API.
3. Backend middleware validates the Supabase access token and retrieves the user's authoritative profile.
4. Business services execute the requested operation.
5. PostgreSQL RPC functions perform critical resource operations transactionally.
6. VM state and corresponding events are persisted in Supabase.
7. The frontend retrieves updated infrastructure and billing information.

### Hosting Architecture

| Component | Platform | Responsibility |
| :--- | :--- | :--- |
| Frontend | Render | Static web application |
| Backend | Render | Node.js API service |
| Database | Supabase | Managed PostgreSQL |
| Authentication | Supabase | User identity and authentication |
| Repository | GitHub | Version control and source management |

---

## Database Design

CloudPilot uses PostgreSQL to maintain persistent infrastructure state and operational history.

| Table | Responsibility |
| :--- | :--- |
| `tenants` | Stores tenant organizations |
| `profiles` | Stores user profiles, roles, and tenant associations |
| `hosts` | Stores simulated physical host configurations and states |
| `os_images` | Maintains the operating system catalogue |
| `system_settings` | Stores persistent configuration and operational settings |
| `vms` | Stores virtual machine instances and their current states |
| `vm_events` | Stores VM lifecycle, migration, and billing events |
| `host_utilization_snapshots` | Stores historical host utilization data |

### Database Scripts

| File | Purpose |
| :--- | :--- |
| `database/migrations/001_initial_schema.sql` | Initial schema, constraints, indexes, triggers, and RLS |
| `database/migrations/002_atomic_operations.sql` | Transactional database operations |
| `database/schema.sql` | Combined schema |
| `database/seed.sql` | Initial infrastructure and catalogue data |

---

## Core Engineering

### 1. VM Placement Algorithms

Implemented consistently in both `backend/services/placementService.js` (pure logic for unit testing and preview) and PostgreSQL RPC functions (`database/migrations/002_atomic_operations.sql`). Only hosts with `power_state = 'Active'` are eligible.

- **Best-Fit (Default):** Selects the eligible host that minimizes normalized remaining CPU and RAM capacity after allocation:

```text
score = (remainingCPU / totalAllocatableCPU) + (remainingRAM / totalRAM)
```

  Ties (within `1e-9`) are broken deterministically by ascending host name (`host-01` → `host-04`).

- **First-Fit:** Selects the first eligible Active host in ascending host-name order that satisfies both `free_vcpu >= requested_vcpu` and `free_ram_gb >= requested_ram_gb`.

### 2. Atomic Concurrency & Row-Level Locking

All state-mutating resource operations run inside `SECURITY DEFINER` PL/pgSQL RPC functions (`SET search_path = public`) using row-level locking (`SELECT ... FOR UPDATE`) ordered consistently by host name to prevent deadlocks and race conditions:

| RPC Function | Responsibility | Locking Strategy |
| :--- | :--- | :--- |
| `allocate_and_create_vm` | Validates limits, picks host via policy, creates VM (`Running`), logs `VM_CREATED`, records snapshot | Locks all `hosts` ordered by `name ASC FOR UPDATE` |
| `lifecycle_stop_vm` | Transitions `Running` → `Stopped`, releasing host CPU/RAM without deleting metadata | Locks target `vms` row `FOR UPDATE` |
| `lifecycle_start_vm` | Restarts `Stopped` VM on original host if capacity allows, or auto-migrates using active policy | Locks `hosts` (`name ASC`) + `vms` row `FOR UPDATE` |
| `lifecycle_terminate_vm` | Transitions VM to `Terminated`, preserves history and billing events | Locks target `vms` row `FOR UPDATE` |
| `migrate_vm_atomic` | Atomically moves a `Running` VM to a target `Active` host, logs `VM_MIGRATED`, keeps billing period open | Locks `hosts` (`name ASC`) + `vms` row `FOR UPDATE` |
| `record_host_snapshots` | Captures per-host CPU/RAM utilization snapshots for heatmap rendering | Read/aggregate inside transaction |

### 3. Strict Resource Validation & Failure Handling

- Inputs are validated without silently clamping or capping values at **three layers**: Zod schemas (`vmController.js`), `validateVmResourceRequest()` (`resourceCalculator.js`), and SQL checks inside `allocate_and_create_vm`.
- Requests exceeding single-host limits (`> 24 vCPU` or `> 32 GB RAM`) are rejected immediately with HTTP `400` (`EXCEEDS_MAX_HOST_CAPACITY`) and produce **zero** database or event side effects.
- Valid-sized requests that cannot fit currently return HTTP `409` with a specific reason (e.g., `"No active host is available..."`, `"No host has 12 GB free RAM."`, `"No host has 8 free vCPU."`, or a combined CPU+RAM message, noting if Powered Off hosts could fit).

### 4. VM Lifecycle & Automatic Restart Migration

- Supported states: `Running`, `Stopped`, and `Terminated`.
- Only `Running` VMs consume host vCPU/RAM capacity; `Stopped` and `Terminated` VMs immediately release capacity.
- Terminated VMs are immutable (restarting is rejected with HTTP `409`).
- When restarting a `Stopped` VM, if its original host lacks capacity or is powered off, `lifecycle_start_vm` automatically selects another eligible `Active` host using the active placement policy and restarts the VM there.

### 5. Host Consolidation & Energy Simulation

Implemented in `backend/services/consolidationService.js`:

- Uses a **First-Fit Decreasing (FFD)** bin-packing algorithm over `Running` VMs ordered by combined normalized weight `(ram_gb / 32) + (vcpu / 24)`.
- Packs workloads onto the fewest hosts (ordered by name) while respecting strict `24 vCPU` and `32 GB RAM` limits.
- Activates target hosts first, runs atomic VM migrations across up to 3 passes to resolve swaps, verifies empty hosts have zero `Running` VMs, powers them off, logs `HOST_CONSOLIDATED`, and records a host snapshot.
- Simulated energy savings model (configured in `systemConfig.js`):
  - **Baseline power assumption:** `250 W` per active host (`0.25 kW`)
  - **Daily energy saved:** `(watts_saved / 1000) × 24` kWh/day
  - **Estimated CO₂ saved:** `kwh_per_day_saved × 0.82` kg CO₂/day (approximate India grid emission factor, simulated)

### 6. Auto-Scaling Engine

Implemented in `backend/services/autoscalingService.js` with guardrails persisted in `system_settings`:

- **Defaults:** disabled, `cpu_threshold_percent = 75%`, `cooldown_seconds = 300s`, `max_vms = 12`, template `autoscale-node` (`2 vCPU`, `4 GB RAM`, `Ubuntu Server`).
- Each evaluation checks: enabled flag → observed CPU (real cluster utilization or optional `simulated_cpu_pct`) ≥ threshold → running VM count < `max_vms` → cooldown elapsed.
- Provisions at most **1 VM per invocation** via `createVmAtomic()`, records an `AUTO_SCALED` event, and updates `last_scaled_at`.

### 7. Deterministic VM Sizing Advisor

Implemented in `backend/services/aiAssistantService.js` (zero external API keys, zero runtime cost):

- Parses plain-English workload prompts (OS family, user/student counts, ML/database/container/lab/test/production keywords).
- Enforces OS minimums (`Windows Server`: ≥ `2 vCPU`, ≥ `4 GB RAM`; `CentOS`: ≥ `2 GB RAM`) and validates specs against single-host limits.
- Returns suggested name, `vcpu`, `ram_gb`, `os_image`, `workload_profile`, `estimated_hourly_cost_inr`, and rationale.

---

## API Reference

Base URL (local): `http://localhost:5000`

All `/api/*` endpoints require `Authorization: Bearer <supabase_access_token>`. Standard responses use:

```json
{ "success": true, "message": "...", "data": {} }
```

Errors return:

```json
{ "success": false, "error": "...", "code": "ERROR_CODE" }
```

### Health & Auth

| Method | Endpoint | Access | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Returns `{ "roll_no", "problem": 1, "commit" }` |
| `GET` | `/` | Public | Service metadata (`service`, `version`, `health`) |
| `GET` | `/api/auth/me` | Authenticated | Returns verified user profile and system specifications |

### Hosts

| Method | Endpoint | Access | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/hosts` | Authenticated | List all 4 hosts with computed CPU/RAM metrics and cluster summary |
| `GET` | `/api/hosts/heatmap` | Admin | Historical host utilization snapshots (query: `limit`, default `12`) |
| `GET` | `/api/hosts/consolidation/preview` | Admin | Preview FFD consolidation plan and simulated energy savings |
| `POST` | `/api/hosts/consolidate` | Admin | Execute host consolidation migrations and power off empty hosts |
| `PATCH` | `/api/hosts/:id/power` | Admin | Update host power state (`Active` or `Powered Off`) |

### Virtual Machines

| Method | Endpoint | Access | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/vms/os-images` | Authenticated | List simulated OS image catalogue |
| `POST` | `/api/vms/recommend` | Authenticated | Get deterministic VM sizing recommendation from `{ "prompt" }` |
| `GET` | `/api/vms` | Authenticated | List VMs (tenant-scoped for non-admins; filters: `status`, `host_id`, `tenant_id`, `search`) |
| `POST` | `/api/vms` | Authenticated | Atomically provision VM (`name`, `vcpu`, `ram_gb`, `os_image`, optional admin `tenant_id`) |
| `GET` | `/api/vms/:id` | Authenticated | Fetch single VM details (enforces tenant access) |
| `PATCH` | `/api/vms/:id` | Authenticated | Run lifecycle action (`action`: `start`, `stop`, `terminate`, or admin-only `migrate`) |
| `POST` | `/api/vms/:id/migrate` | Admin | Explicitly live-migrate a Running VM to `{ "target_host_id" }` |
| `DELETE` | `/api/vms/:id` | Authenticated | Terminate a VM while preserving historical billing and audit records |

### Tenants, Billing & Activity Logs

| Method | Endpoint | Access | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/tenants` | Authenticated | List tenants with VM counts (own tenant only for non-admins) |
| `POST` | `/api/tenants` | Admin | Create a new tenant organization (`{ "name" }`) |
| `GET` | `/api/tenants/:id/bill` | Admin / Owner | Calculate event-sourced usage bill for a tenant (includes Terminated VMs) |
| `GET` | `/api/events` | Authenticated | Retrieve audit logs (filters: `vm_id`, `tenant_id`, `event_type`, `limit`) |

### Settings & Auto-Scaling

| Method | Endpoint | Access | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/settings/placement` | Authenticated | Get active placement policy (`best_fit` or `first_fit`) |
| `PATCH` | `/api/settings/placement` | Admin | Switch active placement policy (`{ "policy" }`) |
| `GET` | `/api/settings/autoscaling` | Admin | Get auto-scaling configuration |
| `PATCH` | `/api/settings/autoscaling` | Admin | Update threshold, cooldown, `max_vms`, enabled flag, or VM template |
| `POST` | `/api/settings/autoscaling/evaluate` | Admin | Evaluate cluster CPU (or optional `simulated_cpu_pct`) and scale out if triggered |

---

## Security

CloudPilot implements defense-in-depth across the API, application logic, and PostgreSQL database:

- **JWT Verification:** Every `/api/*` request validates the Supabase Bearer access token via `supabase.auth.getUser(token)`.
- **Authoritative Profile Lookup:** Middleware (`authMiddleware.js`) loads `role` and `tenant_id` directly from `public.profiles` in PostgreSQL; client-supplied `role` or `tenant_id` values are never trusted for authorization.
- **Role-Based Access Control (RBAC):** `requireAdmin` and `ensureTenantAccess` protect host controls, policy changes, auto-scaling, consolidation, live migration, tenant creation, and cross-tenant billing reads.
- **PostgreSQL Row Level Security (RLS):** Enabled on all 8 tables (`tenants`, `profiles`, `hosts`, `os_images`, `system_settings`, `vms`, `vm_events`, `host_utilization_snapshots`) with admin and tenant-scoped policies (`database/migrations/001_initial_schema.sql`).
- **Input Validation & Hardening:** Zod request validation on all mutating endpoints, `helmet` security headers, origin-restricted `cors` using `FRONTEND_URL`, and `1mb` JSON payload limit.
- **Error Sanitization & Secret Hygiene:** Internal stack traces and raw 5xx messages are suppressed in production (`NODE_ENV=production`). `SUPABASE_SECRET_KEY` is strictly backend-only; the frontend receives only `VITE_SUPABASE_PUBLISHABLE_KEY`.

---

## Billing

Billing is **event-sourced** in `backend/services/billingService.js` using UTC timestamps from `vm_events`, ensuring reproducible and auditable charges.

### Rates

| Resource | Rate |
| :--- | :--- |
| CPU | `₹3.00 / vCPU-hour` |
| RAM | `₹0.50 / GB-hour` |
| Currency | `INR (₹)` |

### Calculation Formula

```text
cpu_charge   = vcpu × total_running_hours × 3.00
ram_charge   = ram_gb × total_running_hours × 0.50
total_charge = cpu_charge + ram_charge
```

### Billing Period Rules

1. A billable period **opens** on `VM_CREATED` (with `new_status = 'Running'`) or `VM_STARTED`.
2. An idempotent guard prevents opening overlapping duplicate periods if one is already open.
3. A billable period **closes** on `VM_STOPPED` or `VM_TERMINATED`.
4. `VM_MIGRATED` (and failure events) **never** open, close, or double-count a billing period.
5. Currently `Running` VMs are billed up to the current UTC timestamp (`generated_at`).
6. `Stopped` VMs accumulate zero charges while stopped.
7. `Terminated` VMs retain all historical `Running` period charges and stop accruing future charges.

### Worked Example

A VM with `4 vCPU` and `8 GB RAM` runs for two intervals (`10:00–12:00` = `2 h`, `14:00–17:00` = `3 h`), totaling `5 h`:

- **CPU charge:** `4 × 5 × ₹3.00 = ₹60.00`
- **RAM charge:** `8 × 5 × ₹0.50 = ₹20.00`
- **Total charge:** `₹80.00`

---

## Testing

### Unit & API Tests

Uses Node's built-in test runner (`node:test`) and `supertest` — no database connection required:

```bash
cd backend
npm test
```

**Verified result:** `21 / 21` tests passing covering:
- Centralized system configuration constants
- Host metrics calculation and Stopped/Terminated resource release
- Best-Fit normalized scoring, deterministic tie-breaking, and First-Fit ordering
- Exact rejection messages for insufficient RAM, insufficient vCPU, and Powered Off hosts
- Strict validation rejecting `25 vCPU` and `33/64 GB RAM` without capping at validator, schema, service, and placement layers
- Multi-period event-sourced billing, migration billing invariance, and terminated VM billing retention
- Host consolidation FFD packing and energy savings calculations
- Deterministic VM sizing advisor specs and OS minimums
- Admin/tenant RBAC isolation helpers
- `GET /health` JSON contract, `401` protection on `/api/*` routes, and `404` error handling

### Live Supabase Integration Tests

Runs end-to-end against a configured Supabase database:

```bash
cd backend
npm run test:live
```

Verifies 4-host specs, atomic VM creation, oversized request rejection with zero DB/event side effects, stop/start lifecycle, live migration, concurrent `20 GB RAM` allocation safety (no overcommit), UTC event-sourced billing, terminated VM restart prevention, and test VM cleanup.

---

## Scalability

### Current Design Strengths
- **Stateless API Tier:** Express holds no session or infrastructure state in memory, allowing horizontal scaling across multiple Node.js instances behind a load balancer.
- **Database-Enforced Consistency:** Host locks and placement run inside PostgreSQL RPC transactions, preventing split-brain over-allocation even across concurrent API replicas.
- **Indexed Query Paths:** Targeted indexes on `profiles(tenant_id, role)`, `hosts(power_state)`, and `vms(tenant_id, host_id, status)` keep lookups and aggregations fast.

### Scaling Beyond the Simulation
- **Larger Clusters:** Replace full-table `hosts FOR UPDATE` locks with advisory/per-host locking, partition/filter candidate hosts by region or availability zone, and move placement scoring to an asynchronous scheduler queue.
- **Billing & Telemetry:** Materialize closed billing periods into a summary ledger table (rollup jobs) instead of scanning raw `vm_events`, and offload high-frequency `host_utilization_snapshots` to a time-series store (e.g., TimescaleDB) with retention policies.
- **Read Throughput & Caching:** Cache read-heavy endpoints (`os_images`, `system_settings`) in Redis and route dashboards/analytics to PostgreSQL read replicas.
- **Real Orchestration:** Swap the simulated RPC allocation layer behind service interfaces with a hypervisor/orchestrator adapter (e.g., Kubernetes, libvirt/KVM, or Firecracker) while preserving the API, RBAC, and billing event contract.

---

## Local Setup

### Prerequisites
- Node.js 18+ and npm
- A [Supabase](https://supabase.com) project (PostgreSQL + Auth)

### 1. Initialize Database
Run the following scripts in your **Supabase SQL Editor** in order:
1. `database/schema.sql` (or `database/migrations/001_initial_schema.sql` followed by `002_atomic_operations.sql`)
2. `database/seed.sql` (seeds 4 hosts, 2 tenants, 4 OS images, default settings, and baseline snapshot)

### 2. Create Auth Users & Profiles
In **Supabase Dashboard → Authentication → Users → Add user**, create an admin user and tenant user(s), then insert their records into `public.profiles` following the SQL instructions at the bottom of `database/seed.sql`.

### 3. Configure Environment Variables
Copy `.env.example` values into `backend/.env` and `frontend/.env` (never commit `.env` files):

**`backend/.env`:**
```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_secret_or_service_role_key
PORT=5000
FRONTEND_URL=http://localhost:5173
ROLL_NO=your_roll_number
GIT_COMMIT=your_git_commit_sha
```

**`frontend/.env`:**
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_or_anon_key
VITE_API_URL=http://localhost:5000
```

### 4. Install & Run

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm install
npm run dev

# Terminal 2 — Frontend Console (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Frontend routes: `/login`, `/`, `/hosts` (admin), `/vms`, `/vms/new`, `/billing`, `/activity`, `/settings` (admin).

---

## Deployment

The repository includes a [Render](https://render.com) Blueprint (`render.yaml`) defining both services:

| Service | Type | Root Dir | Build Command | Start / Publish |
| :--- | :--- | :--- | :--- | :--- |
| `cloudpilot-backend` | Node Web Service | `backend` | `npm install` | `npm start` (health check: `/health`) |
| `cloudpilot-frontend` | Static Site | `frontend` | `npm install && npm run build` | `dist` (SPA rewrite `/* → /index.html`) |

Configure all `sync: false` environment variables (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FRONTEND_URL`, `ROLL_NO`, `GIT_COMMIT` on backend; `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL` on frontend) in the Render dashboard.

---

## Project Structure

```text
Cloud_project/
├── backend/
│   ├── config/          # Supabase client & centralized systemConfig.js
│   ├── controllers/     # Zod validation & Express request handlers
│   ├── middleware/      # JWT auth, RBAC, and error handling
│   ├── routes/          # REST API route definitions
│   ├── services/        # Placement, lifecycle, migration, billing, consolidation, autoscaling, advisor
│   ├── tests/           # Unit/API tests (node:test) & live Supabase integration suite
│   ├── utils/           # Error mapping, response helpers, resource calculator
│   ├── app.js           # Express application setup
│   └── server.js        # Server entrypoint
├── frontend/
│   └── src/
│       ├── components/  # HostCard, MigrateModal, ProtectedRoute, StatCard, StatusBadge, ToastBanner
│       ├── context/     # AuthContext (Supabase session + profile)
│       ├── layouts/     # DashboardLayout
│       ├── pages/       # Login, Dashboard, Hosts, VirtualMachines, CreateVM, Billing, ActivityLogs, Settings
│       ├── services/    # Axios API client
│       └── utils/       # Formatters & Supabase client
├── database/
│   ├── migrations/      # 001_initial_schema.sql & 002_atomic_operations.sql
│   ├── schema.sql       # Combined schema
│   └── seed.sql         # Idempotent seed data & user setup instructions
├── docs/
│   └── architecture.png # System architecture diagram
├── .env.example         # Environment variable template
└── render.yaml          # Render deployment blueprint
```