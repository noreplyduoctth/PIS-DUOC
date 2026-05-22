-- =========================================================
-- PIS - MODULE LỊCH LÀM VIỆC
-- File: supabase/sql/2026-05-17_work_schedule_module.sql
-- =========================================================


-- 1. Danh mục ca làm việc
create table if not exists public.work_shifts (
  id uuid primary key default gen_random_uuid(),

  shift_code text not null unique,
  shift_name text not null,

  start_time time,
  end_time time,

  -- weekday: ngày thường
  -- saturday: thứ 7
  -- sunday: chủ nhật
  -- duty: trực
  -- off: nghỉ
  applies_to text default 'weekday',

  color text,
  sort_order integer default 0,

  is_active boolean default true,

  created_at timestamptz default now(),
  updated_at timestamptz
);


-- 2. Lịch làm việc theo ngày - nhân viên
create table if not exists public.work_schedules (
  id uuid primary key default gen_random_uuid(),

  work_date date not null,

  employee_id uuid,
  employee_code text,
  employee_name text,
  department_name text,

  shift_id uuid references public.work_shifts(id),
  shift_code text,
  shift_name text,

  -- Khóa ô lịch để tự động xếp lịch không ghi đè
  is_locked boolean default false,

  -- Đánh dấu lịch được tạo tự động hay nhập tay
  source_type text default 'manual',

  note text,

  created_by uuid,
  created_by_username text,
  created_at timestamptz default now(),

  updated_by uuid,
  updated_by_username text,
  updated_at timestamptz,

  constraint work_schedules_unique_day_employee
    unique (work_date, employee_code)
);


-- 3. Lịch sử thay đổi ca
create table if not exists public.work_schedule_logs (
  id uuid primary key default gen_random_uuid(),

  schedule_id uuid references public.work_schedules(id) on delete set null,

  work_date date,

  employee_id uuid,
  employee_code text,
  employee_name text,
  department_name text,

  old_shift_code text,
  old_shift_name text,

  new_shift_code text,
  new_shift_name text,

  action_type text default 'update',
  reason text,

  changed_by uuid,
  changed_by_username text,
  changed_at timestamptz default now()
);


-- 4. Quy tắc xếp lịch
create table if not exists public.work_schedule_rules (
  id uuid primary key default gen_random_uuid(),

  rule_code text not null unique,
  rule_name text not null,

  rule_value jsonb default '{}'::jsonb,

  is_active boolean default true,

  created_at timestamptz default now(),
  updated_at timestamptz
);


-- 5. Index tăng tốc
create index if not exists idx_work_schedules_work_date
on public.work_schedules(work_date);

create index if not exists idx_work_schedules_employee_code
on public.work_schedules(employee_code);

create index if not exists idx_work_schedules_department_name
on public.work_schedules(department_name);

create index if not exists idx_work_schedule_logs_schedule_id
on public.work_schedule_logs(schedule_id);

create index if not exists idx_work_schedule_logs_employee_code
on public.work_schedule_logs(employee_code);


-- 6. Dữ liệu ca mẫu
insert into public.work_shifts
  (
    shift_code,
    shift_name,
    start_time,
    end_time,
    applies_to,
    color,
    sort_order,
    is_active
  )
values
  ('C1', 'Ca sáng', '07:00', '11:30', 'weekday', '#0ea5e9', 1, true),
  ('C2', 'Ca chiều', '13:30', '17:00', 'weekday', '#22c55e', 2, true),

  -- Thứ 7 dùng mã riêng, không dùng chung C1/C2
  ('T7C1', 'Ca sáng thứ 7', '07:00', '11:00', 'saturday', '#38bdf8', 3, true),
  ('T7C2', 'Ca chiều thứ 7', '13:30', '16:30', 'saturday', '#4ade80', 4, true),

  ('TRUC', 'Trực', '17:00', '07:00', 'duty', '#f97316', 5, true),
  ('NGHI', 'Nghỉ', null, null, 'off', '#94a3b8', 6, true)
on conflict (shift_code) do update
set
  shift_name = excluded.shift_name,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  applies_to = excluded.applies_to,
  color = excluded.color,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  updated_at = now();


-- 7. Quy tắc mẫu
insert into public.work_schedule_rules
  (rule_code, rule_name, rule_value, is_active)
values
  (
    'SATURDAY_SPECIAL_SHIFT',
    'Thứ 7 dùng mã ca riêng',
    '{"enabled": true, "morning_shift": "T7C1", "afternoon_shift": "T7C2"}'::jsonb,
    true
  ),
  (
    'SUNDAY_DEFAULT_OFF',
    'Chủ nhật mặc định nghỉ',
    '{"enabled": true, "default_shift": "NGHI"}'::jsonb,
    true
  ),
  (
    'DO_NOT_OVERWRITE_LOCKED',
    'Không ghi đè ô lịch đã khóa',
    '{"enabled": true}'::jsonb,
    true
  )
on conflict (rule_code) do update
set
  rule_name = excluded.rule_name,
  rule_value = excluded.rule_value,
  is_active = excluded.is_active,
  updated_at = now();


-- 8. Giai đoạn test: tạm tắt RLS
alter table public.work_shifts disable row level security;
alter table public.work_schedules disable row level security;
alter table public.work_schedule_logs disable row level security;
alter table public.work_schedule_rules disable row level security;