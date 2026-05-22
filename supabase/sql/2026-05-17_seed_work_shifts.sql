-- =========================================================
-- FILE: supabase/sql/2026-05-17_seed_work_shifts.sql
-- CHỨC NĂNG:
-- 1. Chuẩn hóa bảng work_shifts
-- 2. Tạo các ca: T, O/NT, C1, C2, NP, ĐH, TS
-- 3. shift_code = mã ca BV / mã xuất file hoán đổi
-- 4. shift_name = tên ca hiển thị trên lịch
-- 5. Có giờ vào/giờ ra để liên kết chấm công
-- 6. Có tích chọn ca thứ 7 riêng
-- =========================================================

create table if not exists public.work_shifts (
  id uuid primary key default gen_random_uuid(),
  shift_code text not null,
  shift_name text not null,
  start_time time,
  end_time time,
  work_unit numeric(4,2) not null default 1,
  is_saturday_shift boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.work_shifts
  add column if not exists shift_code text;

alter table public.work_shifts
  add column if not exists shift_name text;

alter table public.work_shifts
  add column if not exists start_time time;

alter table public.work_shifts
  add column if not exists end_time time;

alter table public.work_shifts
  add column if not exists work_unit numeric(4,2) not null default 1;

alter table public.work_shifts
  add column if not exists is_saturday_shift boolean not null default false;

alter table public.work_shifts
  add column if not exists is_active boolean not null default true;

alter table public.work_shifts
  add column if not exists sort_order integer not null default 0;

alter table public.work_shifts
  add column if not exists note text;

alter table public.work_shifts
  add column if not exists created_at timestamptz not null default now();

alter table public.work_shifts
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists work_shifts_shift_code_uidx
on public.work_shifts (shift_code);

-- =========================================================
-- DỮ LIỆU MẪU CA
-- Bạn đổi CA_T, CA_ONT, CA_C1... thành mã ca thật của bệnh viện sau.
-- Ví dụ: CA138 cho ca C2.
-- =========================================================

insert into public.work_shifts (
  shift_code,
  shift_name,
  start_time,
  end_time,
  work_unit,
  is_saturday_shift,
  is_active,
  sort_order,
  note
)
values
  (
    'CA_T',
    'T',
    '07:00',
    '16:30',
    1,
    false,
    true,
    1,
    'Ca thường / hành chính'
  ),
  (
    'CA_ONT',
    'O/NT',
    null,
    null,
    0,
    false,
    true,
    2,
    'Ốm / nghỉ thai sản, không tính giờ chấm công'
  ),
  (
    'CA_C1',
    'C1',
    '07:00',
    '11:30',
    0.5,
    false,
    true,
    3,
    'Ca sáng ngày thường'
  ),
  (
    'CA_C2',
    'C2',
    '13:00',
    '16:30',
    0.5,
    false,
    true,
    4,
    'Ca chiều ngày thường'
  ),
  (
    'CA_NP',
    'NP',
    null,
    null,
    0,
    false,
    true,
    5,
    'Nghỉ phép'
  ),
  (
    'CA_DH',
    'ĐH',
    null,
    null,
    1,
    false,
    true,
    6,
    'Đi học / đi họp'
  ),
  (
    'CA_TS',
    'TS',
    '07:00',
    '11:30',
    0.5,
    true,
    true,
    7,
    'Ca thứ 7 riêng'
  )
on conflict (shift_code)
do update set
  shift_name = excluded.shift_name,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  work_unit = excluded.work_unit,
  is_saturday_shift = excluded.is_saturday_shift,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  note = excluded.note,
  updated_at = now();