-- One counter for both tables. Devices ask for "everything after the last number I saw".
create sequence public.sync_seq;

create table public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  unit text not null default '' check (length(unit) <= 40),
  versions jsonb not null check (jsonb_typeof(versions) = 'array'),
  reminder_time text,
  archived_on date,
  deleted boolean not null default false,
  updated_at bigint not null, -- milliseconds, set by the device that made the edit
  server_seq bigint not null default 0,
  unique (id, user_id)
);

create table public.logs (
  task_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  amount double precision not null check (amount >= 0),
  updated_at bigint not null,
  server_seq bigint not null default 0,
  primary key (task_id, day),
  -- Including user_id stops anyone from logging against another person's task.
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);

create index tasks_user_seq on public.tasks (user_id, server_seq);
create index logs_user_seq on public.logs (user_id, server_seq);

create function public.stamp_sync_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The newest edit wins, so an older one that arrives late is dropped.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  -- One writer at a time per person, so numbers become visible in order and none is skipped.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.server_seq := nextval('public.sync_seq');
  return new;
end $$;

revoke execute on function public.stamp_sync_row() from public;

create trigger tasks_stamp before insert or update on public.tasks
  for each row execute function public.stamp_sync_row();
create trigger logs_stamp before insert or update on public.logs
  for each row execute function public.stamp_sync_row();

alter table public.tasks enable row level security;
alter table public.logs enable row level security;

create policy "Own tasks" on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own logs" on public.logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.tasks, public.logs from anon;
grant select, insert, update on public.tasks, public.logs to authenticated;
