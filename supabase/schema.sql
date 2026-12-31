-- ============================================================================
-- Level One Moderator Awards 2026 — Production Schema, Strict RLS & Real Mods
-- Run this entire script once in Supabase SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. App Settings (Singleton)
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  voting_open boolean not null default true,
  end_at timestamptz not null default '2027-01-01T00:00:00+03:00',
  results_published boolean not null default false,
  event_title text not null default 'حفل جوائز المودات 2026',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, voting_open, end_at, results_published, event_title)
values (1, true, '2027-01-01T00:00:00+03:00', false, 'حفل جوائز المودات 2026')
on conflict (id) do nothing;

-- 2. Admin Staff & Section-Level RBAC
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  display_name text not null,
  role_label text not null default 'مشرف',
  is_super_admin boolean not null default false,
  allowed_sections text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper security functions (SECURITY DEFINER + stable search_path)
create or replace function public.is_active_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = p_uid and is_active = true
  );
$$;

create or replace function public.is_super_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = p_uid and is_active = true and is_super_admin = true
  );
$$;

create or replace function public.has_admin_section(p_uid uuid, p_section text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = p_uid
      and is_active = true
      and (is_super_admin = true or p_section = any(allowed_sections))
  );
$$;

-- 3. Moderators Table
create table if not exists public.mods (
  id serial primary key,
  name text unique not null,
  slug text unique not null,
  color text not null default '#53fc18',
  kick text not null default '',
  x_handle text not null default '',
  discord text not null default '',
  avatar_source text not null default 'kick' check (avatar_source in ('kick', 'x', 'custom')),
  img_url text not null default '',
  banner_url text not null default '',
  categories int[] not null default '{}',
  is_hidden boolean not null default false,
  sort_order int not null default 0,
  category_orders jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.mods add column if not exists category_orders jsonb not null default '{}';
alter table public.mods add column if not exists streamer_name text not null default '';

-- Ensure any newly inserted mod lands at the END of the list and at the END of each category
create or replace function public.assign_last_mod_order_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max_sort int;
  v_cat int;
  v_max_cat int;
  v_orders jsonb := coalesce(new.category_orders, '{}'::jsonb);
begin
  if new.sort_order is null or new.sort_order <= 0 then
    select greatest(coalesce(max(sort_order), 0), count(*)::int) + 1
    into v_max_sort
    from public.mods;
    new.sort_order := v_max_sort;
  end if;

  if new.categories is not null then
    foreach v_cat in array new.categories loop
      if not (v_orders ? v_cat::text)
         or coalesce(nullif(v_orders->>v_cat::text, '')::int, 0) <= 0 then
        select coalesce(
          max(
            coalesce(
              nullif(m.category_orders->>v_cat::text, '')::int,
              case when m.sort_order > 0 then m.sort_order else 0 end
            )
          ),
          0
        ) + 1
        into v_max_cat
        from public.mods m
        where v_cat = any(m.categories);

        v_orders := jsonb_set(v_orders, array[v_cat::text], to_jsonb(v_max_cat), true);
      end if;
    end loop;
  end if;

  new.category_orders := v_orders;
  return new;
end;
$$;

drop trigger if exists trg_mods_default_last_order on public.mods;
create trigger trg_mods_default_last_order
before insert on public.mods
for each row
execute function public.assign_last_mod_order_on_insert();

-- 4. Voter Accounts / Sessions (Cross-device account + security + IP tracking)
create table if not exists public.voter_sessions (
  voter_token text primary key check (length(trim(voter_token)) >= 24),
  voter_name text not null check (length(trim(voter_name)) between 2 and 40),
  username_norm text unique,
  password_hash text,
  session_secret text,
  status text not null default 'active' check (status in ('active', 'suspended', 'blocked')),
  ban_reason text not null default '',
  last_ip text not null default '',
  known_ips text[] not null default '{}',
  user_agent text not null default '',
  session_version int not null default 1,
  banned_at timestamptz,
  banned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Ensure columns exist when migrating an existing database
alter table public.voter_sessions add column if not exists username_norm text;
alter table public.voter_sessions add column if not exists password_hash text;
alter table public.voter_sessions add column if not exists session_secret text;
alter table public.voter_sessions add column if not exists status text not null default 'active';
alter table public.voter_sessions add column if not exists ban_reason text not null default '';
alter table public.voter_sessions add column if not exists last_ip text not null default '';
alter table public.voter_sessions add column if not exists known_ips text[] not null default '{}';
alter table public.voter_sessions add column if not exists user_agent text not null default '';
alter table public.voter_sessions add column if not exists session_version int not null default 1;
alter table public.voter_sessions add column if not exists banned_at timestamptz;
alter table public.voter_sessions add column if not exists banned_by uuid references auth.users(id) on delete set null;

create unique index if not exists idx_voter_sessions_username_norm
  on public.voter_sessions(username_norm)
  where username_norm is not null;

-- 4b. IP & Network Ban List (Strictly protected — only 'usr' admins can access)
create table if not exists public.banned_ips (
  id uuid primary key default gen_random_uuid(),
  cidr text unique not null,
  ip_display text not null,
  reason text not null default '',
  target_voter_token text not null default '',
  target_voter_name text not null default '',
  banned_by uuid references auth.users(id) on delete set null,
  banned_by_name text not null default '',
  created_at timestamptz not null default now()
);

-- 5. Votes Table (STRICTLY PRIVATE: never readable by public/anon!)
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  voter_token text not null,
  voter_name text not null,
  category_id int not null check (category_id between 0 and 9),
  mod_id int not null references public.mods(id) on delete cascade,
  mod_name text not null,
  created_at timestamptz not null default now(),
  unique (voter_token, category_id)
);

create index if not exists idx_votes_category on public.votes(category_id);
create index if not exists idx_votes_token on public.votes(voter_token);
create index if not exists idx_votes_mod_id on public.votes(mod_id);

-- 5. Streamer Weights (5x points for verified streamers)
create table if not exists public.streamer_weights (
  voter_token text primary key,
  voter_name text not null default '',
  weight int not null default 5 check (weight in (1, 5)),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Mod Requests (Join / Change Categories / Edit Profile + Kick Chat Verification)
create table if not exists public.mod_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null check (request_type in ('add', 'change', 'edit')),
  target_mod_id int references public.mods(id) on delete set null,
  target_mod_name text not null default '',
  name text not null default '',
  streamer_name text not null default '',
  kick text not null default '',
  x_handle text not null default '',
  discord text not null default '',
  avatar_source text not null default '' check (avatar_source in ('', 'kick', 'x')),
  extracted_img_url text not null default '',
  extracted_banner_url text not null default '',
  categories int[] not null default '{}',
  status text not null default 'pending',
  requester_token text not null default '',
  verify_code text not null default '',
  verify_kick_username text not null default '',
  verified_at timestamptz,
  verified_chat_sender text not null default '',
  verified_message_id text not null default '',
  verify_expires_at timestamptz,
  applied_at timestamptz,
  reject_reason text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.mod_requests add column if not exists color text not null default '';
alter table public.mod_requests add column if not exists streamer_name text not null default '';
alter table public.mod_requests add column if not exists verify_code text not null default '';
alter table public.mod_requests add column if not exists verify_kick_username text not null default '';
alter table public.mod_requests add column if not exists verified_at timestamptz;
alter table public.mod_requests add column if not exists verified_chat_sender text not null default '';
alter table public.mod_requests add column if not exists verified_message_id text not null default '';
alter table public.mod_requests add column if not exists verify_expires_at timestamptz;
alter table public.mod_requests add column if not exists applied_at timestamptz;
alter table public.mod_requests add column if not exists reject_reason text not null default '';
alter table public.mod_requests add column if not exists rejection_seen_at timestamptz;

alter table public.mod_requests drop constraint if exists mod_requests_status_check;
alter table public.mod_requests
  add constraint mod_requests_status_check
  check (status in ('awaiting_verification', 'pending', 'auto_applied', 'approved', 'rejected'));

-- 7. Support Tickets
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  requester_token text not null default '',
  name text not null,
  contact text not null default '',
  message text not null,
  status text not null default 'جديد' check (status in ('جديد', 'قيد الحل', 'محلول')),
  internal_note text not null default '',
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Direct Admin Messages to Voters / All
create table if not exists public.admin_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_token text not null default 'all',
  recipient_label text not null default 'الجميع',
  body text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 9. Audit Logs
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Table & Sequence Privileges (Required for PostgREST / Supabase API + RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on public.app_settings to anon, authenticated;
grant update on public.app_settings to authenticated;

grant select on public.mods to anon, authenticated;
grant insert, update, delete on public.mods to authenticated;
grant usage, select on sequence public.mods_id_seq to authenticated;

grant select, insert, update, delete on public.admin_users to authenticated;
grant select, delete on public.voter_sessions to authenticated;
grant select, insert, delete on public.banned_ips to authenticated;
grant select, delete on public.votes to authenticated;
grant select, insert, update, delete on public.streamer_weights to authenticated;

grant insert on public.mod_requests to anon, authenticated;
grant select, update, delete on public.mod_requests to authenticated;

grant insert on public.support_tickets to anon, authenticated;
grant select, update, delete on public.support_tickets to authenticated;

grant select, insert, update, delete on public.admin_messages to authenticated;
grant select, insert on public.audit_logs to authenticated;
grant usage, select on sequence public.audit_logs_id_seq to authenticated;

-- ============================================================================
-- Enable Row Level Security on ALL tables
-- ============================================================================
alter table public.app_settings enable row level security;
alter table public.admin_users enable row level security;
alter table public.mods enable row level security;
alter table public.voter_sessions enable row level security;
alter table public.banned_ips enable row level security;
alter table public.votes enable row level security;
alter table public.streamer_weights enable row level security;
alter table public.mod_requests enable row level security;
alter table public.support_tickets enable row level security;
alter table public.admin_messages enable row level security;
alter table public.audit_logs enable row level security;

-- Drop existing policies cleanly if re-running
do $$
declare
  r record;
begin
  for r in (
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('app_settings','admin_users','mods','voter_sessions','banned_ips','votes','streamer_weights','mod_requests','support_tickets','admin_messages','audit_logs')
  ) loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- app_settings policies
create policy "public_read_settings" on public.app_settings
  for select to anon, authenticated using (true);
create policy "ctl_update_settings" on public.app_settings
  for update to authenticated
  using (public.has_admin_section(auth.uid(), 'ctl'))
  with check (public.has_admin_section(auth.uid(), 'ctl'));

-- admin_users policies (strict isolation + protected Super Admin tier!)
create policy "admin_read_self_or_acc" on public.admin_users
  for select to authenticated
  using (user_id = auth.uid() or public.has_admin_section(auth.uid(), 'acc'));
create policy "acc_insert_admin_users" on public.admin_users
  for insert to authenticated
  with check (
    public.is_super_admin(auth.uid())
    or (
      public.has_admin_section(auth.uid(), 'acc')
      and is_super_admin = false
      and not ('ctl' = any(allowed_sections))
      and not ('acc' = any(allowed_sections))
    )
  );
create policy "acc_update_admin_users" on public.admin_users
  for update to authenticated
  using (
    public.is_super_admin(auth.uid())
    or (
      public.has_admin_section(auth.uid(), 'acc')
      and is_super_admin = false
      and user_id <> auth.uid()
    )
  )
  with check (
    public.is_super_admin(auth.uid())
    or (
      public.has_admin_section(auth.uid(), 'acc')
      and is_super_admin = false
      and user_id <> auth.uid()
      and not ('ctl' = any(allowed_sections))
      and not ('acc' = any(allowed_sections))
    )
  );
create policy "acc_delete_admin_users" on public.admin_users
  for delete to authenticated
  using (
    user_id <> auth.uid()
    and (
      public.is_super_admin(auth.uid())
      or (public.has_admin_section(auth.uid(), 'acc') and is_super_admin = false)
    )
  );

-- IP Extraction & Ban Helpers (Real network IP from Supabase proxy headers)
create or replace function public.get_client_ip()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers jsonb;
  v_ip text;
begin
  begin
    v_headers := coalesce(current_setting('request.headers', true)::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  v_ip := coalesce(
    nullif(trim(v_headers->>'cf-connecting-ip'), ''),
    nullif(trim(v_headers->>'x-real-ip'), ''),
    nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
    nullif(host(inet_client_addr()), '')
  );

  return coalesce(left(v_ip, 64), '');
end;
$$;

create or replace function public.ip_to_cidr(p_ip text, p_scope text default 'single')
returns text
language plpgsql
immutable
as $$
declare
  v_clean text := trim(coalesce(p_ip, ''));
  v_inet inet;
begin
  if v_clean = '' then
    return '';
  end if;
  if position('/' in v_clean) > 0 then
    return text(v_clean::cidr);
  end if;
  v_inet := v_clean::inet;
  if p_scope = 'network' then
    if family(v_inet) = 4 then
      return text(network(set_masklen(v_inet, 24)));
    else
      return text(network(set_masklen(v_inet, 64)));
    end if;
  else
    return host(v_inet) || '/' || (case when family(v_inet) = 4 then '32' else '128' end);
  end if;
exception when others then
  return '';
end;
$$;

create or replace function public.is_client_ip_banned(p_ip text default '')
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean text := trim(coalesce(public.get_client_ip(), ''));
  v_inet inet;
  v_hit boolean := false;
begin
  if v_clean = '' then
    return false;
  end if;
  begin
    v_inet := v_clean::inet;
  exception when others then
    return false;
  end;

  select exists (
    select 1
    from public.banned_ips b
    where v_inet <<= b.cidr::cidr
  ) into v_hit;

  return coalesce(v_hit, false);
end;
$$;

create or replace function public.get_ip_ban_reason(p_ip text default '')
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean text := trim(coalesce(public.get_client_ip(), ''));
  v_inet inet;
  v_reason text := '';
begin
  if v_clean = '' then
    return '';
  end if;
  begin
    v_inet := v_clean::inet;
  exception when others then
    return '';
  end;

  select b.reason into v_reason
  from public.banned_ips b
  where v_inet <<= b.cidr::cidr
  order by b.created_at desc
  limit 1;

  return coalesce(v_reason, '');
end;
$$;

-- mods policies
create policy "public_read_visible_mods" on public.mods
  for select to anon, authenticated
  using (
    public.is_active_admin(auth.uid())
    or (
      is_hidden = false
      and not public.is_client_ip_banned()
    )
  );
create policy "mods_insert" on public.mods
  for insert to authenticated
  with check (public.has_admin_section(auth.uid(), 'mods') or public.has_admin_section(auth.uid(), 'req'));
create policy "mods_update" on public.mods
  for update to authenticated
  using (
    public.has_admin_section(auth.uid(), 'mods')
    or public.has_admin_section(auth.uid(), 'req')
    or public.has_admin_section(auth.uid(), 'ord')
  )
  with check (
    public.has_admin_section(auth.uid(), 'mods')
    or public.has_admin_section(auth.uid(), 'req')
    or public.has_admin_section(auth.uid(), 'ord')
  );
create policy "mods_delete" on public.mods
  for delete to authenticated
  using (public.has_admin_section(auth.uid(), 'mods'));

-- voter_sessions & banned_ips policies (ZERO public select — managed via strict RPCs)
create policy "usr_manage_voter_sessions" on public.voter_sessions
  for all to authenticated
  using (public.has_admin_section(auth.uid(), 'usr'))
  with check (public.has_admin_section(auth.uid(), 'usr'));

create policy "usr_manage_banned_ips" on public.banned_ips
  for all to authenticated
  using (public.has_admin_section(auth.uid(), 'usr'))
  with check (public.has_admin_section(auth.uid(), 'usr'));

-- votes policies (ZERO anon access! Only 'vot' or 'ctl' for admin management; tallies via RPC)
create policy "vot_read_votes" on public.votes
  for select to authenticated
  using (public.has_admin_section(auth.uid(), 'vot'));
create policy "vot_delete_votes" on public.votes
  for delete to authenticated
  using (public.has_admin_section(auth.uid(), 'vot') or public.has_admin_section(auth.uid(), 'ctl') or public.has_admin_section(auth.uid(), 'usr'));

-- streamer_weights policies
create policy "str_read_weights" on public.streamer_weights
  for select to authenticated
  using (public.has_admin_section(auth.uid(), 'str'));
create policy "str_write_weights" on public.streamer_weights
  for all to authenticated
  using (public.has_admin_section(auth.uid(), 'str'))
  with check (public.has_admin_section(auth.uid(), 'str'));

-- Helper: check if voter_token is registered, active (not blocked/suspended), and IP not banned
create or replace function public.is_registered_voter(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not public.is_client_ip_banned()
    and exists (
      select 1 from public.voter_sessions
      where voter_token = trim(coalesce(p_token, ''))
        and status = 'active'
        and length(trim(voter_name)) >= 2
    );
$$;

-- mod_requests policies (public can ONLY submit pending requests with registered voter_token, never read!)
create policy "public_insert_requests" on public.mod_requests
  for insert to anon, authenticated
  with check (status = 'pending' and public.is_registered_voter(requester_token));
create policy "req_select_requests" on public.mod_requests
  for select to authenticated
  using (public.has_admin_section(auth.uid(), 'req'));
create policy "req_update_requests" on public.mod_requests
  for update to authenticated
  using (public.has_admin_section(auth.uid(), 'req'))
  with check (public.has_admin_section(auth.uid(), 'req'));
create policy "req_delete_requests" on public.mod_requests
  for delete to authenticated
  using (public.has_admin_section(auth.uid(), 'req'));

-- support_tickets policies (public can ONLY insert new tickets with registered voter_token, never read!)
create policy "public_insert_tickets" on public.support_tickets
  for insert to anon, authenticated
  with check (status = 'جديد' and internal_note = '' and public.is_registered_voter(requester_token));
create policy "sup_select_tickets" on public.support_tickets
  for select to authenticated
  using (public.has_admin_section(auth.uid(), 'sup'));
create policy "sup_update_tickets" on public.support_tickets
  for update to authenticated
  using (public.has_admin_section(auth.uid(), 'sup'))
  with check (public.has_admin_section(auth.uid(), 'sup'));
create policy "sup_delete_tickets" on public.support_tickets
  for delete to authenticated
  using (public.has_admin_section(auth.uid(), 'sup'));

-- admin_messages policies (public reads own/broadcast ONLY via get_my_messages RPC)
create policy "msg_all_admin" on public.admin_messages
  for all to authenticated
  using (public.has_admin_section(auth.uid(), 'msg'))
  with check (public.has_admin_section(auth.uid(), 'msg'));

-- audit_logs policies
create policy "log_select_admin" on public.audit_logs
  for select to authenticated
  using (public.has_admin_section(auth.uid(), 'log'));
create policy "admin_insert_audit_log" on public.audit_logs
  for insert to authenticated
  with check (public.is_active_admin(auth.uid()) and actor_id = auth.uid());

-- ============================================================================
-- Secure RPC Functions (Account Auth, Cross-Device Sync, IP Ban, RBAC)
-- ============================================================================

-- Remove legacy passwordless register_voter if present
drop function if exists public.register_voter(text, text);

-- 0a. Pre-login IP Gate + Single-Account-Per-Network Auto-Login Check
create or replace function public.check_access_gate()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_ip text := public.get_client_ip();
  v_acc record;
  v_secret text;
begin
  if public.is_client_ip_banned() then
    return jsonb_build_object(
      'allowed', false,
      'error', 'ip_banned',
      'reason', public.get_ip_ban_reason()
    );
  end if;

  if v_ip <> '' then
    select vs.* into v_acc
    from public.voter_sessions vs
    where vs.last_ip = v_ip or v_ip = any(vs.known_ips)
    order by
      case vs.status when 'blocked' then 0 when 'suspended' then 1 else 2 end,
      (select count(*) from public.votes v where v.voter_token = vs.voter_token) desc,
      vs.created_at asc
    limit 1;

    if found then
      if v_acc.status = 'blocked' then
        return jsonb_build_object(
          'allowed', false,
          'error', 'account_blocked',
          'reason', coalesce(v_acc.ban_reason, '')
        );
      end if;
      if v_acc.status = 'suspended' then
        return jsonb_build_object(
          'allowed', false,
          'error', 'account_suspended',
          'reason', coalesce(v_acc.ban_reason, '')
        );
      end if;

      v_secret := coalesce(nullif(trim(v_acc.session_secret), ''), encode(gen_random_bytes(32), 'hex'));
      update public.voter_sessions
      set session_secret = v_secret,
          last_seen_at = now()
      where voter_token = v_acc.voter_token;

      return jsonb_build_object(
        'allowed', true,
        'has_existing_account', true,
        'voter_token', v_acc.voter_token,
        'session_secret', v_secret,
        'voter_name', v_acc.voter_name,
        'username', coalesce(v_acc.username_norm, lower(v_acc.voter_name)),
        'status', v_acc.status
      );
    end if;
  end if;

  return jsonb_build_object('allowed', true, 'has_existing_account', false);
end;
$$;

-- 0a2. Name-only entry (STRICT: 1 account per network/IP + instant cross-browser sync & ban checks)
create or replace function public.register_voter_by_name(
  p_voter_token text,
  p_voter_name text,
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_display text := left(regexp_replace(trim(coalesce(p_voter_name, '')), '\s+', ' ', 'g'), 24);
  v_norm text := lower(v_display);
  v_ip text := public.get_client_ip();
  v_ua text := left(trim(coalesce(p_user_agent, '')), 240);
  v_acc record;
  v_secret text;
begin
  if public.is_client_ip_banned() then
    raise exception 'ip_banned:%', public.get_ip_ban_reason();
  end if;

  if length(v_display) < 2 then
    raise exception 'invalid_name';
  end if;
  if length(v_clean_token) < 24 then
    v_clean_token := encode(gen_random_bytes(24), 'hex');
  end if;

  -- 1. Check if this device token already exists
  select * into v_acc from public.voter_sessions where voter_token = v_clean_token;

  -- 2. Enforce strictly ONE account per IP/network across ANY browser (Chrome, Edge, Safari, Incognito, etc.)
  if not found and v_ip <> '' then
    select vs.* into v_acc
    from public.voter_sessions vs
    where vs.last_ip = v_ip or v_ip = any(vs.known_ips)
    order by
      case vs.status when 'blocked' then 0 when 'suspended' then 1 else 2 end,
      (select count(*) from public.votes v where v.voter_token = vs.voter_token) desc,
      vs.created_at asc
    limit 1;
  end if;

  if found then
    if v_acc.status = 'blocked' then
      raise exception 'account_blocked:%', coalesce(v_acc.ban_reason, '');
    end if;
    if v_acc.status = 'suspended' then
      raise exception 'account_suspended:%', coalesce(v_acc.ban_reason, '');
    end if;

    v_secret := coalesce(nullif(trim(v_acc.session_secret), ''), encode(gen_random_bytes(32), 'hex'));
    update public.voter_sessions
    set session_secret = v_secret,
        last_ip = case when v_ip <> '' then v_ip else last_ip end,
        known_ips = case
          when v_ip <> '' and not (v_ip = any(known_ips)) then array_append(known_ips, v_ip)
          else known_ips
        end,
        user_agent = case when v_ua <> '' then v_ua else user_agent end,
        last_seen_at = now()
    where voter_token = v_acc.voter_token;

    return jsonb_build_object(
      'ok', true,
      'voter_token', v_acc.voter_token,
      'session_secret', v_secret,
      'voter_name', v_acc.voter_name,
      'username', coalesce(v_acc.username_norm, lower(v_acc.voter_name)),
      'status', v_acc.status
    );
  end if;

  v_secret := encode(gen_random_bytes(32), 'hex');
  insert into public.voter_sessions (
    voter_token, voter_name, session_secret, status, last_ip, known_ips, user_agent, last_seen_at
  )
  values (
    v_clean_token, v_display, v_secret, 'active', v_ip,
    case when v_ip <> '' then array[v_ip] else '{}' end, v_ua, now()
  );

  return jsonb_build_object(
    'ok', true,
    'voter_token', v_clean_token,
    'session_secret', v_secret,
    'voter_name', v_display,
    'username', v_norm,
    'status', 'active'
  );
end;
$$;

-- 0b. Register a new cross-device voter account
create or replace function public.register_voter_account(
  p_username text,
  p_password text,
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_display text;
  v_norm text;
  v_token text;
  v_secret text;
  v_hash text;
  v_ip text;
  v_ua text;
begin
  if public.is_client_ip_banned() then
    raise exception 'ip_banned:%', public.get_ip_ban_reason();
  end if;

  v_display := left(regexp_replace(trim(coalesce(p_username, '')), '\s+', ' ', 'g'), 24);
  v_norm := lower(v_display);

  if length(v_display) < 2 then
    raise exception 'invalid_name';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'weak_password';
  end if;

  if exists (select 1 from public.voter_sessions where username_norm = v_norm) then
    raise exception 'username_taken';
  end if;

  if v_ip <> '' and exists (
    select 1 from public.voter_sessions vs where vs.last_ip = v_ip or v_ip = any(vs.known_ips)
  ) then
    raise exception 'one_account_only';
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  v_secret := encode(gen_random_bytes(32), 'hex');
  v_hash := crypt(p_password, gen_salt('bf', 10));
  v_ip := public.get_client_ip();
  v_ua := left(trim(coalesce(p_user_agent, '')), 240);

  insert into public.voter_sessions (
    voter_token, voter_name, username_norm, password_hash, session_secret,
    status, last_ip, known_ips, user_agent, last_seen_at
  )
  values (
    v_token, v_display, v_norm, v_hash, v_secret,
    'active', v_ip, case when v_ip <> '' then array[v_ip] else '{}' end, v_ua, now()
  );

  return jsonb_build_object(
    'ok', true,
    'voter_token', v_token,
    'session_secret', v_secret,
    'voter_name', v_display,
    'username', v_norm,
    'needs_password', false,
    'status', 'active'
  );
end;
$$;

-- 0c. Login to an existing voter account from ANY device (syncs votes automatically)
create or replace function public.login_voter_account(
  p_username text,
  p_password text,
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_norm text;
  v_acc record;
  v_ip text;
  v_ua text;
  v_secret text;
begin
  if public.is_client_ip_banned() then
    raise exception 'ip_banned:%', public.get_ip_ban_reason();
  end if;

  v_norm := lower(left(regexp_replace(trim(coalesce(p_username, '')), '\s+', ' ', 'g'), 24));
  if length(v_norm) < 2 or length(coalesce(p_password, '')) < 1 then
    raise exception 'invalid_credentials';
  end if;

  select * into v_acc
  from public.voter_sessions
  where username_norm = v_norm
     or (username_norm is null and lower(voter_name) = v_norm)
  order by created_at asc
  limit 1;

  if not found then
    raise exception 'invalid_credentials';
  end if;

  if v_acc.password_hash is null then
    raise exception 'legacy_needs_password';
  end if;

  if v_acc.password_hash <> crypt(p_password, v_acc.password_hash) then
    raise exception 'invalid_credentials';
  end if;

  if v_acc.status = 'blocked' then
    raise exception 'account_blocked:%', coalesce(v_acc.ban_reason, '');
  end if;
  if v_acc.status = 'suspended' then
    raise exception 'account_suspended:%', coalesce(v_acc.ban_reason, '');
  end if;

  v_ip := public.get_client_ip();
  v_ua := left(trim(coalesce(p_user_agent, '')), 240);
  v_secret := coalesce(nullif(trim(v_acc.session_secret), ''), encode(gen_random_bytes(32), 'hex'));

  update public.voter_sessions
  set session_secret = v_secret,
      last_ip = case when v_ip <> '' then v_ip else last_ip end,
      known_ips = case
        when v_ip <> '' and not (v_ip = any(known_ips)) then array_append(known_ips, v_ip)
        else known_ips
      end,
      user_agent = case when v_ua <> '' then v_ua else user_agent end,
      last_seen_at = now()
  where voter_token = v_acc.voter_token;

  return jsonb_build_object(
    'ok', true,
    'voter_token', v_acc.voter_token,
    'session_secret', v_secret,
    'voter_name', v_acc.voter_name,
    'username', coalesce(v_acc.username_norm, lower(v_acc.voter_name)),
    'needs_password', false,
    'status', v_acc.status
  );
end;
$$;

-- 0d. Verify active session (heartbeat & immediate kick on block/suspend/IP ban/delete)
create or replace function public.verify_voter_session(
  p_voter_token text,
  p_session_secret text default '',
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_clean_secret text := trim(coalesce(p_session_secret, ''));
  v_acc record;
  v_ip text;
  v_ua text;
  v_secret text;
begin
  if public.is_client_ip_banned() then
    return jsonb_build_object('ok', false, 'error', 'ip_banned', 'reason', public.get_ip_ban_reason());
  end if;

  if length(v_clean_token) < 24 then
    return jsonb_build_object('ok', false, 'error', 'session_invalid');
  end if;

  select * into v_acc
  from public.voter_sessions
  where voter_token = v_clean_token;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'account_deleted');
  end if;

  if v_acc.status = 'blocked' then
    return jsonb_build_object('ok', false, 'error', 'account_blocked', 'reason', coalesce(v_acc.ban_reason, ''));
  end if;
  if v_acc.status = 'suspended' then
    return jsonb_build_object('ok', false, 'error', 'account_suspended', 'reason', coalesce(v_acc.ban_reason, ''));
  end if;

  v_secret := coalesce(nullif(trim(v_acc.session_secret), ''), encode(gen_random_bytes(32), 'hex'));

  v_ip := public.get_client_ip();
  v_ua := left(trim(coalesce(p_user_agent, '')), 240);

  update public.voter_sessions
  set session_secret = v_secret,
      last_ip = case when v_ip <> '' then v_ip else last_ip end,
      known_ips = case
        when v_ip <> '' and not (v_ip = any(known_ips)) then array_append(known_ips, v_ip)
        else known_ips
      end,
      user_agent = case when v_ua <> '' then v_ua else user_agent end,
      last_seen_at = now()
  where voter_token = v_acc.voter_token;

  return jsonb_build_object(
    'ok', true,
    'voter_token', v_acc.voter_token,
    'session_secret', v_secret,
    'voter_name', v_acc.voter_name,
    'username', coalesce(v_acc.username_norm, lower(v_acc.voter_name)),
    'needs_password', (v_acc.password_hash is null),
    'status', v_acc.status
  );
end;
$$;

-- 0e. Upgrade legacy account with a password so it works across all devices
create or replace function public.set_voter_password(
  p_voter_token text,
  p_session_secret text,
  p_username text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_clean_secret text := trim(coalesce(p_session_secret, ''));
  v_display text := left(regexp_replace(trim(coalesce(p_username, '')), '\s+', ' ', 'g'), 24);
  v_norm text := lower(v_display);
  v_acc record;
  v_new_secret text;
begin
  if public.is_client_ip_banned() then
    raise exception 'ip_banned';
  end if;
  if length(v_display) < 2 then
    raise exception 'invalid_name';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'weak_password';
  end if;

  select * into v_acc from public.voter_sessions where voter_token = v_clean_token;
  if not found or v_acc.status <> 'active' then
    raise exception 'session_invalid';
  end if;
  if coalesce(v_acc.session_secret, '') <> '' and v_acc.session_secret <> v_clean_secret then
    raise exception 'session_invalid';
  end if;

  if exists (
    select 1 from public.voter_sessions
    where username_norm = v_norm and voter_token <> v_clean_token
  ) then
    raise exception 'username_taken';
  end if;

  v_new_secret := coalesce(nullif(trim(v_acc.session_secret), ''), encode(gen_random_bytes(32), 'hex'));

  update public.voter_sessions
  set voter_name = v_display,
      username_norm = v_norm,
      password_hash = crypt(p_password, gen_salt('bf', 10)),
      session_secret = v_new_secret,
      last_seen_at = now()
  where voter_token = v_clean_token;

  update public.votes
  set voter_name = v_display
  where voter_token = v_clean_token;

  return jsonb_build_object(
    'ok', true,
    'voter_token', v_clean_token,
    'session_secret', v_new_secret,
    'voter_name', v_display,
    'username', v_norm,
    'needs_password', false
  );
end;
$$;

-- A. Cast a single vote (1 per category per active authenticated account, immutable)
drop function if exists public.cast_vote(text, text, int, int);
create or replace function public.cast_vote(
  p_voter_token text,
  p_voter_name text,
  p_category_id int,
  p_mod_id int,
  p_session_secret text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_open boolean;
  v_end timestamptz;
  v_mod record;
  v_acc record;
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_clean_secret text := trim(coalesce(p_session_secret, ''));
  v_ip text;
begin
  if public.is_client_ip_banned() then
    raise exception 'ip_banned';
  end if;

  if length(v_clean_token) < 24 then
    raise exception 'invalid_token';
  end if;

  select * into v_acc
  from public.voter_sessions
  where voter_token = v_clean_token;

  if not found or length(trim(coalesce(v_acc.voter_name, ''))) < 2 then
    raise exception 'voter_not_registered';
  end if;

  if v_acc.status = 'blocked' then
    raise exception 'account_blocked';
  end if;
  if v_acc.status = 'suspended' then
    raise exception 'account_suspended';
  end if;

  if length(coalesce(v_acc.session_secret, '')) >= 16 and v_acc.session_secret <> v_clean_secret then
    raise exception 'session_invalid';
  end if;

  select voting_open, end_at into v_open, v_end from public.app_settings where id = 1;
  if not coalesce(v_open, false) or now() >= v_end then
    raise exception 'voting_closed';
  end if;

  select id, name, categories, is_hidden into v_mod
  from public.mods
  where id = p_mod_id;

  if not found or v_mod.is_hidden or not (p_category_id = any(v_mod.categories)) then
    raise exception 'invalid_nominee';
  end if;

  insert into public.votes (voter_token, voter_name, category_id, mod_id, mod_name)
  values (v_clean_token, v_acc.voter_name, p_category_id, v_mod.id, v_mod.name);

  v_ip := public.get_client_ip();
  if v_ip <> '' then
    update public.voter_sessions
    set last_ip = v_ip,
        known_ips = case when not (v_ip = any(known_ips)) then array_append(known_ips, v_ip) else known_ips end,
        last_seen_at = now()
    where voter_token = v_clean_token;
  end if;

  return jsonb_build_object('ok', true, 'category_id', p_category_id, 'mod_name', v_mod.name);
exception
  when unique_violation then
    raise exception 'already_voted';
end;
$$;

-- B. Recover ONLY the authenticated caller's own picks across all their devices
drop function if exists public.get_my_picks(text);
create or replace function public.get_my_picks(
  p_voter_token text,
  p_session_secret text default ''
)
returns table (category_id int, mod_id int, mod_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_clean_secret text := trim(coalesce(p_session_secret, ''));
  v_acc record;
begin
  if public.is_client_ip_banned() or length(v_clean_token) < 20 then
    return;
  end if;

  select * into v_acc from public.voter_sessions where voter_token = v_clean_token;
  if not found or v_acc.status <> 'active' then
    return;
  end if;

  if length(coalesce(v_acc.session_secret, '')) >= 16 and v_acc.session_secret <> v_clean_secret then
    return;
  end if;

  return query
  select v.category_id, v.mod_id, v.mod_name
  from public.votes v
  where v.voter_token = v_clean_token;
end;
$$;

-- C. Public messages ONLY for 'all' or authenticated caller's voter_token
drop function if exists public.get_my_messages(text);
drop function if exists public.get_my_messages(text, text);
create or replace function public.get_my_messages(
  p_voter_token text,
  p_session_secret text default ''
)
returns table (id uuid, body text, created_at timestamptz, is_direct boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_clean_secret text := trim(coalesce(p_session_secret, ''));
  v_valid_self boolean := false;
begin
  if public.is_client_ip_banned() then
    return;
  end if;

  if length(v_clean_token) >= 20 then
    select exists (
      select 1 from public.voter_sessions vs
      where vs.voter_token = v_clean_token
        and vs.status = 'active'
        and (length(coalesce(vs.session_secret, '')) < 16 or vs.session_secret = v_clean_secret)
    ) into v_valid_self;
  end if;

  return query
  select m.id, m.body, m.created_at, (m.recipient_token <> 'all') as is_direct
  from public.admin_messages m
  where m.recipient_token = 'all'
     or (v_valid_self and m.recipient_token = v_clean_token)
  order by m.created_at desc
  limit 30;
end;
$$;

-- D. Public winners ONLY AFTER end_at or results_published = true (NEVER leaks early!)
drop function if exists public.get_public_winners();
create or replace function public.get_public_winners()
returns table (category_id int, mod_id int, mod_name text, total_points bigint, raw_votes bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end timestamptz;
  v_pub boolean;
begin
  select end_at, results_published into v_end, v_pub from public.app_settings where id = 1;
  if not coalesce(v_pub, false) and now() < v_end then
    return;
  end if;

  return query
  with scores as (
    select
      v.category_id as cat_id,
      m.id as m_id,
      m.name as m_name,
      sum(coalesce(sw.weight, 1))::bigint as pts,
      count(v.id)::bigint as votes_cnt
    from public.votes v
    join public.mods m on m.id = v.mod_id
    left join public.streamer_weights sw on sw.voter_token = v.voter_token
    where m.is_hidden = false
      and v.category_id = any(m.categories)
    group by v.category_id, m.id, m.name
  ),
  ranked as (
    select
      s.cat_id,
      s.m_id,
      s.m_name,
      s.pts,
      s.votes_cnt,
      rank() over (partition by s.cat_id order by s.pts desc) as rnk
    from scores s
  )
  select r.cat_id, r.m_id, r.m_name, r.pts, r.votes_cnt
  from ranked r
  where r.rnk = 1 and r.pts > 0
  order by r.cat_id;
end;
$$;

-- D2. Full public ceremony dataset ONLY AFTER end_at or results_published = true (NEVER leaks early!)
drop function if exists public.get_public_show_data();
create or replace function public.get_public_show_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end timestamptz;
  v_pub boolean;
  v_total_accounts bigint;
  v_total_picks bigint;
  v_total_points bigint;
  v_streamer_voters bigint;
  v_completed_all bigint;
  v_rankings jsonb;
  v_best jsonb;
  v_duel jsonb;
begin
  select end_at, results_published into v_end, v_pub from public.app_settings where id = 1;
  if not coalesce(v_pub, false) and now() < v_end then
    return null;
  end if;

  select
    count(distinct v.voter_token),
    count(*)
  into v_total_accounts, v_total_picks
  from public.votes v;

  select count(distinct v.voter_token)
  into v_streamer_voters
  from public.votes v
  join public.streamer_weights sw on sw.voter_token = v.voter_token
  where sw.weight = 5;

  select count(*)
  into v_completed_all
  from (
    select v.voter_token
    from public.votes v
    group by v.voter_token
    having count(distinct v.category_id) >= 10
  ) t;

  with valid_votes as (
    select
      v.category_id as cat_id,
      v.voter_token,
      v.voter_name,
      m.id as mod_id,
      m.name as mod_name,
      m.color as mod_color,
      m.img_url,
      m.banner_url,
      coalesce(m.x_handle, '') as x_handle,
      case when coalesce(sw.weight, 1) = 5 then 5 else 1 end as w
    from public.votes v
    join public.mods m on m.id = v.mod_id
    left join public.streamer_weights sw on sw.voter_token = v.voter_token
    where m.is_hidden = false
      and v.category_id = any(m.categories)
  ),
  cat_totals as (
    select cat_id, count(*)::bigint as cat_total_votes
    from valid_votes
    group by cat_id
  ),
  mod_scores as (
    select
      vv.cat_id,
      vv.mod_id,
      vv.mod_name,
      vv.mod_color,
      vv.img_url,
      vv.banner_url,
      vv.x_handle,
      count(*)::bigint as n,
      sum(vv.w)::bigint as p,
      count(*) filter (where vv.w = 5)::bigint as streamer_count,
      count(*) filter (where vv.w <> 5)::bigint as fans_total,
      coalesce((
        array_agg(vv.voter_name order by vv.voter_token) filter (where vv.w <> 5 and length(trim(vv.voter_name)) > 0)
      )[1:80], array[]::text[]) as fans
    from valid_votes vv
    group by vv.cat_id, vv.mod_id, vv.mod_name, vv.mod_color, vv.img_url, vv.banner_url, vv.x_handle
  ),
  cat_arrays as (
    select
      gs.cat_id,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'm', jsonb_build_object(
              'id', ms.mod_id,
              'name', ms.mod_name,
              'color', ms.mod_color,
              'img_url', ms.img_url,
              'banner_url', ms.banner_url,
              'x_handle', ms.x_handle
            ),
            'c', ms.cat_id,
            'n', ms.n,
            'p', ms.p,
            'streamerCount', ms.streamer_count,
            'fansTotal', ms.fans_total,
            'fans', to_jsonb(ms.fans),
            'catTotalVotes', coalesce(ct.cat_total_votes, ms.n)
          )
          order by ms.p desc, ms.n desc, ms.mod_name asc
        )
        from mod_scores ms
        left join cat_totals ct on ct.cat_id = ms.cat_id
        where ms.cat_id = gs.cat_id
      ), '[]'::jsonb) as arr
    from generate_series(0, 9) as gs(cat_id)
  )
  select
    jsonb_agg(ca.arr order by ca.cat_id),
    coalesce((select sum(ms.p) from mod_scores ms), 0)
  into v_rankings, v_total_points
  from cat_arrays ca;

  with valid_votes as (
    select
      m.id as mod_id,
      m.name as mod_name,
      m.color as mod_color,
      m.img_url,
      m.banner_url,
      coalesce(m.x_handle, '') as x_handle,
      case when coalesce(sw.weight, 1) = 5 then 5 else 1 end as w
    from public.votes v
    join public.mods m on m.id = v.mod_id
    left join public.streamer_weights sw on sw.voter_token = v.voter_token
    where m.is_hidden = false
      and v.category_id = any(m.categories)
  ),
  agg as (
    select
      mod_id, mod_name, mod_color, img_url, banner_url, x_handle,
      count(*)::bigint as n,
      sum(w)::bigint as p
    from valid_votes
    group by mod_id, mod_name, mod_color, img_url, banner_url, x_handle
    order by p desc, n desc
    limit 5
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'm', jsonb_build_object(
        'id', mod_id,
        'name', mod_name,
        'color', mod_color,
        'img_url', img_url,
        'banner_url', banner_url,
        'x_handle', x_handle
      ),
      'n', n,
      'p', p
    )
    order by p desc, n desc
  ), '[]'::jsonb)
  into v_best
  from agg;

  select (
    select jsonb_build_array(elem->0, elem->1)
    from jsonb_array_elements(v_rankings) as elem
    where jsonb_array_length(elem) >= 2 and coalesce((elem->0->>'p')::bigint, 0) > 0
    order by (coalesce((elem->0->>'p')::bigint, 0) - coalesce((elem->1->>'p')::bigint, 0)) asc
    limit 1
  ) into v_duel;

  return jsonb_build_object(
    'isReal', true,
    'rankingsByCat', coalesce(v_rankings, '[]'::jsonb),
    'best', coalesce(v_best, '[]'::jsonb),
    'totalAccounts', coalesce(v_total_accounts, 0),
    'totalPicks', coalesce(v_total_picks, 0),
    'totalPoints', coalesce(v_total_points, 0),
    'streamerVotersCount', coalesce(v_streamer_voters, 0),
    'completedAllCount', coalesce(v_completed_all, 0),
    'avgCatsPerVoter', case when coalesce(v_total_accounts, 0) > 0 then to_char(round((v_total_picks::numeric / v_total_accounts), 1), 'FM999990.0') else '0.0' end,
    'duel', v_duel
  );
end;
$$;

-- E. Logged-in admin's own RBAC profile
create or replace function public.get_my_admin_profile()
returns table (
  user_id uuid,
  email text,
  display_name text,
  role_label text,
  is_super_admin boolean,
  allowed_sections text[],
  is_active boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select a.user_id, a.email, a.display_name, a.role_label, a.is_super_admin, a.allowed_sections, a.is_active
  from public.admin_users a
  where a.user_id = auth.uid() and a.is_active = true;
$$;

-- F. Admin Overview Stats (requires 'home')
create or replace function public.get_admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voters bigint;
  v_picks bigint;
  v_mods bigint;
  v_reqs bigint;
  v_open_tickets bigint;
  v_cat_counts jsonb;
  v_recent_voters jsonb;
  v_top_mod jsonb;
begin
  if not public.has_admin_section(auth.uid(), 'home') then
    raise exception 'forbidden';
  end if;

  select count(distinct voter_token), count(*) into v_voters, v_picks from public.votes;
  select count(*) into v_mods from public.mods where is_hidden = false;
  select count(*) into v_reqs from public.mod_requests where status = 'pending';
  select count(*) into v_open_tickets from public.support_tickets where status <> 'محلول';

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_cat_counts
  from (
    select category_id, count(*)::bigint as count
    from public.votes
    group by category_id
    order by count desc
    limit 5
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_recent_voters
  from (
    select
      v.voter_name,
      max(v.created_at) as last_at,
      exists(select 1 from public.streamer_weights sw where sw.voter_token = v.voter_token and sw.weight = 5) as is_streamer
    from public.votes v
    group by v.voter_token, v.voter_name
    order by max(v.created_at) desc
    limit 10
  ) t;

  select row_to_json(t)::jsonb into v_top_mod
  from (
    select m.id, m.name, m.img_url, m.color, sum(coalesce(sw.weight, 1))::bigint as total_points
    from public.votes v
    join public.mods m on m.id = v.mod_id
    left join public.streamer_weights sw on sw.voter_token = v.voter_token
    where m.is_hidden = false
    group by m.id, m.name, m.img_url, m.color
    order by total_points desc
    limit 1
  ) t;

  return jsonb_build_object(
    'voters', v_voters,
    'picks', v_picks,
    'mods', v_mods,
    'requests', v_reqs,
    'open_tickets', v_open_tickets,
    'top_categories', v_cat_counts,
    'recent_voters', v_recent_voters,
    'top_mod', v_top_mod
  );
end;
$$;

-- G. Admin Live Results & Winners (requires 'res' or 'win')
create or replace function public.get_admin_results()
returns table (category_id int, mod_id int, mod_name text, points bigint, raw_votes bigint)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.has_admin_section(auth.uid(), 'res') or public.has_admin_section(auth.uid(), 'win')) then
    raise exception 'forbidden';
  end if;

  return query
  select
    c.cat_id,
    m.id,
    m.name,
    coalesce(sum(coalesce(sw.weight, 1)) filter (where v.id is not null), 0)::bigint,
    count(v.id)::bigint
  from public.mods m
  cross join lateral unnest(m.categories) as c(cat_id)
  left join public.votes v on v.mod_id = m.id and v.category_id = c.cat_id
  left join public.streamer_weights sw on sw.voter_token = v.voter_token
  where m.is_hidden = false
  group by c.cat_id, m.id, m.name
  order by 1, 4 desc, 3 asc;
end;
$$;

-- H. Admin Voters List with Picks (requires 'vot')
create or replace function public.get_admin_voters()
returns table (voter_token text, voter_name text, picks jsonb, last_voted_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'vot') then
    raise exception 'forbidden';
  end if;

  return query
  select
    v.voter_token,
    max(v.voter_name) as voter_name,
    jsonb_object_agg(v.category_id::text, v.mod_name) as picks,
    max(v.created_at) as last_voted_at
  from public.votes v
  group by v.voter_token
  order by max(v.created_at) desc;
end;
$$;

-- I. Admin Streamers List (requires 'str')
create or replace function public.get_admin_streamers()
returns table (voter_token text, voter_name text, is_streamer boolean, last_voted_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'str') then
    raise exception 'forbidden';
  end if;

  return query
  select
    v.voter_token,
    max(v.voter_name) as voter_name,
    coalesce(max(sw.weight), 1) = 5 as is_streamer,
    max(v.created_at) as last_voted_at
  from public.votes v
  left join public.streamer_weights sw on sw.voter_token = v.voter_token
  group by v.voter_token
  order by is_streamer desc, max(v.created_at) desc;
end;
$$;

-- J. Minimal Message Recipients List (requires 'msg' — includes ALL active registered accounts & voters, hides vote picks!)
create or replace function public.get_message_recipients()
returns table (voter_token text, voter_name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'msg') then
    raise exception 'forbidden';
  end if;

  return query
  select sub.voter_token, max(sub.voter_name) as voter_name
  from (
    select vs.voter_token, vs.voter_name, vs.last_seen_at as ts
    from public.voter_sessions vs
    where vs.status = 'active'
    union all
    select v.voter_token, v.voter_name, v.created_at as ts
    from public.votes v
  ) sub
  group by sub.voter_token
  order by max(sub.ts) desc;
end;
$$;

-- K. Delete all votes for a voter (requires 'vot')
create or replace function public.delete_voter_votes(p_voter_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'vot') then
    raise exception 'forbidden';
  end if;
  delete from public.votes where voter_token = p_voter_token;
end;
$$;

-- L. Wipe all votes (requires 'ctl')
create or replace function public.wipe_all_votes()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'ctl') then
    raise exception 'forbidden';
  end if;
  delete from public.votes where true;
end;
$$;

-- M. Export CSV rows (requires 'ctl')
create or replace function public.export_votes_for_ctl()
returns table (voter_name text, category_id int, mod_name text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'ctl') then
    raise exception 'forbidden';
  end if;
  return query
  select v.voter_name, v.category_id, v.mod_name, v.created_at
  from public.votes v
  order by v.created_at desc;
end;
$$;

-- N2. Kick Chat Ownership Verification & Instant Auto-Apply for Mod Requests
create or replace function public.normalize_kick_handle(p_val text)
returns text
language sql
immutable
as $$
  select lower(
    replace(
      split_part(
        regexp_replace(
          regexp_replace(trim(coalesce(p_val, '')), '^https?://(www\.)?kick\.com/?', '', 'i'),
          '^@', ''
        ),
        '/', 1
      ),
      '-', '_'
    )
  );
$$;

drop function if exists public.create_mod_request_with_verification(text, text, int, text, text, text, text, text, text, text, text, int[]);
drop function if exists public.create_mod_request_with_verification(text, text, int, text, text, text, text, text, text, text, text, int[], text);
create or replace function public.create_mod_request_with_verification(
  p_requester_token text,
  p_request_type text,
  p_target_mod_id int default null,
  p_target_mod_name text default '',
  p_name text default '',
  p_kick text default '',
  p_x_handle text default '',
  p_discord text default '',
  p_avatar_source text default '',
  p_extracted_img_url text default '',
  p_extracted_banner_url text default '',
  p_categories int[] default '{}',
  p_color text default '',
  p_streamer_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tok text := trim(coalesce(p_requester_token, ''));
  v_type text := trim(coalesce(p_request_type, ''));
  v_mod record;
  v_target_id int := null;
  v_target_name text := '';
  v_clean_name text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 24);
  v_streamer text := left(regexp_replace(trim(coalesce(p_streamer_name, '')), '\s+', ' ', 'g'), 60);
  v_kick text := trim(regexp_replace(coalesce(p_kick, ''), '^@', ''));
  v_x text := trim(regexp_replace(coalesce(p_x_handle, ''), '^@', ''));
  v_dc text := trim(regexp_replace(coalesce(p_discord, ''), '^@', ''));
  v_color text := case when trim(coalesce(p_color, '')) ~* '^#[0-9a-f]{6}$' then lower(trim(p_color)) else '' end;
  v_verify_kick text := '';
  v_code text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_i int;
  v_req_id uuid;
  v_expires timestamptz;
begin
  if not public.is_registered_voter(v_tok) then
    raise exception 'voter_not_registered';
  end if;

  if v_type not in ('add', 'change', 'edit') then
    raise exception 'invalid_request_type';
  end if;

  if v_type in ('change', 'edit') then
    select * into v_mod
    from public.mods
    where (p_target_mod_id is not null and id = p_target_mod_id)
       or (p_target_mod_name <> '' and name = p_target_mod_name)
    limit 1;

    if not found or v_mod.is_hidden then
      raise exception 'mod_not_found';
    end if;

    -- Owner MUST verify using their CURRENT official Kick account on record (cannot be changed in change/edit)!
    v_target_id := v_mod.id;
    v_target_name := v_mod.name;
    v_kick := '';
    v_verify_kick := trim(regexp_replace(coalesce(v_mod.kick, ''), '^@', ''));
    if length(v_verify_kick) < 2 then
      raise exception 'kick_required';
    end if;
  else
    if length(v_clean_name) < 2 or length(v_kick) < 2 then
      raise exception 'name_and_kick_required';
    end if;
    if exists (select 1 from public.mods where lower(name) = lower(v_clean_name)) then
      raise exception 'mod_exists';
    end if;
    v_verify_kick := v_kick;
  end if;

  -- Cancel previous unfinished verification by this user so only 1 active code exists
  update public.mod_requests
  set status = 'rejected',
      reject_reason = 'تم استبداله بطلب جديد',
      updated_at = now()
  where requester_token = v_tok
    and status = 'awaiting_verification';

  -- Generate 6-char random code e.g. L1-8K4P2M
  v_bytes := gen_random_bytes(6);
  v_code := 'L1-';
  for v_i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
  end loop;

  v_expires := now() + interval '15 minutes';

  insert into public.mod_requests (
    request_type, target_mod_id, target_mod_name, name, streamer_name,
    kick, x_handle, discord, avatar_source,
    extracted_img_url, extracted_banner_url, categories, color,
    status, requester_token, verify_code, verify_kick_username, verify_expires_at
  )
  values (
    v_type,
    v_target_id,
    v_target_name,
    case when v_type = 'add' then v_clean_name else '' end,
    case when v_type = 'add' then v_streamer else '' end,
    v_kick, v_x, v_dc, coalesce(p_avatar_source, ''),
    coalesce(p_extracted_img_url, ''), coalesce(p_extracted_banner_url, ''), coalesce(p_categories, '{}'), v_color,
    'awaiting_verification', v_tok, v_code, v_verify_kick, v_expires
  )
  returning id into v_req_id;

  return jsonb_build_object(
    'ok', true,
    'request_id', v_req_id,
    'request_type', v_type,
    'target_mod_name', case when v_type = 'add' then v_clean_name else v_target_name end,
    'verify_code', v_code,
    'verify_kick_username', v_verify_kick,
    'verify_expires_at', v_expires,
    'created_at', now()
  );
end;
$$;

create or replace function public.get_my_pending_mod_request(
  p_requester_token text,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tok text := trim(coalesce(p_requester_token, ''));
  v_req record;
  v_slug text := '';
begin
  if length(v_tok) < 20 then
    return null;
  end if;

  if p_request_id is not null then
    select * into v_req
    from public.mod_requests
    where id = p_request_id and requester_token = v_tok;
  else
    select * into v_req
    from public.mod_requests
    where requester_token = v_tok
      and status = 'awaiting_verification'
      and verify_expires_at > now()
    order by created_at desc
    limit 1;
  end if;

  if not found then
    return null;
  end if;

  if v_req.target_mod_id is not null then
    select slug into v_slug from public.mods where id = v_req.target_mod_id;
  end if;

  return jsonb_build_object(
    'id', v_req.id,
    'request_type', v_req.request_type,
    'target_mod_id', v_req.target_mod_id,
    'target_mod_name', coalesce(nullif(v_req.target_mod_name, ''), v_req.name),
    'streamer_name', coalesce(v_req.streamer_name, ''),
    'mod_slug', coalesce(v_slug, ''),
    'kick', v_req.kick,
    'x_handle', v_req.x_handle,
    'discord', v_req.discord,
    'avatar_source', v_req.avatar_source,
    'categories', v_req.categories,
    'status', v_req.status,
    'verify_code', v_req.verify_code,
    'verify_kick_username', v_req.verify_kick_username,
    'verify_expires_at', v_req.verify_expires_at,
    'verified_chat_sender', v_req.verified_chat_sender,
    'reject_reason', v_req.reject_reason,
    'created_at', v_req.created_at
  );
end;
$$;

create or replace function public.verify_and_finalize_mod_request(
  p_request_id uuid,
  p_requester_token text,
  p_chat_sender text,
  p_chat_message_id text,
  p_chat_content text,
  p_chat_created_at timestamptz default now(),
  p_kick_img text default '',
  p_kick_banner text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tok text := trim(coalesce(p_requester_token, ''));
  v_req record;
  v_mod record;
  v_expected_norm text;
  v_sender_norm text;
  v_next_kick text;
  v_next_x text;
  v_next_dc text;
  v_next_cats int[];
  v_next_img text;
  v_next_banner text;
  v_next_source text;
  v_next_slug text;
begin
  if not public.is_registered_voter(v_tok) then
    raise exception 'voter_not_registered';
  end if;

  select * into v_req
  from public.mod_requests
  where id = p_request_id and requester_token = v_tok
  for update;

  if not found then
    raise exception 'request_not_found';
  end if;

  if v_req.status = 'auto_applied' then
    select slug into v_next_slug from public.mods where id = v_req.target_mod_id;
    return jsonb_build_object(
      'ok', true,
      'applied', true,
      'status', 'auto_applied',
      'mod_id', v_req.target_mod_id,
      'mod_name', v_req.target_mod_name,
      'mod_slug', coalesce(v_next_slug, '')
    );
  end if;

  if v_req.status = 'pending' and v_req.verified_at is not null then
    return jsonb_build_object('ok', true, 'applied', false, 'status', 'pending', 'mod_name', v_req.name);
  end if;

  if v_req.status <> 'awaiting_verification' then
    raise exception 'request_not_awaiting';
  end if;

  if now() > v_req.verify_expires_at then
    update public.mod_requests
    set status = 'rejected',
        reject_reason = 'انتهت مهلة التوثيق (15 دقيقة)',
        updated_at = now()
    where id = v_req.id;
    raise exception 'verification_expired';
  end if;

  if position(upper(v_req.verify_code) in upper(coalesce(p_chat_content, ''))) = 0 then
    raise exception 'code_not_found_in_message';
  end if;

  if p_chat_created_at < (v_req.created_at - interval '90 seconds') then
    raise exception 'stale_message';
  end if;

  v_expected_norm := public.normalize_kick_handle(v_req.verify_kick_username);
  v_sender_norm := public.normalize_kick_handle(p_chat_sender);

  if v_sender_norm = '' or v_sender_norm <> v_expected_norm then
    update public.mod_requests
    set status = 'rejected',
        verified_chat_sender = left(trim(coalesce(p_chat_sender, '')), 64),
        verified_message_id = left(trim(coalesce(p_chat_message_id, '')), 80),
        reject_reason = 'أرسل الرمز حساب مختلف (@' || left(trim(coalesce(p_chat_sender, '')), 40) || ') وليس (@' || v_req.verify_kick_username || ')',
        updated_at = now()
    where id = v_req.id;

    return jsonb_build_object(
      'ok', false,
      'rejected', true,
      'error', 'wrong_sender',
      'sender', p_chat_sender,
      'expected', v_req.verify_kick_username
    );
  end if;

  -- Sender matches 100%!
  if v_req.request_type in ('change', 'edit') then
    select * into v_mod from public.mods where id = v_req.target_mod_id for update;
    if not found then
      raise exception 'mod_not_found';
    end if;

    v_next_kick := v_mod.kick;
    v_next_x := coalesce(nullif(trim(v_req.x_handle), ''), v_mod.x_handle);
    v_next_dc := coalesce(nullif(trim(v_req.discord), ''), v_mod.discord);
    v_next_cats := case
      when v_req.request_type = 'change' and array_length(v_req.categories, 1) > 0 then v_req.categories
      else v_mod.categories
    end;

    v_next_img := v_mod.img_url;
    v_next_banner := v_mod.banner_url;
    v_next_source := v_mod.avatar_source;

    if v_req.request_type = 'edit' then
      if v_req.avatar_source = 'x' then
        v_next_source := 'x';
        if trim(v_req.extracted_img_url) <> '' then v_next_img := v_req.extracted_img_url; end if;
        if trim(v_req.extracted_banner_url) <> '' then v_next_banner := v_req.extracted_banner_url; end if;
      elsif v_req.avatar_source = 'kick' then
        v_next_source := 'kick';
        if trim(coalesce(p_kick_img, '')) <> '' then
          v_next_img := p_kick_img;
        elsif trim(v_req.extracted_img_url) <> '' then
          v_next_img := v_req.extracted_img_url;
        end if;
        if trim(coalesce(p_kick_banner, '')) <> '' then
          v_next_banner := p_kick_banner;
        elsif trim(v_req.extracted_banner_url) <> '' then
          v_next_banner := v_req.extracted_banner_url;
        end if;
      end if;
    end if;

    v_next_slug := coalesce(nullif(v_mod.slug, ''), lower(regexp_replace(v_mod.name, '\s+', '_', 'g')));

    -- Preserve saved per-category order and place newly added categories at the end
    declare
      v_orders jsonb := coalesce(v_mod.category_orders, '{}'::jsonb);
      v_next_sort int := v_mod.sort_order;
      v_cat int;
      v_max_cat int;
    begin
      if v_next_sort is null or v_next_sort <= 0 then
        select greatest(coalesce(max(sort_order), 0), count(*)::int) + 1
        into v_next_sort
        from public.mods;
      end if;

      if v_req.request_type = 'change' and v_next_cats is not null then
        foreach v_cat in array v_next_cats loop
          if not (v_cat = any(coalesce(v_mod.categories, '{}')))
             and (not (v_orders ? v_cat::text) or coalesce(nullif(v_orders->>v_cat::text, '')::int, 0) <= 0) then
            select coalesce(
              max(
                coalesce(
                  nullif(m.category_orders->>v_cat::text, '')::int,
                  case when m.sort_order > 0 then m.sort_order else 0 end
                )
              ),
              0
            ) + 1
            into v_max_cat
            from public.mods m
            where m.id <> v_mod.id and v_cat = any(m.categories);

            v_orders := jsonb_set(v_orders, array[v_cat::text], to_jsonb(v_max_cat), true);
          end if;
        end loop;
      end if;

      update public.mods
      set kick = v_next_kick,
          x_handle = v_next_x,
          discord = v_next_dc,
          categories = v_next_cats,
          sort_order = v_next_sort,
          category_orders = v_orders,
          color = case
            when v_req.request_type = 'edit' and trim(coalesce(v_req.color, '')) ~* '^#[0-9a-f]{6}$'
              then lower(trim(v_req.color))
            else color
          end,
          avatar_source = v_next_source,
          img_url = v_next_img,
          banner_url = v_next_banner,
          slug = v_next_slug,
          updated_at = now()
      where id = v_mod.id;
    end;

    update public.mod_requests
    set status = 'auto_applied',
        verified_at = now(),
        applied_at = now(),
        verified_chat_sender = left(trim(coalesce(p_chat_sender, '')), 64),
        verified_message_id = left(trim(coalesce(p_chat_message_id, '')), 80),
        extracted_img_url = coalesce(nullif(v_next_img, ''), extracted_img_url),
        extracted_banner_url = coalesce(nullif(v_next_banner, ''), extracted_banner_url),
        updated_at = now()
    where id = v_req.id;

    insert into public.audit_logs (actor_name, action, details)
    values (
      v_mod.name,
      'تعديل فوري موثق عبر شات Kick',
      jsonb_build_object(
        'type', v_req.request_type,
        'kick_sender', p_chat_sender,
        'code', v_req.verify_code,
        'categories', v_next_cats
      )
    );

    return jsonb_build_object(
      'ok', true,
      'applied', true,
      'status', 'auto_applied',
      'mod_id', v_mod.id,
      'mod_name', v_mod.name,
      'mod_slug', v_next_slug
    );
  else
    -- 'add' request: verified owner -> goes to Admin 'pending' queue (NEVER auto-added without admin review!)
    update public.mod_requests
    set status = 'pending',
        verified_at = now(),
        verified_chat_sender = left(trim(coalesce(p_chat_sender, '')), 64),
        verified_message_id = left(trim(coalesce(p_chat_message_id, '')), 80),
        extracted_img_url = coalesce(nullif(trim(p_kick_img), ''), extracted_img_url),
        extracted_banner_url = coalesce(nullif(trim(p_kick_banner), ''), extracted_banner_url),
        updated_at = now()
    where id = v_req.id;

    return jsonb_build_object(
      'ok', true,
      'applied', false,
      'status', 'pending',
      'mod_name', v_req.name
    );
  end if;
end;
$$;

create or replace function public.cancel_my_mod_request(
  p_request_id uuid,
  p_requester_token text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mod_requests
  set status = 'rejected',
      reject_reason = 'تم إلغاء الطلب من المستخدم',
      updated_at = now()
  where id = p_request_id
    and requester_token = trim(coalesce(p_requester_token, ''))
    and status = 'awaiting_verification';
end;
$$;

create or replace function public.get_my_rejected_mod_notification(
  p_voter_token text,
  p_session_secret text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tok text := trim(coalesce(p_voter_token, ''));
  v_sec text := trim(coalesce(p_session_secret, ''));
  v_acc record;
  v_req record;
begin
  if not public.is_registered_voter(v_tok) then
    return null;
  end if;

  select * into v_acc from public.voter_sessions where voter_token = v_tok;
  if not found then
    return null;
  end if;
  if length(coalesce(v_acc.session_secret, '')) >= 16 and v_acc.session_secret <> v_sec then
    return null;
  end if;

  select * into v_req
  from public.mod_requests
  where requester_token = v_tok
    and status = 'rejected'
    and rejection_seen_at is null
    and coalesce(reject_reason, '') not in ('تم استبداله بطلب جديد', 'تم إلغاء الطلب من المستخدم')
  order by updated_at desc, created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  -- Consume once atomically across all prior rejected requests for this user so it shows ONLY ONCE
  update public.mod_requests
  set rejection_seen_at = now()
  where requester_token = v_tok
    and status = 'rejected'
    and rejection_seen_at is null;

  return jsonb_build_object(
    'id', v_req.id,
    'request_type', v_req.request_type,
    'mod_name', coalesce(nullif(v_req.target_mod_name, ''), v_req.name),
    'streamer_name', coalesce(v_req.streamer_name, ''),
    'reject_reason', coalesce(nullif(trim(v_req.reject_reason), ''), 'مرفوض من الإدارة'),
    'updated_at', v_req.updated_at,
    'created_at', v_req.created_at
  );
end;
$$;

create or replace function public.dismiss_my_rejected_mod_notification(
  p_voter_token text,
  p_session_secret text default '',
  p_request_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tok text := trim(coalesce(p_voter_token, ''));
  v_sec text := trim(coalesce(p_session_secret, ''));
  v_acc record;
begin
  if length(v_tok) < 24 then
    return;
  end if;

  select * into v_acc from public.voter_sessions where voter_token = v_tok;
  if not found then
    return;
  end if;
  if length(coalesce(v_acc.session_secret, '')) >= 16 and v_acc.session_secret <> v_sec then
    return;
  end if;

  update public.mod_requests
  set rejection_seen_at = now()
  where requester_token = v_tok
    and status = 'rejected'
    and (p_request_id is null or id = p_request_id);
end;
$$;

-- N3. Save Per-Award & Global Mod Ordering (requires 'ord' or 'mods')
create or replace function public.save_category_mod_order(
  p_category_id int,
  p_mod_ids int[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idx int;
  v_id int;
begin
  if not (public.has_admin_section(auth.uid(), 'ord') or public.has_admin_section(auth.uid(), 'mods')) then
    raise exception 'forbidden';
  end if;
  if p_category_id < 0 or p_category_id > 9 then
    raise exception 'invalid_category';
  end if;

  if p_mod_ids is not null then
    for v_idx in 1..coalesce(array_length(p_mod_ids, 1), 0) loop
      v_id := p_mod_ids[v_idx];
      update public.mods
      set category_orders = jsonb_set(coalesce(category_orders, '{}'::jsonb), array[p_category_id::text], to_jsonb(v_idx), true),
          updated_at = now()
      where id = v_id;
    end loop;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.save_global_mod_order(
  p_mod_ids int[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idx int;
  v_id int;
begin
  if not (public.has_admin_section(auth.uid(), 'ord') or public.has_admin_section(auth.uid(), 'mods')) then
    raise exception 'forbidden';
  end if;

  if p_mod_ids is not null then
    for v_idx in 1..coalesce(array_length(p_mod_ids, 1), 0) loop
      v_id := p_mod_ids[v_idx];
      update public.mods
      set sort_order = v_idx,
          updated_at = now()
      where id = v_id;
    end loop;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- N4. Direct Staff Creation, Confirmation & Deletion Helpers (requires 'acc')
create extension if not exists pgcrypto with schema extensions;

create or replace function public.create_staff_user_by_admin(
  p_email text,
  p_password text,
  p_display_name text,
  p_role_label text default 'مشرف',
  p_is_super_admin boolean default false,
  p_allowed_sections text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := left(trim(coalesce(p_display_name, '')), 40);
  v_role text := coalesce(nullif(left(trim(coalesce(p_role_label, '')), 40), ''), 'مشرف');
  v_caller_super boolean := public.is_super_admin(auth.uid());
  v_make_super boolean := coalesce(p_is_super_admin, false) and v_caller_super;
  v_allowed text[] := array['home','res','mods','ord','req','sup','vot','str','win','msg','usr','acc','log','ctl'];
  v_sections text[];
  v_user_id uuid := gen_random_uuid();
begin
  if not public.has_admin_section(auth.uid(), 'acc') then
    raise exception 'forbidden';
  end if;

  if v_email = '' or v_email !~ '^\S+@\S+\.\S+$' then
    raise exception 'invalid_email';
  end if;
  if coalesce(char_length(p_password), 0) < 8 then
    raise exception 'weak_password';
  end if;
  if v_name = '' then
    raise exception 'invalid_name';
  end if;

  if v_make_super then
    v_sections := v_allowed;
  else
    select coalesce(array_agg(s), '{}') into v_sections
    from unnest(coalesce(p_allowed_sections, '{}')) as s
    where s = any(v_allowed)
      and (v_caller_super or (s <> 'acc' and s <> 'ctl'));
    if coalesce(array_length(v_sections, 1), 0) = 0 then
      raise exception 'no_sections_selected';
    end if;
  end if;

  if exists (select 1 from public.admin_users where lower(email) = v_email) then
    raise exception 'email_already_exists';
  end if;

  begin
    if exists (select 1 from auth.users where lower(email) = v_email) then
      raise exception 'email_already_exists';
    end if;

    insert into auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      is_sso_user,
      created_at,
      updated_at
    )
    values (
      v_user_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(p_password, extensions.gen_salt('bf')),
      now(),
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('display_name', v_name),
      false,
      now(),
      now()
    );

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      gen_random_uuid(),
      v_user_id,
      v_user_id::text,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', v_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  exception
    when insufficient_privilege then
      return jsonb_build_object('ok', false, 'reason', 'insufficient_privilege');
    when unique_violation then
      raise exception 'email_already_exists';
  end;

  insert into public.admin_users (
    user_id,
    email,
    display_name,
    role_label,
    is_super_admin,
    allowed_sections,
    is_active
  )
  values (
    v_user_id,
    v_email,
    v_name,
    v_role,
    v_make_super,
    v_sections,
    true
  );

  return jsonb_build_object('ok', true, 'user_id', v_user_id, 'confirmed', true);
end;
$$;

create or replace function public.confirm_staff_user_by_admin(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_super boolean := false;
begin
  if not public.has_admin_section(auth.uid(), 'acc') then
    raise exception 'forbidden';
  end if;

  select is_super_admin into v_is_super from public.admin_users where user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'confirmed', false);
  end if;

  if v_is_super and not public.is_super_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;

  begin
    update auth.users
    set email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = p_user_id;
    return jsonb_build_object('ok', true, 'confirmed', true);
  exception when insufficient_privilege then
    return jsonb_build_object('ok', true, 'confirmed', false);
  end;
end;
$$;

create or replace function public.delete_staff_user_by_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_super boolean := false;
begin
  if p_user_id = auth.uid() then
    raise exception 'cannot_delete_self';
  end if;
  if not public.has_admin_section(auth.uid(), 'acc') then
    raise exception 'forbidden';
  end if;

  select is_super_admin into v_is_super from public.admin_users where user_id = p_user_id;
  if v_is_super and not public.is_super_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;

  delete from public.admin_users where user_id = p_user_id;
  begin
    delete from auth.users where id = p_user_id;
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

-- N. User Accounts & Network/IP Banning (requires 'usr')
create or replace function public.get_admin_user_accounts()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_accounts jsonb;
  v_bans jsonb;
begin
  if not public.has_admin_section(auth.uid(), 'usr') then
    raise exception 'forbidden';
  end if;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_accounts
  from (
    select
      vs.voter_token,
      vs.voter_name,
      vs.username_norm,
      (vs.password_hash is not null) as has_password,
      vs.status,
      vs.ban_reason,
      vs.last_ip,
      vs.known_ips,
      vs.user_agent,
      vs.session_version,
      vs.created_at,
      vs.last_seen_at,
      vs.banned_at,
      exists(select 1 from public.streamer_weights sw where sw.voter_token = vs.voter_token and sw.weight = 5) as is_streamer,
      (select count(*)::int from public.votes v where v.voter_token = vs.voter_token) as votes_count,
      (select count(*)::int from public.support_tickets st where st.requester_token = vs.voter_token) as tickets_count,
      (select count(*)::int from public.mod_requests mr where mr.requester_token = vs.voter_token) as requests_count
    from public.voter_sessions vs
    order by
      case vs.status when 'blocked' then 0 when 'suspended' then 1 else 2 end,
      vs.last_seen_at desc
  ) t;

  select coalesce(jsonb_agg(row_to_json(b) order by b.created_at desc), '[]'::jsonb) into v_bans
  from public.banned_ips b;

  return jsonb_build_object(
    'accounts', v_accounts,
    'banned_ips', v_bans,
    'caller_ip', public.get_client_ip()
  );
end;
$$;

create or replace function public.admin_manage_voter_account(
  p_voter_token text,
  p_action text,
  p_reason text default '',
  p_delete_votes boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_token text := trim(coalesce(p_voter_token, ''));
  v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not public.has_admin_section(auth.uid(), 'usr') then
    raise exception 'forbidden';
  end if;

  if p_action = 'suspend' then
    update public.voter_sessions
    set status = 'suspended',
        ban_reason = v_reason,
        banned_at = now(),
        banned_by = auth.uid(),
        session_version = session_version + 1,
        session_secret = encode(gen_random_bytes(32), 'hex')
    where voter_token = v_clean_token;
  elsif p_action = 'block' then
    update public.voter_sessions
    set status = 'blocked',
        ban_reason = v_reason,
        banned_at = now(),
        banned_by = auth.uid(),
        session_version = session_version + 1,
        session_secret = encode(gen_random_bytes(32), 'hex')
    where voter_token = v_clean_token;
  elsif p_action = 'activate' then
    update public.voter_sessions
    set status = 'active',
        ban_reason = '',
        banned_at = null,
        banned_by = null
    where voter_token = v_clean_token;
  elsif p_action = 'revoke_sessions' then
    update public.voter_sessions
    set session_version = session_version + 1,
        session_secret = encode(gen_random_bytes(32), 'hex')
    where voter_token = v_clean_token;
  elsif p_action = 'delete' then
    if p_delete_votes then
      delete from public.votes where voter_token = v_clean_token;
      delete from public.streamer_weights where voter_token = v_clean_token;
    end if;
    delete from public.admin_messages where recipient_token = v_clean_token;
    delete from public.voter_sessions where voter_token = v_clean_token;
  else
    raise exception 'invalid_action';
  end if;

  if p_delete_votes and p_action in ('suspend', 'block') then
    delete from public.votes where voter_token = v_clean_token;
    delete from public.streamer_weights where voter_token = v_clean_token;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_ban_ip(
  p_ip_or_cidr text,
  p_scope text default 'single',
  p_reason text default '',
  p_voter_token text default '',
  p_voter_name text default '',
  p_block_account boolean default true,
  p_delete_votes boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cidr text;
  v_admin_name text;
  v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_token text := trim(coalesce(p_voter_token, ''));
begin
  if not public.has_admin_section(auth.uid(), 'usr') then
    raise exception 'forbidden';
  end if;

  v_cidr := public.ip_to_cidr(p_ip_or_cidr, p_scope);
  if v_cidr = '' then
    raise exception 'invalid_ip';
  end if;

  select display_name into v_admin_name from public.admin_users where user_id = auth.uid();

  insert into public.banned_ips (cidr, ip_display, reason, target_voter_token, target_voter_name, banned_by, banned_by_name)
  values (
    v_cidr,
    trim(p_ip_or_cidr) || (case when p_scope = 'network' then ' (شبكة كاملة)' else '' end),
    v_reason,
    v_token,
    left(trim(coalesce(p_voter_name, '')), 40),
    auth.uid(),
    coalesce(v_admin_name, '')
  )
  on conflict (cidr) do update
  set reason = case when excluded.reason <> '' then excluded.reason else public.banned_ips.reason end,
      target_voter_token = case when excluded.target_voter_token <> '' then excluded.target_voter_token else public.banned_ips.target_voter_token end,
      target_voter_name = case when excluded.target_voter_name <> '' then excluded.target_voter_name else public.banned_ips.target_voter_name end;

  if v_token <> '' and p_block_account then
    update public.voter_sessions
    set status = 'blocked',
        ban_reason = coalesce(nullif(v_reason, ''), 'تم حظر الإنترنت والحساب من الإدارة'),
        banned_at = now(),
        banned_by = auth.uid(),
        session_version = session_version + 1,
        session_secret = encode(gen_random_bytes(32), 'hex')
    where voter_token = v_token;
  end if;

  if v_token <> '' and p_delete_votes then
    delete from public.votes where voter_token = v_token;
    delete from public.streamer_weights where voter_token = v_token;
  end if;

  return jsonb_build_object('ok', true, 'cidr', v_cidr);
end;
$$;

create or replace function public.admin_ban_account_network(
  p_voter_token text,
  p_scope text default 'network',
  p_reason text default '',
  p_block_account boolean default true,
  p_delete_votes boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text := trim(coalesce(p_voter_token, ''));
  v_acc record;
  v_ip text;
  v_cidr text;
  v_count int := 0;
  v_admin_name text;
  v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not public.has_admin_section(auth.uid(), 'usr') then
    raise exception 'forbidden';
  end if;

  select * into v_acc from public.voter_sessions where voter_token = v_token;
  if not found then
    raise exception 'not_found';
  end if;

  select display_name into v_admin_name from public.admin_users where user_id = auth.uid();

  for v_ip in (
    select distinct x from unnest(array_append(coalesce(v_acc.known_ips, '{}'), v_acc.last_ip)) as x
    where trim(coalesce(x, '')) <> ''
  ) loop
    v_cidr := public.ip_to_cidr(v_ip, p_scope);
    if v_cidr <> '' then
      insert into public.banned_ips (cidr, ip_display, reason, target_voter_token, target_voter_name, banned_by, banned_by_name)
      values (
        v_cidr,
        v_ip || (case when p_scope = 'network' then ' (شبكة كاملة)' else '' end),
        v_reason,
        v_token,
        v_acc.voter_name,
        auth.uid(),
        coalesce(v_admin_name, '')
      )
      on conflict (cidr) do update
      set reason = case when excluded.reason <> '' then excluded.reason else public.banned_ips.reason end;
      v_count := v_count + 1;
    end if;
  end loop;

  if p_block_account then
    update public.voter_sessions
    set status = 'blocked',
        ban_reason = coalesce(nullif(v_reason, ''), 'تم حظر الإنترنت والحساب بالكامل'),
        banned_at = now(),
        banned_by = auth.uid(),
        session_version = session_version + 1,
        session_secret = encode(gen_random_bytes(32), 'hex')
    where voter_token = v_token;
  end if;

  if p_delete_votes then
    delete from public.votes where voter_token = v_token;
    delete from public.streamer_weights where voter_token = v_token;
  end if;

  return jsonb_build_object('ok', true, 'banned_count', v_count);
end;
$$;

create or replace function public.admin_unban_ip(p_ban_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_section(auth.uid(), 'usr') then
    raise exception 'forbidden';
  end if;
  delete from public.banned_ips where id = p_ban_id;
end;
$$;

-- Backfill any pre-existing votes into voter_sessions safely
insert into public.voter_sessions (voter_token, voter_name, last_seen_at)
select v.voter_token, max(v.voter_name), max(v.created_at)
from public.votes v
where length(trim(v.voter_token)) >= 24
  and not exists (select 1 from public.voter_sessions vs where vs.voter_token = v.voter_token)
group by v.voter_token
having length(trim(max(v.voter_name))) between 2 and 40
on conflict (voter_token) do nothing;

-- Grant execute permissions cleanly
revoke all on function public.get_client_ip() from public;
revoke all on function public.is_client_ip_banned(text) from public;
grant execute on function public.is_client_ip_banned(text) to anon, authenticated;
revoke all on function public.get_ip_ban_reason(text) from public;

revoke all on function public.check_access_gate() from public;
grant execute on function public.check_access_gate() to anon, authenticated;

revoke all on function public.register_voter_by_name(text, text, text) from public;
grant execute on function public.register_voter_by_name(text, text, text) to anon, authenticated;

revoke all on function public.register_voter_account(text, text, text) from public;
grant execute on function public.register_voter_account(text, text, text) to anon, authenticated;

revoke all on function public.login_voter_account(text, text, text) from public;
grant execute on function public.login_voter_account(text, text, text) to anon, authenticated;

revoke all on function public.verify_voter_session(text, text, text) from public;
grant execute on function public.verify_voter_session(text, text, text) to anon, authenticated;

revoke all on function public.set_voter_password(text, text, text, text) from public;
grant execute on function public.set_voter_password(text, text, text, text) to anon, authenticated;

revoke all on function public.is_registered_voter(text) from public;
grant execute on function public.is_registered_voter(text) to anon, authenticated;

revoke all on function public.cast_vote(text, text, int, int, text) from public;
grant execute on function public.cast_vote(text, text, int, int, text) to anon, authenticated;

revoke all on function public.get_my_picks(text, text) from public;
grant execute on function public.get_my_picks(text, text) to anon, authenticated;

revoke all on function public.get_my_messages(text, text) from public;
grant execute on function public.get_my_messages(text, text) to anon, authenticated;

revoke all on function public.create_mod_request_with_verification(text, text, int, text, text, text, text, text, text, text, text, int[], text, text) from public;
grant execute on function public.create_mod_request_with_verification(text, text, int, text, text, text, text, text, text, text, text, int[], text, text) to anon, authenticated;

revoke all on function public.get_my_pending_mod_request(text, uuid) from public;
grant execute on function public.get_my_pending_mod_request(text, uuid) to anon, authenticated;

revoke all on function public.verify_and_finalize_mod_request(uuid, text, text, text, text, timestamptz, text, text) from public;
grant execute on function public.verify_and_finalize_mod_request(uuid, text, text, text, text, timestamptz, text, text) to anon, authenticated;

revoke all on function public.cancel_my_mod_request(uuid, text) from public;
grant execute on function public.cancel_my_mod_request(uuid, text) to anon, authenticated;

revoke all on function public.get_my_rejected_mod_notification(text, text) from public;
grant execute on function public.get_my_rejected_mod_notification(text, text) to anon, authenticated;

revoke all on function public.dismiss_my_rejected_mod_notification(text, text, uuid) from public;
grant execute on function public.dismiss_my_rejected_mod_notification(text, text, uuid) to anon, authenticated;

revoke all on function public.get_admin_user_accounts() from public;
grant execute on function public.get_admin_user_accounts() to authenticated;

revoke all on function public.admin_manage_voter_account(text, text, text, boolean) from public;
grant execute on function public.admin_manage_voter_account(text, text, text, boolean) to authenticated;

revoke all on function public.admin_ban_ip(text, text, text, text, text, boolean, boolean) from public;
grant execute on function public.admin_ban_ip(text, text, text, text, text, boolean, boolean) to authenticated;

revoke all on function public.admin_ban_account_network(text, text, text, boolean, boolean) from public;
grant execute on function public.admin_ban_account_network(text, text, text, boolean, boolean) to authenticated;

revoke all on function public.admin_unban_ip(uuid) from public;
grant execute on function public.admin_unban_ip(uuid) to authenticated;

revoke all on function public.get_public_winners() from public;
grant execute on function public.get_public_winners() to anon, authenticated;

revoke all on function public.get_public_show_data() from public;
grant execute on function public.get_public_show_data() to anon, authenticated;

revoke all on function public.get_my_admin_profile() from public;
grant execute on function public.get_my_admin_profile() to authenticated;

revoke all on function public.get_admin_overview() from public;
grant execute on function public.get_admin_overview() to authenticated;

revoke all on function public.get_admin_results() from public;
grant execute on function public.get_admin_results() to authenticated;

revoke all on function public.get_admin_voters() from public;
grant execute on function public.get_admin_voters() to authenticated;

revoke all on function public.get_admin_streamers() from public;
grant execute on function public.get_admin_streamers() to authenticated;

revoke all on function public.get_message_recipients() from public;
grant execute on function public.get_message_recipients() to authenticated;

revoke all on function public.delete_voter_votes(text) from public;
grant execute on function public.delete_voter_votes(text) to authenticated;

revoke all on function public.wipe_all_votes() from public;
grant execute on function public.wipe_all_votes() to authenticated;

revoke all on function public.export_votes_for_ctl() from public;
grant execute on function public.export_votes_for_ctl() to authenticated;

revoke all on function public.save_category_mod_order(int, int[]) from public;
grant execute on function public.save_category_mod_order(int, int[]) to authenticated;

revoke all on function public.save_global_mod_order(int[]) from public;
grant execute on function public.save_global_mod_order(int[]) to authenticated;

revoke all on function public.create_staff_user_by_admin(text, text, text, text, boolean, text[]) from public;
grant execute on function public.create_staff_user_by_admin(text, text, text, text, boolean, text[]) to authenticated;

revoke all on function public.confirm_staff_user_by_admin(uuid) from public;
grant execute on function public.confirm_staff_user_by_admin(uuid) to authenticated;

revoke all on function public.delete_staff_user_by_admin(uuid) from public;
grant execute on function public.delete_staff_user_by_admin(uuid) to authenticated;

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';

-- Enable live Realtime broadcast on app_settings for instant winner reveal
do $$
begin
  alter publication supabase_realtime add table public.app_settings;
exception
  when duplicate_object then null;
  when others then null;
end $$;

-- ============================================================================
-- Supabase Storage Bucket & Policies for X Extracted Avatars/Banners & Uploads
-- ============================================================================
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'mod-media',
    'mod-media',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
  )
  on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

  drop policy if exists "mod_media_public_read" on storage.objects;
  create policy "mod_media_public_read" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'mod-media');

  -- Public requesters can ONLY upload into requests/ folder (for pre-extracted X avatar/banner)
  drop policy if exists "mod_media_anon_request_upload" on storage.objects;
  create policy "mod_media_anon_request_upload" on storage.objects
    for insert to anon, authenticated
    with check (
      bucket_id = 'mod-media'
      and (storage.foldername(name))[1] = 'requests'
    );

  -- Admins with 'mods' or 'req' can manage files in mods/ and requests/
  drop policy if exists "mod_media_admin_write" on storage.objects;
  create policy "mod_media_admin_write" on storage.objects
    for all to authenticated
    using (
      bucket_id = 'mod-media'
      and (public.has_admin_section(auth.uid(), 'mods') or public.has_admin_section(auth.uid(), 'req'))
    )
    with check (
      bucket_id = 'mod-media'
      and (public.has_admin_section(auth.uid(), 'mods') or public.has_admin_section(auth.uid(), 'req'))
    );
exception
  when insufficient_privilege then
    raise notice 'Storage policies require Storage UI or owner role; configure mod-media policies in Storage -> Policies if needed.';
end $$;

-- ============================================================================
-- SEED: All 30 Real Level One Moderators (with real Kick avatars & banners)
-- ============================================================================
insert into public.mods (name, slug, color, kick, x_handle, discord, avatar_source, img_url, banner_url, categories, is_hidden, sort_order)
values
  ('Reem_qx', 'reem_qx', '#ffc21a', 'Reem_qx', '', '', 'kick',
   'https://files.kick.com/images/user/31223306/profile_image/conversion/1f4815df-c305-4b8b-999c-86415898f7a8-fullsize.webp',
   'https://files.kick.com/images/channel/30176228/banner_image/438d96b2-8ee5-4d98-8a32-4bf10f651359.webp',
   array[0,2,5,7,9], false, 1),
  ('ARWAL', 'arwal', '#ff4d7d', 'ARWAL', '', '', 'kick',
   'https://files.kick.com/images/user/2062862/profile_image/conversion/b50509db-e80b-47a8-9777-ee5a9318e7a1-fullsize.webp',
   'https://files.kick.com/images/channel/2009323/banner_image/ba7f0c31-d0e8-4234-a0d4-528c7dc835f5',
   array[0,2,8], false, 2),
  ('Wjdan3', 'wjdan3', '#a866ff', 'Wjdan3', '', '', 'kick',
   'https://files.kick.com/images/user/26510948/profile_image/conversion/8edbec34-7434-45c7-ac41-a2147fc35684-fullsize.webp',
   'https://files.kick.com/images/channel/25497424/banner_image/4bd5cfe1-3890-4999-8920-1b8848730fa1.webp',
   array[0,7,9], false, 3),
  ('A7MEDO', 'a7medo', '#53fc18', 'A7MEDO', '', '', 'kick',
   'https://files.kick.com/images/user/6449278/profile_image/conversion/1f3d2f8a-8a7a-4b7b-9495-621115c85071-fullsize.webp',
   'https://files.kick.com/images/channel/6355992/banner_image/aff8786a-a138-4071-a134-bc469cf09403',
   array[0,5,7,9], false, 4),
  ('2Nelly', '2nelly', '#2fd6c8', '2Nelly', '', '', 'kick',
   'https://files.kick.com/images/user/19326747/profile_image/conversion/a6bb9a2c-d9e7-4ef6-9935-c8ea61747e6e-fullsize.webp',
   'https://files.kick.com/images/channel/18363751/banner_image/bd1c123a-88e7-46d6-8b1b-8bf056507933.webp',
   array[0], false, 5),
  ('Shatha_20', 'shatha-20', '#ff6a13', 'shatha-20', '', '', 'kick',
   'https://files.kick.com/images/user/19004588/profile_image/conversion/07b4bcdf-5568-4892-a1f4-0a96bac7c534-fullsize.webp',
   'https://files.kick.com/images/channel/18046941/banner_image/default-banner-2.jpg',
   array[0,2,6], false, 6),
  ('M0ataz', 'm0ataz', '#3aa0ff', 'M0ataz', '', '', 'kick',
   'https://files.kick.com/images/user/5873754/profile_image/conversion/ff7ec327-139a-46ae-845f-7cfc33542021-fullsize.webp',
   'https://files.kick.com/images/channel/5781324/banner_image/fce5576e-a18a-4060-9317-38d382f47fac',
   array[0,1,5,7,9], false, 7),
  ('7YARAll', '7yarall', '#2fd6c8', '7YARAll', '', '', 'kick',
   'https://files.kick.com/images/user/37363145/profile_image/conversion/d99f57e1-7272-4e32-bbb1-1ec677284290-fullsize.webp',
   'https://files.kick.com/images/channel/36292450/banner_image/6a0b39b2-5c2a-4b1a-ae49-15f40a4c9deb.webp',
   array[1,7,9], false, 8),
  ('Jida_4', 'jida-4', '#ff4d7d', 'jida-4', '', '', 'kick',
   'https://files.kick.com/images/user/29855211/profile_image/conversion/5c10b3e4-d5ee-4877-b3f7-7f90248d692b-fullsize.webp',
   'https://files.kick.com/images/channel/28816719/banner_image/78e3195f-52e4-4816-82b4-b1ce92195a25',
   array[1,2,4,6], false, 9),
  ('1Elan', '1elan', '#ffd23f', '1Elan', '', '', 'kick',
   'https://files.kick.com/images/user/30113088/profile_image/conversion/d1bb8a9b-bbc4-4c30-ab73-145fee8e6967-fullsize.webp',
   'https://files.kick.com/images/channel/29072847/banner_image/737aad10-95aa-43e2-8e70-7b2d8f93e2f3',
   array[1,4,9], false, 10),
  ('Awash7', 'awash7', '#22c16b', 'Awash7', '', '', 'kick',
   'https://files.kick.com/images/user/18993042/profile_image/conversion/0076a45b-ea59-4499-bab0-8d3089f7cf98-fullsize.webp',
   'https://files.kick.com/images/channel/18035488/banner_image/90985fa7-567f-4737-b146-f6c3fe0ffa67.webp',
   array[1], false, 11),
  ('ihussa1', 'ihussa1', '#ff7a1a', 'ihussa1', '', '', 'kick',
   'https://files.kick.com/images/user/19535750/profile_image/conversion/537ca577-f010-486b-8b7b-5a1073be0591-fullsize.webp',
   'https://files.kick.com/images/channel/18570210/banner_image/685b4791-e084-43f1-9304-88efe76e4253.webp',
   array[1,7], false, 12),
  ('llinay', 'llinay', '#b9c2d0', 'llinay', '', '', 'kick',
   'https://files.kick.com/images/user/52612635/profile_image/conversion/1a55d4c9-9b1f-4421-a94e-d5654aaff695-fullsize.webp',
   'https://files.kick.com/images/channel/51491563/banner_image/cff26a4e-0d13-4b82-a984-9a05bc35a70b',
   array[1,4,5], false, 13),
  ('iShi5ah', 'ishi5ah', '#e85bff', 'iShi5ah', '', '', 'kick',
   'https://files.kick.com/images/user/7006388/profile_image/conversion/878146e1-def5-4ed7-aea4-14f727e862c6-fullsize.webp',
   'https://files.kick.com/images/channel/6911982/banner_image/29579a48-5e64-49de-8766-276631d1a806',
   array[2], false, 14),
  ('7iblueFa', '7ibluefa', '#3aa0ff', '7iblueFa', '', '', 'kick',
   'https://files.kick.com/images/user/71871952/profile_image/conversion/b48b76b9-7f85-444e-9178-bb41745c43ca-fullsize.webp',
   'https://files.kick.com/images/channel/70704605/banner_image/25c4c27a-6cc7-4a14-8449-759b3f445576',
   array[2,6], false, 15),
  ('Wajd', 'wajd', '#ff4d7d', 'Wajd', '', '', 'kick',
   'https://files.kick.com/images/user/5818032/profile_image/conversion/a092bea9-ef2a-4fb3-b39d-f17cb567e45c-fullsize.webp',
   'https://files.kick.com/images/channel/5725668/banner_image/5f6c38f2-7ef6-4e04-9c7b-cb2c6bd227c9.webp',
   array[2,8], false, 16),
  ('vrahafq8', 'vrahafq8', '#9be22d', 'vrahafq8', '', '', 'kick',
   'https://files.kick.com/images/user/18997046/profile_image/conversion/d6f16240-6e7b-4d2c-834a-671a7c9c1371-fullsize.webp',
   'https://files.kick.com/images/channel/18039436/banner_image/3ef10556-80d5-45b6-af0d-2d9d99c0dd62',
   array[3,6], false, 17),
  ('IIKAMI', 'iikami', '#22c16b', 'IIKAMI', '', '', 'kick',
   'https://files.kick.com/images/user/95605994/profile_image/conversion/66a971e1-f775-46f3-9b3a-2940c0e582ad-fullsize.webp',
   'https://files.kick.com/images/channel/94393927/banner_image/57d9de96-2021-4f77-a086-fda0bd34994a.webp',
   array[3,8], false, 18),
  ('2Yaseer', '2yaseer', '#ff6a13', '2Yaseer', '', '', 'kick',
   'https://files.kick.com/images/user/35449542/profile_image/conversion/53ee71a5-b88b-4e35-8688-0f334f337e9e-fullsize.webp',
   'https://files.kick.com/images/channel/34385006/banner_image/6620fa5e-eff6-4d16-9365-0f6e85e84a58',
   array[3,7], false, 19),
  ('vghala1', 'vghala1', '#9be22d', 'vghala1', '', '', 'kick',
   'https://files.kick.com/images/user/32123348/profile_image/conversion/12f2aea0-5caa-4d01-abab-3874d2d22d60-fullsize.webp',
   'https://files.kick.com/images/channel/31072104/banner_image/24087984-d93d-4a13-a66e-ac33b58aadaa',
   array[3], false, 20),
  ('7rema', '7rema', '#53fc18', '7rema', '', '', 'kick',
   'https://files.kick.com/images/user/6006083/profile_image/conversion/42789cc1-6057-45fd-a709-fc8dd3d1fee6-fullsize.webp',
   'https://files.kick.com/images/channel/5913396/banner_image/10dfe465-3c72-4158-a29d-56067564e66d',
   array[3,4,8], false, 21),
  ('ab1rar', 'ab1rar', '#2fd6c8', 'ab1rar', '', '', 'kick',
   'https://files.kick.com/images/user/103071835/profile_image/conversion/d9bc7a80-87ef-4afa-90f9-7c5381436704-fullsize.webp',
   'https://files.kick.com/images/channel/101846530/banner_image/ad0dd3c3-a99b-4a7e-a019-954e2ff24dd4',
   array[3,8], false, 22),
  ('Alghamdiz', 'alghamdiz', '#ffc21a', 'Alghamdiz', '', '', 'kick',
   'https://files.kick.com/images/user/7258034/profile_image/conversion/523df7b3-975e-409b-8193-565ba18af11f-fullsize.webp',
   'https://files.kick.com/images/channel/7163198/banner_image/8d1224a0-bef1-46dd-a0d3-2010b29ebe78',
   array[3], false, 23),
  ('MIROtmnaa', 'mirotmnaa', '#a866ff', 'MIROtmnaa', '', '', 'kick',
   'https://files.kick.com/images/user/23154303/profile_image/conversion/ed2540c0-b828-4ea3-a1f4-fbdaa97c075c-fullsize.webp',
   'https://files.kick.com/images/channel/22157813/banner_image/f7df576f-097a-4585-bf42-a9c7db152986.webp',
   array[4,6,9], false, 24),
  ('Rawah515', 'rawah515', '#3aa0ff', 'Rawah515', '', '', 'kick',
   'https://files.kick.com/images/user/38691571/profile_image/conversion/fd913732-0f1a-4d7c-ab5b-8f41e8f1fc7f-fullsize.webp',
   'https://files.kick.com/images/channel/37616297/banner_image/65ea1675-35b5-41ce-9c75-1fabbfd4dc15.webp',
   array[4], false, 25),
  ('Ghadi_095k', 'ghadi-095k', '#b9c2d0', 'ghadi-095k', '', '', 'kick',
   'https://files.kick.com/images/user/27092208/profile_image/conversion/2244888b-8e79-41d9-9faf-8e0ee2e6fa6f-fullsize.webp',
   'https://files.kick.com/images/channel/26074159/banner_image/d002c3d4-d76e-467f-81d6-e9bd6a84cafc.webp',
   array[4,5], false, 26),
  ('IR0SE', 'ir0se', '#ff5a7a', 'IR0SE', '', '', 'kick',
   'https://files.kick.com/images/user/37902834/profile_image/conversion/573537bf-21c9-4ed4-a1b1-f475d0d806ef-fullsize.webp',
   'https://files.kick.com/images/channel/36830276/banner_image/0fa21ce2-6996-449c-b0ba-fc2e24ff63bd',
   array[5], false, 27),
  ('iWASAYEF', 'iwasayef', '#a866ff', 'iWASAYEF', '', '', 'kick',
   'https://files.kick.com/images/user/19513216/profile_image/conversion/d1b72d1f-a6e0-4a95-ae28-b6d1180e4921-fullsize.webp',
   'https://files.kick.com/images/channel/18547828/banner_image/fc56b5c5-2fdd-4d5c-9f1b-b4562d3e9167',
   array[6], false, 28),
  ('hala_af19', 'hala_af19', '#22c16b', 'hala_af19', '', '', 'kick',
   'https://files.kick.com/images/user/19017844/profile_image/conversion/3439b8b0-bf82-4825-a1c7-159e7b494a4e-fullsize.webp',
   'https://files.kick.com/images/channel/18060064/banner_image/38e520b8-bd0e-466d-981e-da8cb0f5aa58.webp',
   array[8], false, 29),
  ('lyoonne', 'lyoonne', '#e85bff', 'lyoonne', '', '', 'kick',
   'https://files.kick.com/images/user/104160941/profile_image/conversion/cd44fa4e-365b-489b-9949-81a06bfc8d0d-fullsize.webp',
   'https://files.kick.com/images/channel/102934133/banner_image/eae21ab9-af6c-43d2-8904-8bf0e63259f5.webp',
   array[8], false, 30),
  ('IIIBADR', 'iiibadr', '#ff6a13', 'iiiBADR', '1libadr', '', 'x',
   '/thrones/badr-x-avatar.jpg',
   '/thrones/badr-x-banner.jpg',
   array[5], false, 54),
  ('Abdallah Alotaibi', 'iabo3tab', '#ff6a13', '', 'iAbo3tab', '', 'x',
   '/thrones/abdallah-avatar.jpg',
   '/thrones/abdallah-banner.jpg',
   array[5], false, 55)
on conflict (name) do update set
  slug = excluded.slug,
  kick = excluded.kick,
  img_url = case when public.mods.img_url = '' then excluded.img_url else public.mods.img_url end,
  banner_url = case when public.mods.banner_url = '' then excluded.banner_url else public.mods.banner_url end,
  categories = excluded.categories,
  sort_order = excluded.sort_order;

-- ============================================================================
-- BOOTSTRAP YOUR FIRST SUPER ADMIN:
-- 1) Create a user in Supabase Dashboard -> Authentication -> Users -> Add user
-- 2) Replace 'admin@levelone.gg' below with your email and run this snippet:
-- ============================================================================
/*
insert into public.admin_users (
  user_id, email, display_name, role_label, is_super_admin, allowed_sections, is_active
)
select
  id,
  email,
  'المدير العام',
  '👑 مدير عام',
  true,
  array['home','res','mods','ord','req','sup','vot','str','win','msg','usr','acc','log','ctl'],
  true
from auth.users
where email = 'admin@levelone.gg'
on conflict (user_id) do update
set is_super_admin = true,
    allowed_sections = array['home','res','mods','ord','req','sup','vot','str','win','msg','usr','acc','log','ctl'],
    is_active = true;
*/
