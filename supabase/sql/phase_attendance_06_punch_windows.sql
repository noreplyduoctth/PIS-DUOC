-- =========================================================
-- FILE: supabase/sql/phase_attendance_06_punch_windows.sql
-- MODULE: CHẤM CÔNG THEO KHOẢNG GIỜ
-- Chức năng:
-- 1. Tách máy chấm công hành chính và trực
-- 2. Cấu hình ca theo khoảng giờ từ - đến
-- 3. Cho phép quét nhiều lần
-- 4. Mỗi lần quét đều lưu lịch sử
-- 5. Kết quả ngày lấy lần hợp lệ đầu tiên trong từng khoảng
-- =========================================================


-- =========================================================
-- PHẦN 1 — CẤU HÌNH LOẠI CHẤM CÔNG TRONG WORK_SHIFTS
-- NONE = không chấm
-- DUTY = trực
-- ADMINISTRATIVE = hành chính
-- =========================================================

alter table public.work_shifts
add column if not exists attendance_type text not null default 'ADMINISTRATIVE';

alter table public.work_shifts
drop constraint if exists work_shifts_attendance_type_check;

alter table public.work_shifts
add constraint work_shifts_attendance_type_check
check (attendance_type in ('NONE', 'DUTY', 'ADMINISTRATIVE'));


-- =========================================================
-- PHẦN 2 — KHOẢNG GIỜ CHẤM CÔNG
-- Hành chính:
--   IN_1  = Vào sáng
--   OUT_1 = Ra sáng
--   IN_2  = Vào chiều
--   OUT_2 = Ra chiều
--
-- Trực:
--   IN_1  = Vào trực
--   OUT_1 = Ra trực
-- =========================================================

alter table public.work_shifts
add column if not exists in_1_window_start time;

alter table public.work_shifts
add column if not exists in_1_window_end time;

alter table public.work_shifts
add column if not exists out_1_window_start time;

alter table public.work_shifts
add column if not exists out_1_window_end time;

alter table public.work_shifts
add column if not exists in_2_window_start time;

alter table public.work_shifts
add column if not exists in_2_window_end time;

alter table public.work_shifts
add column if not exists out_2_window_start time;

alter table public.work_shifts
add column if not exists out_2_window_end time;


-- =========================================================
-- PHẦN 3 — CẤU HÌNH TÍNH CÔNG
-- Công = 0 thì không cần chấm.
-- Công > 0 thì chấm theo loại attendance_type.
-- =========================================================

alter table public.work_shifts
add column if not exists attendance_required_count integer not null default 4;

alter table public.work_shifts
add column if not exists is_attendance_required boolean not null default true;

alter table public.work_shifts
add column if not exists attendance_required_minutes integer;

alter table public.work_shifts
add column if not exists attendance_grace_minutes integer not null default 5;

alter table public.work_shifts
drop constraint if exists work_shifts_attendance_required_count_check;

alter table public.work_shifts
add constraint work_shifts_attendance_required_count_check
check (attendance_required_count in (0, 2, 4));


-- =========================================================
-- PHẦN 4 — BỔ SUNG LOG RAW CHẤM CÔNG
-- Mỗi lần quét đều lưu vào attendance_logs.
-- punch_type:
--   RAW = ngoài khoảng hoặc chưa phân loại
--   IN_1, OUT_1, IN_2, OUT_2 = nằm trong khoảng hợp lệ
-- =========================================================

alter table public.attendance_logs
add column if not exists attendance_type text not null default 'ADMINISTRATIVE';

alter table public.attendance_logs
add column if not exists raw_punch_time timestamptz;

alter table public.attendance_logs
add column if not exists matched_window text;

alter table public.attendance_logs
add column if not exists is_valid_window boolean not null default false;

alter table public.attendance_logs
add column if not exists match_note text;

alter table public.attendance_logs
drop constraint if exists attendance_logs_attendance_type_check;

alter table public.attendance_logs
add constraint attendance_logs_attendance_type_check
check (attendance_type in ('DUTY', 'ADMINISTRATIVE'));

alter table public.attendance_logs
drop constraint if exists attendance_logs_punch_type_check;

alter table public.attendance_logs
add constraint attendance_logs_punch_type_check
check (punch_type in ('RAW', 'IN_1', 'OUT_1', 'IN_2', 'OUT_2'));


-- =========================================================
-- PHẦN 5 — KẾT QUẢ NGÀY TÁCH THEO MÁY
-- Một nhân viên một ngày có thể có:
--   1 dòng chấm hành chính
--   1 dòng chấm trực
-- =========================================================

alter table public.attendance_daily_results
add column if not exists attendance_type text not null default 'ADMINISTRATIVE';

alter table public.attendance_daily_results
add column if not exists required_minutes integer not null default 0;

alter table public.attendance_daily_results
add column if not exists worked_minutes integer not null default 0;

alter table public.attendance_daily_results
add column if not exists is_enough_minutes boolean not null default false;

alter table public.attendance_daily_results
add column if not exists missing_minutes integer not null default 0;

alter table public.attendance_daily_results
drop constraint if exists attendance_daily_results_attendance_type_check;

alter table public.attendance_daily_results
add constraint attendance_daily_results_attendance_type_check
check (attendance_type in ('DUTY', 'ADMINISTRATIVE'));

alter table public.attendance_daily_results
drop constraint if exists attendance_daily_results_unique;

alter table public.attendance_daily_results
add constraint attendance_daily_results_unique
unique (work_date, employee_code, attendance_type);

alter table public.attendance_daily_results
drop constraint if exists attendance_daily_results_status_check;

alter table public.attendance_daily_results
add constraint attendance_daily_results_status_check
check (
  status in (
    'OK',
    'MISSING_PUNCH',
    'NO_SCHEDULE',
    'ABSENT',
    'NEED_EXPLANATION',
    'APPROVED_EXPLANATION',
    'NOT_ENOUGH_HOURS'
  )
);


-- =========================================================
-- PHẦN 6 — GIẢI TRÌNH CŨNG TÁCH THEO MÁY
-- =========================================================

alter table public.attendance_explanations
add column if not exists attendance_type text not null default 'ADMINISTRATIVE';

alter table public.attendance_explanations
drop constraint if exists attendance_explanations_attendance_type_check;

alter table public.attendance_explanations
add constraint attendance_explanations_attendance_type_check
check (attendance_type in ('DUTY', 'ADMINISTRATIVE'));


-- =========================================================
-- PHẦN 7 — INDEX
-- =========================================================

create index if not exists idx_attendance_logs_employee_date_type
on public.attendance_logs(employee_code, work_date, attendance_type);

create index if not exists idx_attendance_daily_results_employee_date_type
on public.attendance_daily_results(employee_code, work_date, attendance_type);

create index if not exists idx_attendance_explanations_employee_date_type
on public.attendance_explanations(employee_code, work_date, attendance_type);