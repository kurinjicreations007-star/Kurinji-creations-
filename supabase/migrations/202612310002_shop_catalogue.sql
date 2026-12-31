-- Moves the shop onto the full product tables, so sizes, colours, stock, orders and reviews share one place.
-- Sample pieces are stored switched off (is_active = false): only shop_catalogue() shows them, and nothing can sell them.
alter table public.products
  add column is_sample boolean not null default false,
  add column position integer not null default 0,
  add column size_label text check (length(size_label) between 1 and 40),
  add column occasions text[] not null default '{}',
  add constraint products_sample_not_for_sale check (not (is_sample and is_active));
update public.products set position = 100;

---------------------------------------------------------------- copy the current pieces, as they are now
with extra(slug, colour, material, occasions, tags) as (values
  ('lotus-pendant', 'Blue and silver', 'Enamel', array['Everyday','Gift'], array['locket','chain']),
  ('infinity-necklace', 'Blue and silver', 'Enamel', array['Gift','Festive'], array['chain']),
  ('lotus-jhumkas', 'Blue and silver', 'Pearl', array['Wedding','Festive'], array['jhumki','jimikki']),
  ('petal-drops', 'Blue', 'Enamel', array['Everyday','Festive'], array['dangler']),
  ('lotus-studs', 'Blue and silver', 'Enamel', array['Everyday','Gift'], array['tops']),
  ('blue-halo-ring', 'Blue', 'Stone', array['Wedding','Gift'], array['engagement']),
  ('twin-strand-ring', 'Blue and silver', 'Enamel', array['Everyday'], array[]::text[]),
  ('blue-line-band', 'Silver', 'Stone', array['Wedding'], array[]::text[]),
  ('twin-strand-bangle', 'Blue and silver', 'Enamel', array['Wedding','Festive'], array['kada']),
  ('infinity-bracelet', 'Blue and silver', 'Enamel', array['Everyday','Gift'], array['chain']),
  ('petal-anklet', 'Blue', 'Pearl', array['Everyday','Festive'], array['kolusu','payal']),
  ('lotus-hairpin', 'Blue and silver', 'Stone', array['Wedding','Festive'], array['juda pin','bun pin'])),
made as (
  insert into public.products (slug, name, short_description, description, price_paise, category_id, stock_quantity, size_label, position, is_sample, is_active, approval_status, colour, material, occasions, tags)
  select s.slug, s.name, nullif(s.summary, ''), nullif(array_to_string(s.details, E'\n'), ''), s.price * 100,
    (select id from public.product_categories c where c.slug = case s.category when 'bangles-bracelets' then 'bracelets' when 'hair' then 'hair-clips' else s.category end),
    case when s.sold_out then 0 else 10 end, s.option_label, s.position, s.sample, not s.sample and not s.hidden, case when s.sample and s.hidden then 'draft' else 'approved' end,
    e.colour, e.material, coalesce(e.occasions, '{}'), coalesce(e.tags, '{}')
  from public.shop_pieces s left join extra e on e.slug = s.slug and s.sample
  on conflict (slug) do nothing returning id, slug),
pictures as (
  insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
  select m.id, i.v->>'src', nullif(i.v->>'alt', ''), i.n - 1, i.n = 1 from made m join public.shop_pieces s using (slug), jsonb_array_elements(s.images) with ordinality i(v, n))
select 1;
insert into public.product_variants (product_id, size, stock_quantity, sort_order)
  select p.id, o.v, case when s.sold_out then 0 else 5 end, o.n from public.shop_pieces s join public.products p using (slug), unnest(s.option_values) with ordinality o(v, n);

---------------------------------------------------------------- what visitors see
create function public.shop_catalogue() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name', p.name, 'summary', p.short_description, 'description', p.description,
    'price', public.effective_price(p), 'mrp', greatest(coalesce(p.compare_at_price_paise, 0), p.price_paise), 'stock', p.stock_quantity, 'low', p.low_stock_threshold,
    'category', c.slug, 'category_name', c.name, 'category_order', coalesce(g.sort_order, c.sort_order) * 1000 + case when g.id is null then 0 else c.sort_order end,
    'colour', p.colour, 'material', p.material, 'size', p.size, 'dimensions', p.dimensions, 'weight', p.weight_grams, 'care', p.care_instructions, 'warranty', p.warranty, 'specs', p.specs,
    'audience', p.audience, 'occasions', p.occasions, 'tags', p.tags, 'video', p.video_url, 'size_label', p.size_label,
    'rating', p.rating_avg, 'ratings', p.rating_count, 'popularity', p.sold_count * 20 + p.view_count, 'sold', p.sold_count, 'created', p.created_at, 'sample', p.is_sample,
    'images', i.list,
    'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'colour', v.colour, 'size', v.size, 'price', coalesce(v.price_paise, public.effective_price(p)), 'stock', v.stock_quantity) order by v.sort_order, v.id)
      from public.product_variants v where v.product_id = p.id and v.is_active), '[]')
  ) order by p.position, p.created_at desc, p.id), '[]')
  from public.products p
  join public.sellers s on s.id = p.seller_id and s.is_house
  left join public.product_categories c on c.id = p.category_id
  left join public.product_categories g on g.id = c.parent_id
  cross join lateral (select jsonb_agg(jsonb_build_object('src', x.image_url, 'alt', coalesce(x.alt_text, p.name)) order by x.is_primary desc, x.sort_order, x.id) list from public.product_images x where x.product_id = p.id) i
  where p.approval_status = 'approved' and (p.is_active or p.is_sample) and i.list is not null
$$;

---------------------------------------------------------------- saving a product
-- Runs with the caller's own rights, so the row rules on each table decide who may save. Everything is saved, or nothing is.
create function public.save_product(p_id uuid, p jsonb) returns text language plpgsql security invoker set search_path = '' as $$
declare r public.products%rowtype; x jsonb; n int := 0; pid uuid := p_id; base text; delta int;
begin
  if not public.has_perm('catalogue') then raise exception 'Only shop staff can save products.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p->'images', '[]')) = 0 then raise exception 'Add at least one photo.'; end if;
  r := jsonb_populate_record(null::public.products, p);
  if pid is null then
    base := coalesce(nullif(left(public.make_slug(r.name), 60), ''), 'piece'); r.slug := base;
    while exists (select 1 from public.products where slug = r.slug) loop n := n + 1; r.slug := base || '-' || (n + 1); end loop;
    insert into public.products (slug, name, price_paise, stock_quantity, position, is_active, approval_status)
      values (r.slug, r.name, r.price_paise, case when jsonb_array_length(coalesce(p->'variants', '[]')) = 0 then coalesce((p->>'stock')::int, 0) else 0 end,
        (select least(0, min(position)) - 1 from public.products), true, 'approved') returning id into pid;
  end if;
  update public.products set name = r.name, category_id = r.category_id, short_description = r.short_description, description = r.description,
    price_paise = r.price_paise, compare_at_price_paise = r.compare_at_price_paise, low_stock_threshold = coalesce(r.low_stock_threshold, 3),
    colour = r.colour, material = r.material, dimensions = r.dimensions, weight_grams = r.weight_grams, care_instructions = r.care_instructions, video_url = r.video_url,
    audience = coalesce(r.audience, 'everyone'), occasions = coalesce(r.occasions, '{}'), tags = coalesce(r.tags, '{}'), size_label = r.size_label,
    -- A sample that becomes a real product stays on show if it was.
    is_active = case when is_sample and not coalesce(r.is_sample, false) then approval_status = 'approved' else is_active end,
    approval_status = case when is_sample and not coalesce(r.is_sample, false) then 'approved' else approval_status end,
    is_sample = is_sample and coalesce(r.is_sample, false)
    where id = pid returning slug into r.slug;
  if not found then raise exception 'That product no longer exists.'; end if;

  delete from public.product_variants v where v.product_id = pid and not exists (select 1 from jsonb_array_elements(coalesce(p->'variants', '[]')) e where e->>'id' = v.id::text);
  n := 0;
  for x in select value from jsonb_array_elements(coalesce(p->'variants', '[]')) loop
    n := n + 1;
    if x->>'id' is null then
      insert into public.product_variants (product_id, colour, size, price_paise, stock_quantity, sort_order) values (pid, x->>'colour', x->>'size', (x->>'price_paise')::int, (x->>'stock')::int, n);
    else
      update public.product_variants set colour = x->>'colour', size = x->>'size', price_paise = (x->>'price_paise')::int, sort_order = n where id = (x->>'id')::uuid and product_id = pid;
      -- Stock moves by the difference, so a sale made while the form was open is not undone.
      delta := (x->>'stock')::int - (x->>'was')::int;
      if delta <> 0 then perform public.adjust_stock(pid, (x->>'id')::uuid, delta, 'Edited in admin'); end if;
    end if;
  end loop;
  if n = 0 and p_id is not null then
    delta := (p->>'stock')::int - (p->>'was')::int;
    if delta <> 0 then perform public.adjust_stock(pid, null, delta, 'Edited in admin'); end if;
  end if;

  delete from public.product_images where product_id = pid;
  insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
    select pid, i.v->>'src', nullif(i.v->>'alt', ''), i.n - 1, i.n = 1 from jsonb_array_elements(p->'images') with ordinality i(v, n);
  return r.slug;
end $$;

revoke all on function public.shop_catalogue(), public.save_product(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.shop_catalogue() to anon, authenticated, service_role;
grant execute on function public.save_product(uuid, jsonb) to authenticated, service_role;
