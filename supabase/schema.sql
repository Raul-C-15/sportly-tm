-- ============================================================================
-- SportlyTM – Meciuri & Terenuri Timișoara
-- Schema PostgreSQL + Row Level Security (RLS) + Indexuri + Realtime (Supabase)
-- Respectă Supabase Postgres Best Practices & Security Advisors
-- ============================================================================

-- 1. Tabel Profiluri Jucători (legat de auth.users)
create table if not exists public.profiles (
  id text primary key,
  email text,
  revolut_tag text,
  name text not null,
  age integer not null default 25,
  neighborhood text not null default 'Centru / Cetate',
  avatar_color text not null default 'emerald',
  avatar_url text,
  bio text not null default 'Pasionat de mișcare și fair-play în Timișoara!',
  preferred_sports jsonb not null default '[{"sport":"Fotbal Sintetic","level":"Intermediar"}]'::jsonb,
  availability text not null default 'După 18:30 în timpul săptămânii & Weekend',
  vibe_tag text not null default 'Fair-play & voie bună',
  matches_played_base integer not null default 1,
  favorite_sport text not null default 'Fotbal Sintetic',
  updated_at timestamptz not null default now()
);

-- 2. Tabel Terenuri Comunitare adăugate pe hartă (peste cele 215+ verificate)
create table if not exists public.custom_venues (
  id text primary key,
  created_by text not null,
  name text not null,
  neighborhood text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  is_free boolean not null default true,
  hourly_rate integer not null default 0,
  sports text[] not null default array['Fotbal Sintetic'],
  surface text not null default 'Teren sportiv outdoor',
  has_lighting boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Tabel Meciuri Deschise
create table if not exists public.matches (
  id text primary key,
  sport text not null,
  sport_sub_label text,
  skill_level text not null,
  title text not null,
  venue_id text not null,
  venue_name text not null,
  neighborhood text not null,
  address text not null,
  is_free boolean not null default false,
  total_cost integer not null default 0,
  revolut_tag text,
  date_iso text not null,
  time text not null,
  total_spots integer not null default 10,
  host_id text not null,
  guest_friends_count integer not null default 0,
  host_note text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- 4. Tabel Participanți la Meci & Evidență Plată (înscrieri real-time + has_paid)
create table if not exists public.match_participants (
  match_id text not null references public.matches(id) on delete cascade,
  user_id text not null,
  has_paid boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

-- 5. Tabel Mesaje Chat Meci
create table if not exists public.match_messages (
  id text primary key,
  match_id text not null references public.matches(id) on delete cascade,
  sender_id text not null,
  text text not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- 6. Tabel Status Teren Confirmat de Comunitate
create table if not exists public.venue_reports (
  id text primary key,
  venue_id text not null,
  user_id text not null,
  author_name text not null default 'Jucător Timișoara',
  status_tags text[] not null default '{}',
  crowd_level text not null default 'Moderat',
  note text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- 7. Tabel Checklist Echipament Meci
create table if not exists public.match_equipment (
  id text primary key,
  match_id text not null references public.matches(id) on delete cascade,
  label text not null,
  claimed_by_user_id text,
  claimed_by_name text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- Indexuri pentru performanță la join-uri și sortări Realtime
create index if not exists idx_matches_created_at on public.matches (created_at desc);
create index if not exists idx_matches_host_id on public.matches (host_id);
create index if not exists idx_match_participants_user_id on public.match_participants (user_id);
create index if not exists idx_match_messages_match_created on public.match_messages (match_id, created_at asc);
create index if not exists idx_venue_reports_venue_created on public.venue_reports (venue_id, created_at desc);
create index if not exists idx_match_equipment_match_id on public.match_equipment (match_id, created_at asc);

-- Expunere explicită către rolurile Data API (anon & authenticated) + RLS activat
grant select on public.profiles, public.custom_venues, public.matches, public.match_participants, public.match_messages, public.venue_reports, public.match_equipment to anon, authenticated;
grant insert, update, delete on public.profiles, public.custom_venues, public.matches, public.match_participants, public.match_messages, public.venue_reports, public.match_equipment to authenticated;

-- ============================================================================
-- Row Level Security (RLS) cu (select auth.uid()) pentru caching initPlan
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.custom_venues enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.match_messages enable row level security;
alter table public.venue_reports enable row level security;
alter table public.match_equipment enable row level security;

-- Profiles
create policy "Public read profiles" on public.profiles
  for select to anon, authenticated using (id not like 'user-%');

create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid())::text = id);

create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid())::text = id)
  with check ((select auth.uid())::text = id);

-- Custom Venues
create policy "Public read custom_venues" on public.custom_venues
  for select to anon, authenticated using (true);

create policy "Authenticated insert own custom_venues" on public.custom_venues
  for insert to authenticated
  with check ((select auth.uid())::text = created_by);

-- Matches
create policy "Public read matches" on public.matches
  for select to anon, authenticated using (host_id not like 'user-%');

create policy "Authenticated insert matches" on public.matches
  for insert to authenticated
  with check ((select auth.uid())::text = host_id);

create policy "Host update own matches" on public.matches
  for update to authenticated
  using ((select auth.uid())::text = host_id)
  with check ((select auth.uid())::text = host_id);

create policy "Host delete own matches" on public.matches
  for delete to authenticated
  using ((select auth.uid())::text = host_id);

-- Match Participants
create policy "Public read participants" on public.match_participants
  for select to anon, authenticated using (user_id not like 'user-%');

create policy "Authenticated join match" on public.match_participants
  for insert to authenticated
  with check ((select auth.uid())::text = user_id);

create policy "Authenticated update own participant payment" on public.match_participants
  for update to authenticated
  using ((select auth.uid())::text = user_id)
  with check ((select auth.uid())::text = user_id);

create policy "Authenticated leave match" on public.match_participants
  for delete to authenticated
  using ((select auth.uid())::text = user_id);

-- Match Messages
create policy "Public read match_messages" on public.match_messages
  for select to anon, authenticated using (true);

create policy "Authenticated post message" on public.match_messages
  for insert to authenticated
  with check ((select auth.uid())::text = sender_id);

-- Venue Reports
create policy "Public read venue_reports" on public.venue_reports
  for select to anon, authenticated using (user_id not like 'user-%');

create policy "Authenticated insert own venue_reports" on public.venue_reports
  for insert to authenticated
  with check ((select auth.uid())::text = user_id);

create policy "Authenticated delete own venue_reports" on public.venue_reports
  for delete to authenticated
  using ((select auth.uid())::text = user_id);

-- Match Equipment
create policy "Public read match_equipment" on public.match_equipment
  for select to anon, authenticated using (true);

create policy "Authenticated insert match_equipment" on public.match_equipment
  for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated claim or release match_equipment" on public.match_equipment
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated delete match_equipment" on public.match_equipment
  for delete to authenticated
  using ((select auth.uid()) is not null);

-- ============================================================================
-- Trigger intern securizat la creare cont nou (fără execuție publică directă)
-- ============================================================================
create or replace function public.handle_new_sportly_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_sport text := coalesce(new.raw_user_meta_data->>'favorite_sport', 'Fotbal Sintetic');
begin
  insert into public.profiles (
    id,
    email,
    name,
    age,
    neighborhood,
    avatar_color,
    favorite_sport,
    preferred_sports
  )
  values (
    new.id::text,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data->>'age', '')::integer, 25),
    coalesce(new.raw_user_meta_data->>'neighborhood', 'Centru / Cetate'),
    coalesce(new.raw_user_meta_data->>'avatar_color', 'emerald'),
    v_sport,
    jsonb_build_array(jsonb_build_object('sport', v_sport, 'level', 'Intermediar'))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_sportly_user() from public, anon, authenticated;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_sportly_user();

-- ============================================================================
-- Activare Supabase Realtime pe tabelele interactive
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.custom_venues;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_participants;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.venue_reports;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_equipment;
exception when duplicate_object then null;
end $$;


-- ============================================================================
-- 8. Notificări Cloud în Timp Real & Abonamente Web Push (iOS PWA / Android / Web)
-- ============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  actor_id text,
  actor_name text,
  match_id text references public.matches(id) on delete cascade,
  kind text not null default 'system',
  title text not null,
  body text not null,
  open_chat boolean not null default false,
  is_read boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id)
  where is_read = false;

create index if not exists idx_notifications_match_id
  on public.notifications (match_id);

revoke all on table public.notifications from public, anon;
grant select, update, delete on table public.notifications to authenticated;
alter table public.notifications enable row level security;

create policy "Users read own notifications" on public.notifications
  for select to authenticated
  using ((select auth.uid())::text = user_id);

create policy "Users update own notifications" on public.notifications
  for update to authenticated
  using ((select auth.uid())::text = user_id)
  with check ((select auth.uid())::text = user_id);

create policy "Users delete own notifications" on public.notifications
  for delete to authenticated
  using ((select auth.uid())::text = user_id);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions (user_id);

revoke all on table public.push_subscriptions from public, anon;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
alter table public.push_subscriptions enable row level security;

create policy "Users select own push_subscriptions" on public.push_subscriptions
  for select to authenticated
  using ((select auth.uid())::text = user_id);

create policy "Users insert own push_subscriptions" on public.push_subscriptions
  for insert to authenticated
  with check ((select auth.uid())::text = user_id);

create policy "Users update own push_subscriptions" on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid())::text = user_id)
  with check ((select auth.uid())::text = user_id);

create policy "Users delete own push_subscriptions" on public.push_subscriptions
  for delete to authenticated
  using ((select auth.uid())::text = user_id);

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- 9. Supabase Storage: Bucket Public „avatars” + Politici RLS pe folder <uid>/
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users select own avatar objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users upload own avatar objects"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users update own avatar objects"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete own avatar objects"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ============================================================================
-- 10. Invitații directe la meci (public.match_invites + trigger notificare & Push)
-- ============================================================================
create table if not exists public.match_invites (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id) on delete cascade,
  sender_id text not null,
  recipient_id text not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (match_id, sender_id, recipient_id)
);

create index if not exists idx_match_invites_sender_id
  on public.match_invites (sender_id);

create index if not exists idx_match_invites_recipient_id
  on public.match_invites (recipient_id);

revoke all on table public.match_invites from public, anon;
grant select, insert on table public.match_invites to authenticated;
alter table public.match_invites enable row level security;

create policy "Users read own sent or received match_invites"
  on public.match_invites for select
  to authenticated
  using (
    (select auth.uid())::text = sender_id
    or (select auth.uid())::text = recipient_id
  );

create policy "Participants insert match_invites"
  on public.match_invites for insert
  to authenticated
  with check (
    (select auth.uid())::text = sender_id
    and sender_id <> recipient_id
    and recipient_id not like 'user-%'
    and exists (
      select 1
      from public.matches m
      where m.id = match_id
        and (
          m.host_id = (select auth.uid())::text
          or exists (
            select 1
            from public.match_participants mp
            where mp.match_id = match_id
              and mp.user_id = (select auth.uid())::text
          )
        )
    )
  );

-- ============================================================================
-- 11. Reminder automat înainte de meci (pg_cron la fiecare 5 min, Europe/Bucharest)
-- ============================================================================
create extension if not exists pg_cron with schema pg_catalog;

-- Job activ în cron.job: 'sportlytm-match-reminders' ('*/5 * * * *')
-- Apelează private.dispatch_upcoming_match_reminders() care inserează idempotent
-- în public.notifications (kind = 'reminder') cu ~90 min înainte de startul meciului
-- și declanșează automat notificarea live + Web Push prin Edge Function push-notify.

-- ============================================================================
-- 12. Scor Final Meci & Voturi Fair-Play (public.match_kudos)
-- ============================================================================
alter table public.matches
  add column if not exists final_score text;

create table if not exists public.match_kudos (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id) on delete cascade,
  voter_id text not null,
  target_user_id text not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (match_id, voter_id, target_user_id)
);

create index if not exists idx_match_kudos_target_user_id
  on public.match_kudos (target_user_id);

create index if not exists idx_match_kudos_match_id
  on public.match_kudos (match_id);

grant select on table public.match_kudos to anon, authenticated;
grant insert, delete on table public.match_kudos to authenticated;
alter table public.match_kudos enable row level security;

create policy "Public read match_kudos"
  on public.match_kudos for select
  to anon, authenticated
  using (
    voter_id not like 'user-%'
    and target_user_id not like 'user-%'
  );

create policy "Participants insert match_kudos"
  on public.match_kudos for insert
  to authenticated
  with check (
    (select auth.uid())::text = voter_id
    and voter_id <> target_user_id
    and target_user_id not like 'user-%'
    and exists (
      select 1
      from public.matches m
      where m.id = match_id
        and (
          m.host_id = (select auth.uid())::text
          or exists (
            select 1
            from public.match_participants mp
            where mp.match_id = match_id
              and mp.user_id = (select auth.uid())::text
          )
        )
    )
  );

create policy "Voters delete own match_kudos"
  on public.match_kudos for delete
  to authenticated
  using ((select auth.uid())::text = voter_id);


-- ============================================================================
-- 13. Rezervări Terenuri – Etapa 1 (Request-to-Book + Magic Link fără cont)
-- ============================================================================
create schema if not exists private;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  venue_id text not null,
  venue_name text not null,
  venue_address text not null default '',
  match_id text references public.matches(id) on delete cascade,
  organizer_id text not null,
  sport text not null,
  players_count integer not null default 10 check (players_count between 2 and 40),
  start_time timestamptz not null,
  end_time timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  source text not null default 'app'
    check (source in ('app', 'phone_manual')),
  proposed_note text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint bookings_valid_interval check (end_time > start_time)
);

create unique index if not exists uniq_bookings_active_per_match
  on public.bookings (match_id)
  where match_id is not null and status in ('pending', 'confirmed');

create index if not exists idx_bookings_match_id
  on public.bookings (match_id)
  where match_id is not null;

create index if not exists idx_bookings_venue_start
  on public.bookings (venue_id, start_time desc);

create index if not exists idx_bookings_organizer_created
  on public.bookings (organizer_id, created_at desc);

revoke all on table public.bookings from public, anon, authenticated;
grant select on table public.bookings to anon, authenticated;
alter table public.bookings enable row level security;

create policy "Public read non-demo bookings"
  on public.bookings for select
  to anon, authenticated
  using (organizer_id not like 'user-%');

do $$
begin
  alter publication supabase_realtime add table public.bookings;
exception when duplicate_object then null;
end $$;

create table if not exists private.booking_secrets (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  organizer_phone text not null,
  confirm_token text not null unique,
  created_at timestamptz not null default now()
);

revoke all on table private.booking_secrets from public, anon, authenticated;
alter table private.booking_secrets enable row level security;

create policy "Deny direct client access to booking_secrets"
  on private.booking_secrets for all
  to anon, authenticated
  using (false)
  with check (false);

-- RPC-uri în public (SECURITY INVOKER) care deleagă către funcțiile SECURITY DEFINER din schema private:
-- 1. public.create_booking_request(...) -> private.create_booking_request(...) [TO authenticated]
-- 2. public.get_organizer_booking_secret(p_booking_id uuid) -> private.get_organizer_booking_secret(...) [TO authenticated]
-- 3. public.cancel_booking_request(p_booking_id uuid) -> private.cancel_booking_request(...) [TO authenticated]
-- 4. public.get_booking_by_token(p_token text) -> private.get_booking_by_token(...) [TO anon, authenticated]
-- 5. public.respond_booking_by_token(p_token text, p_decision text, p_proposed_note text) -> private.respond_booking_by_token(...) [TO anon, authenticated]
