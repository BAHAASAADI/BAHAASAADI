-- iZone — social videos and giveaways
-- 1. Up to six TikTok / Instagram video links shown in the website's
--    "Follow us" strip (set in Dashboard → Settings).
-- 2. Giveaways: visitors follow iZone and leave their WhatsApp number to enter.
--    One entry per number per giveaway, explicit consent to be contacted,
--    entrants are added to Customers, managers draw a random winner.

alter table public.site_settings
  add column if not exists social_videos text[] not null default '{}' check (cardinality(social_videos) <= 6);

create table public.giveaways (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (length(btrim(title)) between 3 and 120),
  prize           text not null check (length(btrim(prize)) between 2 and 200),
  details         text check (length(details) <= 3000),
  ends_at         timestamptz not null,
  is_active       boolean not null default true,
  winner_entry_id uuid,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.giveaway_entries (
  id            uuid primary key default gen_random_uuid(),
  giveaway_id   uuid not null references public.giveaways (id) on delete cascade,
  customer_id   uuid references public.customers (id) on delete set null,
  name          text not null,
  whatsapp      text not null,
  social_handle text,
  locale        text,
  consent_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (giveaway_id, whatsapp)
);
create index giveaway_entries_giveaway_idx on public.giveaway_entries (giveaway_id, created_at desc);

alter table public.giveaways
  add constraint giveaways_winner_fk foreign key (winner_entry_id) references public.giveaway_entries (id) on delete set null;

create trigger giveaways_updated before update on public.giveaways for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.giveaways        enable row level security;
alter table public.giveaway_entries enable row level security;

create policy giveaways_select on public.giveaways for select to anon, authenticated using (is_active or public.is_staff());
create policy giveaways_insert on public.giveaways for insert to authenticated with check (public.is_manager());
create policy giveaways_update on public.giveaways for update to authenticated using (public.is_manager()) with check (public.is_manager());
create policy giveaways_delete on public.giveaways for delete to authenticated using (public.is_manager());

-- Entries are written only through enter_giveaway(); only the team reads them.
create policy giveaway_entries_select on public.giveaway_entries for select to authenticated using (public.is_staff());
create policy giveaway_entries_delete on public.giveaway_entries for delete to authenticated using (public.is_manager());

-- ---------------------------------------------------------------------------
-- RPC: enter a giveaway (public)
-- ---------------------------------------------------------------------------
create or replace function public.enter_giveaway(p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_giveaway public.giveaways;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text := public.normalize_phone(p ->> 'whatsapp');
  v_handle text := nullif(left(btrim(coalesce(p ->> 'social_handle', '')), 60), '');
  v_customer uuid;
  v_id uuid;
begin
  begin
    select * into v_giveaway from public.giveaways g where g.id = (p ->> 'giveaway_id')::uuid;
  exception when others then
    raise exception 'Invalid giveaway' using errcode = '22023';
  end;
  if v_giveaway.id is null or not v_giveaway.is_active or v_giveaway.ends_at <= now() then
    raise exception 'This giveaway has ended' using errcode = '22023';
  end if;
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Please enter your name' using errcode = '22023';
  end if;
  if v_phone is null or length(regexp_replace(v_phone, '\D', '', 'g')) < 7 or length(v_phone) > 20 then
    raise exception 'Please enter a valid WhatsApp number' using errcode = '22023';
  end if;
  if coalesce((p ->> 'consent')::boolean, false) is not true then
    raise exception 'Please agree to be contacted on WhatsApp' using errcode = '22023';
  end if;

  if exists (select 1 from public.giveaway_entries e where e.giveaway_id = v_giveaway.id and e.whatsapp = v_phone) then
    return jsonb_build_object('entered', false, 'already', true);
  end if;

  insert into public.customers (name, phone)
  values (v_name, v_phone)
  on conflict (phone) do update set name = excluded.name
  returning id into v_customer;

  insert into public.giveaway_entries (giveaway_id, customer_id, name, whatsapp, social_handle, locale)
  values (v_giveaway.id, v_customer, v_name, v_phone, v_handle, left(p ->> 'locale', 5))
  on conflict (giveaway_id, whatsapp) do nothing
  returning id into v_id;

  return jsonb_build_object('entered', v_id is not null, 'already', v_id is null);
end $$;

-- RPC: draw a random winner (owners and managers). Drawing again replaces the winner.
create or replace function public.pick_giveaway_winner(p_giveaway uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_entry uuid;
begin
  if not public.is_manager() then
    raise exception 'Only owners and managers can draw a winner' using errcode = '42501';
  end if;
  select e.id into v_entry from public.giveaway_entries e where e.giveaway_id = p_giveaway order by random() limit 1;
  if v_entry is null then
    raise exception 'Nobody has entered this giveaway yet' using errcode = '22023';
  end if;
  update public.giveaways set winner_entry_id = v_entry where id = p_giveaway;
  return v_entry;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges (explicit, as in migration 6)
-- ---------------------------------------------------------------------------
revoke all on public.giveaways, public.giveaway_entries from anon, authenticated;
grant select on public.giveaways to anon;
grant select, insert, update, delete on public.giveaways to authenticated;
grant select, delete on public.giveaway_entries to authenticated;
grant all on public.giveaways, public.giveaway_entries to service_role;
revoke all on function public.enter_giveaway(jsonb) from public;
revoke all on function public.pick_giveaway_winner(uuid) from public, anon;
grant execute on function public.enter_giveaway(jsonb) to anon, authenticated, service_role;
grant execute on function public.pick_giveaway_winner(uuid) to authenticated, service_role;
