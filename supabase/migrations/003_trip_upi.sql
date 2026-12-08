begin;
create table public.trip_payment_handles (
  trip_id uuid not null references public.trips(id) on delete cascade,
  member_id uuid not null,
  handle text not null check (length(handle) <= 100 and handle ~ '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$'),
  primary key (trip_id, member_id)
);
alter table public.trip_payment_handles enable row level security;
revoke all on public.trip_payment_handles from public, anon, authenticated;
grant select on public.trip_payment_handles to authenticated;
create policy trip_members_read_handles on public.trip_payment_handles for select
  to authenticated using (public.ts_access(trip_id));

create function public.ts_save_upi(t uuid, previous text, value text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare owner_id uuid; current_handle text;
begin
  select id into strict owner_id from trip_members
    where trip_id=t and account=auth.uid() for update;
  select handle into current_handle from trip_payment_handles where trip_id=t and member_id=owner_id;
  if current_handle is distinct from nullif(previous,'') then
    raise exception 'Your UPI ID changed. Reopen Members and try again.';
  end if;
  if nullif(trim(value),'') is null then
    delete from trip_payment_handles where trip_id=t and member_id=owner_id;
  else
    insert into trip_payment_handles values(t,owner_id,trim(value))
      on conflict(trip_id,member_id) do update set handle=excluded.handle;
  end if;
end $$;
revoke all on function public.ts_save_upi(uuid,text,text) from public,anon,authenticated;
grant execute on function public.ts_save_upi(uuid,text,text) to authenticated;
commit;
