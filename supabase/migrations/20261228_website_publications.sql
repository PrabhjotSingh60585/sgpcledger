-- EduLedger — Supabase Website Publication Table (Website Publication ONLY)
-- Do NOT store accounting, payroll, student, fee, or auth records in this table.

create table if not exists public.website_publications (
  slug text primary key,
  branch_id text not null,
  workflow_status text not null default 'draft'
    check (workflow_status in ('draft', 'scheduled', 'published', 'withdrawn')),
  published_version integer not null default 1 check (published_version >= 1),
  config jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_publications_branch_status
  on public.website_publications (branch_id, workflow_status);

alter table public.website_publications enable row level security;

-- Public websites can read ONLY actively published snapshots.
drop policy if exists "public_read_published_websites" on public.website_publications;
create policy "public_read_published_websites"
  on public.website_publications
  for select
  to anon, authenticated
  using (workflow_status = 'published');

-- All writes must come from the authenticated server API using the service_role key.
drop policy if exists "service_role_manage_website_publications" on public.website_publications;
create policy "service_role_manage_website_publications"
  on public.website_publications
  for all
  to service_role
  using (true)
  with check (true);
