begin;
-- Run once in a fresh Supabase database. API mutations are transactional RPCs.
create table public.trips(id uuid primary key, revision bigint not null, document jsonb not null, updated_at timestamptz not null default now());
create table public.profiles(account uuid primary key references auth.users(id),display_name text not null);
create table public.trip_members(id uuid primary key,trip_id uuid not null references public.trips on delete cascade,account uuid references public.profiles,body jsonb not null,unique(trip_id,account),unique(trip_id,id));
create table public.trip_invites(code uuid primary key,trip_id uuid unique not null references public.trips on delete cascade);
create table public.route_stops(id uuid primary key,trip_id uuid not null references public.trips,position int not null,body jsonb not null,unique(trip_id,id));
create table public.route_legs(id uuid primary key,trip_id uuid not null references public.trips,origin uuid not null,destination uuid not null,body jsonb not null,foreign key(trip_id,origin) references public.route_stops(trip_id,id),foreign key(trip_id,destination) references public.route_stops(trip_id,id),unique(trip_id,origin,destination));
create table public.expenses(id uuid primary key,trip_id uuid not null references public.trips,amount_minor bigint not null check(amount_minor between 1 and 9007199254740991),occurred_at timestamptz not null,body jsonb not null,unique(trip_id,id));
create table public.expense_payments(expense_id uuid,trip_id uuid,member_id uuid,amount_minor bigint not null check(amount_minor>0),primary key(expense_id,member_id),foreign key(trip_id,expense_id) references public.expenses(trip_id,id) on delete cascade,foreign key(trip_id,member_id) references public.trip_members(trip_id,id));
create table public.expense_shares(expense_id uuid,trip_id uuid,member_id uuid,amount_minor bigint not null check(amount_minor>=0),primary key(expense_id,member_id),foreign key(trip_id,expense_id) references public.expenses(trip_id,id) on delete cascade,foreign key(trip_id,member_id) references public.trip_members(trip_id,id));
create table public.settlement_payments(id uuid primary key,trip_id uuid not null references public.trips,sender uuid not null,recipient uuid not null,amount_minor bigint not null check(amount_minor>0),status text not null check(status in ('paid','reversed')),body jsonb not null,check(sender<>recipient),foreign key(trip_id,sender) references public.trip_members(trip_id,id),foreign key(trip_id,recipient) references public.trip_members(trip_id,id));
create table public.activity_logs(id uuid primary key,trip_id uuid not null references public.trips,actor uuid not null,body jsonb not null,foreign key(trip_id,actor) references public.trip_members(trip_id,id));
create table public.trip_requests(request_id uuid primary key,trip_id uuid not null references public.trips,account uuid not null);
create index trip_members_account on public.trip_members(account);
create function public.ts_access(t uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select exists(select from trip_members where trip_id=t and account=auth.uid())$$;
alter table public.trips enable row level security;
create policy read_trips on public.trips for select to authenticated using(public.ts_access(id));
alter table public.profiles enable row level security;
create policy own_profile on public.profiles for select to authenticated using(account=auth.uid());
do $$declare n text;begin foreach n in array array['trip_members','trip_invites','route_stops','route_legs','expenses','expense_payments','expense_shares','settlement_payments','activity_logs','trip_requests'] loop execute format('alter table public.%I enable row level security',n);execute format('create policy members_read on public.%I for select to authenticated using(public.ts_access(trip_id))',n);end loop;end$$;
-- Projection rebuilds run inside the same locked transaction as the aggregate update.
create function public.ts_project(d jsonb) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid:=(d->>'id')::uuid; m jsonb;e jsonb;l jsonb;s jsonb;p jsonb;i int:=0;k text;v jsonb;sum_pay numeric;sum_share numeric;
begin
 if not(d ?& array['id','version','name','origin','destination','start','end','zone','currency','admin','invite','status','revision','members','users','stops','legs','expenses','payments','review','activity']) or exists(select from unnest(array['members','users','stops','legs','expenses','payments','review','activity']) key where jsonb_typeof(d->key) is distinct from 'array') then raise exception 'Invalid trip structure';end if;
 if exists(select from jsonb_array_elements(d->'members') x group by x->>'id' having count(*)>1) then raise exception 'Duplicate member';end if;
 if d->>'version'<>'2' or (d->>'start')::date>(d->>'end')::date or d->>'status' not in ('planning','ongoing','completed') or d->>'currency' not in ('INR','USD','EUR','GBP','JPY','KWD') or nullif(trim(d->>'name'),'') is null then raise exception 'Invalid trip';end if;
 if not exists(select from pg_timezone_names where name=d->>'zone') then raise exception 'Unknown timezone';end if;
 for m in select value from jsonb_array_elements(d->'members') loop
 if not(m ?& array['id','role','joined','left','userId','name']) or jsonb_typeof(m->'joined') is distinct from 'string' then raise exception 'Invalid membership structure';end if;
 if m->>'role' not in ('member','admin') or nullif(trim(m->>'name'),'') is null or (m->>'left')::timestamptz<(m->>'joined')::timestamptz then raise exception 'Invalid membership';end if;
 insert into trip_members(id,trip_id,body) values((m->>'id')::uuid,t,m) on conflict(id) do update set body=excluded.body where trip_members.trip_id=t;
 if not found then raise exception 'Unrelated membership';end if;end loop;
 if not exists(select from trip_members where trip_id=t and id=(d->>'admin')::uuid and body->>'role'='admin' and body->>'left' is null) then raise exception 'Trip requires an active administrator';end if;
 delete from route_legs where trip_id=t;delete from route_stops where trip_id=t;
 for s in select value from jsonb_array_elements(d->'stops') loop
 if (s->>'lat' is null)<>(s->>'lng' is null) or abs((s->>'lat')::numeric)>90 or abs((s->>'lng')::numeric)>180 or (nullif(s->>'departure',''))::timestamp<(nullif(s->>'arrival',''))::timestamp then raise exception 'Invalid stop';end if;
 insert into route_stops values((s->>'id')::uuid,t,i,s);i:=i+1;end loop;
 if i<2 or jsonb_array_length(d->'legs')<>i-1 then raise exception 'Invalid route connections';end if;i:=0;
 for l in select value from jsonb_array_elements(d->'legs') loop
 if l->>'from'<>d->'stops'->i->>'id' or l->>'to'<>d->'stops'->(i+1)->>'id' then raise exception 'Stale route connection';end if;
 insert into route_legs values((l->>'id')::uuid,t,(l->>'from')::uuid,(l->>'to')::uuid,l);i:=i+1;end loop;
 delete from expenses where trip_id=t;
 for e in select value from jsonb_array_elements(d->'expenses') loop
 if not(e ?& array['id','title','category','at','payments','shares','participants','split','actor','amount','kind','created','updated','exceptions','override']) or jsonb_typeof(e->'participants') is distinct from 'array' or jsonb_typeof(e->'payments') is distinct from 'array' or jsonb_typeof(e->'shares') is distinct from 'object' or nullif(trim(e->>'title'),'') is null or e->>'category' not in ('Stay','Food','Transport','Activities','Shopping','Other') or e->>'kind' not in ('fixed','regular') or e->>'split' not in ('equal','exact') or not exists(select from trip_members where trip_id=t and id=(e->>'actor')::uuid) then raise exception 'Invalid expense';end if;
 if nullif(e->>'stop','') is not null and not exists(select from route_stops where trip_id=t and id=(e->>'stop')::uuid) then raise exception 'Invalid expense stop';end if;
 insert into expenses values((e->>'id')::uuid,t,(e->>'amount')::bigint,(e->>'at')::timestamptz,e);
 sum_pay:=0;sum_share:=0;
 for p in select value from jsonb_array_elements(e->'payments') loop insert into expense_payments values((e->>'id')::uuid,t,(p->>'memberId')::uuid,(p->>'amountMinor')::bigint);sum_pay:=sum_pay+(p->>'amountMinor')::bigint;end loop;
 for k,v in select * from jsonb_each(e->'shares') loop
 if not (e->'participants' ? k) then raise exception 'Unknown share';end if;
 insert into expense_shares values((e->>'id')::uuid,t,k::uuid,(v::text)::bigint);sum_share:=sum_share+(v::text)::bigint;end loop;
 if e->>'split'='equal' and exists(select from (select key,value,row_number() over(order by key collate "C") ord,count(*) over() ct from jsonb_each(e->'shares')) a where (a.value::text)::bigint<>(e->>'amount')::bigint/a.ct+(a.ord<=mod((e->>'amount')::bigint,a.ct))::int) then raise exception 'Invalid equal allocation';end if;
 if sum_pay<>(e->>'amount')::bigint or sum_share<>sum_pay or jsonb_array_length(e->'participants')<>(select count(*) from jsonb_object_keys(e->'shares')) then raise exception 'Invalid expense allocation';end if;
 if exists(select from jsonb_array_elements_text(e->'participants') x where not(e->'shares'?x)) then raise exception 'Missing share';end if;end loop;
 if (select sum(amount_minor) from expenses where trip_id=t)>9007199254740991 then raise exception 'Amount exceeds precision';end if;
 delete from settlement_payments where trip_id=t;
 for p in select value from jsonb_array_elements(d->'payments') loop insert into settlement_payments values((p->>'id')::uuid,t,(p->>'from')::uuid,(p->>'to')::uuid,(p->>'amount')::bigint,p->>'status',p);end loop;
 for p in select value from jsonb_array_elements(d->'activity') loop insert into activity_logs values((p->>'id')::uuid,t,(p->>'actor')::uuid,p) on conflict(id) do nothing;end loop;
end$$;
create function public.ts_create(doc jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid:=(doc->>'id')::uuid; actor uuid:=(doc->>'admin')::uuid;me jsonb;
begin if auth.uid() is null then raise exception 'Sign in required';end if;
 select value into strict me from jsonb_array_elements(doc->'members') where value->>'id'=actor::text and value->>'role'='admin';
 doc:=jsonb_set(doc,'{revision}','0');doc:=jsonb_set(doc,'{invite}',to_jsonb(gen_random_uuid()));
 doc:=jsonb_set(doc,'{activity}',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor',actor,'at',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'action','Created or imported trip'))||coalesce(doc->'activity','[]'));
 insert into profiles values(auth.uid(),me->>'name') on conflict do nothing;insert into trips values(t,0,doc,now());perform ts_project(doc);update trip_members set account=auth.uid() where id=actor;insert into trip_invites values((doc->>'invite')::uuid,t);return doc;end$$;
create function public.ts_join(code uuid,display_name text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid;d jsonb;mid uuid:=gen_random_uuid();stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');m jsonb;
begin if auth.uid() is null or nullif(trim(display_name),'') is null then raise exception 'Sign in and supply a name';end if;
 select trip_id into strict t from trip_invites where trip_invites.code=ts_join.code;select document into d from trips where id=t for update;
 if exists(select from trip_members where trip_id=t and account=auth.uid()) then return d;end if;
 if d->>'status'='completed' then raise exception 'Trip is closed';end if;
 m:=jsonb_build_object('id',mid,'userId',auth.uid(),'name',trim(display_name),'role','member','joined',stamp,'left',null);
 insert into profiles values(auth.uid(),display_name) on conflict do nothing;
 d:=jsonb_set(d,'{members}',(d->'members')||jsonb_build_array(m));d:=jsonb_set(d,'{users}',(d->'users')||jsonb_build_array(jsonb_build_object('id',auth.uid(),'displayName',display_name,'created',stamp)));
 d:=jsonb_set(d,'{activity}',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'actor',mid,'action','Joined trip','at',stamp))||(d->'activity'));d:=jsonb_set(d,'{revision}',to_jsonb((d->>'revision')::bigint+1));d:=jsonb_set(d,'{updated}',to_jsonb(stamp));perform ts_project(d);update trip_members set account=auth.uid() where id=mid;update trips set document=d,revision=revision+1,updated_at=now() where id=t;return d;end$$;
create function public.ts_outstanding(t uuid,m uuid) returns bigint language sql stable security definer set search_path=public,pg_temp as $$
select coalesce((select sum(amount_minor) from expense_payments where trip_id=t and member_id=m),0)-coalesce((select sum(amount_minor) from expense_shares where trip_id=t and member_id=m),0)+coalesce((select sum(case when sender=m then amount_minor else -amount_minor end) from settlement_payments where trip_id=t and status='paid' and m in(sender,recipient)),0)$$;
create function public.ts_commit(doc jsonb,expected bigint,request_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid:=(doc->>'id')::uuid;old jsonb;me trip_members%rowtype;admin boolean;a jsonb;b jsonb;p jsonb;m jsonb;n bigint;stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 select document into strict old from trips where id=t for update;
 select * into strict me from trip_members where trip_id=t and account=auth.uid() and (body->>'left' is null or (body->>'left')::timestamptz>=now());admin:=me.body->>'role'='admin';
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
 if ((m->>'joined')::timestamptz>(b->>'at')::timestamptz or (m->>'left')::timestamptz<(b->>'at')::timestamptz) and not (admin and coalesce(b->>'approvedBy','')=me.id::text and length(trim(coalesce(b->>'override','')))>0 and coalesce(b->'exceptions'?(m->>'id'),false)) then raise exception 'Eligibility override required';end if;end loop;end if;end loop;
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
revoke all on function public.ts_project(jsonb),public.ts_outstanding(uuid,uuid),public.ts_access(uuid),public.ts_create(jsonb),public.ts_join(uuid,text),public.ts_commit(jsonb,bigint,uuid) from public,anon,authenticated;
grant execute on function public.ts_access(uuid),public.ts_create(jsonb),public.ts_join(uuid,text),public.ts_commit(jsonb,bigint,uuid) to authenticated;
do $$declare n text;begin foreach n in array array['profiles','trips','trip_members','trip_invites','route_stops','route_legs','expenses','expense_payments','expense_shares','settlement_payments','activity_logs','trip_requests'] loop execute format('revoke all on public.%I from anon,authenticated',n);execute format('grant select on public.%I to authenticated',n);end loop;if exists(select from pg_publication where pubname='supabase_realtime') and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='trips') then alter publication supabase_realtime add table public.trips;end if;end$$;

commit;
