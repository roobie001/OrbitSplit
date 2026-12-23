-- OrbitSplit PostgreSQL / Supabase Schema
-- Stores only public wallet addresses, distribution plans, and public on-chain metadata.
-- NEVER store private keys, seed phrases, or signing secrets.

create extension if not exists "pgcrypto";

-- 1. Profiles (mapped by public Stellar wallet address)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null unique,
  display_name text,
  network text not null default 'testnet' check (network = 'testnet'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Saved Recipients (Address Book per owner wallet)
create table if not exists public.recipients (
  id uuid primary key default gen_random_uuid(),
  owner_wallet text not null,
  name text not null,
  wallet_address text not null,
  role_label text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_wallet, wallet_address)
);

-- 3. Distributions (Master batch record)
create table if not exists public.distributions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text unique,
  owner_wallet text not null,
  title text not null,
  asset_code text not null check (asset_code in ('USDC', 'XLM')),
  asset_issuer text,
  allocation_method text not null check (allocation_method in ('fixed', 'percentage')),
  payment_mode text not null check (payment_mode in ('direct', 'escrow')),
  total_amount text not null,
  total_stroops bigint not null check (total_stroops > 0),
  recipient_count integer not null check (recipient_count > 0),
  ai_prompt text,
  status text not null default 'draft' check (
    status in (
      'draft',
      'validated',
      'awaiting_approval',
      'submitted',
      'confirmed',
      'failed',
      'partially_completed',
      'cancelled',
      'funded',
      'awaiting_release',
      'released',
      'partially_claimed',
      'completed',
      'expired',
      'refunded'
    )
  ),
  network text not null default 'testnet' check (network = 'testnet'),
  tx_hash text,
  escrow_batch_id bigint,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Distribution Recipients (Normalized line items per distribution)
create table if not exists public.distribution_recipients (
  id uuid primary key default gen_random_uuid(),
  distribution_id uuid not null references public.distributions(id) on delete cascade,
  owner_wallet text not null,
  recipient_name text not null,
  recipient_address text not null,
  amount text not null,
  amount_stroops bigint not null check (amount_stroops > 0),
  percentage text not null,
  claimed boolean not null default false,
  claimed_at timestamptz,
  claim_tx_hash text,
  created_at timestamptz not null default now()
);

-- 5. Transactions (Verified on-chain Horizon / Soroban transactions)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text unique,
  distribution_id uuid references public.distributions(id) on delete set null,
  owner_wallet text not null,
  tx_hash text not null unique,
  tx_type text not null check (
    tx_type in ('direct_payment', 'escrow_create', 'escrow_release', 'escrow_claim', 'escrow_refund')
  ),
  asset_code text not null check (asset_code in ('USDC', 'XLM')),
  total_amount text not null,
  recipient_count integer not null default 1,
  status text not null default 'submitted' check (status in ('submitted', 'confirmed', 'failed')),
  ledger integer,
  fee_charged text,
  network text not null default 'testnet' check (network = 'testnet'),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 6. Escrow Batches (Mirror of Soroban on-chain escrow batches)
create table if not exists public.escrow_batches (
  id uuid primary key default gen_random_uuid(),
  distribution_id uuid references public.distributions(id) on delete set null,
  contract_id text not null,
  batch_id bigint not null,
  owner_wallet text not null,
  token_address text not null,
  asset_code text not null default 'USDC' check (asset_code in ('USDC', 'XLM')),
  label text,
  total_funded_stroops bigint not null check (total_funded_stroops > 0),
  claimed_stroops bigint not null default 0,
  refunded_stroops bigint not null default 0,
  status text not null default 'funded' check (
    status in ('draft', 'funded', 'awaiting_release', 'released', 'partially_claimed', 'completed', 'expired', 'refunded')
  ),
  expiry_timestamp timestamptz not null,
  create_tx_hash text,
  release_tx_hash text,
  refund_tx_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contract_id, batch_id)
);

-- Indexes
create index if not exists idx_recipients_owner on public.recipients(owner_wallet);
create index if not exists idx_distributions_owner on public.distributions(owner_wallet, created_at desc);
create index if not exists idx_dist_recipients_dist on public.distribution_recipients(distribution_id);
create index if not exists idx_transactions_owner on public.transactions(owner_wallet, created_at desc);
create index if not exists idx_escrow_batches_owner on public.escrow_batches(owner_wallet, created_at desc);

-- Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists trg_recipients_updated on public.recipients;
create trigger trg_recipients_updated before update on public.recipients
for each row execute function public.set_updated_at();

drop trigger if exists trg_distributions_updated on public.distributions;
create trigger trg_distributions_updated before update on public.distributions
for each row execute function public.set_updated_at();

drop trigger if exists trg_escrow_batches_updated on public.escrow_batches;
create trigger trg_escrow_batches_updated before update on public.escrow_batches
for each row execute function public.set_updated_at();

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.recipients enable row level security;
alter table public.distributions enable row level security;
alter table public.distribution_recipients enable row level security;
alter table public.transactions enable row level security;
alter table public.escrow_batches enable row level security;

-- Helper expression: extracts wallet_address strictly from a signed Supabase JWT claim.
-- Never trust unsigned request headers such as x-wallet-address.
create or replace function public.request_wallet()
returns text as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'wallet_address', '');
$$ language sql stable;

-- RLS Policies (scoped by owner_wallet; Next.js routes authenticate wallet ownership via
-- cryptographic Stellar challenge signatures + HttpOnly session cookies before using service_role)
drop policy if exists "profiles_owner_select" on public.profiles;
create policy "profiles_owner_select" on public.profiles
  for select using (wallet_address = public.request_wallet());
drop policy if exists "profiles_owner_insert" on public.profiles;
create policy "profiles_owner_insert" on public.profiles
  for insert with check (wallet_address = public.request_wallet());
drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update" on public.profiles
  for update using (wallet_address = public.request_wallet())
  with check (wallet_address = public.request_wallet());

drop policy if exists "recipients_owner_all" on public.recipients;
create policy "recipients_owner_all" on public.recipients
  for all using (owner_wallet = public.request_wallet())
  with check (owner_wallet = public.request_wallet());

drop policy if exists "distributions_owner_all" on public.distributions;
create policy "distributions_owner_all" on public.distributions
  for all using (owner_wallet = public.request_wallet())
  with check (owner_wallet = public.request_wallet());

drop policy if exists "distribution_recipients_owner_or_recipient_select" on public.distribution_recipients;
create policy "distribution_recipients_owner_or_recipient_select" on public.distribution_recipients
  for select using (
    owner_wallet = public.request_wallet()
    or recipient_address = public.request_wallet()
  );
drop policy if exists "distribution_recipients_owner_modify" on public.distribution_recipients;
drop policy if exists "distribution_recipients_owner_insert" on public.distribution_recipients;
create policy "distribution_recipients_owner_insert" on public.distribution_recipients
  for insert with check (owner_wallet = public.request_wallet());
drop policy if exists "distribution_recipients_owner_update" on public.distribution_recipients;
create policy "distribution_recipients_owner_update" on public.distribution_recipients
  for update using (owner_wallet = public.request_wallet())
  with check (owner_wallet = public.request_wallet());
drop policy if exists "distribution_recipients_owner_delete" on public.distribution_recipients;
create policy "distribution_recipients_owner_delete" on public.distribution_recipients
  for delete using (owner_wallet = public.request_wallet());

drop policy if exists "transactions_owner_all" on public.transactions;
create policy "transactions_owner_all" on public.transactions
  for all using (owner_wallet = public.request_wallet())
  with check (owner_wallet = public.request_wallet());

drop policy if exists "escrow_batches_owner_select" on public.escrow_batches;
create policy "escrow_batches_owner_select" on public.escrow_batches
  for select using (
    owner_wallet = public.request_wallet()
    or exists (
      select 1 from public.distribution_recipients dr
      where dr.distribution_id = escrow_batches.distribution_id
        and dr.recipient_address = public.request_wallet()
    )
  );
drop policy if exists "escrow_batches_owner_modify" on public.escrow_batches;
drop policy if exists "escrow_batches_owner_insert" on public.escrow_batches;
create policy "escrow_batches_owner_insert" on public.escrow_batches
  for insert with check (owner_wallet = public.request_wallet());
drop policy if exists "escrow_batches_owner_update" on public.escrow_batches;
create policy "escrow_batches_owner_update" on public.escrow_batches
  for update using (owner_wallet = public.request_wallet())
  with check (owner_wallet = public.request_wallet());
drop policy if exists "escrow_batches_owner_delete" on public.escrow_batches;
create policy "escrow_batches_owner_delete" on public.escrow_batches
  for delete using (owner_wallet = public.request_wallet());
