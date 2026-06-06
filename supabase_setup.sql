-- ═══════════════════════════════════════════════════════════════
--  BrainSpark Lite — Supabase SQL Setup
--  Paste this entire file into:
--  Supabase Dashboard → SQL Editor → New Query → Run
-- ═══════════════════════════════════════════════════════════════


-- ── 1. PROFILES ──────────────────────────────────────────────
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text,
  avatar_url text,
  created_at timestamptz default now()
);
alter table public.profiles enable row level security;
create policy "Public read profiles"        on public.profiles for select using (true);
create policy "Users manage own profile"    on public.profiles for all    using (auth.uid() = id);

-- Auto-create profile on Google signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ── 2. NOTES (one row per user+subject+class+chapter) ────────
create table if not exists public.notes (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users(id) on delete cascade,
  subject     text        not null,
  class_level text        not null,
  chapter     text        not null,
  style       text        not null default 'Detailed',
  content     text        not null,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  -- THE key constraint: one note per user per chapter — never regenerated
  unique (user_id, subject, class_level, chapter)
);
alter table public.notes enable row level security;
create policy "Users own their notes" on public.notes for all using (auth.uid() = user_id);

-- Auto-update updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger notes_updated_at
  before update on public.notes
  for each row execute procedure public.set_updated_at();


-- ── 3. DOUBT SESSIONS ────────────────────────────────────────
create table if not exists public.doubt_sessions (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users(id) on delete cascade,
  subject     text,
  class_level text,
  chapter     text,
  messages    jsonb       not null default '[]'::jsonb,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
alter table public.doubt_sessions enable row level security;
create policy "Users own their doubt sessions"
  on public.doubt_sessions for all using (auth.uid() = user_id);
create trigger doubt_sessions_updated_at
  before update on public.doubt_sessions
  for each row execute procedure public.set_updated_at();


-- ── 4. POSTS ─────────────────────────────────────────────────
create table if not exists public.posts (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        references auth.users(id) on delete set null,
  display_name text,
  avatar_url   text,
  subject      text,
  class_level  text,
  body         text,
  image_url    text,
  tags         text[]      default '{}',
  likes        integer     default 0,
  anon         boolean     default false,
  grad         text        default '135deg,#6366F1,#8B5CF6',
  created_at   timestamptz default now()
);
alter table public.posts enable row level security;
create policy "Anyone can read posts"        on public.posts for select using (true);
create policy "Auth users can insert posts"  on public.posts for insert with check (auth.uid() = user_id);
create policy "Owner can delete own post"    on public.posts for delete using (auth.uid() = user_id);


-- ── 5. POST LIKES (prevents double-liking) ───────────────────
create table if not exists public.post_likes (
  post_id    uuid references public.posts(id) on delete cascade,
  user_id    uuid references auth.users(id)   on delete cascade,
  created_at timestamptz default now(),
  primary key (post_id, user_id)
);
alter table public.post_likes enable row level security;
create policy "Auth users manage own likes"
  on public.post_likes for all using (auth.uid() = user_id);

-- Atomic toggle — returns true=liked, false=unliked
create or replace function public.toggle_like(p_post_id uuid)
returns boolean language plpgsql security definer as $$
declare already boolean;
begin
  select exists(
    select 1 from public.post_likes
    where post_id = p_post_id and user_id = auth.uid()
  ) into already;
  if already then
    delete from public.post_likes where post_id = p_post_id and user_id = auth.uid();
    update public.posts set likes = greatest(0, likes - 1) where id = p_post_id;
    return false;
  else
    insert into public.post_likes (post_id, user_id) values (p_post_id, auth.uid()) on conflict do nothing;
    update public.posts set likes = likes + 1 where id = p_post_id;
    return true;
  end if;
end;
$$;


-- ── 6. COMMENTS ──────────────────────────────────────────────
create table if not exists public.comments (
  id          uuid        primary key default gen_random_uuid(),
  post_id     uuid        not null references public.posts(id) on delete cascade,
  user_id     uuid        references auth.users(id) on delete set null,
  author_name text        not null,
  body        text        not null,
  is_ai       boolean     default false,
  created_at  timestamptz default now()
);
alter table public.comments enable row level security;
create policy "Anyone can read comments"    on public.comments for select using (true);
create policy "Auth users insert comments"  on public.comments for insert with check (auth.uid() = user_id);
create policy "Owner deletes own comment"   on public.comments for delete using (auth.uid() = user_id);
create index if not exists comments_post_id_idx on public.comments (post_id, created_at asc);


-- ── 7. ACTIVITY LOG (drives History tab) ─────────────────────
create table if not exists public.activity_log (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users(id) on delete cascade,
  type        text        not null check (type in ('note','doubt','post')),
  subject     text,
  class_level text,
  chapter     text,
  ref_id      uuid,
  created_at  timestamptz default now()
);
alter table public.activity_log enable row level security;
create policy "Users own their history"
  on public.activity_log for all using (auth.uid() = user_id);
create index if not exists activity_log_user_idx
  on public.activity_log (user_id, created_at desc);


-- ── 8. STORAGE BUCKET (run in Dashboard → Storage) ───────────
-- Supabase Dashboard → Storage → New Bucket
--   Name:   post-images
--   Public: ON  (toggle it on)
--
-- Then in Dashboard → Storage → post-images → Policies add:
--   SELECT policy: bucket_id = 'post-images'              (public)
--   INSERT policy: auth.uid()::text = (storage.foldername(name))[1]
--   DELETE policy: auth.uid()::text = (storage.foldername(name))[1]
-- ─────────────────────────────────────────────────────────────
