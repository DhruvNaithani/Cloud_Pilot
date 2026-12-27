# CloudPilot

### Mini IaaS Console · ABES Cloud Hackathon 2026

**A simulated cloud infrastructure management platform for virtual machine provisioning, resource orchestration, multi-tenant management, and usage-based billing.**

\<p align="center">   \<a href="[https://cloudpilot-frontend-cqfr.onrender.com](https://cloudpilot-frontend-cqfr.onrender.com)">\<strong>🌐 Live Application\</strong>\</a>   \&nbsp; | \&nbsp;   \<a href="[https://cloudpilot-backend-csdu.onrender.com](https://cloudpilot-backend-csdu.onrender.com)">\<strong>⚙️ Backend API\</strong>\</a>   \&nbsp; | \&nbsp;   \<a href="[https://cloudpilot-backend-csdu.onrender.com/health](https://cloudpilot-backend-csdu.onrender.com/health)">\<strong>💚 API Health\</strong>\</a> \</p>

\<p align="center">   \<img src="[https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black](https://img.shields.io/badge/React-19-61DAFB?logo=react\&logoColor=black)" alt="React 19"/>   \<img src="[https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs\&logoColor=white)" alt="Node.js"/>   \<img src="[https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase\&logoColor=white)" alt="Supabase"/>   \<img src="[https://img.shields.io/badge/Deployment-Render-46E3B7?logo=render&logoColor=black](https://img.shields.io/badge/Deployment-Render-46E3B7?logo=render\&logoColor=black)" alt="Render"/>   \<img src="[https://img.shields.io/badge/Cloud-Hackathon%202026-6366F1](https://img.shields.io/badge/Cloud-Hackathon%202026-6366F1)" alt="Cloud Hackathon 2026"/> \</p>

---

## Navigation

\<p align="center">
&#x20; \<a href="#overview">Overview\</a> ·
&#x20; \<a href="#features">Features\</a> ·
&#x20; \<a href="#specifications">Specifications\</a> ·
&#x20; \<a href="#technology-stack">Tech Stack\</a> ·
&#x20; \<a href="#architecture">Architecture\</a> ·
&#x20; \<a href="#database-design">Database\</a> ·
&#x20; \<a href="#core-engineering">Engineering\</a> ·
&#x20; \<a href="#api-reference">API\</a> ·
&#x20; \<a href="#security">Security\</a> ·
&#x20; \<a href="#billing">Billing\</a> ·
&#x20; \<a href="#testing">Testing\</a> ·
&#x20; \<a href="#scalability">Scalability\</a>
\</p>

---

## Overview

CloudPilot is a multi-tenant **Infrastructure as a Service (IaaS) simulation platform** developed for **ABES Cloud Hackathon 2026 — Problem 1: NimbusLab**.

It demonstrates how a cloud infrastructure provider can manage virtual resources across a shared pool of physical hosts. Users can provision virtual machines, manage their lifecycle, monitor resource consumption, and track usage-based billing through an interactive cloud management console.

### User Roles

| Administrator              | Tenant                          |
| -------------------------- | ------------------------------- |
| Monitor all physical hosts | Provision virtual machines      |
| View all virtual machines  | Manage owned virtual machines   |
| Switch placement policies  | Start and stop instances        |
| Perform live VM migration  | View personal usage and billing |
| Manage tenants             | Inspect personal activity logs  |
| Configure auto-scaling     | Access tenant-scoped resources  |
| Consolidate host resources |                                 |

## Live Links

| Resource          | Access                                                                  |
| ----------------- | ----------------------------------------------------------------------- |
| **Live Frontend** | [Open CloudPilot](https://cloudpilot-frontend-cqfr.onrender.com)        |
| **Backend API**   | [Open Backend](https://cloudpilot-backend-csdu.onrender.com)            |
| **Health Check**  | [Check API Health](https://cloudpilot-backend-csdu.onrender.com/health) |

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

| Parameter                     |     Configuration |
| ----------------------------- | ----------------: |
| Physical hosts                |                 4 |
| Physical CPU cores per host   |                16 |
| CPU overcommit ratio          |              1.5× |
| Virtual CPU capacity per host |           24 vCPU |
| Physical RAM per host         |             32 GB |
| RAM overcommit                |       Not allowed |
| Default placement policy      |          Best-Fit |
| Alternative placement policy  |         First-Fit |
| CPU billing                   | ₹3.00 / vCPU-hour |
| RAM billing                   |   ₹0.50 / GB-hour |

### Host Capacity

| Resource          | Per Host | Entire Cluster |
| ----------------- | -------: | -------------: |
| Physical CPU      | 16 cores |       64 cores |
| Virtual CPU limit |  24 vCPU |        96 vCPU |
| RAM               |    32 GB |         128 GB |

**Resource allocation rules:**

- CPU can be overcommitted up to the configured 1.5× ratio.
- RAM allocation must never exceed physical RAM capacity.
- Only active hosts are eligible for new VM placement.
- Allocation failures must not leave partial resource reservations.

---

## Technology Stack

| Layer                 | Technologies                  |
| --------------------- | ----------------------------- |
| Frontend              | React 19, Vite, JavaScript    |
| Styling               | Tailwind CSS v4               |
| Routing               | React Router v7               |
| UI Components         | Lucide React                  |
| Data Visualization    | Recharts                      |
| HTTP Client           | Axios                         |
| Backend               | Node.js, Express.js           |
| Validation & Security | Zod, Helmet, CORS             |
| Database              | Supabase PostgreSQL           |
| Authentication        | Supabase Auth                 |
| Database Security     | PostgreSQL Row Level Security |
| Atomic Operations     | PL/pgSQL RPC functions        |
| Source Control        | GitHub                        |
| Hosting               | Render                        |

---

## Architecture

CloudPilot follows a layered architecture with a stateless backend and a centralized persistent database.



### Architecture Layers

| Layer                | Responsibility                                                   |
| -------------------- | ---------------------------------------------------------------- |
| Presentation Layer   | React-based cloud management dashboard                           |
| API Layer            | Express REST APIs, authentication, validation, and authorization |
| Business Logic Layer | Placement, lifecycle, migration, metering, and billing services  |
| Persistence Layer    | Supabase PostgreSQL, transactional operations, and event records |

### Infrastructure Flow

1. Users interact with the React frontend.
2. The frontend sends authenticated requests to the Express API.
3. Backend middleware validates the Supabase access token and retrieves the user's authoritative profile.
4. Business services execute the requested operation.
5. PostgreSQL RPC functions perform critical resource operations transactionally.
6. VM state and corresponding events are persisted in Supabase.
7. The frontend retrieves updated infrastructure and billing information.

### Hosting Architecture

| Component      | Platform | Responsibility                        |
| -------------- | -------- | ------------------------------------- |
| Frontend       | Render   | Static web application                |
| Backend        | Render   | Node.js API service                   |
| Database       | Supabase | Managed PostgreSQL                    |
| Authentication | Supabase | User identity and authentication      |
| Repository     | GitHub   | Version control and source management |

---

## Database Design

CloudPilot uses PostgreSQL to maintain persistent infrastructure state and operational history.

| Table                        | Responsibility                                            |
| ---------------------------- | --------------------------------------------------------- |
| `tenants`                    | Stores tenant organizations                               |
| `profiles`                   | Stores user profiles, roles, and tenant associations      |
| `hosts`                      | Stores simulated physical host configurations and states  |
| `os_images`                  | Maintains the operating system catalogue                  |
| `system_settings`            | Stores persistent configuration and operational settings  |
| `vms`                        | Stores virtual machine instances and their current states |
| `vm_events`                  | Stores VM lifecycle, migration, and billing events        |
| `host_utilization_snapshots` | Stores historical host utilization data                   |

### Database Scripts

| File                                            | Purpose                                                 |
| ----------------------------------------------- | ------------------------------------------------------- |
| `database/migrations/001_initial_schema.sql`    | Initial schema, constraints, indexes, triggers, and RLS |
| `database/migrations/002_atomic_operations.sql` | Transactional database operations                       |
| `database/schema.sql`                           | Combined schema                                         |
| `database/seed.sql`                             | Initial infrastructure and catalogue data               |

---

## Core Engineering

### 1. VM Placement Algorithms

**Best-Fit (Default)**

Selects an eligible host that minimizes normalized remaining CPU and RAM capacity after allocation.

```text
score =
(remainingCPU / totalAllocatableCPU)
+
(remainingRAM / totalRAM)
```

The host with the lowest score is selected. Ties are resolved deterministically by host name.

**First-Fit**

Selects the first active host, ordered by host name, that has sufficient available vCPU and RAM.

### 2. Atomic Resource Allocation

Critical infrastructure operations are handled through PostgreSQL RPC functions and database transactions.

The implementation uses deterministic host row locking to prevent concurrent allocation requests from overcommitting resources.

Key operations include:

- `allocate_and_create_vm`
- `lifecycle_stop_vm`
- `lifecycle_start_vm`
- `lifecycle_terminate_vm`
- `migrate_vm_atomic`

### 3. Event-Sourced Operations

VM lifecycle and migration operations are recorded in `vm_events`.

These records provide the source of truth for:

- VM state transitions.
- Resource lifecycle history.
- Migration auditing.
- Usage metering.
- Billing calculations.

### 4. Migration Consistency

Live migration validates destination capacity before changing host assignments. The operation is transactional, preventing incomplete resource transfers.

Migration events do not close or reopen billing periods.

---

## API Reference

All application endpoints are prefixed with `/api`, except `/health`.

### Mandatory Endpoints

| Method | Endpoint                | Access                | Description                            |
| ------ | ----------------------- | --------------------- | -------------------------------------- |
| GET    | `/health`               | Public                | Service health and submission metadata |
| GET    | `/api/hosts`            | Authenticated         | Retrieve host capacity and utilization |
| POST   | `/api/vms`              | Authenticated         | Provision a virtual machine            |
| PATCH  | `/api/vms/:id`          | Authenticated / Admin | Perform lifecycle or migration actions |
| GET    | `/api/tenants/:id/bill` | Scoped                | Retrieve tenant billing information    |

### Additional Endpoints

| Method      | Endpoint                             | Access        | Description                          |
| ----------- | ------------------------------------ | ------------- | ------------------------------------ |
| GET         | `/api/auth/me`                       | Authenticated | Retrieve current user profile        |
| GET         | `/api/vms`                           | Authenticated | List accessible virtual machines     |
| GET         | `/api/vms/:id`                       | Authenticated | Retrieve VM details                  |
| GET         | `/api/vms/os-images`                 | Authenticated | Retrieve OS catalogue                |
| POST        | `/api/vms/recommend`                 | Authenticated | Get VM sizing recommendations        |
| POST        | `/api/vms/:id/migrate`               | Admin         | Perform live migration               |
| DELETE      | `/api/vms/:id`                       | Authenticated | Terminate a VM                       |
| GET         | `/api/events`                        | Authenticated | Retrieve activity history            |
| GET         | `/api/tenants`                       | Authenticated | List accessible tenants              |
| POST        | `/api/tenants`                       | Admin         | Create a tenant                      |
| GET         | `/api/settings/placement`            | Authenticated | Retrieve placement policy            |
| PATCH       | `/api/settings/placement`            | Admin         | Update placement policy              |
| GET         | `/api/hosts/heatmap`                 | Admin         | Retrieve utilization history         |
| GET         | `/api/hosts/consolidation/preview`   | Admin         | Preview host consolidation           |
| POST        | `/api/hosts/consolidate`             | Admin         | Execute host consolidation           |
| GET / PATCH | `/api/settings/autoscaling`          | Admin         | Read or update auto-scaling settings |
| POST        | `/api/settings/autoscaling/evaluate` | Admin         | Evaluate auto-scaling policy         |

### VM Lifecycle Actions

The `PATCH /api/vms/:id` endpoint supports:

| Action      | Description                                             |
| ----------- | ------------------------------------------------------- |
| `start`     | Start a stopped VM                                      |
| `stop`      | Stop a running VM and release allocated resources       |
| `terminate` | Terminate a VM while preserving its history             |
| `migrate`   | Move a running VM to another eligible host (admin only) |

### Health Endpoint

**Live endpoint:** [https://cloudpilot-backend-csdu.onrender.com/health](https://cloudpilot-backend-csdu.onrender.com/health)

Expected response structure:

```json
{
  "roll_no": "2500320100457",
  "problem": 1,
  "commit": "ef7a189"
}
```

---

## Security

CloudPilot uses Supabase Auth for identity management and a layered authorization model.

- Email and password authentication.
- JWT verification through Supabase Auth.
- Authoritative role and tenant information retrieved from `public.profiles`.
- Role-based access control for administrators and tenants.
- Tenant ownership is derived from the authenticated profile, not trusted from client-supplied tenant IDs.
- PostgreSQL Row Level Security protects tenant-scoped records.
- Database policies prevent unauthorized profile role and tenant modifications.
- Environment variables are used for sensitive configuration.
- The Supabase secret key is restricted to backend operations and never exposed to frontend code.

---

## Billing

Billing is calculated from the actual Running periods recorded in the event log.

### Pricing

| Resource |                Rate |
| -------- | ------------------: |
| vCPU     | ₹3.00 per vCPU-hour |
| RAM      |   ₹0.50 per GB-hour |

### Calculation

```text
CPU Charge = vCPU × Running Hours × ₹3.00

RAM Charge = RAM (GB) × Running Hours × ₹0.50

Total Bill = CPU Charge + RAM Charge
```

**Billing principles:**

- Only Running periods are chargeable.
- Stopped and Terminated periods incur no additional charges.
- Multiple Running periods are accumulated independently.
- Migration does not generate duplicate billing intervals.
- Billing history remains available through persisted event records.

---

## Testing

CloudPilot includes automated tests for core business logic, API security, and database-backed operations.

### Test Commands

```bash
# Unit and HTTP security tests
cd backend
npm test

# Live Supabase integration tests
npm run test:live
```

### Test Coverage

- Best-Fit and First-Fit placement.
- Deterministic host selection.
- Insufficient CPU and RAM handling.
- Powered-off host exclusion.
- Resource accounting.
- VM lifecycle transitions.
- Multi-period billing calculations.
- Migration without duplicate billing.
- Terminated VM billing history.
- Host consolidation.
- Auto-scaling evaluation.
- Tenant isolation.
- Health endpoint validation.
- Unauthenticated API access restrictions.
- Concurrent allocation safety.

---

## Scalability

CloudPilot is designed around a stateless backend and persistent database architecture.

Potential scaling improvements for workloads involving 800 or more concurrent users include:

1. **Database Connection Pooling:** Use Supabase PgBouncer to manage database connections efficiently.
2. **Horizontal Scaling:** Run multiple stateless Express instances behind a load balancer.
3. **Read Optimization:** Introduce Redis caching for frequently accessed host and OS catalogue data.
4. **Database Indexing:** Optimize tenant, VM, status, and event timestamp queries.
5. **Billing Aggregation:** Use incremental database aggregations for large event histories.
6. **Request Management:** Introduce per-tenant rate limits and background queues for provisioning spikes.
7. **Concurrency Control:** Retain PostgreSQL row locking as the final resource-consistency mechanism.

---

## Zero-Cost Infrastructure

The project uses free-tier infrastructure services.

| Service       | Purpose                                |
| ------------- | -------------------------------------- |
| GitHub        | Source code hosting                    |
| Render        | Frontend and backend hosting           |
| Supabase Free | PostgreSQL database and authentication |

The application uses simulated resources and a deterministic VM sizing advisor, without requiring paid infrastructure or external AI API keys.

**Infrastructure cost objective:** Zero-cost deployment using free-tier services, with no paid plan or real cloud compute provisioning.

---

## Project Structure

```text
CloudPilot/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── tests/
│   └── server.js
│
├── frontend/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── context/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       └── App.jsx
│
├── database/
│   ├── migrations/
│   ├── schema.sql
│   └── seed.sql
│
├── docs/
│   └── architecture.png
│
├── render.yaml
└── README.md
```

---

## Simulation Disclaimer

CloudPilot is an educational IaaS simulation developed for ABES Cloud Hackathon 2026.

All hosts, virtual machines, resource allocations, lifecycle operations, migrations, and billing records are simulated using persistent PostgreSQL data.

**CloudPilot does not provision real virtual machines, control physical servers, or charge real money.**

---

## Acknowledgements

Developed as part of:

**ABES Cloud Hackathon 2026**
**Problem 1 — NimbusLab: Mini IaaS Console**
Fundamental Cloud Computing (25VA302)
Department of Computer Science and Engineering
ABES Engineering College, Ghaziabad

---

\<p align="center">
&#x20; \<strong>CloudPilot\</strong>\<br/>
&#x20; \<em>Orchestrate Infrastructure. Simplify the Cloud.\</em>
\</p>
V