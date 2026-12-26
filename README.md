# CloudPilot — Mini IaaS Console

> **ABES Cloud Hackathon 2026 — Problem 1: NimbusLab (Mini IaaS Console)**  
> A simulated Infrastructure as a Service (IaaS) cloud management platform built with React, Node.js, Express, and Supabase PostgreSQL.

> **Simulation Notice:** CloudPilot simulates virtualization, resource allocation, lifecycle operations, migration, and billing using persistent PostgreSQL records. It does **not** provision real virtual machines, control physical servers, or charge real money.

---

## 1. Project Overview

CloudPilot provides a multi-tenant cloud provider control panel where:

- **Administrators** monitor four physical hosts, switch VM placement policies, live migrate VMs, inspect all tenant usage/billing, audit immutable activity logs, consolidate hosts, and configure simulated auto-scaling.
- **Tenants** provision virtual machines from an OS catalogue, manage VM lifecycle (`Running`, `Stopped`, `Terminated`), inspect isolated activity logs, and track event-sourced usage billing.

---

## 2. Problem Statement

Educational cloud environments need a transparent, safe way to demonstrate virtualization concepts:

1. Resource pooling and CPU overcommit vs. strict RAM limits.
2. Automated VM placement (Best-Fit vs. First-Fit).
3. Complete VM lifecycle management with automatic restart migration.
4. Atomic live migration without billing duplication.
5. Multi-tenant isolation enforced in both backend authorization and PostgreSQL RLS.
6. Event-sourced metering and usage-based billing.

---

## 3. System Parameters

Centralized in [`backend/config/systemConfig.js`](backend/config/systemConfig.js) (single source of truth):

| Parameter | Value |
|---|---|
| Physical hosts | `4` (`host-01` – `host-04`) |
| Physical CPU cores per host | `16` |
| CPU overcommit ratio | `1.5×` |
| Virtual CPU capacity per host | `24 vCPU` |
| Physical RAM per host | `32 GB` |
| RAM overcommit | **Not allowed** |
| Default placement policy | **Best-Fit** |
| Alternative placement policy | **First-Fit** |
| CPU billing rate | **₹3.00 per vCPU-hour** |
| RAM billing rate | **₹0.50 per GB-hour** |

---

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, JavaScript, Tailwind CSS v4, React Router v7, Lucide React, Recharts, Axios |
| Backend | Node.js, Express.js, JavaScript, Zod, Helmet, CORS, `@supabase/supabase-js` |
| Database & Auth | Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS), PL/pgSQL atomic RPC functions |
| Target Hosting | GitHub (code), Render (frontend + backend), Supabase (DB + Auth) |

---

## 5. Architecture

![CloudPilot System Architecture](docs/architecture.png)

- **Stateless Backend:** Express API holds zero authoritative state in memory or local disk.
- **Atomic PostgreSQL RPC Functions:** `allocate_and_create_vm`, `lifecycle_stop_vm`, `lifecycle_start_vm`, `lifecycle_terminate_vm`, and `migrate_vm_atomic` acquire deterministic row-level locks (`SELECT ... FROM hosts ORDER BY name ASC FOR UPDATE`) to eliminate race conditions and concurrent over-allocation.
- **Defense in Depth:** Role & tenant isolation is enforced in Express middleware, service checks, and PostgreSQL RLS policies.

---

## 6. Database Schema

SQL files located in `database/`:

- `database/migrations/001_initial_schema.sql` — Tables, constraints, indexes, triggers, and RLS policies.
- `database/migrations/002_atomic_operations.sql` — Transactional RPC functions with row-level locking.
- `database/schema.sql` — Combined single-file schema ready for Supabase SQL Editor.
- `database/seed.sql` — Idempotent seed for 4 hosts, 2 tenants (`Alpha Labs`, `Beta Systems`), 4 OS images (`Ubuntu Server`, `Debian`, `Windows Server`, `CentOS`), and default settings.

### Tables

| Table | Purpose |
|---|---|
| `tenants` | Tenant/group organizations |
| `profiles` | User profile linked to `auth.users` (`role`: `admin`/`tenant`, `tenant_id`) |
| `hosts` | Simulated physical servers (16 pCPU, 24 vCPU limit, 32 GB RAM, `power_state`) |
| `os_images` | Simulated guest OS catalogue with min vCPU/RAM requirements |
| `system_settings` | Persistent JSON settings (`placement_policy`, `autoscaling_config`) |
| `vms` | Virtual machine instances (`Running`, `Stopped`, `Terminated`) |
| `vm_events` | Immutable audit log and billing source of truth |
| `host_utilization_snapshots` | Time-series snapshots for the Host Utilization Heatmap |

---

## 7. Local Installation

### Prerequisites
- Node.js 20+ and npm
- A free [Supabase](https://supabase.com) project

### Steps

```bash
# 1. Install backend dependencies
cd backend
npm install

# 2. Install frontend dependencies
cd ../frontend
npm install
```

3. Run `database/schema.sql` and then `database/seed.sql` in the **Supabase SQL Editor**.
4. Create initial Auth users in **Supabase Dashboard → Authentication → Users** and insert matching rows into `public.profiles` (SQL template is at the bottom of `database/seed.sql`).
5. Configure environment files (see Section 8).
6. Run locally:

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

---

## 8. Environment Variable Setup

Copy the `.env.example` templates into real `.env` files (**never commit `.env` files**).

### Backend (`backend/.env`)

```env
SUPABASE_URL=
SUPABASE_SECRET_KEY=
PORT=5000
FRONTEND_URL=http://localhost:5173
ROLL_NO=
GIT_COMMIT=
```

### Frontend (`frontend/.env`)

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_API_URL=http://localhost:5000
```

> **Security:** Keep `SUPABASE_SECRET_KEY` strictly on the backend. Never put it in `frontend/.env` or client code.

---

## 9. API Documentation

### Mandatory Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ "roll_no", "problem": 1, "commit" }` |
| `GET` | `/api/hosts` | Auth | Lists 4 hosts with CPU/RAM utilization and cluster summary |
| `POST` | `/api/vms` | Auth | Atomically places and creates a VM |
| `PATCH` | `/api/vms/:id` | Auth / Admin | Actions: `start`, `stop`, `terminate`, `migrate` (admin-only) |
| `GET` | `/api/tenants/:id/bill` | Auth (scoped) | Event-sourced CPU, RAM, and total bill for a tenant |

### Additional Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/auth/me` | Auth | Returns verified profile & cluster limits |
| `GET` | `/api/vms` | Auth | Lists VMs (tenant-scoped unless admin) |
| `GET` | `/api/vms/:id` | Auth | Retrieves VM details (tenant-scoped) |
| `GET` | `/api/vms/os-images` | Auth | Returns active OS image catalogue |
| `POST` | `/api/vms/recommend` | Auth | Smart VM sizing advisor (local deterministic) |
| `POST` | `/api/vms/:id/migrate` | Admin | Explicit atomic live migration |
| `DELETE` | `/api/vms/:id` | Auth | Terminates VM while keeping history |
| `GET` | `/api/events` | Auth | Activity log history (tenant-scoped) |
| `GET` | `/api/tenants` | Auth | Lists tenants (all for admin, own for tenant) |
| `POST` | `/api/tenants` | Admin | Creates a new tenant |
| `GET` | `/api/settings/placement` | Auth | Retrieves active placement policy |
| `PATCH` | `/api/settings/placement` | Admin | Switches between `best_fit` and `first_fit` |
| `GET` | `/api/hosts/heatmap` | Admin | Time-series snapshots for utilization heatmap |
| `GET` | `/api/hosts/consolidation/preview` | Admin | Previews FFD consolidation & energy savings |
| `POST` | `/api/hosts/consolidate` | Admin | Executes VM packing & powers off idle hosts |
| `GET`/`PATCH` | `/api/settings/autoscaling` | Admin | Reads/updates simulated auto-scaling policy |
| `POST` | `/api/settings/autoscaling/evaluate` | Admin | Evaluates CPU threshold with cooldown guardrails |

---

## 10. Authentication & Authorization

- Users sign in via **Supabase Auth** (email + password).
- Frontend attaches the Supabase JWT as `Authorization: Bearer <token>`.
- Backend middleware calls `supabase.auth.getUser(token)` and fetches the authoritative `role` and `tenant_id` from `public.profiles`.
- **Never trusts `tenant_id` sent by a tenant client.**
- PostgreSQL Row Level Security (RLS) isolates `vms`, `vm_events`, `tenants`, and prevents users from modifying their own `role` or `tenant_id`.

---

## 11. Placement Algorithms

### Best-Fit (Default)

Selects the eligible `Active` host minimizing normalized remaining capacity after allocation:

```text
score = (remainingCPU / totalAllocatableCPU) + (remainingRAM / totalRAM)
```

Tie-breaking is deterministic by ascending host name (`host-01` → `host-04`).

### First-Fit

Selects the first `Active` host in ascending name order that has sufficient free vCPU and free RAM.

---

## 12. Resource Allocation

- Maximum **24 vCPU** per host (`16 × 1.5`).
- Maximum **32 GB RAM** per host (no overcommit).
- Failed allocations return specific reasons (e.g., `"No host has 12 GB free RAM."`) and log `RESOURCE_ALLOCATION_FAILED` without leaving partial reservations.

---

## 13. Billing Formula

Billing is derived strictly from actual `Running` periods in UTC from `vm_events`:

```text
CPU Charge   = vCPU × running_hours × ₹3.00
RAM Charge   = RAM_GB × running_hours × ₹0.50
Total Charge = CPU Charge + RAM Charge
```

- Multiple `Running` periods are summed accurately.
- `Stopped` and `Terminated` periods incur zero charges.
- `VM_MIGRATED` events never close, open, or double-count a `Running` period.

---

## 14. Testing

```bash
# Unit & HTTP security tests (runs immediately, no Supabase credentials required)
cd backend
npm test

# Live end-to-end Supabase integration tests (requires configured backend/.env)
npm run test:live
```

Covered scenarios include: Best-Fit & First-Fit placement, tie-breaking, insufficient CPU/RAM rejections, powered-off host handling, host resource accounting, multi-period CPU/RAM billing, migration without double billing, terminated VM billing retention, host consolidation packing, AI sizing advisor, tenant isolation helpers, `/health`, 401 unauthenticated guards, and concurrent allocation safety (in live test suite).

---

## 15. Manual Deployment Instructions

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the complete step-by-step guide covering GitHub, Supabase, and Render (free tier). A `render.yaml` blueprint is also provided at the root.

---

## 16. Zero-Cost Architecture

- **Supabase Free Tier:** Managed PostgreSQL (500 MB) + Auth (50,000 MAU).
- **Render Free Tier:** Node/Express Web Service + Static Site hosting for Vite build.
- **GitHub Free Tier:** Source control and CI integration.
- **Local AI Sizing Advisor:** Zero-cost deterministic recommendation engine requiring no paid LLM keys.

---

## 17. Scaling to 800 Users

To scale CloudPilot beyond hackathon volume to 800+ concurrent users:

1. Enable **Supabase PgBouncer connection pooling** and add composite indexes on `(tenant_id, status)` and `(vm_id, created_at)`.
2. Run **horizontally scaled stateless Express containers** behind Render/load balancer autoscaling.
3. Introduce **Redis caching** for read-heavy endpoints (`GET /api/hosts`, `GET /api/vms/os-images`) with write-through invalidation on mutations.
4. Move **billing aggregation** to incremental PostgreSQL materialized views updated asynchronously via cron or trigger.
5. Add **per-tenant rate limiting** and queue VM provisioning spikes via a worker queue while keeping DB row locks as the final consistency gate.

---

## 18. Important Links (Placeholders)

- GitHub Repository: `<INSERT_GITHUB_REPO_URL>`
- Live Frontend URL: `<INSERT_RENDER_FRONTEND_URL>`
- Live Backend URL: `<INSERT_RENDER_BACKEND_URL>`
- Health Endpoint: `<INSERT_RENDER_BACKEND_URL>/health`
- Demo Video (2–3 min): `<INSERT_DEMO_VIDEO_URL>`

---

## 19. AI Tools Declaration

- AI coding assistance was used to accelerate scaffolding, UI layout, SQL migration authoring, unit test generation, and documentation drafting. All business rules, constraints, architecture decisions, credentials, deployment, and verification remain owned and reviewed by the developer.
