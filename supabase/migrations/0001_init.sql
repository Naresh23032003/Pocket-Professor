-- Pocket Professor — initial schema (spec §2)

-- Users come from Supabase auth; this holds app settings.
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  daily_new_card_limit int default 15,
  session_target_minutes int default 5,
  notification_time time,                   -- null = notifications off
  notification_mode text default 'daily'
    check (notification_mode in ('daily', 'weekly_digest', 'off')),
  voice_id text default 'device',
  answer_mode text default 'hold_to_talk'
    check (answer_mode in ('hold_to_talk', 'hands_free', 'typed')),
  visual_ingestion boolean default false,   -- extract slide/diagram content from videos
  tts_speed real default 1.0,
  created_at timestamptz default now()
);

create table tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  name text not null,                       -- "Machine learning"
  goal text,                                -- free text: "crack ML interviews"
  exam_date date,                           -- optional; boosts priority as it nears
  priority int default 1 check (priority between 1 and 3),
  color text,
  created_at timestamptz default now()
);

create table sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  track_id uuid references tracks on delete set null,
  kind text not null check (kind in ('youtube', 'pdf', 'catalog')),
  title text,
  url text,                                 -- youtube url or storage path
  status text default 'pending'
    check (status in ('pending', 'processing', 'ready', 'failed')),
  failure_reason text,                      -- human-readable, shown to the user
  raw_text text,                            -- transcript / extracted text
  summary_md text,                          -- LLM-written notes, markdown
  duration_minutes int,
  created_at timestamptz default now()
);

create table cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  source_id uuid references sources on delete cascade,
  track_id uuid references tracks on delete cascade,
  question text not null,
  answer text not null,
  concept text,                             -- short concept name, for stats
  depth int default 1 check (depth between 1 and 5),
  prereq_rank int,                          -- ordering within the source
  state text default 'new'
    check (state in ('new', 'learning', 'review', 'suspended')),
  created_at timestamptz default now()
);

-- One row per card; FSRS memory state. Updated after every review.
create table card_state (
  card_id uuid primary key references cards on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  stability real,
  difficulty real,
  due timestamptz,
  reps int default 0,
  lapses int default 0,
  last_review timestamptz
);

-- Append-only review log (never update). Feeds stats + FSRS optimizer later.
create table reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles on delete cascade,
  card_id uuid references cards on delete cascade,
  rating int not null check (rating between 1 and 4), -- 1 again .. 4 easy
  mode text not null check (mode in ('voice', 'text')),
  answer_transcript text,
  grader_feedback text,
  reviewed_at timestamptz default now()
);

-- Curated starter catalog (global, admin-managed, no user_id).
-- Stores only links + metadata; never redistributes ingested content.
create table catalog_items (
  id uuid primary key default gen_random_uuid(),
  track_template text not null,             -- "Machine learning"
  title text,
  author text,
  url text,
  kind text check (kind in ('youtube', 'playlist', 'pdf_link')),
  blurb text,
  order_rank int
);

-- Indexes for the hot paths: daily queue + stats.
create index cards_user_track_idx on cards (user_id, track_id);
create index cards_source_idx on cards (source_id);
create index card_state_user_due_idx on card_state (user_id, due);
create index reviews_user_time_idx on reviews (user_id, reviewed_at);
create index sources_user_idx on sources (user_id);
create index tracks_user_idx on tracks (user_id);

-- Row-level security on all tables.
alter table profiles enable row level security;
alter table tracks enable row level security;
alter table sources enable row level security;
alter table cards enable row level security;
alter table card_state enable row level security;
alter table reviews enable row level security;
alter table catalog_items enable row level security;

create policy "own profile" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own tracks" on tracks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own sources" on sources
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own cards" on cards
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own card_state" on card_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- reviews: insert + read only. Append-only log — no update/delete policy exists.
create policy "read own reviews" on reviews for select using (auth.uid() = user_id);
create policy "append own reviews" on reviews for insert with check (auth.uid() = user_id);
-- catalog: world-readable, admin-managed via service role only.
create policy "catalog is public" on catalog_items for select using (true);

-- Create a profile row on signup.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
