-- ============================================================================
-- CloudPilot (NimbusLab Mini IaaS Console)
-- Migration 002: Atomic PostgreSQL Functions with Row-Level Locking
-- Prevents concurrent over-allocation, double-counting, and partial migrations
-- ============================================================================

-- Helper: record a host utilization snapshot for all hosts inside a transaction
CREATE OR REPLACE FUNCTION public.record_host_snapshots()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.host_utilization_snapshots (
        host_id,
        used_vcpu,
        virtual_cpu_limit,
        used_ram,
        total_ram,
        cpu_utilization_pct,
        ram_utilization_pct,
        power_state,
        recorded_at
    )
    SELECT
        h.id,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::INTEGER,
        h.virtual_cpu_limit,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC(10,2),
        h.total_ram,
        ROUND((COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::NUMERIC / h.virtual_cpu_limit) * 100, 2),
        ROUND((COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC / h.total_ram) * 100, 2),
        h.power_state,
        timezone('utc', now())
    FROM public.hosts h
    LEFT JOIN public.vms v ON v.host_id = h.id
    GROUP BY h.id, h.virtual_cpu_limit, h.total_ram, h.power_state;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Atomic VM Provisioning & Placement (Best-Fit / First-Fit)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.allocate_and_create_vm(
    p_name TEXT,
    p_tenant_id UUID,
    p_actor_id UUID,
    p_vcpu INTEGER,
    p_ram_gb NUMERIC,
    p_os_image TEXT,
    p_policy TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_policy TEXT;
    v_host RECORD;
    v_selected_host_id UUID;
    v_selected_host_name TEXT;
    v_best_score NUMERIC := NULL;
    v_score NUMERIC;
    v_free_cpu INTEGER;
    v_free_ram NUMERIC;
    v_any_active_host BOOLEAN := FALSE;
    v_any_cpu_fits BOOLEAN := FALSE;
    v_any_ram_fits BOOLEAN := FALSE;
    v_any_powered_off_fits BOOLEAN := FALSE;
    v_max_host_cpu INTEGER;
    v_max_host_ram NUMERIC;
    v_error_msg TEXT;
    v_new_vm public.vms%ROWTYPE;
    v_event public.vm_events%ROWTYPE;
    v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
    IF p_vcpu IS NULL OR p_vcpu <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT', 'error', 'vCPU must be a positive integer.');
    END IF;
    IF p_ram_gb IS NULL OR p_ram_gb <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT', 'error', 'RAM must be a positive number.');
    END IF;

    -- Validate against maximum physical single-host capacity BEFORE locking, placement, or event logging.
    -- Never clamp/reduce requested values and never record allocation failure events for impossible requests.
    SELECT MAX(virtual_cpu_limit), MAX(total_ram)
    INTO v_max_host_cpu, v_max_host_ram
    FROM public.hosts;

    v_max_host_cpu := COALESCE(v_max_host_cpu, 24);
    v_max_host_ram := COALESCE(v_max_host_ram, 32);

    IF p_vcpu > v_max_host_cpu THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'EXCEEDS_MAX_HOST_CAPACITY',
            'error', format('Requested %s vCPU exceeds maximum host capacity (%s vCPU).', p_vcpu, v_max_host_cpu)
        );
    END IF;
    IF p_ram_gb > v_max_host_ram THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'EXCEEDS_MAX_HOST_CAPACITY',
            'error', format('Requested %s GB RAM exceeds maximum host capacity (%s GB RAM).',
                TRIM(TO_CHAR(p_ram_gb, 'FM999999990.##')),
                TRIM(TO_CHAR(v_max_host_ram, 'FM999999990.##')))
        );
    END IF;

    -- Resolve active placement policy from system_settings if not explicitly supplied
    IF p_policy IS NULL OR p_policy = '' THEN
        SELECT COALESCE(value->>'policy', 'best_fit') INTO v_policy
        FROM public.system_settings
        WHERE key = 'placement_policy';
        v_policy := COALESCE(v_policy, 'best_fit');
    ELSE
        v_policy := LOWER(p_policy);
    END IF;

    -- Lock all host rows in deterministic order to eliminate deadlocks and race conditions
    PERFORM 1 FROM public.hosts ORDER BY name ASC FOR UPDATE;

    FOR v_host IN
        SELECT
            h.id,
            h.name,
            h.virtual_cpu_limit,
            h.total_ram,
            h.power_state,
            COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::INTEGER AS used_vcpu,
            COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC(10,2) AS used_ram
        FROM public.hosts h
        LEFT JOIN public.vms v ON v.host_id = h.id
        GROUP BY h.id, h.name, h.virtual_cpu_limit, h.total_ram, h.power_state
        ORDER BY h.name ASC
    LOOP
        v_free_cpu := v_host.virtual_cpu_limit - v_host.used_vcpu;
        v_free_ram := v_host.total_ram - v_host.used_ram;

        IF v_host.power_state <> 'Active' THEN
            IF v_free_cpu >= p_vcpu AND v_free_ram >= p_ram_gb THEN
                v_any_powered_off_fits := TRUE;
            END IF;
            CONTINUE;
        END IF;

        v_any_active_host := TRUE;
        IF v_free_cpu >= p_vcpu THEN
            v_any_cpu_fits := TRUE;
        END IF;
        IF v_free_ram >= p_ram_gb THEN
            v_any_ram_fits := TRUE;
        END IF;

        IF v_free_cpu >= p_vcpu AND v_free_ram >= p_ram_gb THEN
            IF v_policy = 'first_fit' THEN
                v_selected_host_id := v_host.id;
                v_selected_host_name := v_host.name;
                EXIT; -- First suitable host in deterministic name order
            ELSE
                -- Best-Fit normalized remaining capacity score
                v_score := ((v_free_cpu - p_vcpu)::NUMERIC / v_host.virtual_cpu_limit)
                         + ((v_free_ram - p_ram_gb)::NUMERIC / v_host.total_ram);
                IF v_best_score IS NULL OR v_score < v_best_score THEN
                    v_best_score := v_score;
                    v_selected_host_id := v_host.id;
                    v_selected_host_name := v_host.name;
                END IF;
            END IF;
        END IF;
    END LOOP;

    IF v_selected_host_id IS NULL THEN
        IF NOT v_any_active_host THEN
            v_error_msg := 'No active host is available. Power on a host before provisioning.';
        ELSIF NOT v_any_ram_fits THEN
            v_error_msg := format('No host has %s GB free RAM.', TRIM(TO_CHAR(p_ram_gb, 'FM999999990.##')));
        ELSIF NOT v_any_cpu_fits THEN
            v_error_msg := format('No host has %s free vCPU.', p_vcpu);
        ELSE
            v_error_msg := format('No single host has both %s free vCPU and %s GB free RAM.', p_vcpu, TRIM(TO_CHAR(p_ram_gb, 'FM999999990.##')));
        END IF;

        IF v_any_powered_off_fits THEN
            v_error_msg := v_error_msg || ' One or more Powered Off hosts could fit if powered on.';
        END IF;

        INSERT INTO public.vm_events (
            vm_id, tenant_id, actor_id, event_type,
            previous_status, new_status, previous_host_id, new_host_id,
            metadata, created_at
        ) VALUES (
            NULL, p_tenant_id, p_actor_id, 'RESOURCE_ALLOCATION_FAILED',
            NULL, NULL, NULL, NULL,
            jsonb_build_object(
                'vm_name', p_name,
                'vcpu', p_vcpu,
                'ram_gb', p_ram_gb,
                'os_image', p_os_image,
                'policy', v_policy,
                'reason', v_error_msg
            ),
            v_now
        );

        RETURN jsonb_build_object(
            'success', false,
            'code', 'INSUFFICIENT_CAPACITY',
            'error', v_error_msg
        );
    END IF;

    INSERT INTO public.vms (
        name, tenant_id, host_id, vcpu, ram_gb, os_image, status, created_at, updated_at
    ) VALUES (
        p_name, p_tenant_id, v_selected_host_id, p_vcpu, p_ram_gb, p_os_image, 'Running', v_now, v_now
    ) RETURNING * INTO v_new_vm;

    INSERT INTO public.vm_events (
        vm_id, tenant_id, actor_id, event_type,
        previous_status, new_status, previous_host_id, new_host_id,
        metadata, created_at
    ) VALUES (
        v_new_vm.id, p_tenant_id, p_actor_id, 'VM_CREATED',
        NULL, 'Running', NULL, v_selected_host_id,
        jsonb_build_object(
            'vm_name', p_name,
            'vcpu', p_vcpu,
            'ram_gb', p_ram_gb,
            'os_image', p_os_image,
            'policy', v_policy,
            'score', v_best_score,
            'host_name', v_selected_host_name
        ),
        v_now
    ) RETURNING * INTO v_event;

    PERFORM public.record_host_snapshots();

    RETURN jsonb_build_object(
        'success', true,
        'vm', to_jsonb(v_new_vm),
        'host_name', v_selected_host_name,
        'policy', v_policy,
        'score', v_best_score,
        'event', to_jsonb(v_event)
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Atomic VM Stop
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lifecycle_stop_vm(
    p_vm_id UUID,
    p_actor_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_vm public.vms%ROWTYPE;
    v_event public.vm_events%ROWTYPE;
    v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
    SELECT * INTO v_vm FROM public.vms WHERE id = p_vm_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'VM not found.');
    END IF;

    IF v_vm.status = 'Terminated' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'Cannot stop a Terminated VM.');
    END IF;
    IF v_vm.status = 'Stopped' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'VM is already Stopped.');
    END IF;

    UPDATE public.vms
    SET status = 'Stopped', updated_at = v_now
    WHERE id = p_vm_id
    RETURNING * INTO v_vm;

    INSERT INTO public.vm_events (
        vm_id, tenant_id, actor_id, event_type,
        previous_status, new_status, previous_host_id, new_host_id,
        metadata, created_at
    ) VALUES (
        v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_STOPPED',
        'Running', 'Stopped', v_vm.host_id, v_vm.host_id,
        jsonb_build_object('vm_name', v_vm.name, 'released_vcpu', v_vm.vcpu, 'released_ram_gb', v_vm.ram_gb),
        v_now
    ) RETURNING * INTO v_event;

    PERFORM public.record_host_snapshots();

    RETURN jsonb_build_object('success', true, 'vm', to_jsonb(v_vm), 'event', to_jsonb(v_event));
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Atomic VM Start (original host first, then automatic migration)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lifecycle_start_vm(
    p_vm_id UUID,
    p_actor_id UUID,
    p_policy TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_vm public.vms%ROWTYPE;
    v_orig_host RECORD;
    v_candidate RECORD;
    v_policy TEXT;
    v_target_host_id UUID;
    v_target_host_name TEXT;
    v_migrated BOOLEAN := FALSE;
    v_best_score NUMERIC := NULL;
    v_score NUMERIC;
    v_free_cpu INTEGER;
    v_free_ram NUMERIC;
    v_any_ram_fits BOOLEAN := FALSE;
    v_any_cpu_fits BOOLEAN := FALSE;
    v_error_msg TEXT;
    v_event public.vm_events%ROWTYPE;
    v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
    -- Lock hosts in deterministic order before locking the VM row
    PERFORM 1 FROM public.hosts ORDER BY name ASC FOR UPDATE;

    SELECT * INTO v_vm FROM public.vms WHERE id = p_vm_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'VM not found.');
    END IF;

    IF v_vm.status = 'Terminated' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'Terminated VMs cannot be restarted.');
    END IF;
    IF v_vm.status = 'Running' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'VM is already Running.');
    END IF;

    IF p_policy IS NULL OR p_policy = '' THEN
        SELECT COALESCE(value->>'policy', 'best_fit') INTO v_policy
        FROM public.system_settings
        WHERE key = 'placement_policy';
        v_policy := COALESCE(v_policy, 'best_fit');
    ELSE
        v_policy := LOWER(p_policy);
    END IF;

    -- 1. Check original host capacity first
    SELECT
        h.id,
        h.name,
        h.virtual_cpu_limit,
        h.total_ram,
        h.power_state,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::INTEGER AS used_vcpu,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC(10,2) AS used_ram
    INTO v_orig_host
    FROM public.hosts h
    LEFT JOIN public.vms v ON v.host_id = h.id
    WHERE h.id = v_vm.host_id
    GROUP BY h.id, h.name, h.virtual_cpu_limit, h.total_ram, h.power_state;

    v_free_cpu := v_orig_host.virtual_cpu_limit - v_orig_host.used_vcpu;
    v_free_ram := v_orig_host.total_ram - v_orig_host.used_ram;

    IF v_orig_host.power_state = 'Active' AND v_free_cpu >= v_vm.vcpu AND v_free_ram >= v_vm.ram_gb THEN
        v_target_host_id := v_orig_host.id;
        v_target_host_name := v_orig_host.name;
        v_migrated := FALSE;
    ELSE
        -- 2. Attempt automatic migration to another Active host using active placement policy
        FOR v_candidate IN
            SELECT
                h.id,
                h.name,
                h.virtual_cpu_limit,
                h.total_ram,
                h.power_state,
                COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::INTEGER AS used_vcpu,
                COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC(10,2) AS used_ram
            FROM public.hosts h
            LEFT JOIN public.vms v ON v.host_id = h.id
            WHERE h.power_state = 'Active' AND h.id <> v_vm.host_id
            GROUP BY h.id, h.name, h.virtual_cpu_limit, h.total_ram, h.power_state
            ORDER BY h.name ASC
        LOOP
            v_free_cpu := v_candidate.virtual_cpu_limit - v_candidate.used_vcpu;
            v_free_ram := v_candidate.total_ram - v_candidate.used_ram;

            IF v_free_cpu >= v_vm.vcpu THEN v_any_cpu_fits := TRUE; END IF;
            IF v_free_ram >= v_vm.ram_gb THEN v_any_ram_fits := TRUE; END IF;

            IF v_free_cpu >= v_vm.vcpu AND v_free_ram >= v_vm.ram_gb THEN
                IF v_policy = 'first_fit' THEN
                    v_target_host_id := v_candidate.id;
                    v_target_host_name := v_candidate.name;
                    v_migrated := TRUE;
                    EXIT;
                ELSE
                    v_score := ((v_free_cpu - v_vm.vcpu)::NUMERIC / v_candidate.virtual_cpu_limit)
                             + ((v_free_ram - v_vm.ram_gb)::NUMERIC / v_candidate.total_ram);
                    IF v_best_score IS NULL OR v_score < v_best_score THEN
                        v_best_score := v_score;
                        v_target_host_id := v_candidate.id;
                        v_target_host_name := v_candidate.name;
                        v_migrated := TRUE;
                    END IF;
                END IF;
            END IF;
        END LOOP;
    END IF;

    IF v_target_host_id IS NULL THEN
        IF NOT v_any_ram_fits THEN
            v_error_msg := format('Cannot restart VM: no host has %s GB free RAM.', TRIM(TO_CHAR(v_vm.ram_gb, 'FM999999990.##')));
        ELSIF NOT v_any_cpu_fits THEN
            v_error_msg := format('Cannot restart VM: no host has %s free vCPU.', v_vm.vcpu);
        ELSE
            v_error_msg := format('Cannot restart VM: no host has %s free vCPU and %s GB free RAM.', v_vm.vcpu, TRIM(TO_CHAR(v_vm.ram_gb, 'FM999999990.##')));
        END IF;

        INSERT INTO public.vm_events (
            vm_id, tenant_id, actor_id, event_type,
            previous_status, new_status, previous_host_id, new_host_id,
            metadata, created_at
        ) VALUES (
            v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_RESTART_FAILED',
            'Stopped', 'Stopped', v_vm.host_id, v_vm.host_id,
            jsonb_build_object('vm_name', v_vm.name, 'reason', v_error_msg, 'policy', v_policy),
            v_now
        );

        RETURN jsonb_build_object('success', false, 'code', 'INSUFFICIENT_CAPACITY', 'error', v_error_msg);
    END IF;

    -- Log automatic migration if host changed (kept Stopped->Stopped so VM_STARTED cleanly opens billing period)
    IF v_migrated THEN
        INSERT INTO public.vm_events (
            vm_id, tenant_id, actor_id, event_type,
            previous_status, new_status, previous_host_id, new_host_id,
            metadata, created_at
        ) VALUES (
            v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_MIGRATED',
            'Stopped', 'Stopped', v_vm.host_id, v_target_host_id,
            jsonb_build_object(
                'vm_name', v_vm.name,
                'reason', 'auto_migration_on_restart',
                'source_host_name', v_orig_host.name,
                'target_host_name', v_target_host_name,
                'policy', v_policy
            ),
            v_now
        );
    END IF;

    UPDATE public.vms
    SET status = 'Running', host_id = v_target_host_id, updated_at = v_now
    WHERE id = p_vm_id
    RETURNING * INTO v_vm;

    INSERT INTO public.vm_events (
        vm_id, tenant_id, actor_id, event_type,
        previous_status, new_status, previous_host_id, new_host_id,
        metadata, created_at
    ) VALUES (
        v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_STARTED',
        'Stopped', 'Running', v_orig_host.id, v_target_host_id,
        jsonb_build_object(
            'vm_name', v_vm.name,
            'auto_migrated', v_migrated,
            'host_name', v_target_host_name,
            'policy', v_policy
        ),
        v_now + interval '1 millisecond'
    ) RETURNING * INTO v_event;

    PERFORM public.record_host_snapshots();

    RETURN jsonb_build_object(
        'success', true,
        'vm', to_jsonb(v_vm),
        'auto_migrated', v_migrated,
        'previous_host_id', v_orig_host.id,
        'new_host_id', v_target_host_id,
        'new_host_name', v_target_host_name,
        'event', to_jsonb(v_event)
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Atomic VM Terminate
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lifecycle_terminate_vm(
    p_vm_id UUID,
    p_actor_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_vm public.vms%ROWTYPE;
    v_prev_status TEXT;
    v_event public.vm_events%ROWTYPE;
    v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
    SELECT * INTO v_vm FROM public.vms WHERE id = p_vm_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'VM not found.');
    END IF;

    IF v_vm.status = 'Terminated' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'VM is already Terminated.');
    END IF;

    v_prev_status := v_vm.status;

    UPDATE public.vms
    SET status = 'Terminated', updated_at = v_now
    WHERE id = p_vm_id
    RETURNING * INTO v_vm;

    INSERT INTO public.vm_events (
        vm_id, tenant_id, actor_id, event_type,
        previous_status, new_status, previous_host_id, new_host_id,
        metadata, created_at
    ) VALUES (
        v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_TERMINATED',
        v_prev_status, 'Terminated', v_vm.host_id, v_vm.host_id,
        jsonb_build_object('vm_name', v_vm.name, 'released_resources', v_prev_status = 'Running'),
        v_now
    ) RETURNING * INTO v_event;

    PERFORM public.record_host_snapshots();

    RETURN jsonb_build_object('success', true, 'vm', to_jsonb(v_vm), 'event', to_jsonb(v_event));
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Atomic Live Migration (Running VM -> Target Active Host)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.migrate_vm_atomic(
    p_vm_id UUID,
    p_target_host_id UUID,
    p_actor_id UUID,
    p_reason TEXT DEFAULT 'manual_migration'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_vm public.vms%ROWTYPE;
    v_source_host RECORD;
    v_target_host RECORD;
    v_free_cpu INTEGER;
    v_free_ram NUMERIC;
    v_event public.vm_events%ROWTYPE;
    v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
    PERFORM 1 FROM public.hosts ORDER BY name ASC FOR UPDATE;

    SELECT * INTO v_vm FROM public.vms WHERE id = p_vm_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'VM not found.');
    END IF;

    IF v_vm.status <> 'Running' THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TRANSITION', 'error', 'Only Running VMs can be live migrated.');
    END IF;

    IF v_vm.host_id = p_target_host_id THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT', 'error', 'Target host must be different from the current host.');
    END IF;

    SELECT id, name INTO v_source_host FROM public.hosts WHERE id = v_vm.host_id;

    SELECT
        h.id,
        h.name,
        h.virtual_cpu_limit,
        h.total_ram,
        h.power_state,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.vcpu ELSE 0 END), 0)::INTEGER AS used_vcpu,
        COALESCE(SUM(CASE WHEN v.status = 'Running' THEN v.ram_gb ELSE 0 END), 0)::NUMERIC(10,2) AS used_ram
    INTO v_target_host
    FROM public.hosts h
    LEFT JOIN public.vms v ON v.host_id = h.id
    WHERE h.id = p_target_host_id
    GROUP BY h.id, h.name, h.virtual_cpu_limit, h.total_ram, h.power_state;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'error', 'Target host not found.');
    END IF;

    IF v_target_host.power_state <> 'Active' THEN
        RETURN jsonb_build_object('success', false, 'code', 'HOST_POWERED_OFF', 'error', format('Target host %s is Powered Off.', v_target_host.name));
    END IF;

    v_free_cpu := v_target_host.virtual_cpu_limit - v_target_host.used_vcpu;
    v_free_ram := v_target_host.total_ram - v_target_host.used_ram;

    IF v_free_ram < v_vm.ram_gb THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INSUFFICIENT_CAPACITY',
            'error', format('Target host %s does not have %s GB free RAM (%s GB available).',
                v_target_host.name,
                TRIM(TO_CHAR(v_vm.ram_gb, 'FM999999990.##')),
                TRIM(TO_CHAR(v_free_ram, 'FM999999990.##')))
        );
    END IF;

    IF v_free_cpu < v_vm.vcpu THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INSUFFICIENT_CAPACITY',
            'error', format('Target host %s does not have %s free vCPU (%s vCPU available).',
                v_target_host.name, v_vm.vcpu, v_free_cpu)
        );
    END IF;

    UPDATE public.vms
    SET host_id = p_target_host_id, updated_at = v_now
    WHERE id = p_vm_id
    RETURNING * INTO v_vm;

    INSERT INTO public.vm_events (
        vm_id, tenant_id, actor_id, event_type,
        previous_status, new_status, previous_host_id, new_host_id,
        metadata, created_at
    ) VALUES (
        v_vm.id, v_vm.tenant_id, p_actor_id, 'VM_MIGRATED',
        'Running', 'Running', v_source_host.id, v_target_host.id,
        jsonb_build_object(
            'vm_name', v_vm.name,
            'reason', p_reason,
            'source_host_name', v_source_host.name,
            'target_host_name', v_target_host.name
        ),
        v_now
    ) RETURNING * INTO v_event;

    PERFORM public.record_host_snapshots();

    RETURN jsonb_build_object(
        'success', true,
        'vm', to_jsonb(v_vm),
        'previous_host_id', v_source_host.id,
        'previous_host_name', v_source_host.name,
        'new_host_id', v_target_host.id,
        'new_host_name', v_target_host.name,
        'event', to_jsonb(v_event)
    );
END;
$$;

-- Restrict RPC execution strictly to backend service_role
REVOKE ALL ON FUNCTION public.record_host_snapshots() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.allocate_and_create_vm(TEXT, UUID, UUID, INTEGER, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lifecycle_stop_vm(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lifecycle_start_vm(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lifecycle_terminate_vm(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.migrate_vm_atomic(UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_host_snapshots() TO service_role;
GRANT EXECUTE ON FUNCTION public.allocate_and_create_vm(TEXT, UUID, UUID, INTEGER, NUMERIC, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.lifecycle_stop_vm(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.lifecycle_start_vm(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.lifecycle_terminate_vm(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.migrate_vm_atomic(UUID, UUID, UUID, TEXT) TO service_role;
