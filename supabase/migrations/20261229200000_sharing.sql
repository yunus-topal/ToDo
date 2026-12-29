-- Sharing. The tables are in a schema the API can't reach, so the functions below are the only way
-- in. Each one checks what the caller may see or change.
create schema private;

create table private.shares (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  owner_id uuid not null references auth.users (id) on delete cascade,
  owner_name text not null check (length(owner_name) between 1 and 40),
  -- Whether people who import the tasks may compare results with the owner and each other.
  compare boolean not null,
  -- A copy from the moment of sharing: title, unit, recurrence and target of each task.
  tasks jsonb not null,
  created_at timestamptz not null default now()
);
create index shares_owner on private.shares (owner_id);

-- Everyone who agreed to compare, including the owner. `item` is a position in `shares.tasks`.
create table private.share_members (
  share_id uuid not null references private.shares (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item int not null,
  task_id uuid not null,
  name text not null check (length(name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (share_id, user_id, item),
  -- Including user_id means that nobody can add another person's task.
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);
create index share_members_user on private.share_members (user_id);
create index share_members_task on private.share_members (task_id, user_id);

alter table private.shares enable row level security;
alter table private.share_members enable row level security;

-- 10 random characters without I, L, O and U, which are easy to misread.
create function private.new_share_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(
    substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', get_byte(b.bytes, i) % 32 + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as bytes) b,
    -- Bytes 6 to 9 of a UUID aren't fully random.
    unnest(array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13]) as i
$$;

-- Shares the caller's own tasks and returns the code.
create function public.create_share(task_ids uuid[], display_name text, compare boolean)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  copy jsonb;
  share private.shares;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  if coalesce(cardinality(task_ids), 0) not between 1 and 50 then
    raise exception 'Choose between 1 and 50 tasks';
  end if;
  if (select count(*) from private.shares s where s.owner_id = me) >= 100 then
    raise exception 'You have too many shares. Stop one first.';
  end if;

  select jsonb_agg(
    jsonb_build_object(
      'title', t.title,
      'unit', t.unit,
      'recurrence', t.versions -> -1 -> 'recurrence',
      'target', t.versions -> -1 -> 'target'
    ) order by ids.position)
  into copy
  from unnest(task_ids) with ordinality as ids (id, position)
  join public.tasks t on t.id = ids.id and t.user_id = me and not t.deleted;
  if copy is null or jsonb_array_length(copy) <> cardinality(task_ids) then
    raise exception 'A task is missing. Sync and try again.';
  end if;

  insert into private.shares (code, owner_id, owner_name, compare, tasks)
  values (private.new_share_code(), me, trim(display_name), create_share.compare, copy)
  returning * into share;

  if share.compare then
    insert into private.share_members (share_id, user_id, item, task_id, name)
    select share.id, me, ids.position - 1, ids.id, share.owner_name
    from unnest(task_ids) with ordinality as ids (id, position);
  end if;
  return share.code;
end $$;

-- What anyone with the code can see. Works without an account.
create function public.get_share(share_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.owner_name, 'compare', s.compare, 'tasks', s.tasks)
  from private.shares s where s.code = share_code
$$;

-- Starts comparing. `task_ids` holds the caller's copies, in the order of the shared tasks, with
-- null for tasks that weren't imported.
create function public.join_share(share_code text, display_name text, task_ids uuid[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  share private.shares;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  -- The lock keeps the limit below exact when several people join at once.
  select * into share from private.shares s
  where s.code = share_code and s.compare for update;
  if not found then
    raise exception 'This share has ended';
  end if;
  if share.owner_id = me then
    raise exception 'This is your own share';
  end if;
  if coalesce(cardinality(task_ids), 0) > jsonb_array_length(share.tasks) then
    raise exception 'Too many tasks';
  end if;
  if (select count(distinct m.user_id) from private.share_members m
      where m.share_id = share.id and m.user_id <> me) >= 50 then
    raise exception 'This share is full';
  end if;

  delete from private.share_members m where m.share_id = share.id and m.user_id = me;
  insert into private.share_members (share_id, user_id, item, task_id, name)
  select share.id, me, ids.position - 1, ids.id, trim(display_name)
  from unnest(task_ids) with ordinality as ids (id, position)
  where ids.id is not null;
  return share.id;
end $$;

-- The shares the caller made or compares in, newest first. Only the owner sees the code.
create function public.my_shares() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'code', case when s.owner_id = auth.uid() then s.code end,
      'name', s.owner_name,
      'compare', s.compare,
      'titles', (select jsonb_agg(t.value -> 'title' order by t.ordinality)
                 from jsonb_array_elements(s.tasks) with ordinality t),
      'others', (select coalesce(jsonb_agg(distinct m.name), '[]')
                 from private.share_members m
                 where m.share_id = s.id and m.user_id <> auth.uid())
    ) order by s.created_at desc), '[]')
  from private.shares s
  where s.owner_id = auth.uid()
    or exists (select 1 from private.share_members m
               where m.share_id = s.id and m.user_id = auth.uid())
$$;

-- The owner ends the share for everyone. Anyone else only stops comparing. Copies are kept.
create function public.leave_share(share_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.shares s where s.id = leave_share.share_id and s.owner_id = auth.uid();
  delete from private.share_members m
  where m.share_id = leave_share.share_id and m.user_id = auth.uid();
$$;

-- Everyone's rules and logged amounts for the shared tasks, for people who compare in this share.
create function public.compare_share(share_id uuid, since date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'person', person,
      'name', name,
      'me', me,
      'item', item,
      'title', title,
      'unit', unit,
      'versions', versions,
      'archivedOn', archived_on,
      'logs', logs
    ) order by item, person), '[]')
  from (
    select
      -- Numbers people, because names can repeat and account ids stay private.
      dense_rank() over (order by m.joined_at, m.user_id) as person,
      m.name, m.user_id = auth.uid() as me, m.item, s.tasks -> m.item ->> 'title' as title,
      t.unit, t.versions, t.archived_on,
      (select coalesce(jsonb_object_agg(l.day, l.amount), '{}') from public.logs l
       where l.task_id = t.id and l.user_id = t.user_id and l.day >= since and l.amount > 0) as logs
    from private.share_members m
    join private.shares s on s.id = m.share_id
    join public.tasks t on t.id = m.task_id and t.user_id = m.user_id and not t.deleted
    where m.share_id = compare_share.share_id
  ) rows
  where exists (select 1 from private.share_members mine
                where mine.share_id = compare_share.share_id and mine.user_id = auth.uid())
$$;

revoke execute on all functions in schema private from public;
revoke execute on function
  public.create_share, public.join_share, public.my_shares, public.leave_share,
  public.compare_share, public.get_share
from public, anon, authenticated;
grant execute on function
  public.create_share, public.join_share, public.my_shares, public.leave_share,
  public.compare_share
to authenticated;
grant execute on function public.get_share to anon, authenticated;
