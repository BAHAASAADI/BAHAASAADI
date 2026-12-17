-- iZone — exchange (trade in your phone towards one in stock)
-- An exchange is a trade-in enquiry that also names the phone the customer
-- wants. The database values the customer's phone (as for any trade-in),
-- checks the wanted phone is still for sale, and works out the difference to
-- pay; nothing the visitor's browser computes is trusted.

alter table public.trade_in_enquiries
  add column if not exists wanted_product_id uuid references public.products (id) on delete set null,
  add column if not exists wanted_summary    text,
  add column if not exists wanted_price      numeric(12, 2),
  add column if not exists wanted_currency   text references public.currencies (code);

create index if not exists trade_in_enquiries_wanted_idx on public.trade_in_enquiries (wanted_product_id) where wanted_product_id is not null;

create or replace function public.submit_exchange(p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_product public.products;
  v_model text;
  v_result jsonb;
  v_price numeric;
  v_main text := public.main_currency();
  v_price_main numeric;
  v_estimate numeric;
begin
  begin
    select * into v_product from public.products pr where pr.id = (p ->> 'wanted_product_id')::uuid;
  exception when others then
    raise exception 'Please choose the phone you want' using errcode = '22023';
  end;
  if v_product.id is null or v_product.status = 'sold' or not v_product.is_published then
    raise exception 'This phone is no longer available. Please choose another one.' using errcode = '22023';
  end if;
  select m.name into v_model from public.iphone_models m where m.id = v_product.model_id;
  v_price := coalesce(v_product.offer_price, v_product.price);

  -- Value the customer's phone and save the enquiry exactly as a trade-in.
  v_result := public.submit_trade_in(p);

  update public.trade_in_enquiries set
    wanted_product_id = v_product.id,
    wanted_summary = concat_ws(' · ', concat_ws(' ', v_model, public.format_storage(v_product.storage_gb)), v_product.color, v_product.inventory_id),
    wanted_price = v_price,
    wanted_currency = v_product.currency,
    preferred_shop_id = coalesce(preferred_shop_id, v_product.shop_id)
  where id = (v_result ->> 'id')::uuid;

  v_price_main := public.convert_amount(v_price, v_product.currency, v_main);
  if (v_result -> 'estimate' ->> 'available')::boolean then
    v_estimate := (v_result -> 'estimate' ->> 'estimate')::numeric;
  end if;

  return v_result || jsonb_build_object(
    'wanted', jsonb_build_object(
      'id', v_product.id,
      'inventory_id', v_product.inventory_id,
      'model_name', v_model,
      'storage_gb', v_product.storage_gb,
      'color', v_product.color,
      'price', v_price,
      'currency', v_product.currency,
      'price_main', v_price_main),
    'difference', case when v_estimate is not null and v_price_main is not null then v_price_main - v_estimate end,
    'main_currency', v_main);
end $$;

revoke all on function public.submit_exchange(jsonb) from public;
grant execute on function public.submit_exchange(jsonb) to anon, authenticated, service_role;
