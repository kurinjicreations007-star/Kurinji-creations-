-- Products for the shop, managed at /admin. Adds one table and one photo bucket; changes nothing that already exists.
-- Admins are the people listed in public.store_admins, which only a database owner can edit.
create table public.shop_pieces (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  name text not null check (length(btrim(name)) between 2 and 80),
  category text not null check (length(category) between 1 and 40),
  price integer not null check (price between 1 and 1000000),
  summary text not null default '' check (length(summary) <= 300),
  details text[] not null default '{}' check (cardinality(details) <= 12),
  images jsonb not null check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) between 1 and 6),
  option_label text check (length(option_label) between 1 and 40),
  option_values text[] not null default '{}' check (cardinality(option_values) <= 30),
  sold_out boolean not null default false,
  hidden boolean not null default false,
  sample boolean not null default false,
  position integer not null default 0,
  updated_at timestamptz not null default now(),
  check ((option_label is null) = (cardinality(option_values) = 0))
);
alter table public.shop_pieces enable row level security;
revoke all on public.shop_pieces from public, anon, authenticated;
grant select on public.shop_pieces to anon, authenticated;
grant insert, update, delete on public.shop_pieces to authenticated;

create policy "Anyone can see pieces on show" on public.shop_pieces for select to anon, authenticated using (not hidden);
create policy "Admins manage pieces" on public.shop_pieces for all to authenticated
  using (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-pieces', 'shop-pieces', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']);
create policy "Admins manage shop piece photos" on storage.objects for all to authenticated
  using (bucket_id = 'shop-pieces' and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())))
  with check (bucket_id = 'shop-pieces' and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));

-- The example pieces the site was built with, so they can be edited or deleted at /admin.
insert into public.shop_pieces (slug, name, category, price, summary, details, images, option_label, option_values, sample, position) values
  ('lotus-pendant', 'Lotus pendant', 'necklaces', 2490, 'Nine layered petals around one long blue stone, on a link chain.', array['Blue enamel petals edged in silver tone','Small clear stones along three petals','Comes on its own chain']::text[], '[{"src":"/pieces/lotus-pendant-1.webp","alt":"Blue and silver lotus pendant on a link chain"},{"src":"/pieces/lotus-pendant-2.webp","alt":"Close view of the layered petals and centre stone"}]', null, '{}', true, 1),
  ('infinity-necklace', 'Lotus infinity necklace', 'necklaces', 2890, 'Two strands, one blue and one silver, crossing behind a small lotus.', array['Twin-strand infinity loop','Lotus at the crossing with a blue centre stone','Chain joins at both sides so the loop stays level']::text[], '[{"src":"/pieces/infinity-necklace-1.webp","alt":"Necklace with a blue and silver infinity loop and a small lotus"},{"src":"/pieces/infinity-necklace-2.webp","alt":"Close view of the lotus over the crossing strands"}]', null, '{}', true, 2),
  ('lotus-jhumkas', 'Lotus jhumkas', 'earrings', 1890, 'A lotus stud above a polished dome, finished with blue and pearl drops.', array['Ten small enamel petals around each dome','Alternating blue and pearl beads at the rim','Sold as a pair']::text[], '[{"src":"/pieces/lotus-jhumkas-1.webp","alt":"Pair of silver jhumka earrings with lotus tops"},{"src":"/pieces/lotus-jhumkas-2.webp","alt":"Close view of the dome, petals and bead drops"}]', null, '{}', true, 3),
  ('petal-drops', 'Petal drops', 'earrings', 1490, 'One oval blue stone hanging free inside a petal of clear stones.', array['Open petal frame','Round clear stone above','Hook fitting, sold as a pair']::text[], '[{"src":"/pieces/petal-drops-1.webp","alt":"Pair of drop earrings with blue oval stones in petal frames"},{"src":"/pieces/petal-drops-2.webp","alt":"Close view of one petal drop"}]', null, '{}', true, 4),
  ('lotus-studs', 'Lotus studs', 'earrings', 1290, 'The lotus on its own, sized to sit on the lobe.', array['Layered petals in blue and silver tone','Blue centre stone','Sold as a pair']::text[], '[{"src":"/pieces/lotus-studs-1.webp","alt":"Pair of blue and silver lotus stud earrings"},{"src":"/pieces/lotus-studs-2.webp","alt":"Close view of one lotus stud"}]', null, '{}', true, 5),
  ('blue-halo-ring', 'Blue halo ring', 'rings', 1990, 'An oval blue stone in a ring of small clear ones.', array['Oval centre stone','Clear stone halo and shoulders','Flat, polished band']::text[], '[{"src":"/pieces/blue-halo-ring-1.webp","alt":"Silver ring with an oval blue stone and clear halo"},{"src":"/pieces/blue-halo-ring-2.webp","alt":"The same ring from the side, showing the raised setting"}]', 'Ring size (Indian)', array['8','10','12','14','16','18','20']::text[], true, 6),
  ('twin-strand-ring', 'Twin strand ring', 'rings', 990, 'A blue strand and a silver strand, twisted all the way round.', array['Rounded strands, comfortable for daily wear','Same twist as the twin strand bangles']::text[], '[{"src":"/pieces/twin-strand-ring-1.webp","alt":"Ring made of twisted blue and silver strands"},{"src":"/pieces/twin-strand-ring-2.webp","alt":"The twisted ring standing on edge"}]', 'Ring size (Indian)', array['8','10','12','14','16','18','20']::text[], true, 7),
  ('blue-line-band', 'Blue line band', 'rings', 1690, 'Blue and clear stones in turn, set all the way round.', array['Stones sit low in the band','Stacks with the twin strand ring']::text[], '[{"src":"/pieces/blue-line-band-1.webp","alt":"Silver band set with alternating blue and clear stones"},{"src":"/pieces/blue-line-band-2.webp","alt":"The band standing on edge"}]', 'Ring size (Indian)', array['8','10','12','14','16','18','20']::text[], true, 8),
  ('twin-strand-bangle', 'Twin strand bangles', 'bangles-bracelets', 2190, 'Two slim bangles, each twisted from a blue and a silver strand.', array['Set of two','Closed bangle, slides over the hand']::text[], '[{"src":"/pieces/twin-strand-bangle-1.webp","alt":"Two bangles twisted from blue and silver strands"},{"src":"/pieces/twin-strand-bangle-2.webp","alt":"The bangles seen from the side"}]', 'Bangle size', array['2.2','2.4','2.6','2.8']::text[], true, 9),
  ('infinity-bracelet', 'Infinity bracelet', 'bangles-bracelets', 1590, 'The twin-strand infinity loop on a fine link chain.', array['Loop is blue on one side and silver on the other','Link chain bracelet']::text[], '[{"src":"/pieces/infinity-bracelet-1.webp","alt":"Chain bracelet with a blue and silver infinity loop"},{"src":"/pieces/infinity-bracelet-2.webp","alt":"Close view of the infinity loop"}]', null, '{}', true, 10),
  ('petal-anklet', 'Petal anklet', 'anklets', 1390, 'Small blue petals and pearl beads along a link chain.', array['Petal and pearl drops in turn','Sold singly']::text[], '[{"src":"/pieces/petal-anklet-1.webp","alt":"Chain anklet with blue petal and pearl drops"},{"src":"/pieces/petal-anklet-2.webp","alt":"Close view of one petal drop between pearls"}]', null, '{}', true, 11),
  ('lotus-hairpin', 'Lotus hairpin', 'hair', 1190, 'A full lotus on a two-pronged pin that holds a bun in place.', array['Waved prongs for grip','Blue centre stone']::text[], '[{"src":"/pieces/lotus-hairpin-1.webp","alt":"Two-pronged hairpin topped with a blue and silver lotus"},{"src":"/pieces/lotus-hairpin-2.webp","alt":"Close view of the lotus on the hairpin"}]', null, '{}', true, 12)
;
