-- AYHEM Social Media Storage v1: private bucket, row-aware access only.
-- Additive: does not modify existing AYHEM memory tables or objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ayhem-social-media',
  'ayhem-social-media',
  false,
  15728640,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
)
on conflict (id) do nothing;

create policy "ayhem social media read visible post assets"
on storage.objects for select to authenticated
using (
  bucket_id = 'ayhem-social-media'
  and (storage.foldername(name))[1] = 'posts'
  and (storage.foldername(name))[2] is not null
  and exists (
    select 1 from public.social_posts p
    where p.id::text = (storage.foldername(name))[2]
      and p.media_path = name
  )
);

create policy "ayhem social media upload own post assets"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ayhem-social-media'
  and (storage.foldername(name))[1] = 'posts'
  and (storage.foldername(name))[2] is not null
  and exists (
    select 1 from public.social_posts p
    where p.id::text = (storage.foldername(name))[2]
      and p.author_id = (select auth.uid())
      and p.media_path is null
  )
);

create policy "ayhem social media delete own post assets"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ayhem-social-media'
  and (storage.foldername(name))[1] = 'posts'
  and (storage.foldername(name))[2] is not null
  and exists (
    select 1 from public.social_posts p
    where p.id::text = (storage.foldername(name))[2]
      and p.author_id = (select auth.uid())
  )
);
