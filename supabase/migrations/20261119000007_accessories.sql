-- iZone — accessories (sell only, counted stock)
-- Cases, screen protectors, chargers, cables, audio and watch accessories are
-- sold from a stock count instead of one row per item. Customers see only
-- published accessories that are in stock. Staff add stock and record sales;
-- owners and managers change prices and delete, as for phones.

create type public.accessory_category as enum ('case', 'screen_protector', 'charger', 'cable', 'audio', 'watch', 'other');

create table public.accessories (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(btrim(name)) between 1 and 120),
  category        public.accessory_category not null default 'other',
  compatible_with text check (length(compatible_with) <= 200),
  color           text check (length(color) <= 60),
  is_new          boolean not null default true,
  description     text check (length(description) <= 2000),
  price           numeric(12, 2) not null check (price >= 0),
  offer_price     numeric(12, 2) check (offer_price >= 0),
  currency        text not null references public.currencies (code),
  stock           integer not null default 0 check (stock >= 0),
  shop_id         uuid not null references public.shops (id) on delete restrict,
  is_published    boolean not null default true,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint accessory_offer_below_price check (offer_price is null or offer_price < price)
);
create index accessories_category_idx on public.accessories (category);
create index accessories_shop_idx on public.accessories (shop_id);

create table public.accessory_photos (
  id           uuid primary key default gen_random_uuid(),
  accessory_id uuid not null references public.accessories (id) on delete cascade,
  path         text not null unique,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index accessory_photos_accessory_idx on public.accessory_photos (accessory_id, sort_order);

-- One row per sale (several pieces of the same accessory at once).
create table public.accessory_sales (
  id             uuid primary key default gen_random_uuid(),
  accessory_id   uuid references public.accessories (id) on delete set null,
  name           text not null,
  shop_id        uuid references public.shops (id) on delete set null,
  quantity       integer not null check (quantity > 0),
  unit_price     numeric(12, 2) not null check (unit_price >= 0),
  currency       text not null references public.currencies (code),
  total_main     numeric(14, 2) not null default 0,
  customer_name  text,
  customer_phone text,
  notes          text,
  sold_at        timestamptz not null default now(),
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index accessory_sales_date_idx on public.accessory_sales (sold_at desc);

-- Only owners and managers change selling prices; stock is changed by staff.
create or replace function public.accessories_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and (new.price is distinct from old.price
          or new.offer_price is distinct from old.offer_price
          or new.currency is distinct from old.currency)
     and not (public.is_manager() or public.is_backend()) then
    raise exception 'Only owners and managers can change selling prices' using errcode = '42501';
  end if;
  new.updated_at = now();
  return new;
end $$;
create trigger accessories_before_write before insert or update on public.accessories
  for each row execute function public.accessories_before_write();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.accessories      enable row level security;
alter table public.accessory_photos enable row level security;
alter table public.accessory_sales  enable row level security;

create policy accessories_select on public.accessories for select to anon, authenticated
  using ((is_published and stock > 0) or public.is_staff());
create policy accessories_insert on public.accessories for insert to authenticated with check (public.is_staff());
create policy accessories_update on public.accessories for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy accessories_delete on public.accessories for delete to authenticated using (public.is_manager());

create policy accessory_photos_select on public.accessory_photos for select to anon, authenticated
  using (exists (select 1 from public.accessories a where a.id = accessory_id));
create policy accessory_photos_insert on public.accessory_photos for insert to authenticated with check (public.is_staff());
create policy accessory_photos_update on public.accessory_photos for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy accessory_photos_delete on public.accessory_photos for delete to authenticated using (public.is_staff());

-- Sales are written only through sell_accessory(); reversing one is for managers.
create policy accessory_sales_select on public.accessory_sales for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- RPC: record a sale. Locks the row, refuses to sell more than is in stock,
-- lowers the stock and records the sale in one step.
-- ---------------------------------------------------------------------------
create or replace function public.sell_accessory(
  p_accessory uuid,
  p_quantity integer,
  p_unit_price numeric default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_notes text default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_item public.accessories;
  v_unit numeric;
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Only the iZone team can record sales' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1' using errcode = '22023';
  end if;
  select * into v_item from public.accessories where id = p_accessory for update;
  if v_item.id is null then
    raise exception 'Accessory not found' using errcode = '22023';
  end if;
  if v_item.stock < p_quantity then
    raise exception 'Only % in stock', v_item.stock using errcode = '22023';
  end if;
  v_unit := coalesce(p_unit_price, v_item.offer_price, v_item.price);
  if v_unit < 0 then
    raise exception 'The price cannot be negative' using errcode = '22023';
  end if;

  update public.accessories set stock = stock - p_quantity where id = v_item.id;
  insert into public.accessory_sales (accessory_id, name, shop_id, quantity, unit_price, currency, total_main,
                                      customer_name, customer_phone, notes)
  values (v_item.id, v_item.name, v_item.shop_id, p_quantity, v_unit, v_item.currency,
          coalesce(public.convert_amount(v_unit * p_quantity, v_item.currency, public.main_currency()), 0),
          nullif(btrim(p_customer_name), ''), nullif(btrim(p_customer_phone), ''), nullif(btrim(p_notes), ''))
  returning id into v_id;
  return v_id;
end $$;

-- RPC: reverse a sale (managers): puts the pieces back in stock.
create or replace function public.reverse_accessory_sale(p_sale uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_sale public.accessory_sales;
begin
  if not public.is_manager() then
    raise exception 'Only owners and managers can reverse sales' using errcode = '42501';
  end if;
  select * into v_sale from public.accessory_sales where id = p_sale for update;
  if v_sale.id is null then
    raise exception 'Sale not found' using errcode = '22023';
  end if;
  if v_sale.accessory_id is not null then
    update public.accessories set stock = stock + v_sale.quantity where id = v_sale.accessory_id;
  end if;
  delete from public.accessory_sales where id = v_sale.id;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges (explicit, as in migration 6)
-- ---------------------------------------------------------------------------
-- New tables can inherit broad default privileges on some projects: start from none.
revoke all on public.accessories, public.accessory_photos, public.accessory_sales from anon, authenticated;
grant select on public.accessories, public.accessory_photos to anon;
grant select, insert, update, delete on public.accessories, public.accessory_photos to authenticated;
grant select on public.accessory_sales to authenticated;
grant all on public.accessories, public.accessory_photos, public.accessory_sales to service_role;
revoke all on function public.sell_accessory(uuid, integer, numeric, text, text, text) from public, anon;
revoke all on function public.reverse_accessory_sale(uuid) from public, anon;
grant execute on function public.sell_accessory(uuid, integer, numeric, text, text, text) to authenticated, service_role;
grant execute on function public.reverse_accessory_sale(uuid) to authenticated, service_role;
