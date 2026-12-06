-- Disable AYHEM's application-level per-user AI request cap.
-- Provider-side quotas and abuse protections remain in effect.
-- Keep the RPC response contract used by ayhem-openai-chat/index.ts.

create or replace function public.ayhem_consume_rate_limit()
returns table (
  allowed boolean,
  remaining integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  return query
    select true, 2147483647, pg_catalog.clock_timestamp() + interval '60 seconds';
end;
$$;

revoke all on function public.ayhem_consume_rate_limit() from public, anon;
grant execute on function public.ayhem_consume_rate_limit() to authenticated;

comment on function public.ayhem_consume_rate_limit() is
  'AYHEM per-user request limiter disabled: authenticated users are not blocked by an application-level request quota.';
