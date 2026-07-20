-- Precomputed coursework for the curated catalog. Each item's cards and
-- summary are generated once by an admin run (scripts/prepare-catalog.mjs)
-- and copied per user on tap, so the LLM pipeline no longer runs per user
-- for curated picks.

alter table catalog_items add column summary_md text;

create table catalog_cards (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid not null references catalog_items on delete cascade,
  question text not null,
  answer text not null,
  concept text,
  depth int default 1 check (depth between 1 and 5),
  prereq_rank int
);

create index catalog_cards_item_idx on catalog_cards (catalog_item_id, prereq_rank);

alter table catalog_cards enable row level security;
create policy "catalog cards are public" on catalog_cards for select using (true);

-- New public tables are no longer auto-exposed to the API roles.
grant select on catalog_cards to anon, authenticated;

-- Copy a prepared catalog item into the caller's account in one call:
-- a ready source row plus all of the item's cards. Returns the new source
-- id, or null when the item has no prepared cards yet (the client then
-- falls back to live ingestion of the underlying URL).
create function public.clone_catalog_item(item_id uuid, target_track uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  item catalog_items%rowtype;
  new_source uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  perform 1 from tracks where id = target_track and user_id = uid;
  if not found then
    raise exception 'track not found';
  end if;
  select * into item from catalog_items where id = item_id;
  if not found then
    raise exception 'catalog item not found';
  end if;
  if not exists (select 1 from catalog_cards where catalog_item_id = item_id) then
    return null;
  end if;

  insert into sources (user_id, track_id, kind, title, url, status, summary_md)
  values (uid, target_track, 'catalog', item.title, item.url, 'ready', item.summary_md)
  returning id into new_source;

  insert into cards
    (user_id, source_id, track_id, question, answer, concept, depth, prereq_rank, state)
  select uid, new_source, target_track, question, answer, concept, depth, prereq_rank, 'new'
  from catalog_cards
  where catalog_item_id = item_id
  order by prereq_rank;

  return new_source;
end;
$$;

revoke execute on function public.clone_catalog_item(uuid, uuid) from public, anon;
grant execute on function public.clone_catalog_item(uuid, uuid) to authenticated;
