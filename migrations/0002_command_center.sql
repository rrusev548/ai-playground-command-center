-- AI Playground Command Center schema.
-- Isolation is enforced in server functions (pooled owner role bypasses RLS).
-- Policies below are for a future non-owner role and do not use FORCE.

create table if not exists profiles (
  user_id text primary key,
  display_name text,
  email text,
  locale text not null default 'bg',
  theme text not null default 'dark',
  timezone text not null default 'Europe/Sofia',
  currency text not null default 'EUR',
  ai_enabled boolean not null default true,
  dnd boolean not null default false,
  quiet_start text,
  quiet_end text,
  notif_prefs jsonb not null default '{}'::jsonb,
  active_project_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workspaces (
  id text primary key,
  owner_id text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists workspace_members (
  workspace_id text not null references workspaces (id) on delete cascade,
  user_id text not null,
  role text not null check (role in ('owner', 'admin', 'editor', 'analyst', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists projects (
  id text primary key,
  workspace_id text not null references workspaces (id) on delete cascade,
  slug text not null,
  name text not null,
  ingest_key text not null unique,
  timezone text not null default 'Europe/Sofia',
  currency text not null default 'EUR',
  created_at timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table if not exists integrations (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected',
  account_label text,
  scopes text,
  last_sync_at timestamptz,
  last_error text,
  health text not null default 'unknown',
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (project_id, provider)
);

create table if not exists integration_secrets (
  integration_id text primary key references integrations (id) on delete cascade,
  ciphertext text not null,
  updated_at timestamptz not null default now()
);

create table if not exists oauth_states (
  state text primary key,
  user_id text not null,
  project_id text not null,
  provider text not null,
  verifier text not null,
  redirect_uri text not null,
  expires_at timestamptz not null
);

create table if not exists social_accounts (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  provider text not null,
  external_id text,
  name text,
  avatar_url text,
  raw jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (project_id, provider)
);

create table if not exists social_posts (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  provider text not null,
  external_id text,
  title text not null,
  url text,
  thumbnail_url text,
  published_at timestamptz,
  views integer,
  likes integer,
  comments integer,
  shares integer,
  source_kind text not null default 'manual',
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists social_posts_project_idx on social_posts (project_id, provider);

create table if not exists social_metrics (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  provider text not null,
  metric text not null,
  value numeric not null,
  period_start date,
  period_end date,
  source_kind text not null,
  synced_at timestamptz not null default now()
);

create index if not exists social_metrics_project_idx on social_metrics (project_id, provider, metric);

create table if not exists analytics_events (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  idempotency_key text not null,
  name text not null,
  occurred_at timestamptz not null,
  session_id text,
  visitor_id text,
  user_ref text,
  page text,
  source text,
  utm jsonb not null default '{}'::jsonb,
  value_cents integer,
  currency text,
  confirmed boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (project_id, idempotency_key)
);

create index if not exists analytics_events_project_time_idx
  on analytics_events (project_id, occurred_at desc);

create table if not exists products (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  name text not null,
  price_cents integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists leads (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  name text not null,
  email text,
  phone text,
  source text,
  status text not null default 'new',
  expected_value_cents integer,
  score integer,
  score_note text,
  score_source text,
  next_action text,
  next_action_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_project_idx on leads (project_id, status);

create table if not exists lead_notes (
  id text primary key,
  lead_id text not null references leads (id) on delete cascade,
  project_id text not null,
  author_id text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  lead_id text,
  product_id text,
  title text not null,
  amount_cents integer not null,
  currency text not null default 'EUR',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists payments (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  order_id text,
  amount_cents integer not null,
  currency text not null default 'EUR',
  status text not null,
  source text not null,
  external_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists payments_external_idx
  on payments (project_id, external_id)
  where external_id is not null;

create index if not exists payments_project_time_idx on payments (project_id, created_at desc);

create table if not exists tasks (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  title text not null,
  detail text,
  status text not null default 'open',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists content_items (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  platform text not null,
  title text not null,
  body text,
  hashtags text,
  hook text,
  cta text,
  asset_url text,
  status text not null default 'idea',
  scheduled_at timestamptz,
  published_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  lead_id text,
  channel text not null,
  external_id text,
  author_name text,
  body text not null,
  unread boolean not null default true,
  priority text not null default 'normal',
  created_at timestamptz not null default now()
);

create index if not exists messages_project_idx on messages (project_id, created_at desc);

create table if not exists activity_events (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  kind text not null,
  title text not null,
  detail text,
  source_kind text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_project_idx on activity_events (project_id, created_at desc);

create table if not exists notifications (
  id text primary key,
  user_id text not null,
  project_id text not null,
  kind text not null,
  title text not null,
  body text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists push_subscriptions (
  id text primary key,
  user_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);

create table if not exists ai_conversations (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  user_id text not null,
  title text not null default 'Grok',
  created_at timestamptz not null default now()
);

create table if not exists ai_messages (
  id text primary key,
  conversation_id text not null references ai_conversations (id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists ai_usage (
  id text primary key,
  user_id text not null,
  project_id text not null,
  tokens integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_idx on ai_usage (user_id, created_at desc);

create table if not exists ai_recommendations (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  fingerprint text not null,
  title text not null,
  body text not null,
  source text not null,
  priority text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  unique (project_id, fingerprint)
);

create table if not exists reports (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  kind text not null,
  period_key text not null,
  title text not null,
  body jsonb not null,
  created_at timestamptz not null default now(),
  unique (project_id, kind, period_key)
);

create table if not exists audit_logs (
  id text primary key,
  user_id text,
  project_id text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists webhook_events (
  id text primary key,
  project_id text,
  provider text not null,
  idempotency_key text,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create unique index if not exists webhook_idem_idx
  on webhook_events (provider, idempotency_key)
  where idempotency_key is not null;

create table if not exists sync_jobs (
  id text primary key,
  project_id text not null,
  provider text not null,
  status text not null,
  detail text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- RLS is enabled but not forced: the app role owns these tables and bypasses
-- policies. Server functions scope every query by the verified user id.
alter table projects enable row level security;
alter table leads enable row level security;
alter table payments enable row level security;
alter table messages enable row level security;
alter table integration_secrets enable row level security;

drop policy if exists projects_member on projects;
create policy projects_member on projects
  using (
    workspace_id in (
      select workspace_id from workspace_members
      where user_id = current_setting('app.user_id', true)
    )
  );

drop policy if exists leads_member on leads;
create policy leads_member on leads
  using (
    project_id in (
      select p.id from projects p
      join workspace_members m on m.workspace_id = p.workspace_id
      where m.user_id = current_setting('app.user_id', true)
    )
  );

drop policy if exists secrets_none on integration_secrets;
create policy secrets_none on integration_secrets using (false);
