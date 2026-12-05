-- AYHEM Social supporting indexes v1. Additive and non-destructive.
create index if not exists social_comments_author_created_idx
  on public.social_comments (author_id, created_at desc);
create index if not exists social_saved_posts_post_idx
  on public.social_saved_posts (post_id);
