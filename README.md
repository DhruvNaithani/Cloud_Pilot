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

[Overview](#overview) · [Features](#features) · [Specifications](#specifications) · [Technology Stack](#technology-stack) · [Architecture](#architecture) · [Database Design](#database-design) · [Core Engineering](#core-engineering) · [API Reference](#api-reference) · [Security](#security) · [Billing](#billing) · [Testing](#testing) · [Scalability](#scalability)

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

- **Best-Fit (Default):** Selects an eligible host that minimizes normalized remaining CPU and RAM capacity after allocation:

```text
score = (remainingCPU / totalAllocatableCPU) + (remainingRAM / totalRAM)