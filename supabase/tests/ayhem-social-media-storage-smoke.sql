-- AYHEM Social Media Storage structural smoke test (read-only)
select
  b.id,
  b.public,
  b.file_size_limit,
  b.allowed_mime_types,
  count(p.policyname) filter (where p.tablename = 'objects') as storage_object_policies
from storage.buckets b
left join pg_policies p
  on p.schemaname = 'storage'
 and p.tablename = 'objects'
 and p.policyname in (
   'ayhem social media read visible post assets',
   'ayhem social media upload own post assets',
   'ayhem social media delete own post assets'
 )
where b.id = 'ayhem-social-media'
group by b.id, b.public, b.file_size_limit, b.allowed_mime_types;
