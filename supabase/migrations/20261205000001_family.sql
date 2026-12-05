-- Bouwbox family data. One parent account = one family. Children are profiles
-- without a login; a child's tablet is signed in as the parent and locks itself
-- in child mode. PDFs never leave the device: only which models, and progress.
-- Every table: user_id + Row Level Security (only your own rows).

create table public.kids (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  animal text not null default '🦊' check (char_length(animal) <= 16),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index kids_user on public.kids (user_id);

-- Models a parent set up for one child.
create table public.kid_models (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kid_id uuid not null references public.kids on delete cascade,
  book_id text not null check (char_length(book_id) <= 80),
  book_code text check (char_length(book_code) <= 20),
  page int not null check (page > 0),
  end_page int not null check (end_page >= page),
  name text not null check (char_length(name) <= 120),
  position int not null default 0,
  done boolean not null default false,
  -- where the child is: { pos: {page, frame}, step3d }
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (kid_id, book_id, page)
);
create index kid_models_user on public.kid_models (user_id);

-- Finished (or "parts missing") builds, per child.
create table public.builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kid_id uuid references public.kids on delete set null,
  book_id text not null check (char_length(book_id) <= 80),
  page int not null,
  name text not null check (char_length(name) <= 120),
  status text not null check (status in ('gelukt', 'tekort')),
  at timestamptz not null default now()
);
create index builds_user on public.builds (user_id, at desc);

-- Phones that want a message when a child finishes.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text check (char_length(label) <= 200),
  created_at timestamptz not null default now()
);
create index push_user on public.push_subscriptions (user_id);

alter table public.kids enable row level security;
alter table public.kid_models enable row level security;
alter table public.builds enable row level security;
alter table public.push_subscriptions enable row level security;

create policy own on public.kids for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on public.kid_models for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.kids k where k.id = kid_id and k.user_id = (select auth.uid())));
create policy own on public.builds for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (kid_id is null or exists (select 1 from public.kids k where k.id = kid_id and k.user_id = (select auth.uid()))));
create policy own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Nothing for visitors without a login.
revoke all on public.kids, public.kid_models, public.builds, public.push_subscriptions from anon;
