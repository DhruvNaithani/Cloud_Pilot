-- ============================================================================
-- CloudPilot (NimbusLab Mini IaaS Console)
-- Seed Data: 4 Physical Hosts, 2+ Tenants, 4+ OS Images, System Settings
-- Idempotent (safe to re-run)
-- ============================================================================

-- 1. Four simulated physical hosts (Mandatory parameters: 16 pCPU, 24 vCPU @ 1.5x, 32 GB RAM)
INSERT INTO public.hosts (name, physical_cpu, virtual_cpu_limit, total_ram, power_state)
VALUES
    ('host-01', 16, 24, 32.00, 'Active'),
    ('host-02', 16, 24, 32.00, 'Active'),
    ('host-03', 16, 24, 32.00, 'Active'),
    ('host-04', 16, 24, 32.00, 'Active')
ON CONFLICT (name) DO NOTHING;

-- 2. Initial tenants
INSERT INTO public.tenants (name)
VALUES
    ('Alpha Labs'),
    ('Beta Systems')
ON CONFLICT (name) DO NOTHING;

-- 3. Operating system image catalogue (Simulated guest OS options)
INSERT INTO public.os_images (name, version, family, min_vcpu, min_ram_gb, description, is_active)
VALUES
    ('Ubuntu Server', '24.04 LTS', 'Linux', 1, 1.00, 'General-purpose cloud Linux server image (simulated)', true),
    ('Debian', '12 Bookworm', 'Linux', 1, 1.00, 'Minimal stable Linux server image (simulated)', true),
    ('Windows Server', '2022 Standard', 'Windows', 2, 4.00, 'Enterprise Windows server image (simulated)', true),
    ('CentOS', 'Stream 9', 'Linux', 1, 2.00, 'RHEL-compatible Linux server image (simulated)', true)
ON CONFLICT (name) DO NOTHING;

-- 4. Default system settings (Best-Fit placement policy & auto-scaling defaults)
INSERT INTO public.system_settings (key, value)
VALUES
    (
        'placement_policy',
        '{"policy": "best_fit"}'::jsonb
    ),
    (
        'autoscaling_config',
        '{
            "enabled": false,
            "cpu_threshold_percent": 75,
            "cooldown_seconds": 300,
            "max_vms": 12,
            "last_scaled_at": null,
            "template": {
                "name_prefix": "autoscale-node",
                "vcpu": 2,
                "ram_gb": 4,
                "os_image": "Ubuntu Server"
            }
        }'::jsonb
    )
ON CONFLICT (key) DO NOTHING;

-- Record initial baseline utilization snapshot
SELECT public.record_host_snapshots();

-- ============================================================================
-- Manual Account Setup Instructions (Do NOT invent auth users in SQL seeds)
-- 1. Open Supabase Dashboard -> Authentication -> Users -> Add user.
-- 2. Create an Admin user and Tenant user(s).
-- 3. Copy each user's UUID and insert their profile below:
--
--    INSERT INTO public.profiles (id, full_name, role, tenant_id)
--    VALUES ('<ADMIN_AUTH_USER_UUID>', 'CloudPilot Admin', 'admin', NULL);
--
--    INSERT INTO public.profiles (id, full_name, role, tenant_id)
--    VALUES (
--      '<TENANT_A_AUTH_USER_UUID>',
--      'Alpha Labs Lead',
--      'tenant',
--      (SELECT id FROM public.tenants WHERE name = 'Alpha Labs')
--    );
--
--    INSERT INTO public.profiles (id, full_name, role, tenant_id)
--    VALUES (
--      '<TENANT_B_AUTH_USER_UUID>',
--      'Beta Systems Lead',
--      'tenant',
--      (SELECT id FROM public.tenants WHERE name = 'Beta Systems')
--    );
-- ============================================================================
