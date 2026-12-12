-- DaelyCampus — Skema PostgreSQL & Row Level Security (Supabase)
-- Jalankan seluruh skrip ini pada SQL Editor di dashboard Supabase Anda.

create extension if not exists "pgcrypto";

-- Helper trigger untuk memperbarui kolom updated_at secara otomatis (search_path terkunci aman)
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

-- 1. user_settings
create table if not exists public.user_settings (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Mahasiswa',
  major text not null default 'Teknik Informatika',
  semester integer not null default 5,
  monthly_budget bigint not null default 1800000,
  theme text not null default 'dark',
  auto_approve_notif boolean not null default false,
  last_wallet_id text not null default '',
  class_reminder_minutes integer not null default 15,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 2. courses
create table if not exists public.courses (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null default '',
  day smallint not null check (day between 1 and 6),
  start_time text not null,
  end_time text not null,
  room text not null default '',
  lecturer text not null default '',
  sks smallint not null default 3,
  color text not null default '#10B981',
  max_absence smallint not null default 3,
  reminder_enabled boolean not null default true,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 3. attendance
create table if not exists public.attendance (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  date text not null,
  status text not null check (status in ('Hadir', 'Izin', 'Sakit', 'Alfa')),
  note text not null default '',
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 4. tasks
create table if not exists public.tasks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  course_id text null references public.courses(id) on delete set null,
  category text not null default 'Kuliah',
  type text not null default 'Tugas',
  priority text not null default 'Sedang',
  status text not null default 'Todo',
  due_date text not null,
  due_time text not null default '23:59',
  pinned_today boolean not null default false,
  subtasks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 5. accounts (Multi-Dompet)
create table if not exists public.accounts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('bank', 'ewallet', 'cash')),
  balance bigint not null default 0,
  color text not null default '#10B981',
  archived boolean not null default false,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 6. transactions
create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  account_id text not null references public.accounts(id) on delete cascade,
  to_account_id text null references public.accounts(id) on delete set null,
  amount bigint not null default 0,
  admin_fee bigint not null default 0,
  category text not null default 'Lainnya',
  merchant text not null default '',
  note text not null default '',
  occurred_at timestamptz not null default timezone('utc'::text, now()),
  source text not null default 'manual' check (source in ('manual', 'notification', 'csv', 'reconcile')),
  status text not null default 'confirmed' check (status in ('confirmed', 'pending_review')),
  raw_text text null,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 7. notif_rules
create table if not exists public.notif_rules (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  provider text not null,
  package_name text not null default '',
  keywords jsonb not null default '[]'::jsonb,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount_regex text not null,
  merchant_regex text not null default '',
  default_account_name text not null default '',
  default_category text not null default 'Lainnya',
  enabled boolean not null default true,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 8. habits
create table if not exists public.habits (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_days jsonb not null default '[0,1,2,3,4,5,6]'::jsonb,
  color text not null default '#10B981',
  archived boolean not null default false,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 9. habit_logs
create table if not exists public.habit_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null references public.habits(id) on delete cascade,
  date text not null,
  completed boolean not null default true,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 10. focus_sessions
create table if not exists public.focus_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id text null references public.tasks(id) on delete set null,
  task_title text not null default 'Sesi Fokus',
  duration_minutes integer not null default 25,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  completed boolean not null default true,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- 11. notes
create table if not exists public.notes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null default '',
  course_id text null references public.courses(id) on delete set null,
  pinned boolean not null default false,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

-- Indeks untuk query sync berbasis updated_at
create index if not exists idx_courses_user_updated on public.courses(user_id, updated_at);
create index if not exists idx_attendance_user_updated on public.attendance(user_id, updated_at);
create index if not exists idx_tasks_user_updated on public.tasks(user_id, updated_at);
create index if not exists idx_accounts_user_updated on public.accounts(user_id, updated_at);
create index if not exists idx_transactions_user_updated on public.transactions(user_id, updated_at);
create index if not exists idx_notif_rules_user_updated on public.notif_rules(user_id, updated_at);
create index if not exists idx_habits_user_updated on public.habits(user_id, updated_at);
create index if not exists idx_habit_logs_user_updated on public.habit_logs(user_id, updated_at);
create index if not exists idx_focus_sessions_user_updated on public.focus_sessions(user_id, updated_at);
create index if not exists idx_notes_user_updated on public.notes(user_id, updated_at);
create index if not exists idx_user_settings_user_updated on public.user_settings(user_id, updated_at);

-- Indeks foreign key untuk performa optimal
create index if not exists idx_attendance_course_id on public.attendance(course_id);
create index if not exists idx_tasks_course_id on public.tasks(course_id);
create index if not exists idx_transactions_account_id on public.transactions(account_id);
create index if not exists idx_transactions_to_account_id on public.transactions(to_account_id);
create index if not exists idx_habit_logs_habit_id on public.habit_logs(habit_id);
create index if not exists idx_focus_sessions_task_id on public.focus_sessions(task_id);
create index if not exists idx_notes_course_id on public.notes(course_id);

-- Aktifkan Row Level Security (RLS) di seluruh tabel
alter table public.user_settings enable row level security;
alter table public.courses enable row level security;
alter table public.attendance enable row level security;
alter table public.tasks enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.notif_rules enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.notes enable row level security;

-- Kebijakan RLS optimal per (select auth.uid()) = user_id untuk role authenticated
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'user_settings', 'courses', 'attendance', 'tasks',
    'accounts', 'transactions', 'notif_rules', 'habits',
    'habit_logs', 'focus_sessions', 'notes'
  ]
  loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$s;', tbl);
    execute format('create policy "%1$s_select_own" on public.%1$s for select to authenticated using ((select auth.uid()) = user_id);', tbl);

    execute format('drop policy if exists "%1$s_insert_own" on public.%1$s;', tbl);
    execute format('create policy "%1$s_insert_own" on public.%1$s for insert to authenticated with check ((select auth.uid()) = user_id);', tbl);

    execute format('drop policy if exists "%1$s_update_own" on public.%1$s;', tbl);
    execute format('create policy "%1$s_update_own" on public.%1$s for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);', tbl);

    execute format('drop policy if exists "%1$s_delete_own" on public.%1$s;', tbl);
    execute format('create policy "%1$s_delete_own" on public.%1$s for delete to authenticated using ((select auth.uid()) = user_id);', tbl);
  end loop;
end $$;
