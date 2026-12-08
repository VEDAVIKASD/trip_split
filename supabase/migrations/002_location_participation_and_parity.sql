begin;
create or replace function public.ts_participates(m jsonb, instant timestamptz) returns boolean
language sql immutable set search_path=public,pg_temp as $$
 select instant between (m->>'joined')::timestamptz and coalesce((m->>'left')::timestamptz,'infinity')
 or exists(select from jsonb_array_elements(coalesce(m->'periods','[]')) p where instant between (p->>'joined')::timestamptz and (p->>'left')::timestamptz)
$$;
create or replace function public.ts_participation(t uuid, expected bigint, operation text, departure timestamptz default null, target uuid default null, note text default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d jsonb; me trip_members%rowtype;m jsonb; person uuid; i integer; stamp timestamptz:=clock_timestamp();at_text text; label text;
begin
 select document into strict d from trips where id=t for update;
 select * into strict me from trip_members where trip_id=t and account=auth.uid();
 if (d->>'revision')::bigint<>expected then raise exception 'Conflict detected. Refresh and retry';end if;
 person:=me.id;
 if operation='transfer' then
   if d->>'admin'<>me.id::text then raise exception 'Only the owner can transfer ownership';end if;
   if target=me.id then raise exception 'Choose another member';end if;
   person:=target;
 end if;
 select value,ordinality-1 into strict m,i from jsonb_array_elements(d->'members') with ordinality where value->>'id'=person::text;
 at_text:=to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 case operation
 when 'schedule','cancel','leave' then
   if person::text=d->>'admin' then raise exception 'Transfer ownership first';end if;
   if (m->>'left')::timestamptz<stamp then raise exception 'Membership already ended';end if;
   if operation='schedule' and (departure is null or departure<=stamp or departure<(m->>'joined')::timestamptz) then raise exception 'Choose a future departure';end if;
   m:=jsonb_set(m,'{left}',case when operation='cancel' then 'null'::jsonb when operation='leave' then to_jsonb(at_text) else to_jsonb(to_char(departure at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) end);
   label:=case operation when 'schedule' then 'Scheduled departure' when 'cancel' then 'Cancelled departure' else 'Left trip' end;
 when 'rejoin' then
   if (m->>'left') is null or (m->>'left')::timestamptz>=stamp or d->>'status'='completed' then raise exception 'Rejoining unavailable';end if;
   m:=m||jsonb_build_object('periods',coalesce(m->'periods','[]')||jsonb_build_array(jsonb_build_object('joined',m->'joined','left',m->'left')),'joined',at_text,'left',null);
   label:='Rejoined trip';
 when 'transfer' then
   if (m->>'joined')::timestamptz>stamp or m->>'left' is not null then raise exception 'Choose an active member without a scheduled departure';end if;
   m:=jsonb_set(m,'{role}','"admin"');d:=jsonb_set(d,'{admin}',to_jsonb(person));label:='Transferred trip ownership';
 when 'correction' then
   if length(trim(coalesce(note,''))) not between 1 and 500 then raise exception 'Describe the requested correction';end if;
   label:='Requested participation correction · '||trim(note);
 else raise exception 'Invalid participation operation';
 end case;
 if operation in ('schedule','cancel','leave') then
 d:=jsonb_set(d,'{review}',(select coalesce(jsonb_agg(distinct review_id),'[]') from (
 select jsonb_array_elements_text(d->'review') review_id
 union select e->>'id' from jsonb_array_elements(d->'expenses') e where ts_participates(me.body,(e->>'at')::timestamptz) is distinct from ts_participates(m,(e->>'at')::timestamptz)
 ) ids));
 end if;
 d:=jsonb_set(d,array['members',i::text],m);
 d:=d||jsonb_build_object('updated',at_text,'revision',expected+1,'activity',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor',me.id,'action',label,'at',at_text))||(d->'activity'));
 perform ts_project(d);
 update trips set document=d,revision=expected+1,updated_at=stamp where id=t;
 return d;
end $$;
revoke all on function public.ts_participates(jsonb,timestamptz),public.ts_participation(uuid,bigint,text,timestamptz,uuid,text) from public,anon;
grant execute on function public.ts_participation(uuid,bigint,text,timestamptz,uuid,text) to authenticated;
create or replace function public.ts_commit(doc jsonb,expected bigint,request_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid:=(doc->>'id')::uuid;old jsonb;me trip_members%rowtype;admin boolean;a jsonb;b jsonb;p jsonb;m jsonb;n bigint;stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 select document into strict old from trips where id=t for update;
 select * into strict me from trip_members where trip_id=t and account=auth.uid();admin:=me.body->>'role'='admin';
 if (me.body->>'left')::timestamptz < now() then
   if doc->'payments'=old->'payments' then raise exception 'Former members can only record payments';end if;
   admin:=false;
 end if;
 if (select jsonb_agg(x.value-'left'-'joined' order by x.value->>'id') from jsonb_array_elements(old->'members') x where x.value?'periods') is distinct from (select jsonb_agg(x.value-'left'-'joined' order by x.value->>'id') from jsonb_array_elements(doc->'members') x where x.value?'periods') then
   if exists(select from jsonb_array_elements(old->'members') a join jsonb_array_elements(doc->'members') b on a->>'id'=b->>'id' where a->'periods' is distinct from b->'periods') then raise exception 'Participation periods are server-managed';end if;
 end if;
 if exists(select from trip_requests r where r.request_id=ts_commit.request_id and r.trip_id=t and r.account=auth.uid()) then return old;end if;
 if (old->>'revision')::bigint<>expected or (doc->>'revision')::bigint<>expected+1 then raise exception 'Conflict detected. Reopen the form and retry';end if;
 if (doc->'activity')-0 is distinct from old->'activity' or doc->'activity'->0->>'actor' is distinct from me.id::text then raise exception 'Invalid audit trail';end if;
 if (doc->>'invite',doc->>'admin',doc->>'created') is distinct from (old->>'invite',old->>'admin',old->>'created') then raise exception 'Immutable trip identity';end if;
 if old->>'currency'<>doc->>'currency' and (jsonb_array_length(old->'expenses')>0 or exists(select from activity_logs where trip_id=t and lower(body->>'action') like '%expense%')) then raise exception 'Currency locked';end if;
 if not admin and (doc-array['expenses','stops','legs','origin','destination','payments','revision','updated','activity','review'])<>(old-array['expenses','stops','legs','origin','destination','payments','revision','updated','activity','review']) then raise exception 'Administrator required';end if;
 if not admin and old->'review'<>doc->'review' then raise exception 'Administrator review required';end if;
 if old->>'status'='completed' and (doc-array['revision','updated','activity','payments','status'])<>(old-array['revision','updated','activity','payments','status']) then raise exception 'Trip is closed';end if;
 if doc->>'status'<>old->>'status' and (not admin or (old->>'status'||'/'||(doc->>'status')) not in ('planning/ongoing','ongoing/completed','completed/ongoing') or (doc->>'status'='completed' and jsonb_array_length(doc->'review')>0)) then raise exception 'Invalid lifecycle transition';end if;
 for a in select value from jsonb_array_elements(old->'members') loop
 if not exists(select from jsonb_array_elements(doc->'members') x where x->>'id'=a->>'id' and x->>'userId'=a->>'userId') then raise exception 'Preserve membership history';end if;end loop;
 for a in select value from jsonb_array_elements(old->'members') loop
 select value into m from jsonb_array_elements(doc->'members') where value->>'id'=a->>'id';
 if (a->>'joined',a->>'left') is distinct from (m->>'joined',m->>'left') then
 for p in select value from jsonb_array_elements(old->'expenses') loop
 if (((p->>'at')::timestamptz between (a->>'joined')::timestamptz and coalesce((a->>'left')::timestamptz,'infinity')) is distinct from ((p->>'at')::timestamptz between (m->>'joined')::timestamptz and coalesce((m->>'left')::timestamptz,'infinity'))) and not(doc->'review'?(p->>'id')) then raise exception 'Flag historical allocations for review';end if;end loop;end if;end loop;
 for a in select value from jsonb_array_elements(old->'expenses') loop
 select value into b from jsonb_array_elements(doc->'expenses') where value->>'id'=a->>'id';
 if a is distinct from b and not admin and a->>'actor'<>me.id::text then raise exception 'Cannot edit another author';end if;
 if b is not null and (b->>'actor',b->>'created') is distinct from (a->>'actor',a->>'created') then raise exception 'Cannot change authorship';end if;end loop;
 for b in select value from jsonb_array_elements(doc->'expenses') loop
 select value into a from jsonb_array_elements(old->'expenses') where value->>'id'=b->>'id';
 if a is null and b->>'actor'<>me.id::text then raise exception 'Invalid expense author';end if;
 if a is distinct from b then
 for m in select value from jsonb_array_elements(doc->'members') where b->'participants'?(value->>'id') loop
 if not ts_participates(m,(b->>'at')::timestamptz) and not (admin and coalesce(b->>'approvedBy','')=me.id::text and length(trim(coalesce(b->>'override','')))>0 and coalesce(b->'exceptions'?(m->>'id'),false)) then raise exception 'Eligibility override required';end if;end loop;end if;end loop;
 if old->'payments'<>doc->'payments' then
 if (doc-array['revision','updated','activity','payments'])<>(old-array['revision','updated','activity','payments']) then raise exception 'Record payments independently';end if;
 n:=0;
 for a in select value from jsonb_array_elements(old->'payments') loop select value into b from jsonb_array_elements(doc->'payments') where value->>'id'=a->>'id';
 if b is null then raise exception 'Preserve payment history';end if;
 if b<>a then n:=n+1;if (a-array['status','reversedAt'])<>(b-array['status','reversedAt']) or a->>'status'<>'paid' or b->>'status'<>'reversed' or (not admin and a->>'from'<>me.id::text) then raise exception 'Invalid reversal';end if;end if;end loop;
 for p in select value from jsonb_array_elements(doc->'payments') where not exists(select from settlement_payments where trip_id=t and id=(value->>'id')::uuid) loop n:=n+1;
 if p->>'status'<>'paid' or (not admin and p->>'from'<>me.id::text) or (p->>'amount')::bigint>least(-ts_outstanding(t,(p->>'from')::uuid),ts_outstanding(t,(p->>'to')::uuid)) then raise exception 'Stale or unauthorized payment';end if;end loop;
 if n<>1 then raise exception 'Record one payment at a time';end if;end if;
 doc:=jsonb_set(doc,'{updated}',to_jsonb(stamp));doc:=jsonb_set(doc,'{activity,0,at}',to_jsonb(stamp));
 perform ts_project(doc);update trips set revision=expected+1,document=doc,updated_at=now() where id=t;insert into trip_requests values(request_id,t,auth.uid());return doc;
end$$;
create or replace function public.ts_join(code uuid,display_name text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid;d jsonb;mid uuid:=gen_random_uuid();stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');m jsonb;
begin if auth.uid() is null or nullif(trim(display_name),'') is null then raise exception 'Sign in and supply a name';end if;
 select trip_id into strict t from trip_invites where trip_invites.code=ts_join.code;select document into d from trips where id=t for update;
 if exists(select from trip_members where trip_id=t and account=auth.uid()) then if exists(select from trip_members where trip_id=t and account=auth.uid() and (body->>'left')::timestamptz<now()) then return ts_participation(t,(d->>'revision')::bigint,'rejoin');end if;return d;end if;
 if d->>'status'='completed' then raise exception 'Trip is closed';end if;
 m:=jsonb_build_object('id',mid,'userId',auth.uid(),'name',trim(display_name),'role','member','joined',stamp,'left',null);
 insert into profiles values(auth.uid(),display_name) on conflict do nothing;
 d:=jsonb_set(d,'{members}',(d->'members')||jsonb_build_array(m));d:=jsonb_set(d,'{users}',(d->'users')||jsonb_build_array(jsonb_build_object('id',auth.uid(),'displayName',display_name,'created',stamp)));
 d:=jsonb_set(d,'{activity}',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor',mid,'action','Joined trip','at',stamp))||(d->'activity'));d:=jsonb_set(d,'{revision}',to_jsonb((d->>'revision')::bigint+1));d:=jsonb_set(d,'{updated}',to_jsonb(stamp));perform ts_project(d);update trip_members set account=auth.uid() where id=mid;update trips set document=d,revision=revision+1,updated_at=now() where id=t;return d;end$$;

commit;
