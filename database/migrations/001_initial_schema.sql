-- ============================================================================
-- CloudPilot (NimbusLab Mini IaaS Console)
-- Migration 001: Core Schema, Constraints, Indexes, and RLS Policies
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tenants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ----------------------------------------------------------------------------
-- 2. User Profiles (linked to Supabase Auth auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'tenant')),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT profiles_tenant_required_for_tenant_role CHECK (
        role = 'admin' OR (role = 'tenant' AND tenant_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_profiles_tenant_id ON public.profiles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- ----------------------------------------------------------------------------
-- 3. Physical Hosts (Simulated)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hosts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    physical_cpu INTEGER NOT NULL CHECK (physical_cpu > 0),
    virtual_cpu_limit INTEGER NOT NULL CHECK (virtual_cpu_limit >= physical_cpu),
    total_ram NUMERIC(10, 2) NOT NULL CHECK (total_ram > 0),
    power_state TEXT NOT NULL DEFAULT 'Active' CHECK (power_state IN ('Active', 'Powered Off')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_hosts_power_state ON public.hosts(power_state);

-- ----------------------------------------------------------------------------
-- 4. OS Image Catalogue (Simulated Guest OS options)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.os_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    version TEXT NOT NULL,
    family TEXT NOT NULL CHECK (family IN ('Linux', 'Windows')),
    min_vcpu INTEGER NOT NULL DEFAULT 1 CHECK (min_vcpu > 0),
    min_ram_gb NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (min_ram_gb > 0),
    description TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ----------------------------------------------------------------------------
-- 5. System Settings (Placement policy, Auto-scaling config)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ----------------------------------------------------------------------------
-- 6. Virtual Machines
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    host_id UUID NOT NULL REFERENCES public.hosts(id) ON DELETE RESTRICT,
    vcpu INTEGER NOT NULL CHECK (vcpu > 0 AND vcpu <= 24),
    ram_gb NUMERIC(10, 2) NOT NULL CHECK (ram_gb > 0 AND ram_gb <= 32),
    os_image TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Running' CHECK (status IN ('Running', 'Stopped', 'Terminated')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_vms_tenant_id ON public.vms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vms_host_id ON public.vms(host_id);
CREATE INDEX IF NOT EXISTS idx_vms_status ON public.vms(status);
CREATE INDEX IF NOT EXISTS idx_vms_host_status ON public.vms(host_id, status);

-- Auto-update updated_at on vms
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vms_updated_at ON public.vms;
CREATE TRIGGER trg_vms_updated_at
    BEFORE UPDATE ON public.vms
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. VM Activity Events (Immutable Audit Log & Billing Source of Truth)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vm_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vm_id UUID REFERENCES public.vms(id) ON DELETE SET NULL,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'VM_CREATED',
            'VM_STARTED',
            'VM_STOPPED',
            'VM_TERMINATED',
            'VM_MIGRATED',
            'VM_RESTART_FAILED',
            'RESOURCE_ALLOCATION_FAILED',
            'HOST_CONSOLIDATED',
            'AUTO_SCALED'
        )
    ),
    previous_status TEXT CHECK (previous_status IS NULL OR previous_status IN ('Running', 'Stopped', 'Terminated')),
    new_status TEXT CHECK (new_status IS NULL OR new_status IN ('Running', 'Stopped', 'Terminated')),
    previous_host_id UUID REFERENCES public.hosts(id) ON DELETE SET NULL,
    new_host_id UUID REFERENCES public.hosts(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_vm_events_vm_id ON public.vm_events(vm_id);
CREATE INDEX IF NOT EXISTS idx_vm_events_tenant_id ON public.vm_events(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vm_events_actor_id ON public.vm_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_vm_events_event_type ON public.vm_events(event_type);
CREATE INDEX IF NOT EXISTS idx_vm_events_created_at ON public.vm_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vm_events_vm_created_at ON public.vm_events(vm_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 8. Host Utilization Snapshots (For Heatmap Analytics)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.host_utilization_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    host_id UUID NOT NULL REFERENCES public.hosts(id) ON DELETE CASCADE,
    used_vcpu INTEGER NOT NULL CHECK (used_vcpu >= 0),
    virtual_cpu_limit INTEGER NOT NULL CHECK (virtual_cpu_limit > 0),
    used_ram NUMERIC(10, 2) NOT NULL CHECK (used_ram >= 0),
    total_ram NUMERIC(10, 2) NOT NULL CHECK (total_ram > 0),
    cpu_utilization_pct NUMERIC(5, 2) NOT NULL CHECK (cpu_utilization_pct >= 0),
    ram_utilization_pct NUMERIC(5, 2) NOT NULL CHECK (ram_utilization_pct >= 0),
    power_state TEXT NOT NULL CHECK (power_state IN ('Active', 'Powered Off')),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_host_snapshots_host_time
    ON public.host_utilization_snapshots(host_id, recorded_at DESC);

-- ----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) Helpers & Policies
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT tenant_id FROM public.profiles WHERE id = auth.uid();
$$;

-- Enable RLS on all tables
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vm_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.host_utilization_snapshots ENABLE ROW LEVEL SECURITY;

-- tenants policies
DROP POLICY IF EXISTS "tenants_admin_all" ON public.tenants;
CREATE POLICY "tenants_admin_all" ON public.tenants
    FOR ALL USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
CREATE POLICY "tenants_select_own" ON public.tenants
    FOR SELECT USING (id = public.current_user_tenant_id());

-- profiles policies (users can read own profile; cannot change own role or tenant_id)
DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all" ON public.profiles
    FOR ALL USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
    FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own_name_only" ON public.profiles;
CREATE POLICY "profiles_update_own_name_only" ON public.profiles
    FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (
        id = auth.uid()
        AND role = public.current_user_role()
        AND tenant_id IS NOT DISTINCT FROM public.current_user_tenant_id()
    );

-- hosts policies (read for authenticated users; mutations via backend service_role)
DROP POLICY IF EXISTS "hosts_select_authenticated" ON public.hosts;
CREATE POLICY "hosts_select_authenticated" ON public.hosts
    FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "hosts_admin_all" ON public.hosts;
CREATE POLICY "hosts_admin_all" ON public.hosts
    FOR ALL USING (public.current_user_role() = 'admin');

-- os_images policies
DROP POLICY IF EXISTS "os_images_select_authenticated" ON public.os_images;
CREATE POLICY "os_images_select_authenticated" ON public.os_images
    FOR SELECT USING (auth.role() = 'authenticated' AND is_active = true);

DROP POLICY IF EXISTS "os_images_admin_all" ON public.os_images;
CREATE POLICY "os_images_admin_all" ON public.os_images
    FOR ALL USING (public.current_user_role() = 'admin');

-- system_settings policies
DROP POLICY IF EXISTS "settings_select_authenticated" ON public.system_settings;
CREATE POLICY "settings_select_authenticated" ON public.system_settings
    FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "settings_admin_all" ON public.system_settings;
CREATE POLICY "settings_admin_all" ON public.system_settings
    FOR ALL USING (public.current_user_role() = 'admin');

-- vms policies (strict tenant isolation; writes go through backend atomic RPC)
DROP POLICY IF EXISTS "vms_admin_select" ON public.vms;
CREATE POLICY "vms_admin_select" ON public.vms
    FOR SELECT USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "vms_tenant_select_own" ON public.vms;
CREATE POLICY "vms_tenant_select_own" ON public.vms
    FOR SELECT USING (tenant_id = public.current_user_tenant_id());

-- vm_events policies (immutable audit log; reads scoped by role/tenant)
DROP POLICY IF EXISTS "vm_events_admin_select" ON public.vm_events;
CREATE POLICY "vm_events_admin_select" ON public.vm_events
    FOR SELECT USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "vm_events_tenant_select_own" ON public.vm_events;
CREATE POLICY "vm_events_tenant_select_own" ON public.vm_events
    FOR SELECT USING (tenant_id = public.current_user_tenant_id());

-- host_utilization_snapshots policies
DROP POLICY IF EXISTS "host_snapshots_admin_select" ON public.host_utilization_snapshots;
CREATE POLICY "host_snapshots_admin_select" ON public.host_utilization_snapshots
    FOR SELECT USING (public.current_user_role() = 'admin');
