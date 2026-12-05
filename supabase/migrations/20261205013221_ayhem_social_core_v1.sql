-- AYHEM Social Core v1 — additive schema only.
-- Does not alter or delete any existing AYHEM tables or records.

create table public.social_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  bio text not null default '',
  avatar_path text,
  cover_path text,
  website text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_profiles_handle_format check (handle ~ '^[a-z0-9_]{3,30}$'),
  constraint social_profiles_display_name_length check (char_length(display_name) between 1 and 80),
  constraint social_profiles_bio_length check (char_length(bio) <= 500)
);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  media_path text,
  visibility text not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_posts_body_length check (char_length(body) between 1 and 5000),
  constraint social_posts_visibility check (visibility in ('public','followers','private'))
);

create table public.social_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followed_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint social_follows_no_self check (follower_id <> followed_id)
);

create table public.social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint social_comments_body_length check (char_length(body) between 1 and 1500)
);

create table public.social_reactions (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null default 'like',
  created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  constraint social_reactions_type check (reaction in ('like','love','celebrate','support','insightful'))
);

create table public.social_saved_posts (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index social_posts_author_created_idx on public.social_posts (author_id, created_at desc);
create index social_posts_feed_created_idx on public.social_posts (created_at desc) where visibility = 'public';
create index social_comments_post_created_idx on public.social_comments (post_id, created_at);
create index social_follows_followed_idx on public.social_follows (followed_id, follower_id);
create index social_reactions_user_idx on public.social_reactions (user_id, post_id);
create index social_saved_posts_user_created_idx on public.social_saved_posts (user_id, created_at desc);

alter table public.social_profiles enable row level security;
alter table public.social_posts enable row level security;
alter table public.social_follows enable row level security;
alter table public.social_comments enable row level security;
alter table public.social_reactions enable row level security;
alter table public.social_saved_posts enable row level security;

grant select on public.social_profiles to anon, authenticated;
grant insert, update on public.social_profiles to authenticated;
grant select on public.social_posts to anon, authenticated;
grant insert, update, delete on public.social_posts to authenticated;
grant select on public.social_follows to authenticated;
grant insert, delete on public.social_follows to authenticated;
grant select on public.social_comments to anon, authenticated;
grant insert, update, delete on public.social_comments to authenticated;
grant select on public.social_reactions to anon, authenticated;
grant insert, delete on public.social_reactions to authenticated;
grant select, insert, delete on public.social_saved_posts to authenticated;

create policy "social profiles are publicly readable"
on public.social_profiles for select to anon, authenticated using (true);
create policy "users create their own social profile"
on public.social_profiles for insert to authenticated
with check ((select auth.uid()) = id);
create policy "users update their own social profile"
on public.social_profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "visible social posts can be read"
on public.social_posts for select to anon, authenticated
using (
  visibility = 'public'
  or author_id = (select auth.uid())
  or (visibility = 'followers' and exists (
    select 1 from public.social_follows f
    where f.follower_id = (select auth.uid())
      and f.followed_id = social_posts.author_id
  ))
);
create policy "users create their own social posts"
on public.social_posts for insert to authenticated
with check ((select auth.uid()) = author_id);
create policy "users update their own social posts"
on public.social_posts for update to authenticated
using ((select auth.uid()) = author_id)
with check ((select auth.uid()) = author_id);
create policy "users delete their own social posts"
on public.social_posts for delete to authenticated
using ((select auth.uid()) = author_id);

create policy "users see follow edges involving themselves"
on public.social_follows for select to authenticated
using (follower_id = (select auth.uid()) or followed_id = (select auth.uid()));
create policy "users follow from their own account"
on public.social_follows for insert to authenticated
with check (follower_id = (select auth.uid()) and follower_id <> followed_id);
create policy "users unfollow from their own account"
on public.social_follows for delete to authenticated
using (follower_id = (select auth.uid()));

create policy "comments visible with their parent post"
on public.social_comments for select to anon, authenticated
using (exists (select 1 from public.social_posts p where p.id = social_comments.post_id));
create policy "users comment as themselves on visible posts"
on public.social_comments for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (select 1 from public.social_posts p where p.id = social_comments.post_id)
);
create policy "users update their own comments"
on public.social_comments for update to authenticated
using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));
create policy "users delete their own comments"
on public.social_comments for delete to authenticated
using (author_id = (select auth.uid()));

create policy "reactions visible with their parent post"
on public.social_reactions for select to anon, authenticated
using (exists (select 1 from public.social_posts p where p.id = social_reactions.post_id));
create policy "users react as themselves"
on public.social_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.social_posts p where p.id = social_reactions.post_id)
);
create policy "users remove their own reactions"
on public.social_reactions for delete to authenticated
using (user_id = (select auth.uid()));

create policy "users read their saved posts"
on public.social_saved_posts for select to authenticated
using (user_id = (select auth.uid()));
create policy "users save visible posts"
on public.social_saved_posts for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.social_posts p where p.id = social_saved_posts.post_id)
);
create policy "users unsave their posts"
on public.social_saved_posts for delete to authenticated
using (user_id = (select auth.uid()));
