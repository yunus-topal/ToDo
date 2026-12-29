alter table public.tasks
  add column labels jsonb not null default '[]' check (jsonb_typeof(labels) = 'array');
