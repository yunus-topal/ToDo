-- The color of each label. Which tasks have a label is stored on the task.
create table public.labels (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  color text not null check (length(color) <= 20),
  updated_at bigint not null,
  server_seq bigint not null default 0,
  primary key (user_id, name)
);

create index labels_user_seq on public.labels (user_id, server_seq);

create trigger labels_stamp before insert or update on public.labels
  for each row execute function public.stamp_sync_row();

alter table public.labels enable row level security;

create policy "Own labels" on public.labels for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.labels from anon, authenticated;
grant select, insert, update on public.labels to authenticated;
