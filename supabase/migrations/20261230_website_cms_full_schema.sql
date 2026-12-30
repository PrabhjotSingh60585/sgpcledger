-- EduLedger / SGPC Ledger — Additive BASKPS Website CMS Gap-Fill Migration
-- Matches the live Supabase project's existing multi-school `branch_id` schema.
-- Scope: WEBSITE CMS ONLY (accounting, payroll, student, fee & Firebase Auth remain independent).

create table if not exists public.website_admissions (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null default 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
  session text not null,
  admissions_open boolean not null default false,
  instructions_en text,
  instructions_pa text,
  eligibility_json jsonb not null default '[]'::jsonb,
  documents_required jsonb not null default '[]'::jsonb,
  fee_display_config jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'closed')),
  opens_at timestamptz,
  closes_at timestamptz,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, session)
);
create index if not exists idx_website_admissions_branch_status
  on public.website_admissions (branch_id, status);

create table if not exists public.website_revisions (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null default 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
  entity_type text not null,
  entity_id text not null,
  version_number integer not null default 1,
  action text not null default 'update',
  snapshot jsonb not null default '{}'::jsonb,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_website_revisions_branch_entity
  on public.website_revisions (branch_id, entity_type, entity_id, version_number desc);

alter table public.website_admissions enable row level security;
alter table public.website_revisions enable row level security;

drop policy if exists "service_role_all_website_admissions" on public.website_admissions;
create policy "service_role_all_website_admissions"
  on public.website_admissions for all to service_role using (true) with check (true);

drop policy if exists "public_read_website_admissions" on public.website_admissions;
create policy "public_read_website_admissions"
  on public.website_admissions for select to anon, authenticated using (status = 'published');

drop policy if exists "service_role_all_website_revisions" on public.website_revisions;
create policy "service_role_all_website_revisions"
  on public.website_revisions for all to service_role using (true) with check (true);

-- Ensure public-read Storage bucket exists for website images & videos
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public)
    values ('website-media', 'website-media', true)
    on conflict (id) do update set public = true;
  end if;
end;
$$;
