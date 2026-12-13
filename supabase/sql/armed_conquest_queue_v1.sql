-- The Armed Man: one FIFO Conquest queue. The data API never exposes the table.
create schema if not exists armed_lobby_private;
revoke all on schema armed_lobby_private from public, anon, authenticated;
grant usage on schema armed_lobby_private to service_role;

create table armed_lobby_private.tickets (
 ticket_hash bytea primary key,
 display_name text check (display_name is null or char_length(display_name) between 1 and 20),
 entered_at timestamptz not null,
 seen_at timestamptz not null,
 room text check (room is null or room ~ '^[a-f0-9]{48}$'),
 seat smallint check (seat in (0,1)),
 ready boolean not null default false,
 launch_at timestamptz,
 launched boolean not null default false,
 check ((room is null) = (seat is null))
);
alter table armed_lobby_private.tickets enable row level security;
revoke all on armed_lobby_private.tickets from public, anon, authenticated;
grant select, insert, update, delete on armed_lobby_private.tickets to service_role;
create index armed_tickets_fifo on armed_lobby_private.tickets(entered_at,ticket_hash)
 where room is null and display_name is not null;
create unique index armed_tickets_room_seat on armed_lobby_private.tickets(room,seat) where room is not null;

create function public.armed_conquest_queue_v1(p_ticket text,p_action text,p_name text default null,p_offer text default null)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 v_now timestamptz;
 v_key bytea;
 v_me armed_lobby_private.tickets%rowtype;
 v_other armed_lobby_private.tickets%rowtype;
 v_next bytea[];
 v_room text;
 v_offer text;
 v_name text;
begin
 if coalesce(p_ticket,'') !~ '^[a-f0-9]{48}$' or coalesce(p_action,'') not in ('join','poll','ready','leave') then
  return jsonb_build_object('state','invalid');
 end if;
 v_key:=sha256(convert_to(p_ticket,'UTF8'));
 -- Short, bounded, transaction-scoped lock: concurrent requests cannot
 -- put the same queue entry into different rooms.
 perform pg_advisory_xact_lock(29461722,1);
 v_now:=clock_timestamp();

 delete from armed_lobby_private.tickets
 where (launch_at is null or launch_at>v_now) and seen_at<v_now-interval '12 seconds'
    or launch_at<=v_now-interval '80 seconds';

 update armed_lobby_private.tickets t
 set room=null,seat=null,ready=false,launch_at=null,launched=false
 where t.room is not null and (t.launch_at is null or t.launch_at>v_now)
 and not exists(select 1 from armed_lobby_private.tickets q where q.room=t.room and q.seat<>t.seat and q.display_name is not null);

 select * into v_me from armed_lobby_private.tickets where ticket_hash=v_key;
 if p_action='leave' then
  if v_me.room is not null and not v_me.launched then
   update armed_lobby_private.tickets set room=null,seat=null,ready=false,launch_at=null,launched=false
    where room=v_me.room and ticket_hash<>v_key and not launched;
  end if;
  if v_me.ticket_hash is not null then
   update armed_lobby_private.tickets set display_name=null,seen_at=v_now,room=null,seat=null,ready=false,launch_at=null,launched=false
    where ticket_hash=v_key;
  elsif (select count(*) from armed_lobby_private.tickets)<256 then
   -- A cancel that wins a race with an in-flight join leaves a short tombstone.
   insert into armed_lobby_private.tickets(ticket_hash,entered_at,seen_at) values(v_key,v_now,v_now);
  end if;
  return jsonb_build_object('state','cancelled');
 end if;

 if v_me.ticket_hash is null then
  if p_action<>'join' then return jsonb_build_object('state','expired'); end if;
  v_name:=btrim(coalesce(p_name,''));
  if char_length(v_name) not between 1 and 20 or v_name ~ '[[:cntrl:]]' then return jsonb_build_object('state','invalid'); end if;
  if (select count(*) from armed_lobby_private.tickets)>=256 or
     (select count(*) from armed_lobby_private.tickets where room is null and display_name is not null)>=96
  then return jsonb_build_object('state','busy'); end if;
  insert into armed_lobby_private.tickets(ticket_hash,display_name,entered_at,seen_at)
  values(v_key,v_name,v_now,v_now);
 elsif v_me.display_name is null then
  return jsonb_build_object('state','cancelled');
 else
  update armed_lobby_private.tickets set seen_at=v_now where ticket_hash=v_key and seen_at<v_now-interval '500 milliseconds';
 end if;

 select * into v_me from armed_lobby_private.tickets where ticket_hash=v_key;
 if v_me.room is null then
  select array_agg(c.ticket_hash order by c.entered_at,c.ticket_hash) into v_next from (
   select ticket_hash,entered_at from armed_lobby_private.tickets
   where room is null and display_name is not null and seen_at>=v_now-interval '8 seconds'
   order by entered_at,ticket_hash limit 2
  ) c;
  if cardinality(v_next)=2 then
   v_room:=replace(gen_random_uuid()::text,'-','')||substr(replace(gen_random_uuid()::text,'-',''),1,16);
   update armed_lobby_private.tickets set room=v_room,seat=case when ticket_hash=v_next[1] then 0 else 1 end
    where ticket_hash=any(v_next);
   select * into v_me from armed_lobby_private.tickets where ticket_hash=v_key;
  end if;
  if v_me.room is null then return jsonb_build_object('state','waiting'); end if;
 end if;

 select * into v_other from armed_lobby_private.tickets where room=v_me.room and seat<>v_me.seat;
 if v_other.ticket_hash is null then
  if v_me.launched then return jsonb_build_object('state','expired'); end if;
  update armed_lobby_private.tickets set room=null,seat=null,ready=false,launch_at=null,launched=false where ticket_hash=v_key;
  return jsonb_build_object('state','waiting');
 end if;

 -- The offer identifier is not the Realtime room. No participant gets the
 -- room token until the server countdown is over.
 v_offer:=encode(sha256(convert_to(v_me.room,'UTF8')),'hex');
 if p_action='ready' and p_offer=v_offer and not v_me.ready then
  update armed_lobby_private.tickets set ready=true where ticket_hash=v_key;
  v_me.ready:=true;
 end if;
 if v_me.launch_at is null and v_me.ready and v_other.ready then
  v_me.launch_at:=v_now+interval '4 seconds';
  update armed_lobby_private.tickets set launch_at=v_me.launch_at where room=v_me.room;
 end if;
 if v_me.launch_at<=v_now then
  if v_other.launched or v_other.seen_at>=v_now-interval '3 seconds' then
   update armed_lobby_private.tickets set launched=true where ticket_hash=v_key and not launched;
   return jsonb_build_object('state','start','room',v_me.room,'seat',v_me.seat,'opponent',v_other.display_name);
  elsif v_me.launch_at<=v_now-interval '2 seconds' then
   update armed_lobby_private.tickets set display_name=null,room=null,seat=null,ready=false,launch_at=null,launched=false,seen_at=v_now
    where ticket_hash=v_other.ticket_hash;
   update armed_lobby_private.tickets set room=null,seat=null,ready=false,launch_at=null,launched=false where ticket_hash=v_key;
   return jsonb_build_object('state','waiting');
  end if;
 end if;
 if v_me.launch_at is not null then
  return jsonb_build_object('state','countdown','opponent',v_other.display_name,
   'wait_ms',greatest(500,ceil(extract(epoch from (v_me.launch_at-v_now))*1000)));
 end if;
 return jsonb_build_object('state','offer','offer',v_offer,'opponent',v_other.display_name);
end;
$$;
revoke all on function public.armed_conquest_queue_v1(text,text,text,text) from public, anon, authenticated;
grant execute on function public.armed_conquest_queue_v1(text,text,text,text) to service_role;
