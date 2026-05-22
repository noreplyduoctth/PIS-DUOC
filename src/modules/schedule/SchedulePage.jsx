// =========================================================
// FILE: src/modules/schedule/SchedulePage.jsx
// MODULE: LỊCH LÀM VIỆC
// Component: SchedulePage
// ID module trong App.jsx: schedule
// Mục đích:
// 1. Xem lịch làm việc theo tháng
// 2. Xếp ca thủ công
// 3. Tự động xếp lịch cơ bản
// 4. Khóa ô lịch để tránh bị ghi đè
// 5. Xem lịch sử đổi ca
// 6. Tối ưu giao diện PC và mobile
// =========================================================


// =========================================================
// PHẦN 1 — IMPORT THƯ VIỆN
// Chức năng:
// 1. Import React hooks
// 2. Import icon
// 3. Import Supabase client đúng theo app PIS hiện tại
// =========================================================

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  Calculator,
    ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  History,
  ListChecks,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Trash2,
  X,
  Download,
ImageDown,
FileSpreadsheet,
} from "lucide-react";

import { supabase } from "../../services/supabaseClient";
import { notifyEmployee } from "../../services/pushNotification";
import DriveFileBox from "../../components/DriveFileBox";
import html2canvas from "html2canvas";


// =========================================================
// PHẦN 2 — HÀM TIỆN ÍCH NGÀY THÁNG
// Chức năng:
// 1. Chuyển ngày về dạng YYYY-MM-DD
// 2. Lấy danh sách ngày trong tháng
// 3. Hiển thị thứ trong tuần
// 4. Định dạng ngày giờ Việt Nam
// =========================================================

const pad2 = (value) => String(value).padStart(2, "0");

const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
};

const getMonthKey = (date) => {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  return `${year}-${month}`;
};

const getDaysInMonth = (monthDate) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();

  return Array.from({ length: lastDay }, (_, index) => {
    const date = new Date(year, month, index + 1);

    return {
      date,
      dateKey: toDateKey(date),
      day: index + 1,
      weekday: date.getDay(),
    };
  });
};
// =========================================================
// PHẦN 2.1 — HÀM TÍNH TUẦN TỪ THỨ 2 ĐẾN CHỦ NHẬT
// Chức năng:
// 1. Lấy 7 ngày của tuần đang chọn
// 2. Tuần bắt đầu từ Thứ 2
// 3. Tuần kết thúc Chủ nhật
// =========================================================

const getWeekDaysFromMonday = (anchorDate) => {
  const date = new Date(anchorDate);
  const weekday = date.getDay();

  // JS: CN = 0, T2 = 1, ..., T7 = 6
  // Nếu là CN thì lùi 6 ngày, còn lại lùi weekday - 1
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;

  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMonday);

  return Array.from({ length: 7 }, (_, index) => {
    const nextDate = new Date(monday);
    nextDate.setDate(monday.getDate() + index);

    return {
      date: nextDate,
      dateKey: toDateKey(nextDate),
      day: nextDate.getDate(),
      month: nextDate.getMonth() + 1,
      year: nextDate.getFullYear(),
      weekday: nextDate.getDay(),
    };
  });
};

const getWeekdayLabel = (weekday) => {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[weekday] || "";
};

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN");
};

const formatTime = (value) => {
  if (!value) return "";
  return String(value).slice(0, 5);
};
// =========================================================
// PHẦN 2.2 — HÀM CHUẨN HÓA GIỜ 24H
// Chức năng:
// 1. Ép giờ về dạng HH:mm
// 2. Không dùng AM/PM
// 3. Dùng cho cấu hình ca và khoảng chấm công
// =========================================================

const normalizeTime24h = (value) => {
  const text = String(value || "").trim();

  if (!text) return "";

  // Cho phép nhập 7:5, 07:5, 7:05, 07:05
  const match = text.match(/^(\d{1,2}):?(\d{0,2})$/);

  if (!match) return text;

  const hour = Number(match[1]);
  const minute = match[2] === "" ? 0 : Number(match[2]);

  if (
    Number.isNaN(hour) ||
    Number.isNaN(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return text;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

const isValidTime24h = (value) => {
  if (!value) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value));
};

// =========================================================
// PHẦN 2.3 — HÀM ĐỔI NGÀY ÂM SANG NGÀY DƯƠNG
// Chức năng:
// 1. Dùng để nhận diện ngày lễ âm lịch theo năm đang xếp lịch
// 2. Ví dụ: Giỗ Tổ Hùng Vương 10/03 âm lịch
// 3. Không cần người dùng nhập năm
// =========================================================

const INT = (d) => Math.floor(d);

const jdFromDate = (dd, mm, yy) => {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;

  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;

  if (jd < 2299161) {
    jd =
      dd +
      INT((153 * m + 2) / 5) +
      365 * y +
      INT(y / 4) -
      32083;
  }

  return jd;
};

const jdToDate = (jd) => {
  let a;
  let b;
  let c;

  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }

  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);

  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);

  return [day, month, year];
};

const newMoon = (k) => {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = Math.PI / 180;

  let Jd1 =
    2415020.75933 +
    29.53058868 * k +
    0.0001178 * T2 -
    0.000000155 * T3;

  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);

  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr =
    306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;

  let C1 =
    (0.1734 - 0.000393 * T) * Math.sin(M * dr) +
    0.0021 * Math.sin(2 * dr * M) -
    0.4068 * Math.sin(Mpr * dr) +
    0.0161 * Math.sin(2 * dr * Mpr) -
    0.0004 * Math.sin(3 * dr * Mpr) +
    0.0104 * Math.sin(2 * dr * F) -
    0.0051 * Math.sin((M + Mpr) * dr) -
    0.0074 * Math.sin((M - Mpr) * dr) +
    0.0004 * Math.sin((2 * F + M) * dr) -
    0.0004 * Math.sin((2 * F - M) * dr) -
    0.0006 * Math.sin((2 * F + Mpr) * dr) +
    0.001 * Math.sin((2 * F - Mpr) * dr) +
    0.0005 * Math.sin((2 * Mpr + M) * dr);

  let deltaT;

  if (T < -11) {
    deltaT =
      0.001 +
      0.000839 * T +
      0.0002261 * T2 -
      0.00000845 * T3 -
      0.000000081 * T * T3;
  } else {
    deltaT = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }

  return Jd1 + C1 - deltaT;
};

const sunLongitude = (jdn) => {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = Math.PI / 180;

  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;

  let DL =
    (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * dr * M) +
    0.00029 * Math.sin(3 * dr * M);

  let L = L0 + DL;
  L = L * dr;
  L = L - Math.PI * 2 * INT(L / (Math.PI * 2));

  return L;
};

const getNewMoonDay = (k, timeZone) => {
  return INT(newMoon(k) + 0.5 + timeZone / 24);
};

const getSunLongitude = (dayNumber, timeZone) => {
  return INT((sunLongitude(dayNumber - 0.5 - timeZone / 24) / Math.PI) * 6);
};

const getLunarMonth11 = (yy, timeZone) => {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);

  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }

  return nm;
};

const getLeapMonthOffset = (a11, timeZone) => {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);

  do {
    last = arc;
    i += 1;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);

  return i - 1;
};

const convertLunarToSolar = (
  lunarDay,
  lunarMonth,
  lunarYear,
  lunarLeap = false,
  timeZone = 7
) => {
  let a11;
  let b11;

  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }

  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;

  if (off < 0) off += 12;

  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;

    if (leapMonth < 0) leapMonth += 12;

    if (lunarLeap && lunarMonth !== leapMonth) {
      return null;
    }

    if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  }

  const monthStart = getNewMoonDay(k + off, timeZone);
  const solar = jdToDate(monthStart + Number(lunarDay) - 1);

  return {
    day: solar[0],
    month: solar[1],
    year: solar[2],
    dateKey: `${solar[2]}-${pad2(solar[1])}-${pad2(solar[0])}`,
  };
};


// =========================================================
// PHẦN 3 — HÀM GIAO DIỆN PHỤ
// Chức năng:
// 1. Đổi màu theo mã ca
// 2. Hiển thị thông báo lỗi/thành công
// =========================================================

const getShiftBadgeClass = (shiftCode) => {
  if (shiftCode === "C1" || shiftCode === "T7C1") {
    return "border-sky-200 bg-sky-50 text-sky-700";
  }

  if (shiftCode === "C2" || shiftCode === "T7C2") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (shiftCode === "TRUC") {
    return "border-orange-200 bg-orange-50 text-orange-700";
  }

  if (shiftCode === "NGHI") {
    return "border-slate-200 bg-slate-100 text-slate-600";
  }

  return "border-slate-200 bg-white text-slate-700";
};
// =========================================================
// PHẦN 3.1 — HÀM TÍNH CÔNG
// Chức năng:
// 1. Quy đổi mã ca thành số công
// 2. C1/C2/T7C1/T7C2 tính 0.5 công
// 3. TRUC tính 1 công
// 4. NGHI hoặc trống tính 0 công
// =========================================================

const getShiftWorkUnit = (shiftCode) => {
  if (!shiftCode) return 0;

  if (["C1", "C2", "T7C1", "T7C2"].includes(shiftCode)) {
    return 0.5;
  }

  if (shiftCode === "TRUC") {
    return 1;
  }

  return 0;
};

const formatWorkTotal = (value) => {
  if (!value) return "0";
  return Number.isInteger(value) ? String(value) : String(value).replace(".", ",");
};
function Notice({ type = "success", children }) {
  const cls =
    type === "error"
      ? "border-red-200 bg-red-50 text-red-700"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <div className={`rounded-xl border px-3 py-2 text-xs ${cls}`}>
      {children}
    </div>
  );
}
function Time24Input({ value, onChange, disabled = false, placeholder = "HH:mm" }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onChange(normalizeTime24h(e.target.value))}
      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400 disabled:bg-slate-100"
    />
  );
}

// =========================================================
// PHẦN 4 — COMPONENT CHÍNH
// Tab / Module: Lịch làm việc
// Chức năng:
// 1. Nhận currentUser từ App.jsx
// 2. Kiểm tra quyền quản lý lịch
// 3. Chứa toàn bộ giao diện và xử lý của mô đun
// =========================================================

export default function SchedulePage({
  currentUser,
  notificationTarget,
}) {
  // =========================================================
  // PHẦN 5 — STATE QUẢN LÝ DỮ LIỆU
  // Chức năng:
  // 1. monthDate: tháng đang xem
  // 2. employees: danh sách nhân viên
  // 3. shifts: danh mục ca
  // 4. schedules: lịch làm việc trong tháng
  // 5. searchText / departmentFilter: bộ lọc
  // 6. editModal: modal thêm/sửa ca
  // 7. historyModal: modal lịch sử đổi ca
  // =========================================================

  const [monthDate, setMonthDate] = useState(() => new Date());
const [monthInput, setMonthInput] = useState(() => getMonthKey(new Date()));
const [monthPickerOpen, setMonthPickerOpen] = useState(false);
const [weekAnchorDate, setWeekAnchorDate] = useState(() => new Date());
const [loading, setLoading] = useState(false);
const exportAreaRef = useRef(null);
const loadDataRef = useRef(null);

  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [attendanceResults, setAttendanceResults] = useState([]);
  const [holidays, setHolidays] = useState([]);

const [holidayForm, setHolidayForm] = useState({
  holiday_name: "",
  calendar_type: "SOLAR",

  solar_month: "",
  solar_day: "",

  lunar_month: "",
  lunar_day: "",
  lunar_is_leap_month: false,

  is_recurring_yearly: true,
  is_active: true,
  note: "",
});
  // =========================================================
// PHẦN 5.1 — STATE CẤU HÌNH CA
// Chức năng:
// 1. Mở/đóng modal thêm/sửa ca
// 2. Lưu dữ liệu form cấu hình ca
// 3. Cấu hình ca gồm: tên ca hiển thị, mã ca BV, giờ vào/ra, công, T7 riêng
// =========================================================

const [shiftModal, setShiftModal] = useState({
  open: false,
  mode: "create",
  shift: null,
});

const [shiftForm, setShiftForm] = useState({
  shift_code: "",
  shift_name: "",
  start_time: "",
  end_time: "",
  attendance_type: "ADMINISTRATIVE",

in_1_window_start: "",
in_1_window_end: "",

out_1_window_start: "",
out_1_window_end: "",

in_2_window_start: "",
in_2_window_end: "",

out_2_window_start: "",
out_2_window_end: "",

attendance_required_minutes: "",
attendance_grace_minutes: "5",
min_punch_gap_minutes: "5",
  work_unit: "1",
  is_saturday_shift: false,
  is_overnight_shift: false,
  is_active: true,
  auto_role: "NONE",
  auto_enabled: true,
  color_bg: "#e0f2fe",
color_text: "#0369a1",
color_border: "#0369a1",
sort_order: "0",
  note: "",
});

  const [searchText, setSearchText] = useState("");
const [activeScheduleTab, setActiveScheduleTab] = useState("month");
const [highlightTarget, setHighlightTarget] = useState({
  date: "",
  employee_code: "",
  opened_at: null,
});
const DEFAULT_SCHEDULE_RULE_CONFIG = {
  weekday: [],
  saturday: [],
  sunday: [],
  last_sunday: [],
  holiday: [],
};

const [scheduleRules, setScheduleRules] = useState({
  target_work: 26,
  max_consecutive_off_days: 2,

  rule_config: DEFAULT_SCHEDULE_RULE_CONFIG,

  note: "",
});
// =========================================================
// PHẦN 5.2 — STATE ĐỔI VỊ TRÍ NHÂN VIÊN TRÊN LỊCH
// Chức năng:
// 1. Bấm tên nhân viên lần 1 để chọn
// 2. Bấm tên nhân viên lần 2 để đổi vị trí
// 3. Lưu thứ tự vào Supabase để PC/mobile dùng chung
// =========================================================

const [employeeOrder, setEmployeeOrder] = useState([]);

const [dragEmployeeCode, setDragEmployeeCode] = useState("");
const [dragOverEmployeeCode, setDragOverEmployeeCode] = useState("");
// scheduleDisplayMode:
// name = hiển thị tên ca trên lịch: C1, C2, T, NP...
// code = hiển thị mã ca BV/xuất file: CA138, CA_C2...
const [scheduleDisplayMode, setScheduleDisplayMode] = useState("name");

  const [notice, setNotice] = useState({
    type: "",
    message: "",
  });
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [deleteScheduleConfirmOpen, setDeleteScheduleConfirmOpen] =
  useState(false);

  const [editModal, setEditModal] = useState({
  open: false,
  mode: "create",
  schedule: null,
  workDate: "",
  employee: null,
  shiftId: "",
  reason: "",
  note: "",
});


  const [historyModal, setHistoryModal] = useState({
    open: false,
    schedule: null,
    logs: [],
  });


  // =========================================================
  // PHẦN 6 — BIẾN TÍNH TOÁN TỪ STATE
  // Chức năng:
  // 1. days: danh sách ngày trong tháng
  // 2. monthKey: khóa tháng dạng YYYY-MM
  // 3. canManageSchedule: quyền được sửa lịch
  // 4. departments: danh sách khoa/phòng để lọc
  // 5. filteredEmployees: nhân viên sau khi lọc
  // 6. scheduleMap: map lịch để tìm nhanh theo ngày + mã nhân viên
  // =========================================================

  const days = useMemo(() => getDaysInMonth(monthDate), [monthDate]);
const weekDays = useMemo(
  () => getWeekDaysFromMonday(weekAnchorDate),
  [weekAnchorDate]
);
const monthKey = useMemo(() => getMonthKey(monthDate), [monthDate]);

// =========================================================
// PHẦN 6.1 — MỞ ĐÚNG VỊ TRÍ KHI BẤM THÔNG BÁO
// Chức năng:
// 1. Nhận target từ chuông thông báo App.jsx
// 2. Mở đúng tab lịch tháng/tuần
// 3. Chuyển đúng tháng/tuần chứa ngày được thông báo
// =========================================================

useEffect(() => {
  if (!notificationTarget) return;

  const targetUrl = String(notificationTarget.target_url || "");

  if (!targetUrl.includes("schedule")) return;

  const targetTab = "month";
  const targetDate = notificationTarget.date || "";
  const targetEmployeeCode =
    notificationTarget.employee_code ||
    notificationTarget.employeeCode ||
    "";

  if (targetTab) {
    setActiveScheduleTab(targetTab);
  }

  if (targetDate) {
    const nextDate = new Date(targetDate);

    if (!Number.isNaN(nextDate.getTime())) {
      setMonthDate(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
      setMonthInput(getMonthKey(nextDate));
      setWeekAnchorDate(nextDate);

      setHighlightTarget({
        date: targetDate,
        employee_code: targetEmployeeCode,
        opened_at: Date.now(),
      });

      window.setTimeout(() => {
        setHighlightTarget({
          date: "",
          employee_code: "",
          opened_at: null,
        });
      }, 9000);
    }
  }
}, [notificationTarget]);

useEffect(() => {
  if (!highlightTarget.date || !highlightTarget.employee_code) return;

  const cellId = getScheduleCellDomId(
    highlightTarget.date,
    highlightTarget.employee_code
  );

  const scrollTimer = window.setTimeout(() => {
    const cell = document.getElementById(cellId);

    if (!cell) {
      console.warn("Không tìm thấy ô lịch cần tô sáng:", cellId);
      return;
    }

    cell.scrollIntoView({
      behavior: "smooth",
      block: "center",
      inline: "center",
    });
  }, 450);

  return () => {
    window.clearTimeout(scrollTimer);
  };
}, [highlightTarget]);
  const role = currentUser?.roles || {};
  const isAdmin = role.role_code === "ADMIN";
  const canManageSchedule = isAdmin || Boolean(role.can_manage_schedule);

  

// =========================================================
// PHẦN 6.2 — LỌC NHÂN VIÊN HIỂN THỊ TRÊN LỊCH
// Chức năng:
// 1. Tìm theo tên nhân viên
// 2. Tìm theo mã nhân viên, chức danh nếu cần
// 3. Không lọc theo khoa/phòng vì module này là lịch Khoa Dược
// =========================================================

const filteredEmployees = useMemo(() => {
  const keyword = searchText.trim().toLowerCase();

  const orderMap = new Map(
    employeeOrder.map((employeeCode, index) => [employeeCode, index])
  );

  return employees
    .filter((item) => {
      const searchPool = [
        item.employee_code,
        item.full_name,
        item.position_title,
        item.professional_title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !keyword || searchPool.includes(keyword);
    })
    .sort((a, b) => {
      const aOrder = orderMap.has(a.employee_code)
        ? orderMap.get(a.employee_code)
        : 999999;

      const bOrder = orderMap.has(b.employee_code)
        ? orderMap.get(b.employee_code)
        : 999999;

      if (aOrder !== bOrder) return aOrder - bOrder;

      return String(a.full_name || "").localeCompare(
        String(b.full_name || ""),
        "vi"
      );
    });
}, [employees, searchText, employeeOrder]);

  const scheduleMap = useMemo(() => {
    const map = new Map();

    schedules.forEach((item) => {
      const key = `${item.work_date}_${item.employee_code}`;
      map.set(key, item);
    });

    return map;
  }, [schedules]);
  // =========================================================
// PHẦN 6.3 — TRẠNG THÁI KHÓA LỊCH THÁNG
// Chức năng:
// 1. Kiểm tra toàn bộ lịch tháng đã khóa chưa
// 2. Dùng cho nút ổ khóa chung ở header
// =========================================================

const monthSchedules = useMemo(() => {
  return schedules.filter((item) =>
    String(item.work_date || "").startsWith(monthKey)
  );
}, [schedules, monthKey]);

const isMonthLocked = useMemo(() => {
  return (
    monthSchedules.length > 0 &&
    monthSchedules.every((item) => item.is_locked)
  );
}, [monthSchedules]);


  // =========================================================
  // PHẦN 7 — HÀM THÔNG BÁO VÀ TÌM LỊCH
  // Chức năng:
  // 1. showNotice: hiện thông báo trong app
  // 2. getSchedule: lấy lịch của 1 nhân viên trong 1 ngày
  // =========================================================

  const showNotice = (message, type = "success") => {
    setNotice({ message, type });

    window.setTimeout(() => {
      setNotice({ message: "", type: "" });
    }, 3500);
  };

  const getSchedule = (workDate, employeeCode) => {
    return scheduleMap.get(`${workDate}_${employeeCode}`) || null;
  };

  const getScheduleCellDomId = (workDate, employeeCode) => {
  return `schedule-cell-${String(workDate || "")}-${String(employeeCode || "")}`;
};
  // =========================================================
// PHẦN 7.4 — HÀM TẢI / LƯU QUY TẮC XẾP LỊCH
// Chức năng:
// 1. Tải quy tắc từ bảng work_schedule_rules
// 2. Lưu quy tắc để tab Quy tắc xếp lịch chỉnh được trực tiếp
// =========================================================

const loadScheduleRules = async () => {
  try {
    const { data, error } = await supabase
      .from("work_schedule_rules")
      .select("*")
      .eq("rule_key", "default")
      .maybeSingle();

    if (error) {
      console.error("Không tải được quy tắc xếp lịch:", error);
      return;
    }

    if (!data) return;

    setScheduleRules({
  target_work: Number(data.target_work ?? 26),
  max_consecutive_off_days: Number(data.max_consecutive_off_days ?? 2),

  rule_config: normalizeRuleConfig(data.rule_config),

  note: data.note || "",
});
  } catch (error) {
    console.error("Lỗi loadScheduleRules:", error);
  }
};

const handleSaveScheduleRules = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền sửa quy tắc xếp lịch.", "error");
    return;
  }

  try {
    setLoading(true);

    const payload = {
      rule_key: "default",
      rule_code: "DEFAULT",
      rule_name: "Quy tắc xếp lịch mặc định",
      rule_config: normalizeRuleConfig(scheduleRules.rule_config),

      is_active: true,

      target_work: Number(scheduleRules.target_work) || 26,
      max_consecutive_off_days:
        Number(scheduleRules.max_consecutive_off_days) || 2,

      max_daily_t: Number(scheduleRules.max_daily_t) || 1,
      max_daily_ont: Number(scheduleRules.max_daily_ont) || 1,

      min_sunday_shift_count:
        Number(scheduleRules.min_sunday_shift_count) || 3,

      admin_min_ratio: Number(scheduleRules.admin_min_ratio) || 0.65,
      admin_max_ratio: Number(scheduleRules.admin_max_ratio) || 0.9,

      inventory_ratio: Number(scheduleRules.inventory_ratio) || 0.7,

      enable_previous_month_memory: Boolean(
        scheduleRules.enable_previous_month_memory
      ),
      enable_last_month_ont_carry: Boolean(
        scheduleRules.enable_last_month_ont_carry
      ),
      enable_inventory_last_sunday: Boolean(
        scheduleRules.enable_inventory_last_sunday
      ),

      note: scheduleRules.note || "",

      updated_by: currentUser?.id || null,
      updated_by_username: currentUser?.username || "",
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("work_schedule_rules")
      .upsert(payload, {
        onConflict: "rule_key",
      });

    if (error) throw error;

    showNotice("Đã lưu quy tắc xếp lịch.", "success");
    await loadScheduleRules();
  } catch (error) {
    console.error("Không lưu được quy tắc xếp lịch:", error);
    showNotice(error.message || "Không lưu được quy tắc xếp lịch.", "error");
  } finally {
    setLoading(false);
  }
};

const handleSaveHoliday = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền cấu hình ngày lễ.", "error");
    return;
  }

  if (!holidayForm.holiday_name.trim()) {
    showNotice("Chưa nhập tên ngày lễ.", "error");
    return;
  }

  if (
    holidayForm.calendar_type === "SOLAR" &&
    (!holidayForm.solar_day || !holidayForm.solar_month)
  ) {
    showNotice("Chưa nhập ngày/tháng dương.", "error");
    return;
  }

  if (
    holidayForm.calendar_type === "LUNAR" &&
    (!holidayForm.lunar_day || !holidayForm.lunar_month)
  ) {
    showNotice("Chưa nhập ngày/tháng âm.", "error");
    return;
  }

  try {
    setLoading(true);

    const payload = {
      holiday_name: holidayForm.holiday_name.trim(),
      calendar_type: holidayForm.calendar_type,

      solar_date: null,
      solar_month:
        holidayForm.calendar_type === "SOLAR"
          ? Number(holidayForm.solar_month)
          : null,
      solar_day:
        holidayForm.calendar_type === "SOLAR"
          ? Number(holidayForm.solar_day)
          : null,

      lunar_month:
        holidayForm.calendar_type === "LUNAR"
          ? Number(holidayForm.lunar_month)
          : null,
      lunar_day:
        holidayForm.calendar_type === "LUNAR"
          ? Number(holidayForm.lunar_day)
          : null,
      lunar_is_leap_month: Boolean(holidayForm.lunar_is_leap_month),

      is_recurring_yearly: true,
      is_active: true,
      note: holidayForm.note || "",

      created_by: currentUser?.id || null,
      created_by_username: currentUser?.username || "",
      updated_by: currentUser?.id || null,
      updated_by_username: currentUser?.username || "",
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("work_holidays").insert(payload);

    if (error) throw error;

    showNotice("Đã thêm ngày lễ.", "success");

    setHolidayForm({
      holiday_name: "",
      calendar_type: "SOLAR",

      solar_month: "",
      solar_day: "",

      lunar_month: "",
      lunar_day: "",
      lunar_is_leap_month: false,

      is_recurring_yearly: true,
      is_active: true,
      note: "",
    });

    await loadData();
  } catch (error) {
    console.error("Không lưu được ngày lễ:", error);
    showNotice(error.message || "Không lưu được ngày lễ.", "error");
  } finally {
    setLoading(false);
  }
};

const handleDeleteHoliday = async (holiday) => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền xóa ngày lễ.", "error");
    return;
  }

  if (!holiday?.id) return;

  try {
    setLoading(true);

    const { error } = await supabase
      .from("work_holidays")
      .update({
        is_active: false,
        updated_by: currentUser?.id || null,
        updated_by_username: currentUser?.username || "",
        updated_at: new Date().toISOString(),
      })
      .eq("id", holiday.id);

    if (error) throw error;

    showNotice("Đã xóa ngày lễ.", "success");
    await loadData();
  } catch (error) {
    console.error("Không xóa được ngày lễ:", error);
    showNotice(error.message || "Không xóa được ngày lễ.", "error");
  } finally {
    setLoading(false);
  }
};

const normalizeRuleConfig = (config) => {
  const source = config && typeof config === "object" ? config : {};

  const normalizeGroup = (items) => {
    if (!Array.isArray(items)) return [];

    return items
      .filter((item) => item?.shift_id)
      .map((item) => ({
        shift_id: String(item.shift_id),
        min: Number(item.min) || 0,
        max: Number(item.max) || 0,
        enabled: item.enabled !== false,
      }));
  };

  return {
  weekday: normalizeGroup(source.weekday),
  saturday: normalizeGroup(source.saturday),
  sunday: normalizeGroup(source.sunday),
  last_sunday: normalizeGroup(source.last_sunday),
  holiday: normalizeGroup(source.holiday),
};
};


const getRuleGroup = (groupKey) => {
  return scheduleRules.rule_config?.[groupKey] || [];
};

const updateRuleGroup = (groupKey, nextItems) => {
  setScheduleRules((prev) => ({
    ...prev,
    rule_config: {
      ...(prev.rule_config || DEFAULT_SCHEDULE_RULE_CONFIG),
      [groupKey]: nextItems,
    },
  }));
};

const toggleShiftInRuleGroup = (groupKey, shiftId, checked) => {
  const currentItems = getRuleGroup(groupKey);
  const shiftIdText = String(shiftId);

  if (checked) {
    const existed = currentItems.some(
      (item) => String(item.shift_id) === shiftIdText
    );

    if (existed) return;

    updateRuleGroup(groupKey, [
      ...currentItems,
      {
        shift_id: shiftIdText,
        min: 0,
        max: 1,
        enabled: true,
      },
    ]);

    return;
  }

  updateRuleGroup(
    groupKey,
    currentItems.filter((item) => String(item.shift_id) !== shiftIdText)
  );
};

const updateShiftRuleValue = (groupKey, shiftId, field, value) => {
  const shiftIdText = String(shiftId);

  const nextItems = getRuleGroup(groupKey).map((item) => {
    if (String(item.shift_id) !== shiftIdText) return item;

    if (field === "enabled") {
      return {
        ...item,
        enabled: Boolean(value),
      };
    }

    return {
      ...item,
      [field]: Number(value) || 0,
    };
  });

  updateRuleGroup(groupKey, nextItems);
};

const getShiftRuleItem = (groupKey, shiftId) => {
  return getRuleGroup(groupKey).find(
    (item) => String(item.shift_id) === String(shiftId)
  );
};
  
  // =========================================================
// PHẦN 7.0.1 — HÀM ĐỔI VỊ TRÍ NHÂN VIÊN TRÊN LỊCH
// Chức năng:
// 1. Bấm tên nhân viên lần 1 để chọn
// 2. Bấm tên nhân viên lần 2 để đổi vị trí
// 3. Không đổi dữ liệu lịch, chỉ đổi thứ tự hiển thị
// =========================================================
const loadEmployeeOrder = async () => {
  try {
    const { data, error } = await supabase
      .from("work_schedule_employee_orders")
      .select("employee_order")
      .eq("order_key", "default")
      .maybeSingle();

    if (error) throw error;

    const nextOrder = Array.isArray(data?.employee_order)
      ? data.employee_order
      : [];

    setEmployeeOrder(nextOrder);
  } catch (error) {
    console.error("Không tải được thứ tự nhân viên:", error);
    setEmployeeOrder([]);
  }
};
const saveEmployeeOrder = async (nextOrder) => {
  setEmployeeOrder(nextOrder);

  const { error } = await supabase
    .from("work_schedule_employee_orders")
    .upsert(
      {
        order_key: "default",
        employee_order: nextOrder,
        updated_by: currentUser?.id || null,
        updated_by_username: currentUser?.username || "",
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "order_key",
      }
    );

  if (error) {
    console.error("Không lưu được thứ tự nhân viên:", error);
    showNotice("Không lưu được thứ tự nhân viên lên hệ thống.", "error");
  }
};

const ensureEmployeeOrder = () => {
  const currentCodes = employees
    .map((item) => item.employee_code)
    .filter(Boolean);

  const savedCodes = employeeOrder.filter((code) =>
    currentCodes.includes(code)
  );

  const missingCodes = currentCodes.filter(
    (code) => !savedCodes.includes(code)
  );

  return [...savedCodes, ...missingCodes];
};

// =========================================================
// PHẦN 7.0.1.1 — KÉO THẢ ĐỔI VỊ TRÍ NHÂN VIÊN
// Chức năng:
// 1. Nhấn giữ tên nhân viên để kéo
// 2. Thả vào tên nhân viên khác để chuyển vị trí
// 3. Không đổi dữ liệu lịch, chỉ đổi thứ tự hiển thị
// 4. Lưu localStorage để F5 không mất thứ tự
// =========================================================

const handleEmployeeDragStart = (event, employee) => {
  if (isMonthLocked) {
    event.preventDefault();
    showNotice("Lịch tháng đã khóa. Không thể di chuyển nhân viên.", "error");
    return;
  }

  if (!employee?.employee_code) return;

  setDragEmployeeCode(employee.employee_code);

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", employee.employee_code);
  }
};

const handleEmployeeDragOver = (event, employee) => {
  if (isMonthLocked) return;

  event.preventDefault();

  if (!employee?.employee_code) return;

  if (employee.employee_code !== dragOverEmployeeCode) {
    setDragOverEmployeeCode(employee.employee_code);
  }

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
};

const handleEmployeeDrop = async (event, targetEmployee) => {
  event.preventDefault();

  if (isMonthLocked) {
    setDragEmployeeCode("");
    setDragOverEmployeeCode("");
    showNotice("Lịch tháng đã khóa. Không thể di chuyển nhân viên.", "error");
    return;
  }

  const fromCode =
    dragEmployeeCode ||
    event.dataTransfer?.getData("text/plain") ||
    "";

  const toCode = targetEmployee?.employee_code || "";

  setDragEmployeeCode("");
  setDragOverEmployeeCode("");

  if (!fromCode || !toCode || fromCode === toCode) return;

  const nextOrder = ensureEmployeeOrder();

  const fromIndex = nextOrder.indexOf(fromCode);
  const toIndex = nextOrder.indexOf(toCode);

  if (fromIndex < 0 || toIndex < 0) {
    showNotice("Không đổi được vị trí nhân viên.", "error");
    return;
  }

  const [movedCode] = nextOrder.splice(fromIndex, 1);
  nextOrder.splice(toIndex, 0, movedCode);

  await saveEmployeeOrder(nextOrder);

  showNotice("Đã thay đổi vị trí nhân viên trên lịch.", "success");
};

const handleEmployeeDragEnd = () => {
  setDragEmployeeCode("");
  setDragOverEmployeeCode("");
};

const resetEmployeeOrder = async () => {
  if (isMonthLocked) {
    showNotice("Lịch tháng đã khóa. Không thể thay đổi thứ tự nhân viên.", "error");
    return;
  }

  const { error } = await supabase
  .from("work_schedule_employee_orders")
  .delete()
  .eq("order_key", "default");

if (error) {
  console.error("Không xóa được thứ tự nhân viên:", error);
  showNotice("Không xóa được thứ tự nhân viên.", "error");
  return;
}

setEmployeeOrder([]);
  setDragEmployeeCode("");
  setDragOverEmployeeCode("");
  showNotice("Đã đưa thứ tự nhân viên về mặc định.", "success");
};
// =========================================================
// PHẦN 7.0.2 — TRẠNG THÁI NHÂN VIÊN TRÊN LỊCH
// Chức năng:
// 1. Hiển thị nhân viên đã nghỉ/khóa trên lịch đã khóa
// 2. Gắn nhãn trạng thái ngay dưới tên nhân viên
// 3. Không làm mất lịch cũ đã chốt
// =========================================================

const getEmployeeStatusLabel = (employee) => {
  if (!employee) return "";

  if (employee.is_locked) return "Đã khóa";

  if (employee.is_active === false) {
    if (employee.employment_status) return employee.employment_status;
    return "Đã nghỉ";
  }

  return "";
};

const getEmployeeNameCellClass = (employee, rowBgClass) => {
  const statusLabel = getEmployeeStatusLabel(employee);

  if (statusLabel) {
    return "bg-slate-100 text-slate-500";
  }

  return rowBgClass;
};
// =========================================================
// PHẦN 7.1 — HÀM TÍNH TỔNG CÔNG THEO NHÂN VIÊN
// Chức năng:
// 1. Duyệt toàn bộ ngày trong tháng
// 2. Lấy ca của từng ngày
// 3. Cộng công theo mã ca
// =========================================================

const getEmployeeMonthTotal = (employeeCode) => {
  return days.reduce((total, dayItem) => {
    const schedule = getSchedule(dayItem.dateKey, employeeCode);

    if (!schedule) return total;

    const shift = shifts.find(
      (item) => String(item.id) === String(schedule.shift_id)
    );

    return total + (Number(shift?.work_unit) || 0);
  }, 0);
};
const getEmployeeActualMonthTotal = (employeeCode) => {
  return attendanceResults
    .filter((item) => item.employee_code === employeeCode)
    .reduce((total, item) => {
      return total + (Number(item.counted_work) || 0);
    }, 0);
};
const getEmployeeActualTotalByDays = (employeeCode, dayItems) => {
  const dateSet = new Set(dayItems.map((item) => item.dateKey));

  return attendanceResults
    .filter(
      (item) =>
        item.employee_code === employeeCode &&
        dateSet.has(item.work_date)
    )
    .reduce((total, item) => {
      return total + (Number(item.counted_work) || 0);
    }, 0);
};

const getEmployeePlannedTotalByDays = (employeeCode, dayItems) => {
  return dayItems.reduce((total, dayItem) => {
    const schedule = getSchedule(dayItem.dateKey, employeeCode);

    if (!schedule) return total;

    const shift = getShiftConfigFromSchedule(schedule);

    return total + (Number(shift?.work_unit) || 0);
  }, 0);
};

const getEmployeeWeekTotalDisplay = (employeeCode) => {
  const actualTotal = getEmployeeActualTotalByDays(employeeCode, weekDays);
  const plannedTotal = getEmployeePlannedTotalByDays(employeeCode, weekDays);

  return `${formatWorkTotal(actualTotal)}/${formatWorkTotal(plannedTotal)}`;
};
const getEmployeeMonthTotalDisplay = (employeeCode) => {
  const actualTotal = getEmployeeActualMonthTotal(employeeCode);
  const plannedTotal = getEmployeeMonthTotal(employeeCode);

  return `${formatWorkTotal(actualTotal)}/${formatWorkTotal(plannedTotal)}`;
};
// =========================================================
// PHẦN 7.2 — HÀM HIỂN THỊ CA TRÊN Ô LỊCH
// Chức năng:
// 1. Nếu chọn "Tên ca" thì hiện shift_name: C1, C2, T, NP...
// 2. Nếu chọn "Mã ca" thì hiện shift_code: CA138...
// 3. Không hiện icon sửa trong ô lịch để tiết kiệm diện tích
// =========================================================

const getScheduleDisplayText = (schedule) => {
  if (!schedule) return "";

  if (scheduleDisplayMode === "code") {
    return schedule.shift_code || schedule.shift_name || "";
  }

  return schedule.shift_name || schedule.shift_code || "";
};
// =========================================================
// PHẦN 7.2.1 — STYLE TỰ CO CHỮ TRONG Ô LỊCH THÁNG
// Chức năng:
// 1. Giữ nguyên cột ngày nhỏ
// 2. Ép mã ca vừa ô lịch
// 3. Ưu tiên hiển thị đủ mã ca BV
// =========================================================

const getScheduleTextFitStyle = (schedule) => {
  const text = String(getScheduleDisplayText(schedule) || "");
  const length = text.length;

  // Tên ca ngắn: T, C1, C2, NP
  if (length <= 2) {
    return {
      fontSize: "10.5px",
      letterSpacing: "-0.2px",
      transform: "scaleX(1)",
    };
  }

  // Mã/tên 3-4 ký tự: CA77, O/NT
  if (length <= 4) {
    return {
      fontSize: "9px",
      letterSpacing: "-0.4px",
      transform: "scaleX(0.95)",
    };
  }

  // Mã 5 ký tự: CA102, CA138
  if (length <= 5) {
    return {
      fontSize: "10px",
      letterSpacing: "-0.55px",
      transform: "scaleX(0.9)",
    };
  }

  // Mã 6 ký tự
  if (length <= 6) {
    return {
      fontSize: "7px",
      letterSpacing: "-0.75px",
      transform: "scaleX(0.8)",
    };
  }

  return {
    fontSize: "6px",
    letterSpacing: "-0.9px",
    transform: "scaleX(0.7)",
  };
};
const getShiftConfigFromSchedule = (schedule) => {
  if (!schedule) return null;

  const byId = shifts.find(
    (item) => String(item.id) === String(schedule.shift_id)
  );

  if (byId) return byId;

  return shifts.find(
    (item) =>
      item.shift_code === schedule.shift_code ||
      item.shift_name === schedule.shift_name
  );
};

const getScheduleStyle = (schedule) => {
  const shift = getShiftConfigFromSchedule(schedule);

  return {
    backgroundColor: shift?.color_bg || "#ffffff",
    color: shift?.color_text || "#334155",
    borderColor: shift?.color_border || shift?.color_text || "#cbd5e1",
  };
};
// =========================================================
// PHẦN 7.3 — KIỂM TRA TRÙNG CA TRỰC / O-NT TRÊN 1 NGÀY
// Chức năng:
// 1. Một ngày chỉ được có 1 người ca T
// 2. Một ngày chỉ được có 1 người ca O/NT
// 3. Chặn cả khi người dùng sửa tay
// =========================================================

const isDutyTShift = (shift) => {
  return shift?.auto_role === "DAILY_T";
};

const isDutyONTShift = (shift) => {
  return shift?.auto_role === "DAILY_ONT";
};

const getShiftById = (shiftId) => {
  return shifts.find((item) => String(item.id) === String(shiftId)) || null;
};

const getDaySchedules = (workDate) => {
  return schedules.filter((item) => item.work_date === workDate);
};

const getDutyConflictForSave = ({
  workDate,
  shiftId,
  ignoreScheduleId = "",
}) => {
  const selectedShift = getShiftById(shiftId);

  if (!selectedShift) return null;

  const isT = isDutyTShift(selectedShift);
  const isONT = isDutyONTShift(selectedShift);

  // Chỉ kiểm tra ca T và O/NT
  if (!isT && !isONT) return null;

  const conflictSchedules = getDaySchedules(workDate).filter((schedule) => {
    if (!schedule?.shift_id) return false;

    // Khi đang sửa chính dòng đó thì bỏ qua dòng hiện tại
    if (
      ignoreScheduleId &&
      schedule.id &&
      String(schedule.id) === String(ignoreScheduleId)
    ) {
      return false;
    }

    const scheduleShift = getShiftById(schedule.shift_id);

    if (isT) return isDutyTShift(scheduleShift);
    if (isONT) return isDutyONTShift(scheduleShift);

    return false;
  });

  if (conflictSchedules.length === 0) return null;

  return {
    type: isT ? "T" : "O/NT",
    shiftName: selectedShift.shift_name || selectedShift.shift_code || "",
    workDate,
    conflictSchedules,
  };
};

const getDayDutyWarning = (workDate) => {
  const daySchedules = getDaySchedules(workDate);

  const tSchedules = [];
  const ontSchedules = [];

  daySchedules.forEach((schedule) => {
    const shift = getShiftById(schedule.shift_id);

    if (isDutyTShift(shift)) {
      tSchedules.push(schedule);
    }

    if (isDutyONTShift(shift)) {
      ontSchedules.push(schedule);
    }
  });

  const warnings = [];

  if (tSchedules.length > 1) {
    warnings.push({
      type: "T",
      count: tSchedules.length,
      names: tSchedules.map((item) => item.employee_name).filter(Boolean),
    });
  }

  if (ontSchedules.length > 1) {
    warnings.push({
      type: "O/NT",
      count: ontSchedules.length,
      names: ontSchedules.map((item) => item.employee_name).filter(Boolean),
    });
  }

  return warnings;
};

// =========================================================
// PHẦN 7.3.1 — NHẬN DIỆN NGÀY LỄ / NGÀY NGHỈ ĐẶC BIỆT
// Chức năng:
// 1. Ngày dương: so sánh ngày/tháng
// 2. Ngày âm: tự đổi sang ngày dương theo năm đang xếp lịch
// 3. Dùng cho tự động xếp lịch
// =========================================================

const getHolidayForDateKey = (dateKey) => {
  if (!dateKey) return null;

  const [yearText, monthText, dayText] = String(dateKey).split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  return (
    holidays.find((holiday) => {
      if (holiday.is_active === false) return false;

      if (holiday.calendar_type === "SOLAR") {
        return (
          Number(holiday.solar_month) === month &&
          Number(holiday.solar_day) === day
        );
      }

      if (holiday.calendar_type === "LUNAR") {
        const converted = convertLunarToSolar(
          Number(holiday.lunar_day),
          Number(holiday.lunar_month),
          year,
          Boolean(holiday.lunar_is_leap_month),
          7
        );

        return converted?.dateKey === dateKey;
      }

      return false;
    }) || null
  );
};

const isHolidayDateKey = (dateKey) => {
  return Boolean(getHolidayForDateKey(dateKey));
};


  // =========================================================
  // PHẦN 8 — HÀM TẢI DỮ LIỆU
  // Chức năng:
  // 1. Tải nhân viên từ bảng employees
  // 2. Tải danh mục ca từ bảng work_shifts
  // 3. Tải lịch làm việc trong tháng từ bảng work_schedules
  // Lưu ý:
  // - Bảng employees của app có thể dùng department hoặc department_name
  // - Đoạn này tự gom lại thành department_name để giao diện dùng ổn định
  // =========================================================

  // =========================================================
// PHẦN 8 — HÀM TẢI DỮ LIỆU
// Chức năng:
// 1. Tải nhân viên Khoa Dược từ bảng employees
// 2. Tải tài khoản đăng nhập từ bảng pis_users
// 3. Ghép tài khoản với nhân viên bằng employee_id
// 4. Tải danh mục ca từ bảng work_shifts
// 5. Tải lịch làm việc trong tháng từ bảng work_schedules
// Lưu ý:
// - employees là hồ sơ nhân viên Khoa Dược
// - pis_users là tài khoản đăng nhập của nhân viên
// - department_name trong lịch chỉ là tên đơn vị hiển thị
// =========================================================

const loadData = async () => {
  try {
    setLoading(true);

   const monthStart = `${monthKey}-01`;
const monthEndDate = new Date(
  monthDate.getFullYear(),
  monthDate.getMonth() + 1,
  0
);
const monthEnd = toDateKey(monthEndDate);

// Luôn lấy đủ cả tháng + mở rộng thêm tuần đang xem.
// Không phụ thuộc activeScheduleTab để tránh qua lại tuần/tháng bị mất ca.
const queryStartDate =
  weekDays[0]?.dateKey && weekDays[0].dateKey < monthStart
    ? weekDays[0].dateKey
    : monthStart;

const queryEndDate =
  weekDays[6]?.dateKey && weekDays[6].dateKey > monthEnd
    ? weekDays[6].dateKey
    : monthEnd;

    // 1. Lấy nhân viên từ cùng nguồn với Cài đặt
    const { data: employeeData, error: employeeError } = await supabase.rpc(
      "pis_list_schedule_employees",
      {
        p_actor_id: currentUser?.id,
      }
    );

    if (employeeError) {
      console.error("Lỗi tải nhân viên lịch:", employeeError);
      showNotice(
        employeeError.message || "Không tải được danh sách nhân viên.",
        "error"
      );
      return;
    }

    const rawEmployees = employeeData || [];
    await loadEmployeeOrder();

    // 2. Lấy danh mục ca
    const { data: shiftData, error: shiftError } = await supabase
  .from("work_shifts")
  .select("*")
  .order("sort_order", { ascending: true })
  .order("created_at", { ascending: true });

    if (shiftError) {
      console.error("Lỗi tải work_shifts:", shiftError);
      showNotice(
        shiftError.message || "Không tải được danh mục ca.",
        "error"
      );
      return;
    }

    // 3. Lấy lịch trong tháng
    const { data: scheduleData, error: scheduleError } = await supabase
      .from("work_schedules")
      .select("*")
      .gte("work_date", queryStartDate)
.lte("work_date", queryEndDate)
      .order("work_date", { ascending: true })
      .order("employee_name", { ascending: true });

    if (scheduleError) {
      console.error("Lỗi tải work_schedules:", scheduleError);
      showNotice(
        scheduleError.message || "Không tải được lịch làm việc.",
        "error"
      );
      return;
    }
    // 3.1. Lấy công thực tế từ chấm công / giải trình trong tháng
const { data: attendanceResultData, error: attendanceResultError } =
  await supabase
    .from("attendance_daily_results")
    .select("*")
    .gte("work_date", queryStartDate)
.lte("work_date", queryEndDate);

if (attendanceResultError) {
  console.error("Lỗi tải attendance_daily_results:", attendanceResultError);
  showNotice(
    attendanceResultError.message || "Không tải được công thực tế.",
    "error"
  );
  return;
}

const { data: holidayData, error: holidayError } = await supabase
  .from("work_holidays")
  .select("*")
  .eq("is_active", true)
  .order("calendar_type", { ascending: true })
  .order("solar_month", { ascending: true })
  .order("solar_day", { ascending: true })
  .order("lunar_month", { ascending: true })
  .order("lunar_day", { ascending: true });

if (holidayError) {
  console.error("Lỗi tải work_holidays:", holidayError);
  showNotice(
    holidayError.message || "Không tải được danh sách ngày lễ.",
    "error"
  );
  return;
}

    // 4. Kiểm tra tháng có lịch đã khóa không
    const lockedEmployeeCodesInSchedule = new Set(
  (scheduleData || [])
    .filter((item) => item.is_locked)
    .map((item) => item.employee_code)
    .filter(Boolean)
);

    // 6. Tạo danh sách nhân viên hiển thị
    // - Nhân viên đang hoạt động: luôn hiển thị
    // - Nhân viên đã nghỉ/khóa: vẫn hiển thị nếu tháng đã khóa hoặc có lịch trong tháng
    const activeOrLockedHistoryEmployees = rawEmployees
  .filter((item) => {
    // Nhân viên đang hoạt động: luôn hiển thị
    if (item.is_active !== false) return true;

    // Nhân viên đã nghỉ/khóa/đóng tài khoản:
    // chỉ hiển thị nếu chính nhân viên đó có lịch đã khóa trong tháng
    return lockedEmployeeCodesInSchedule.has(item.employee_code);
  })
  .map((item) => ({
        id: item.id,
        employee_id: item.id,
        employee_code: item.employee_code || "",
        full_name: item.full_name || "",
        employee_name: item.full_name || "",
        phone: item.phone || "",
        email: item.email || "",
        department_name: item.department_name || "Khoa Dược",
        position_title: item.position_title || "",
        professional_title: item.professional_title || "",

        // Trạng thái nhân viên
        is_active: item.is_active ?? true,
        is_locked: item.is_locked ?? false,
        employment_status: item.employment_status || "",
            status_note: item.status_note || "",
    _from_schedule_only: false,
  }));
  const employeeCodesFromRpc = new Set(
  activeOrLockedHistoryEmployees
    .map((item) => item.employee_code)
    .filter(Boolean)
);

const employeesFromLockedSchedules = Array.from(
  new Map(
    (scheduleData || [])
      .filter((item) => item.is_locked && item.employee_code)
      .map((item) => [
        item.employee_code,
        {
          id: `locked_schedule_only_${item.employee_code}`,
          employee_id: null,
          employee_code: item.employee_code || "",
          full_name:
            item.employee_name ||
            item.full_name ||
            item.employee_code ||
            "Nhân viên đã đóng tài khoản",
          employee_name:
            item.employee_name ||
            item.full_name ||
            item.employee_code ||
            "Nhân viên đã đóng tài khoản",
          phone: "",
          email: "",
          department_name: item.department_name || "Khoa Dược",
          position_title: "",
          professional_title: "",
          is_active: false,
          is_locked: true,
          employment_status: "Đã đóng tài khoản",
          status_note:
            "Nhân viên không còn trong danh sách tài khoản nhưng có lịch đã khóa.",
          _from_schedule_only: true,
        },
      ])
  ).values()
).filter((item) => !employeeCodesFromRpc.has(item.employee_code));

const nextEmployees = [
  ...activeOrLockedHistoryEmployees,
  ...employeesFromLockedSchedules,
];

    console.log("Nhân viên lấy từ Cài đặt sang Lịch:", nextEmployees);

    setEmployees(nextEmployees);
setShifts(shiftData || []);
setSchedules(scheduleData || []);
setAttendanceResults(attendanceResultData || []);
setHolidays(holidayData || []);

    if (nextEmployees.length === 0) {
      showNotice(
        "Chưa có nhân viên phù hợp để hiển thị trong lịch.",
        "error"
      );
    }
  } catch (error) {
    console.error("Lỗi loadData lịch làm việc:", error);
    showNotice(
      error?.message || "Không tải được dữ liệu lịch làm việc.",
      "error"
    );
  } finally {
    setLoading(false);
  }
};
useEffect(() => {
  loadDataRef.current = loadData;
});




// =========================================================
// PHẦN 8.1 — TẢI DỮ LIỆU KHI MỞ LỊCH / ĐỔI THÁNG / ĐỔI TUẦN
// Chức năng:
// 1. Khi mở module lịch thì tải dữ liệu
// 2. Khi đổi tháng hoặc đổi tuần thì tải lại đúng khoảng ngày
// 3. Không phụ thuộc activeScheduleTab để tránh đổi tab làm ngắt realtime
// =========================================================

useEffect(() => {
  if (!currentUser?.id) return;

  loadScheduleRules();
  loadData();

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [currentUser?.id, monthKey, weekAnchorDate]);


// =========================================================
// PHẦN 8.2 — REALTIME ỔN ĐỊNH PC / MOBILE
// Chức năng:
// 1. Không tự tải liên tục
// 2. Chỉ khi Supabase có INSERT/UPDATE/DELETE thì mới gọi loadData()
// 3. Dùng loadDataRef.current() để luôn lấy dữ liệu mới nhất
// =========================================================

useEffect(() => {
  if (!currentUser?.id) return;

  let refreshTimeout = null;
  let isRefreshing = false;

  const safeRefresh = (reason = "realtime") => {
    window.clearTimeout(refreshTimeout);

    refreshTimeout = window.setTimeout(async () => {
      if (isRefreshing) return;

      try {
        isRefreshing = true;
        console.log("Realtime nhận dữ liệu mới:", reason);

        if (typeof loadDataRef.current === "function") {
          await loadDataRef.current();
        }
      } catch (error) {
        console.error("Lỗi tải lại dữ liệu realtime:", error);
      } finally {
        isRefreshing = false;
      }
    }, 300);
  };

  const channel = supabase
    .channel(`pis_schedule_realtime_${currentUser.id}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "work_schedules",
      },
      () => safeRefresh("work_schedules")
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "work_shifts",
      },
      () => safeRefresh("work_shifts")
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "attendance_daily_results",
      },
      () => safeRefresh("attendance_daily_results")
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "attendance_explanations",
      },
      () => safeRefresh("attendance_explanations")
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "work_schedule_employee_orders",
      },
      async () => {
        await loadEmployeeOrder();
        safeRefresh("work_schedule_employee_orders");
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "work_holidays",
      },
      () => safeRefresh("work_holidays")
    )
    .subscribe((status) => {
      console.log("Schedule realtime status:", status);
    });

  return () => {
    window.clearTimeout(refreshTimeout);
    supabase.removeChannel(channel);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [currentUser?.id]);
  // =========================================================
  // PHẦN 9 — HÀM CHUYỂN THÁNG
  // Chức năng:
  // 1. Tháng trước
  // 2. Tháng sau
  // 3. Quay về tháng hiện tại
  // =========================================================

// =========================================================
// =========================================================
// =========================================================
// =========================================================
// =========================================================
// PHẦN 9.1 — HÀM CHỌN THÁNG / NĂM KIỂU TIẾNG VIỆT
// Chức năng:
// 1. Không dùng popup tiếng Anh của trình duyệt
// 2. Chọn tháng/năm bằng popup tự tạo
// 3. Hiển thị gọn dạng 05/2026
// =========================================================

const handlePickMonth = (monthIndex) => {
  const nextDate = new Date(monthDate.getFullYear(), monthIndex, 1);

  setMonthDate(nextDate);
  setMonthInput(getMonthKey(nextDate));
  setMonthPickerOpen(false);
};

const handleChangeYear = (delta) => {
  const nextDate = new Date(
    monthDate.getFullYear() + delta,
    monthDate.getMonth(),
    1
  );

  setMonthDate(nextDate);
  setMonthInput(getMonthKey(nextDate));
};

const handleGoThisMonth = () => {
  const today = new Date();

  setMonthDate(today);
  setMonthInput(getMonthKey(today));
  setMonthPickerOpen(false);
};
// =========================================================
// PHẦN 9.2 — HÀM CLEAR LỊCH THÁNG ĐANG XEM
// Chức năng:
// 1. Xóa toàn bộ lịch của tháng đang chọn
// 2. Hỏi xác nhận trước khi xóa
// 3. Tải lại dữ liệu sau khi xóa
// =========================================================

const handleClearMonthSchedules = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
    return;
  }
  if (isMonthLocked) {
  showNotice("Lịch tháng đã khóa. Hãy mở khóa trước khi xóa lịch.", "error");
  setClearConfirmOpen(false);
  return;
}


  try {
    setLoading(true);

    const monthStart = `${monthKey}-01`;
    const monthEndDate = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + 1,
      0
    );
    const monthEnd = toDateKey(monthEndDate);

    const { error } = await supabase
  .from("work_schedules")
  .delete()
  .gte("work_date", monthStart)
  .lte("work_date", monthEnd);

    if (error) throw error;

    showNotice("Đã clear lịch tháng đang xem.", "success");
setClearConfirmOpen(false);
await loadData();
  } catch (error) {
    console.error("Lỗi clear lịch:", error);
    showNotice(error.message || "Không clear được lịch.", "error");
  } finally {
    setLoading(false);
  }
};
// =========================================================
// PHẦN 9.3 — HÀM CHUYỂN TUẦN
// Chức năng:
// 1. Chuyển tuần trước
// 2. Chuyển tuần sau
// 3. Về tuần hiện tại
// 4. Nếu tuần chuyển sang tháng khác thì cập nhật tháng để load lịch
// =========================================================

const handleGoPrevWeek = () => {
  const nextDate = new Date(weekAnchorDate);
  nextDate.setDate(nextDate.getDate() - 7);

  setWeekAnchorDate(nextDate);
  setMonthDate(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
  setMonthInput(getMonthKey(nextDate));
};

const handleGoNextWeek = () => {
  const nextDate = new Date(weekAnchorDate);
  nextDate.setDate(nextDate.getDate() + 7);

  setWeekAnchorDate(nextDate);
  setMonthDate(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
  setMonthInput(getMonthKey(nextDate));
};

const handleGoThisWeek = () => {
  const today = new Date();

  setWeekAnchorDate(today);
  setMonthDate(new Date(today.getFullYear(), today.getMonth(), 1));
  setMonthInput(getMonthKey(today));
};

// =========================================================
// PHẦN 9.3.1 — HÀM LẤY STT HIỆN TẠI CỦA CA
// Chức năng:
// 1. Lấy vị trí hiện tại của ca trong danh sách đang hiển thị
// 2. STT bắt đầu từ 1
// 3. Dùng để đồng bộ ô "Thứ tự hiển thị" với cột STT
// =========================================================

const getShiftCurrentOrder = (shift) => {
  const index = shifts.findIndex(
    (item) => String(item.id) === String(shift?.id)
  );

  if (index >= 0) return index + 1;

  return Math.max(1, Number(shift?.sort_order) || 1);
};
// =========================================================
// PHẦN 9.4 — HÀM CẤU HÌNH CA
// Chức năng:
// 1. Mở modal thêm ca
// 2. Mở modal sửa ca
// 3. Lưu cấu hình ca vào bảng work_shifts
// 4. Mã ca dùng để xuất file/gán lịch bệnh viện
// 5. Tên ca dùng để hiển thị trên lịch
// =========================================================

const openCreateShiftModal = () => {
  setShiftModal({
    open: true,
    mode: "create",
    shift: null,
  });

  setShiftForm({
  shift_code: "",
  shift_name: "",
  start_time: "",
  end_time: "",
  attendance_type: "ADMINISTRATIVE",

in_1_window_start: "",
in_1_window_end: "",

out_1_window_start: "",
out_1_window_end: "",

in_2_window_start: "",
in_2_window_end: "",

out_2_window_start: "",
out_2_window_end: "",

attendance_required_minutes: "",
attendance_grace_minutes: "5",
min_punch_gap_minutes: "5",
work_unit: "1",
  is_saturday_shift: false,
  is_overnight_shift: false,
  is_active: true,
  auto_role: "NONE",
  auto_enabled: true,
  color_bg: "#e0f2fe",
color_text: "#0369a1",
color_border: "#0369a1",
sort_order: String(shifts.length + 1),
});
};

const openEditShiftModal = (shift) => {
  setShiftModal({
    open: true,
    mode: "update",
    shift,
  });

  setShiftForm({
  shift_code: shift.shift_code || "",
  shift_name: shift.shift_name || "",
  start_time: formatTime(shift.start_time),
  end_time: formatTime(shift.end_time),
  attendance_type:
  Number(shift.work_unit) <= 0
    ? "NONE"
    : shift.attendance_type || 
      (Number(shift.attendance_required_count) === 2
        ? "DUTY"
        : "ADMINISTRATIVE"),
        in_1_window_start: formatTime(shift.in_1_window_start),
in_1_window_end: formatTime(shift.in_1_window_end),

out_1_window_start: formatTime(shift.out_1_window_start),
out_1_window_end: formatTime(shift.out_1_window_end),

in_2_window_start: formatTime(shift.in_2_window_start),
in_2_window_end: formatTime(shift.in_2_window_end),

out_2_window_start: formatTime(shift.out_2_window_start),
out_2_window_end: formatTime(shift.out_2_window_end),

attendance_required_minutes:
  shift.attendance_required_minutes === null ||
  shift.attendance_required_minutes === undefined
    ? ""
    : String(shift.attendance_required_minutes),

attendance_grace_minutes:
  shift.attendance_grace_minutes === null ||
  shift.attendance_grace_minutes === undefined
    ? "5"
    : String(shift.attendance_grace_minutes),

min_punch_gap_minutes:
  shift.min_punch_gap_minutes === null ||
  shift.min_punch_gap_minutes === undefined
    ? "5"
    : String(shift.min_punch_gap_minutes),

  work_unit: String(shift.work_unit ?? "1"),
  is_saturday_shift: Boolean(shift.is_saturday_shift),
  is_overnight_shift: Boolean(shift.is_overnight_shift),
  is_active: shift.is_active !== false,
  auto_role: shift.auto_role || "NONE",
  auto_enabled: shift.auto_enabled !== false,
  color_bg: shift.color_bg || "#e0f2fe",
color_text: shift.color_text || "#0369a1",
color_border: shift.color_border || shift.color_text || "#0369a1",
sort_order: String(getShiftCurrentOrder(shift)),
  note: shift.note || "",
});
};

const closeShiftModal = () => {
  setShiftModal({
    open: false,
    mode: "create",
    shift: null,
  });
};
// =========================================================
// PHẦN 9.4.1 — HÀM CHUẨN HÓA THỨ TỰ CA
// Chức năng:
// 1. Sắp xếp lại danh sách ca theo sort_order hiện tại
// 2. Cập nhật lại sort_order liên tục từ 1, 2, 3...
// 3. Không để sort_order = 0 gây đảo thứ tự
// =========================================================

// =========================================================
// PHẦN 9.4.1 — HÀM CHUẨN HÓA / ĐỔI CHỖ THỨ TỰ CA
// Chức năng:
// 1. Nếu không truyền ca cần đổi: chuẩn hóa lại STT từ 1
// 2. Nếu truyền ca + vị trí mới: đổi chỗ ca A với ca ở vị trí đó
// 3. Không chèn/dồn danh sách, tránh gõ 4 bị nhảy sang 3
// =========================================================

const normalizeShiftSortOrder = async (
  targetShiftId = null,
  targetPosition = null
) => {
  const { data, error } = await supabase
    .from("work_shifts")
    .select("id, sort_order, created_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw error;

  let rows = (data || []).map((item, index) => ({
    ...item,
    _currentPosition: index + 1,
  }));

  if (targetShiftId && targetPosition) {
    const fromIndex = rows.findIndex(
      (item) => String(item.id) === String(targetShiftId)
    );

    const toIndex = Math.max(
      0,
      Math.min(rows.length - 1, Number(targetPosition) - 1)
    );

    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      const temp = rows[fromIndex];
      rows[fromIndex] = rows[toIndex];
      rows[toIndex] = temp;
    }
  }

  await Promise.all(
    rows.map((item, index) =>
      supabase
        .from("work_shifts")
        .update({
          sort_order: index + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id)
    )
  );
};
const getAttendanceRequiredCountFromShiftForm = () => {
  const workUnit = Number(shiftForm.work_unit) || 0;

  if (workUnit <= 0) return 0;

  if (shiftForm.attendance_type === "NONE") return 0;

  if (shiftForm.attendance_type === "DUTY") return 2;

  return 4;
};

const getAttendanceRequiredFlagFromShiftForm = () => {
  return getAttendanceRequiredCountFromShiftForm() > 0;
};
const handleSaveShift = async (e) => {
  e.preventDefault();

  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền cấu hình ca.", "error");
    return;
  }

  if (!shiftForm.shift_name.trim()) {
    showNotice("Chưa nhập tên ca hiển thị trên lịch.", "error");
    return;
  }
  const timeFieldsToCheck = [
  ["Giờ vào", shiftForm.start_time],
  ["Giờ ra", shiftForm.end_time],
  ["Vào 1 từ", shiftForm.in_1_window_start],
  ["Vào 1 đến", shiftForm.in_1_window_end],
  ["Ra 1 từ", shiftForm.out_1_window_start],
  ["Ra 1 đến", shiftForm.out_1_window_end],
  ["Vào 2 từ", shiftForm.in_2_window_start],
  ["Vào 2 đến", shiftForm.in_2_window_end],
  ["Ra 2 từ", shiftForm.out_2_window_start],
  ["Ra 2 đến", shiftForm.out_2_window_end],
];

const invalidTimeField = timeFieldsToCheck.find(
  ([, value]) => value && !isValidTime24h(value)
);

if (invalidTimeField) {
  showNotice(
    `${invalidTimeField[0]} chưa đúng định dạng 24h. Ví dụ đúng: 07:30 hoặc 16:45.`,
    "error"
  );
  return;
}

  try {
    setLoading(true);
const attendanceRequiredCount = getAttendanceRequiredCountFromShiftForm();

const requiredMinutesText = String(
  shiftForm.attendance_required_minutes ?? ""
).trim();

const graceMinutesText = String(
  shiftForm.attendance_grace_minutes ?? ""
).trim();

const minGapText = String(
  shiftForm.min_punch_gap_minutes ?? ""
).trim();

const payload = {
  shift_code: shiftForm.shift_code.trim() || null,
  shift_name: shiftForm.shift_name.trim(),
  start_time: shiftForm.start_time || null,
  end_time: shiftForm.end_time || null,
  attendance_type:
  Number(shiftForm.work_unit) <= 0
    ? "NONE"
    : shiftForm.attendance_type || "ADMINISTRATIVE",

attendance_required_count: attendanceRequiredCount,
is_attendance_required: attendanceRequiredCount > 0,

in_1_window_start: shiftForm.in_1_window_start || null,
in_1_window_end: shiftForm.in_1_window_end || null,

out_1_window_start: shiftForm.out_1_window_start || null,
out_1_window_end: shiftForm.out_1_window_end || null,

in_2_window_start:
  attendanceRequiredCount === 4 ? shiftForm.in_2_window_start || null : null,
in_2_window_end:
  attendanceRequiredCount === 4 ? shiftForm.in_2_window_end || null : null,

out_2_window_start:
  attendanceRequiredCount === 4 ? shiftForm.out_2_window_start || null : null,
out_2_window_end:
  attendanceRequiredCount === 4 ? shiftForm.out_2_window_end || null : null,

attendance_required_minutes:
  String(shiftForm.attendance_required_minutes).trim() === ""
    ? null
    : Number(shiftForm.attendance_required_minutes),

attendance_grace_minutes:
  String(shiftForm.attendance_grace_minutes).trim() === ""
    ? 5
    : Number(shiftForm.attendance_grace_minutes),

min_punch_gap_minutes:
  String(shiftForm.min_punch_gap_minutes).trim() === ""
    ? 5
    : Number(shiftForm.min_punch_gap_minutes),

  work_unit: Number(shiftForm.work_unit) || 0,
  is_saturday_shift: Boolean(shiftForm.is_saturday_shift),
  is_overnight_shift: Boolean(shiftForm.is_overnight_shift),
  is_active: Boolean(shiftForm.is_active),
  auto_role: shiftForm.auto_role || "NONE",
  auto_enabled: Boolean(shiftForm.auto_enabled),
  color_bg: shiftForm.color_bg || "#e0f2fe",
color_text: shiftForm.color_text || "#0369a1",
color_border: shiftForm.color_border || shiftForm.color_text || "#0369a1",
sort_order:
  shiftModal.mode === "update"
    ? Number(shiftModal.shift?.sort_order) || 9999
    : Math.max(1, Number(shiftForm.sort_order) || shifts.length + 1),
  note: shiftForm.note || "",
  updated_at: new Date().toISOString(),
};

    if (shiftModal.mode === "update" && shiftModal.shift?.id) {
  const { error } = await supabase
    .from("work_shifts")
    .update(payload)
    .eq("id", shiftModal.shift.id);

  if (error) throw error;

  await normalizeShiftSortOrder(
    shiftModal.shift.id,
    Number(shiftForm.sort_order) || 1
  );
} else {
  const { data, error } = await supabase
    .from("work_shifts")
    .insert({
      ...payload,
      created_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) throw error;

  await normalizeShiftSortOrder(
    data?.id,
    Number(shiftForm.sort_order) || shifts.length + 1
  );
}

showNotice("Đã lưu cấu hình ca.", "success");
closeShiftModal();
await loadData();
  } catch (error) {
    console.error("Lỗi lưu cấu hình ca:", error);
    showNotice(error.message || "Không lưu được cấu hình ca.", "error");
  } finally {
    setLoading(false);
  }
};
// =========================================================
// PHẦN 9.5 — HÀM XÓA / TẮT CẤU HÌNH CA
// Chức năng:
// 1. Nếu ca chưa dùng trong lịch thì xóa hẳn
// 2. Nếu ca đã dùng trong lịch thì chỉ tắt is_active để giữ lịch cũ
// 3. Tránh mất liên kết shift_id trong work_schedules
// =========================================================

const handleDeleteShift = async (shift) => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền xóa cấu hình ca.", "error");
    return;
  }

  if (!shift?.id) {
    showNotice("Không xác định được ca cần xóa.", "error");
    return;
  }

  const confirmDelete = window.confirm(
    `Bạn có chắc muốn xóa ca "${shift.shift_name}" không?`
  );

  if (!confirmDelete) return;

  try {
    setLoading(true);

    const { count, error: countError } = await supabase
      .from("work_schedules")
      .select("id", { count: "exact", head: true })
      .eq("shift_id", shift.id);

    if (countError) throw countError;

    if ((count || 0) > 0) {
      const { error: updateError } = await supabase
        .from("work_shifts")
        .update({
          is_active: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", shift.id);

      if (updateError) throw updateError;

      showNotice(
        "Ca đã được dùng trong lịch nên đã chuyển sang trạng thái Đã tắt.",
        "success"
      );
    } else {
      const { error: deleteError } = await supabase
        .from("work_shifts")
        .delete()
        .eq("id", shift.id);

      if (deleteError) throw deleteError;


      showNotice("Đã xóa cấu hình ca.", "success");
    }

    await loadData();
  } catch (error) {
    console.error("Lỗi xóa cấu hình ca:", error);
    showNotice(error.message || "Không xóa được cấu hình ca.", "error");
  } finally {
    setLoading(false);
  }
};
  // =========================================================
  // PHẦN 10 — HÀM MỞ / ĐÓNG MODAL THÊM SỬA CA
  // Chức năng:
  // 1. Mở modal thêm ca nếu ô lịch chưa có ca
  // 2. Mở modal sửa ca nếu ô lịch đã có ca
  // 3. Chặn nếu tài khoản không có quyền can_manage_schedule
  // =========================================================

  const openEditModal = ({ workDate, employee, schedule }) => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
    return;
  }

  if (isMonthLocked) {
    showNotice("Lịch tháng đã khóa. Hãy mở khóa trước khi chỉnh sửa.", "error");
    return;
  }

  if (schedule?.is_locked) {
    showNotice("Ô lịch này đang khóa. Hãy mở khóa tháng trước khi chỉnh sửa.", "error");
    return;
  }

  setEditModal({
    open: true,
    mode: schedule ? "update" : "create",
    schedule: schedule || null,
    workDate,
    employee,
    shiftId: schedule?.shift_id || "",
    reason: "",
    note: schedule?.note || "",
  });
};

  const closeEditModal = () => {
    setDeleteScheduleConfirmOpen(false);

    setEditModal({
      open: false,
      mode: "create",
      schedule: null,
      workDate: "",
      employee: null,
      shiftId: "",
      reason: "",
      note: "",
    });
  };


  // =========================================================
  // PHẦN 11 — HÀM LƯU LỊCH LÀM VIỆC
  // Chức năng:
  // 1. Thêm lịch mới vào work_schedules
  // 2. Cập nhật lịch cũ nếu đã có dòng theo ngày + mã nhân viên
  // 3. Ghi lịch sử đổi ca vào work_schedule_logs
  // =========================================================

  const handleSaveSchedule = async (e) => {
    e.preventDefault();

    if (!canManageSchedule) {
      showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
      return;
    }

    if (!editModal.employee?.employee_code) {
      showNotice("Chưa chọn nhân viên.", "error");
      return;
    }

    if (!editModal.workDate) {
      showNotice("Chưa chọn ngày làm việc.", "error");
      return;
    }

    if (!editModal.shiftId) {
  showNotice("Chưa chọn ca làm việc.", "error");
  return;
}
if (isMonthLocked) {
  showNotice("Lịch tháng đã khóa. Không thể lưu chỉnh sửa.", "error");
  return;
}

if (editModal.schedule?.is_locked) {
  showNotice("Ô lịch này đang khóa. Không thể lưu chỉnh sửa.", "error");
  return;
}

const selectedShift = shifts.find(
  (item) => String(item.id) === String(editModal.shiftId)
);

    if (!selectedShift) {
      showNotice("Ca làm việc không hợp lệ.", "error");
      return;
    }
const dutyConflict = getDutyConflictForSave({
  workDate: editModal.workDate,
  shiftId: selectedShift.id,
  ignoreScheduleId: editModal.schedule?.id || "",
});

if (dutyConflict) {
  const names = dutyConflict.conflictSchedules
    .map((item) => item.employee_name || item.employee_code)
    .filter(Boolean)
    .join(", ");

  showNotice(
    `Ngày ${dutyConflict.workDate} đã có ca ${dutyConflict.type}: ${names}. Không được xếp thêm người thứ 2.`,
    "error"
  );
  return;
}

    try {
      setLoading(true);

      const oldSchedule = editModal.schedule;

      const payload = {
        work_date: editModal.workDate,

        employee_id: editModal.employee.id || null,
        employee_code: editModal.employee.employee_code || "",
        employee_name: editModal.employee.full_name || "",
        department_name: editModal.employee.department_name || "",

        shift_id: selectedShift.id,
shift_code: selectedShift.shift_code || "",
shift_name: selectedShift.shift_name || "",

        source_type: oldSchedule?.source_type || "manual",
        note: editModal.note || "",

        updated_by: currentUser?.id || null,
        updated_by_username: currentUser?.username || "",
        updated_at: new Date().toISOString(),
      };

      if (!oldSchedule) {
        payload.created_by = currentUser?.id || null;
        payload.created_by_username = currentUser?.username || "";
      }

      const { data, error } = await supabase
        .from("work_schedules")
        .upsert(payload, {
          onConflict: "work_date,employee_code",
        })
        .select()
        .single();

      if (error) throw error;

      const shouldWriteLog =
        !oldSchedule ||
        oldSchedule.shift_code !== selectedShift.shift_code ||
        editModal.reason.trim();

      if (shouldWriteLog) {
        const { error: logError } = await supabase
          .from("work_schedule_logs")
          .insert({
            schedule_id: data.id,
            work_date: editModal.workDate,

            employee_id: editModal.employee.id || null,
            employee_code: editModal.employee.employee_code || "",
            employee_name: editModal.employee.full_name || "",
            department_name: editModal.employee.department_name || "",

            old_shift_code: oldSchedule?.shift_code || "",
            old_shift_name: oldSchedule?.shift_name || "",

            new_shift_code: selectedShift.shift_code,
            new_shift_name: selectedShift.shift_name,

            action_type: oldSchedule ? "update" : "create",
            reason: editModal.reason || "",
            changed_by: currentUser?.id || null,
            changed_by_username: currentUser?.username || "",
          });

        if (logError) throw logError;
      }

try {
  const receiverEmployeeCode = editModal.employee?.employee_code || "";

  const notifyTitle = "Lịch làm việc";

  const notifyBody = oldSchedule
    ? `Lịch ngày ${editModal.workDate} của bạn đã được cập nhật thành ca ${selectedShift.shift_name}.`
    : `Bạn được xếp ca ${selectedShift.shift_name} ngày ${editModal.workDate}.`;

  await notifyEmployee({
    receiverEmployeeCode,
    title: notifyTitle,
    body: notifyBody,
    moduleKey: "schedule",
    actionKey: oldSchedule ? "schedule_updated" : "schedule_created",
    targetUrl: `/schedule?tab=month&date=${editModal.workDate}&employee_code=${editModal.employee?.employee_code || ""}&id=${data.id}`,
targetTable: "work_schedules",
targetId: data.id,
  });
} catch (notifyError) {
  console.error("Không gửi được thông báo lịch làm việc:", notifyError);
}

      showNotice("Đã lưu lịch làm việc.", "success");
      closeEditModal();
      await loadData();
    } catch (error) {
      console.error(error);
      showNotice(error.message || "Không lưu được lịch làm việc.", "error");
    } finally {
      setLoading(false);
    }
  };
// =========================================================
// PHẦN 11.1 — HÀM XÓA CA LÀM VIỆC CỦA 1 Ô LỊCH
// Chức năng:
// 1. Xóa ca của nhân viên tại 1 ngày
// 2. Chặn xóa nếu lịch tháng hoặc ô lịch đã khóa
// 3. Ghi lịch sử xóa ca sau khi xóa, không giữ FK schedule_id
// =========================================================

const handleDeleteSchedule = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
    return;
  }

  if (!editModal.schedule?.id) {
    showNotice("Không có ca để xóa.", "error");
    return;
  }

  if (isMonthLocked || editModal.schedule?.is_locked) {
    showNotice("Lịch đã khóa. Không thể xóa ca.", "error");
    return;
  }

  try {
    setLoading(true);

    const oldSchedule = editModal.schedule;

    // 1. Xóa ca trước
    const { error: deleteError } = await supabase
      .from("work_schedules")
      .delete()
      .eq("id", oldSchedule.id);

    if (deleteError) throw deleteError;
    
    await supabase
  .from("app_notifications")
  .update({
    is_withdrawn: true,
    withdrawn_at: new Date().toISOString(),
    withdrawn_reason: "Ca làm việc này đã bị xóa hoặc thu hồi.",
  })
  .eq("target_table", "work_schedules")
  .eq("target_id", String(oldSchedule.id));

    // 2. Ghi log sau khi xóa.
    // Không ghi schedule_id để tránh lỗi khóa ngoại khi lịch đã bị xóa.
    const { error: logError } = await supabase
      .from("work_schedule_logs")
      .insert({
        schedule_id: null,
        work_date: oldSchedule.work_date,

        employee_id: oldSchedule.employee_id || null,
        employee_code: oldSchedule.employee_code || "",
        employee_name: oldSchedule.employee_name || "",
        department_name: oldSchedule.department_name || "",

        old_shift_code: oldSchedule.shift_code || "",
        old_shift_name: oldSchedule.shift_name || "",

        new_shift_code: "",
        new_shift_name: "",

        action_type: "delete",
        reason: editModal.reason || "Xóa ca làm việc",
        changed_by: currentUser?.id || null,
        changed_by_username: currentUser?.username || "",
      });

    if (logError) {
      console.error("Đã xóa ca nhưng không ghi được lịch sử:", logError);
    }

    showNotice("Đã xóa ca làm việc.", "success");
    setDeleteScheduleConfirmOpen(false);
    closeEditModal();
    await loadData();
  } catch (error) {
    console.error("Lỗi xóa ca làm việc:", error);
    showNotice(error.message || "Không xóa được ca làm việc.", "error");
  } finally {
    setLoading(false);
  }
};



// =========================================================
// PHẦN 12 — HÀM KHÓA / MỞ KHÓA TOÀN BỘ LỊCH THÁNG
// Chức năng:
// 1. Khóa toàn bộ lịch tháng đang xem
// 2. Mở khóa toàn bộ lịch tháng đang xem
// 3. Khi khóa, tự động xếp không được ghi đè lịch đã khóa
// =========================================================


  // =========================================================
  // PHẦN 12 — HÀM KHÓA / MỞ KHÓA Ô LỊCH
  // Chức năng:
  // 1. Khóa ô lịch để tự động xếp không ghi đè
  // 2. Mở khóa để có thể xếp lại
  // =========================================================

 

// =========================================================
// PHẦN 12.1 — HÀM KHÓA / MỞ KHÓA TOÀN BỘ LỊCH THÁNG
// Chức năng:
// 1. Dùng 1 nút ổ khóa chung
// 2. Nếu tháng chưa khóa thì bấm để khóa
// 3. Nếu tháng đã khóa thì bấm để mở khóa
// =========================================================

const handleToggleMonthLock = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
    return;
  }

  const currentMonthSchedules = schedules.filter((item) =>
    String(item.work_date || "").startsWith(monthKey)
  );

  if (currentMonthSchedules.length === 0) {
    showNotice("Tháng đang xem chưa có lịch để khóa/mở khóa.", "error");
    return;
  }

  try {
    setLoading(true);

    const nextLocked = !isMonthLocked;

    const monthStart = `${monthKey}-01`;
    const monthEndDate = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + 1,
      0
    );
    const monthEnd = toDateKey(monthEndDate);

    const today = new Date();
    const currentRealMonthKey = getMonthKey(today);

    let query = supabase
      .from("work_schedules")
      .update({
        is_locked: nextLocked,
        updated_by: currentUser?.id || null,
        updated_by_username: currentUser?.username || "",
        updated_at: new Date().toISOString(),
      });

    if (nextLocked && monthKey === currentRealMonthKey) {
      // Bấm khóa tháng hiện tại:
      // khóa luôn tháng hiện tại và toàn bộ tháng quá khứ.
      query = query.lte("work_date", monthEnd);
    } else {
      // Bấm khóa tháng khác:
      // chỉ khóa đúng tháng đang xem.
      //
      // Bấm mở khóa:
      // chỉ mở đúng tháng đang xem, không mở lan các tháng khác.
      query = query.gte("work_date", monthStart).lte("work_date", monthEnd);
    }

    const { error } = await query;

    if (error) throw error;

    showNotice(
      nextLocked
        ? monthKey === currentRealMonthKey
          ? "Đã khóa tháng hiện tại và các tháng trong quá khứ."
          : "Đã khóa tháng đang xem."
        : "Đã mở khóa tháng đang xem.",
      "success"
    );

    await loadData();
  } catch (error) {
    console.error("Lỗi khóa/mở khóa lịch tháng:", error);
    showNotice(error.message || "Không đổi được trạng thái khóa lịch.", "error");
  } finally {
    setLoading(false);
  }
};
  // =========================================================
  // PHẦN 13 — HÀM XEM LỊCH SỬ ĐỔI CA
  // Chức năng:
  // 1. Mở modal lịch sử đổi ca
  // 2. Tải dữ liệu từ work_schedule_logs
  // =========================================================

  const openHistoryModal = async (schedule) => {
    if (!schedule?.id && !schedule?.employee_code) return;

    try {
      setLoading(true);

      let query = supabase
        .from("work_schedule_logs")
        .select("*")
        .order("changed_at", { ascending: false });

      if (schedule.id) {
        query = query.eq("schedule_id", schedule.id);
      } else {
        query = query
          .eq("employee_code", schedule.employee_code)
          .eq("work_date", schedule.work_date);
      }

      const { data, error } = await query;

      if (error) throw error;

      setHistoryModal({
        open: true,
        schedule,
        logs: data || [],
      });
    } catch (error) {
      console.error(error);
      showNotice(error.message || "Không tải được lịch sử đổi ca.", "error");
    } finally {
      setLoading(false);
    }
  };

  const closeHistoryModal = () => {
    setHistoryModal({
      open: false,
      schedule: null,
      logs: [],
    });
  };
// =========================================================
// PHẦN 13.5 — HÀM LẤY CA THEO VAI TRÒ CẤU HÌNH
// Chức năng:
// 1. Không gọi trực tiếp tên ca
// 2. Lấy ca theo auto_role do người dùng chọn trong Cấu hình ca
// 3. Chỉ lấy ca đang bật auto_enabled
// =========================================================

const getAutoShiftsByRole = (role) => {
  return shifts.filter(
    (item) =>
      item.is_active !== false &&
      item.auto_enabled !== false &&
      item.auto_role === role
  );
};

const getFirstAutoShiftByRole = (role) => {
  return getAutoShiftsByRole(role)[0] || null;
};

const getShiftWorkUnitFromConfig = (shift) => {
  if (!shift) return 0;
  return Number(shift.work_unit) || 0;
};

const handleQuickAutoFill = async () => {
  if (!canManageSchedule) {
    showNotice("Tài khoản chưa có quyền quản lý lịch.", "error");
    return;
  }

  if (isMonthLocked) {
    showNotice("Lịch tháng đã khóa, không thể tự động xếp.", "error");
    return;
  }

  if (filteredEmployees.length === 0) {
    showNotice("Không có nhân viên để xếp lịch.", "error");
    return;
  }

  try {
    setLoading(true);

    // =====================================================
    // 1. ĐỌC QUY TẮC TỪ TAB "QUY TẮC XẾP LỊCH"
    // Không dùng DAILY_T / WEEKDAY_C1 / WEEKDAY_C2 nữa
    // =====================================================

    const TARGET_WORK = Number(scheduleRules.target_work) || 26;
    const MAX_CONSECUTIVE_OFF_DAYS =
      Number(scheduleRules.max_consecutive_off_days) || 2;

    const RULE_CONFIG = normalizeRuleConfig(scheduleRules.rule_config);

    const monthStart = `${monthKey}-01`;
    const monthEndDate = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + 1,
      0
    );
    const monthEnd = toDateKey(monthEndDate);

    const getCellKey = (dateKey, employeeCode) =>
      `${dateKey}_${employeeCode}`;

    const isCurrentMonthDate = (dateKey) =>
      dateKey >= monthStart && dateKey <= monthEnd;

    const getShiftUnit = (shift) => Number(shift?.work_unit) || 0;

    const isLastSundayOfMonth = (dayItem) => {
      if (dayItem.weekday !== 0) return false;

      const nextWeek = new Date(dayItem.date);
      nextWeek.setDate(dayItem.date.getDate() + 7);

      return nextWeek.getMonth() !== dayItem.date.getMonth();
    };

    const getRulesByGroupKey = (groupKey) => {
      return (RULE_CONFIG[groupKey] || [])
        .filter((item) => item.enabled !== false)
        .map((item) => {
          const shift = shifts.find(
            (shiftItem) => String(shiftItem.id) === String(item.shift_id)
          );

          return {
            ...item,
            shift,
            shift_id: String(item.shift_id),
            min: Math.max(0, Number(item.min) || 0),
            max: Math.max(0, Number(item.max) || 0),
          };
        })
        .filter((item) => item.shift?.id && item.max > 0);
    };

    const getRulesForDay = (dayItem) => {
      // Ưu tiên cao nhất: ngày lễ / ngày nghỉ đặc biệt
      if (isHolidayDateKey(dayItem.dateKey)) {
        const holidayRules = getRulesByGroupKey("holiday");
        if (holidayRules.length > 0) return holidayRules;
      }

      // Chủ nhật cuối tháng ưu tiên hơn Chủ nhật thường
      if (isLastSundayOfMonth(dayItem)) {
        const lastSundayRules = getRulesByGroupKey("last_sunday");
        if (lastSundayRules.length > 0) return lastSundayRules;
      }

      if (dayItem.weekday === 0) {
        return getRulesByGroupKey("sunday");
      }

      if (dayItem.weekday === 6) {
        return getRulesByGroupKey("saturday");
      }

      return getRulesByGroupKey("weekday");
    };

    const allRuleGroups = [
      "weekday",
      "saturday",
      "sunday",
      "last_sunday",
      "holiday",
    ];

    const hasAnyRule = allRuleGroups.some(
      (groupKey) => getRulesByGroupKey(groupKey).length > 0
    );

    if (!hasAnyRule) {
      showNotice(
        "Chưa cấu hình ca trong tab Quy tắc xếp lịch. Hãy chọn ca và nhập tối thiểu/tối đa trước.",
        "error"
      );
      return;
    }

    // =====================================================
    // 2. LẤY LỊCH HIỆN CÓ VÀ GIỮ LẠI Ô ĐÃ KHÓA
    // =====================================================

    const { data: existingSchedules, error: existingError } = await supabase
      .from("work_schedules")
      .select("*")
      .gte("work_date", monthStart)
      .lte("work_date", monthEnd);

    if (existingError) throw existingError;

    const existingList = existingSchedules || [];

    const lockedMap = new Map();
    const planMap = new Map();

    existingList.forEach((schedule) => {
      if (!schedule?.work_date || !schedule?.employee_code) return;

      const key = getCellKey(schedule.work_date, schedule.employee_code);

      if (schedule.is_locked) {
        lockedMap.set(key, schedule);
        planMap.set(key, schedule);
      }
    });

    const rows = [];

    const employeeState = new Map();

    filteredEmployees.forEach((employee) => {
      employeeState.set(employee.employee_code, {
        employee,
        totalWork: 0,
        workDays: 0,
        sundayWork: 0,
        randomOrder: Math.random(),
      });
    });

    // Cộng công từ lịch đã khóa
    Array.from(lockedMap.values()).forEach((schedule) => {
      const state = employeeState.get(schedule.employee_code);
      if (!state) return;

      const shift = shifts.find(
        (item) => String(item.id) === String(schedule.shift_id)
      );

      state.totalWork += getShiftUnit(shift);
      state.workDays += 1;

      const date = new Date(schedule.work_date);
      if (date.getDay() === 0) {
        state.sundayWork += 1;
      }
    });

    const overLockedEmployees = Array.from(employeeState.values()).filter(
      (state) => Number(state.totalWork) > TARGET_WORK
    );

    if (overLockedEmployees.length > 0) {
      const names = overLockedEmployees
        .slice(0, 5)
        .map(
          (state) =>
            `${state.employee.full_name}: ${formatWorkTotal(
              state.totalWork
            )}/${formatWorkTotal(TARGET_WORK)}`
        )
        .join(", ");

      showNotice(
        `Có nhân viên đã vượt công chuẩn do lịch khóa sẵn: ${names}`,
        "error"
      );
      return;
    }

    // =====================================================
    // 3. HÀM KIỂM TRA / CHỌN NGƯỜI
    // =====================================================

    const hasWorkOnDate = (employeeCode, dateKey) => {
      return planMap.has(getCellKey(dateKey, employeeCode));
    };

    const getDateKeyByOffset = (dateKey, offset) => {
      const date = new Date(dateKey);
      date.setDate(date.getDate() + offset);
      return toDateKey(date);
    };

    const getOffStreakBeforeDate = (employeeCode, dateKey) => {
      let count = 0;

      for (let offset = -1; offset >= -MAX_CONSECUTIVE_OFF_DAYS; offset -= 1) {
        const previousDateKey = getDateKeyByOffset(dateKey, offset);

        if (!isCurrentMonthDate(previousDateKey)) break;
        if (hasWorkOnDate(employeeCode, previousDateKey)) break;

        count += 1;
      }

      return count;
    };

    const getPlannedCountForDate = (dateKey) => {
      return Array.from(planMap.values()).filter(
        (item) => item?.work_date === dateKey
      ).length;
    };

    const getRuleCountForDate = (dateKey, rule) => {
      return Array.from(planMap.values()).filter((item) => {
        return (
          item?.work_date === dateKey &&
          String(item.shift_id) === String(rule.shift_id)
        );
      }).length;
    };

    const canAssignEmployee = (employee, dateKey, shift, rule = null) => {
      if (!employee?.employee_code || !dateKey || !shift?.id) return false;

      const key = getCellKey(dateKey, employee.employee_code);

      if (lockedMap.has(key)) return false;
      if (planMap.has(key)) return false;

      if (rule && getRuleCountForDate(dateKey, rule) >= Number(rule.max || 0)) {
        return false;
      }

      if (!isCurrentMonthDate(dateKey)) return true;

      const state = employeeState.get(employee.employee_code);
      const currentWork = Number(state?.totalWork) || 0;
      const shiftWork = getShiftUnit(shift);

      return currentWork + shiftWork <= TARGET_WORK;
    };

    const getSortedCandidates = (dateKey, excludedCodes = [], shift, rule) => {
      const date = new Date(dateKey);
      const isSunday = date.getDay() === 0;

      return filteredEmployees
        .filter((employee) => {
          if (!employee?.employee_code) return false;
          if (excludedCodes.includes(employee.employee_code)) return false;
          return canAssignEmployee(employee, dateKey, shift, rule);
        })
        .map((employee) => {
          const state = employeeState.get(employee.employee_code);

          return {
            employee,
            totalWork: Number(state?.totalWork) || 0,
            workDays: Number(state?.workDays) || 0,
            sundayWork: Number(state?.sundayWork) || 0,
            offStreakBefore: getOffStreakBeforeDate(
              employee.employee_code,
              dateKey
            ),
            randomOrder: Math.random(),
          };
        })
        .sort((a, b) => {
          // Ưu tiên người có nguy cơ nghỉ quá số ngày liên tiếp
          if (a.offStreakBefore !== b.offStreakBefore) {
            return b.offStreakBefore - a.offStreakBefore;
          }

          // Chủ nhật chia đều hơn
          if (isSunday && a.sundayWork !== b.sundayWork) {
            return a.sundayWork - b.sundayWork;
          }

          // Ưu tiên người ít công trước
          if (a.totalWork !== b.totalWork) {
            return a.totalWork - b.totalWork;
          }

          if (a.workDays !== b.workDays) {
            return a.workDays - b.workDays;
          }

          return a.randomOrder - b.randomOrder;
        })
        .map((item) => item.employee);
    };

    const addRow = ({ dateKey, employee, shift, note = "" }) => {
      if (!dateKey || !employee?.employee_code || !shift?.id) return false;

      const row = {
        work_date: dateKey,

        employee_id: employee.id || null,
        employee_code: employee.employee_code || "",
        employee_name: employee.full_name || "",
        department_name: employee.department_name || "",

        shift_id: shift.id,
        shift_code: shift.shift_code || "",
        shift_name: shift.shift_name || "",

        is_locked: false,
        source_type: "auto",
        note,

        created_by: currentUser?.id || null,
        created_by_username: currentUser?.username || "",

        updated_by: currentUser?.id || null,
        updated_by_username: currentUser?.username || "",
        updated_at: new Date().toISOString(),
      };

      rows.push(row);
      planMap.set(getCellKey(dateKey, employee.employee_code), row);

      if (isCurrentMonthDate(dateKey)) {
        const state = employeeState.get(employee.employee_code);

        if (state) {
          state.totalWork += getShiftUnit(shift);
          state.workDays += 1;

          const date = new Date(dateKey);
          if (date.getDay() === 0) {
            state.sundayWork += 1;
          }
        }
      }

      return true;
    };

    // =====================================================
    // 4. XẾP THEO MINIMUM TRONG QUY TẮC
    // Mỗi ngày đọc nhóm quy tắc tương ứng rồi xếp đủ min/ca
    // =====================================================

    days.forEach((dayItem) => {
      const dateKey = dayItem.dateKey;
      const rulesForDay = getRulesForDay(dayItem);

      if (rulesForDay.length === 0) return;

      const assignedToday = new Set();

      filteredEmployees.forEach((employee) => {
        if (hasWorkOnDate(employee.employee_code, dateKey)) {
          assignedToday.add(employee.employee_code);
        }
      });

      rulesForDay.forEach((rule) => {
        const currentCount = getRuleCountForDate(dateKey, rule);
        const needCount = Math.max(0, Number(rule.min || 0) - currentCount);

        if (needCount <= 0) return;

        const candidates = getSortedCandidates(
          dateKey,
          [...assignedToday],
          rule.shift,
          rule
        ).slice(0, needCount);

        candidates.forEach((employee) => {
          const ok = addRow({
            dateKey,
            employee,
            shift: rule.shift,
            note: `Tự động xếp theo quy tắc: tối thiểu ${rule.min}/ngày`,
          });

          if (ok) {
            assignedToday.add(employee.employee_code);
          }
        });
      });
    });

    // =====================================================
    // 5. BÙ CÔNG ĐẾN ĐỦ CÔNG CHUẨN
    // Chỉ dùng các ca nằm trong quy tắc của ngày đó
    // Không vượt quá max/ca/ngày
    // =====================================================

    const fillDays = [
      ...days.filter((item) => item.weekday !== 0 && item.weekday !== 6),
      ...days.filter((item) => item.weekday === 6),
      ...days.filter((item) => item.weekday === 0),
    ];

    const getFillRulesForDay = (dayItem, remainingWork) => {
      return getRulesForDay(dayItem)
        .filter((rule) => rule.shift?.id)
        .filter((rule) => getShiftUnit(rule.shift) > 0)
        .filter((rule) => getShiftUnit(rule.shift) <= remainingWork)
        .filter(
          (rule) => getRuleCountForDate(dayItem.dateKey, rule) < Number(rule.max)
        )
        .sort((a, b) => getShiftUnit(b.shift) - getShiftUnit(a.shift));
    };

    let hasFilled = true;
    let safetyLoop = 0;

    while (hasFilled && safetyLoop < 5000) {
      safetyLoop += 1;
      hasFilled = false;

      const underEmployees = Array.from(employeeState.values())
        .filter((state) => Number(state.totalWork) < TARGET_WORK)
        .sort((a, b) => {
          if (a.totalWork !== b.totalWork) return a.totalWork - b.totalWork;
          if (a.workDays !== b.workDays) return a.workDays - b.workDays;
          return Math.random() - 0.5;
        });

      for (const state of underEmployees) {
        const employee = state.employee;
        const remainingWork = TARGET_WORK - Number(state.totalWork || 0);

        if (remainingWork <= 0) continue;

        let added = false;

        const balancedFillDays = [...fillDays].sort((a, b) => {
          const aCount = getPlannedCountForDate(a.dateKey);
          const bCount = getPlannedCountForDate(b.dateKey);

          if (aCount !== bCount) return aCount - bCount;

          const aWeight = a.weekday === 0 ? 3 : a.weekday === 6 ? 2 : 1;
          const bWeight = b.weekday === 0 ? 3 : b.weekday === 6 ? 2 : 1;

          return aWeight - bWeight;
        });

        for (const dayItem of balancedFillDays) {
          if (added) break;

          const dateKey = dayItem.dateKey;

          if (hasWorkOnDate(employee.employee_code, dateKey)) continue;

          const fillRules = getFillRulesForDay(dayItem, remainingWork);

          for (const rule of fillRules) {
            if (!canAssignEmployee(employee, dateKey, rule.shift, rule)) {
              continue;
            }

            const ok = addRow({
              dateKey,
              employee,
              shift: rule.shift,
              note: "Tự động bù công theo quy tắc xếp lịch",
            });

            if (ok) {
              hasFilled = true;
              added = true;
              break;
            }
          }
        }
      }
    }

    // =====================================================
    // 6. KIỂM TRA KẾT QUẢ
    // =====================================================

    const underWorkEmployees = Array.from(employeeState.values()).filter(
      (state) => Number(state.totalWork) < TARGET_WORK
    );

    const overWorkEmployees = Array.from(employeeState.values()).filter(
      (state) => Number(state.totalWork) > TARGET_WORK
    );

    if (overWorkEmployees.length > 0) {
      const names = overWorkEmployees
        .slice(0, 5)
        .map(
          (state) =>
            `${state.employee.full_name}: ${formatWorkTotal(
              state.totalWork
            )}/${formatWorkTotal(TARGET_WORK)}`
        )
        .join(", ");

      showNotice(`Có nhân viên vượt công chuẩn: ${names}`, "error");
      return;
    }

    if (underWorkEmployees.length > 0) {
      const names = underWorkEmployees
        .slice(0, 5)
        .map(
          (state) =>
            `${state.employee.full_name}: ${formatWorkTotal(
              state.totalWork
            )}/${formatWorkTotal(TARGET_WORK)}`
        )
        .join(", ");

      showNotice(
        `Chưa thể xếp đủ công cho ${underWorkEmployees.length} nhân viên: ${names}. Kiểm tra lại min/max trong Quy tắc xếp lịch hoặc hệ số công của ca.`,
        "error"
      );
      return;
    }

    const validateRuleMinMax = () => {
      const errors = [];

      days.forEach((dayItem) => {
        const rulesForDay = getRulesForDay(dayItem);

        rulesForDay.forEach((rule) => {
          const count = getRuleCountForDate(dayItem.dateKey, rule);

          if (count < Number(rule.min || 0)) {
            errors.push(
              `${dayItem.dateKey}: ca ${
                rule.shift?.shift_name || rule.shift?.shift_code || ""
              } thiếu ${count}/${rule.min}`
            );
          }

          if (count > Number(rule.max || 0)) {
            errors.push(
              `${dayItem.dateKey}: ca ${
                rule.shift?.shift_name || rule.shift?.shift_code || ""
              } vượt ${count}/${rule.max}`
            );
          }
        });
      });

      return errors;
    };

    const validateNoMoreThanConfiguredDaysOff = () => {
      const errors = [];

      filteredEmployees.forEach((employee) => {
        let offStreak = 0;

        days.forEach((dayItem) => {
          const hasWork = hasWorkOnDate(employee.employee_code, dayItem.dateKey);

          if (hasWork) {
            offStreak = 0;
          } else {
            offStreak += 1;

            if (offStreak > MAX_CONSECUTIVE_OFF_DAYS) {
              errors.push(
                `${employee.full_name}: nghỉ trống quá ${MAX_CONSECUTIVE_OFF_DAYS} ngày liên tục, đến ${dayItem.dateKey}`
              );
            }
          }
        });
      });

      return errors;
    };

    const ruleErrors = validateRuleMinMax();

    if (ruleErrors.length > 0) {
      showNotice(
        `Lỗi quy tắc xếp lịch: ${ruleErrors.slice(0, 3).join("; ")}`,
        "error"
      );
      return;
    }

    const offStreakErrors = validateNoMoreThanConfiguredDaysOff();

    if (offStreakErrors.length > 0) {
      console.warn("Cảnh báo nghỉ trống quá số ngày cấu hình:", offStreakErrors);

      showNotice(
        `Đã xếp lịch nhưng còn ${offStreakErrors.length} cảnh báo nghỉ trống quá ${MAX_CONSECUTIVE_OFF_DAYS} ngày. Xem Console để chỉnh tiếp.`,
        "error"
      );

      // Vẫn cho lưu để không mất kết quả xếp.
      // Nếu muốn chặn tuyệt đối, đổi đoạn này thành: return;
    }

    if (rows.length === 0) {
      showNotice("Không có ô lịch nào cần xếp.", "error");
      return;
    }

    // =====================================================
    // 7. XÓA LỊCH AUTO CŨ VÀ LƯU LỊCH MỚI
    // Chỉ xóa ô chưa khóa trong tháng đang xem
    // =====================================================

    const { error: deleteOldError } = await supabase
      .from("work_schedules")
      .delete()
      .gte("work_date", monthStart)
      .lte("work_date", monthEnd)
      .eq("is_locked", false);

    if (deleteOldError) throw deleteOldError;

    const { error } = await supabase.from("work_schedules").upsert(rows, {
      onConflict: "work_date,employee_code",
    });

    if (error) throw error;

    await loadData();

    showNotice(
      "Đã tự động xếp lịch theo Quy tắc xếp lịch đã cấu hình.",
      "success"
    );
  } catch (error) {
    console.error(error);
    showNotice(error.message || "Không tự động xếp được lịch.", "error");
  } finally {
    setLoading(false);
  }
};
// =========================================================
// PHẦN 14.8 — DANH SÁCH TAB ICON GỌN
// Chức năng:
// 1. Dùng icon thay nút chữ dài
// 2. Rê chuột vào icon sẽ hiện tên chức năng
// 3. Đưa thanh chức năng lên cùng hàng với tháng và tìm kiếm
// =========================================================



const scheduleTabs = [
  {
    id: "month",
    label: "Lịch tháng",
    icon: CalendarDays,
  },
  {
    id: "week",
    label: "Lịch tuần",
    icon: CalendarRange,
  },
  {
    id: "shifts",
    label: "Cấu hình ca",
    icon: Settings2,
  },
  {
    id: "rules",
    label: "Quy tắc xếp lịch",
    icon: ListChecks,
  },
  {
    id: "summary",
    label: "Tổng công",
    icon: Calculator,
  },
  {
    id: "history",
    label: "Lịch sử đổi ca",
    icon: History,
  },
];
// =========================================================
// PHẦN 14.9 — HÀM XUẤT LỊCH RA ẢNH / FILE
// Chức năng:
// 1. Xuất vùng lịch đang xem thành ảnh PNG chất lượng cao
// 2. Xuất lịch tháng hiện tại ra CSV mở bằng Excel
// 3. Tên file tự có tháng/năm
// =========================================================

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
};
const downloadDataUrl = (dataUrl, filename) => {
  const link = document.createElement("a");

  link.href = dataUrl;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();
};

const escapeHtml = (value) => {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
};
// =========================================================
// PHẦN 14.9.1 — LÀM SẠCH MÀU KHI XUẤT ẢNH
// Chức năng:
// 1. Tránh lỗi html2canvas không đọc được màu oklch()
// 2. Ép màu chữ/nền/viền sang dạng hex/rgb
// 3. Vẫn giữ màu ca vì màu ca đang là mã hex từ cấu hình
// =========================================================

const prepareExportColors = (clonedDoc) => {
  const root = clonedDoc.querySelector("[data-export-area='schedule']");

  if (!root) return;

  root.style.backgroundColor = "#ffffff";
  root.style.color = "#0f172a";

  const elements = root.querySelectorAll("*");

  elements.forEach((element) => {
    const el = element;

    const inlineStyle = el.getAttribute("style") || "";

    // Màu chữ mặc định, tránh text-slate-* dạng oklch
    if (!inlineStyle.includes("color:")) {
      el.style.color = "#0f172a";
    }

    // Màu viền mặc định
    if (!inlineStyle.includes("border-color")) {
      el.style.borderColor = "#e2e8f0";
    }

    // Giữ màu nền ca nếu đã có inline backgroundColor.
    // Nếu không có, ép nền theo class thường dùng trong lịch.
    if (!inlineStyle.includes("background-color")) {
      const className = String(el.getAttribute("class") || "");

      if (className.includes("bg-red-50")) {
        el.style.backgroundColor = "#fef2f2";
      } else if (className.includes("bg-amber-50")) {
        el.style.backgroundColor = "#fffbeb";
      } else if (className.includes("bg-yellow-50")) {
        el.style.backgroundColor = "#fefce8";
      } else if (className.includes("bg-yellow-100")) {
        el.style.backgroundColor = "#fef9c3";
      } else if (className.includes("bg-yellow-200")) {
        el.style.backgroundColor = "#fef08a";
      } else if (className.includes("bg-cyan-50")) {
        el.style.backgroundColor = "#ecfeff";
      } else if (className.includes("bg-cyan-100")) {
        el.style.backgroundColor = "#cffafe";
      } else if (className.includes("bg-slate-50")) {
        el.style.backgroundColor = "#f8fafc";
      } else if (className.includes("bg-slate-100")) {
        el.style.backgroundColor = "#f1f5f9";
      } else if (className.includes("bg-white")) {
        el.style.backgroundColor = "#ffffff";
      }
    }
  });
};
// =========================================================
// PHẦN 14.9.2.1 — FONT DÙNG CHO ẢNH XUẤT LỊCH
// Chức năng:
// 1. Dùng font đẹp hơn cho tiếng Việt
// 2. Tách riêng font tiêu đề, tên nhân viên, chữ phụ
// 3. Giúp ảnh xuất ổn định hơn trên PC/mobile
// =========================================================

const EXPORT_FONT_TITLE = "Tahoma, 'Segoe UI', Arial, sans-serif";
const EXPORT_FONT_EMPLOYEE = "Tahoma, 'Segoe UI', Arial, sans-serif";
const EXPORT_FONT_META = "'Segoe UI', Tahoma, Arial, sans-serif";
const EXPORT_FONT_BADGE = "Tahoma, Arial, sans-serif";
// =========================================================
// PHẦN 14.9.2 — HÀM VẼ ẢNH LỊCH BẰNG CANVAS
// Chức năng:
// 1. Không phụ thuộc html2canvas
// 2. PC và điện thoại xuất ảnh giống nhau
// 3. Chữ luôn nằm giữa ô bằng textBaseline = "middle"
// =========================================================

const drawRoundRect = (ctx, x, y, width, height, radius, fill, stroke) => {
  const r = Math.min(radius, width / 2, height / 2);

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }

  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
};

const drawTextCenter = (ctx, text, x, y, width, height, options = {}) => {
  const {
    fontSize = 11,
    fontWeight = 700,
    color = "#0f172a",
    fontFamily = EXPORT_FONT_META,
  } = options;

  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(String(text ?? ""), x + width / 2, y + height / 2);
  ctx.restore();
};

const drawTextLeft = (ctx, text, x, y, width, height, options = {}) => {
  const {
    fontSize = 11,
    fontWeight = 700,
    color = "#0f172a",
    fontFamily = EXPORT_FONT_EMPLOYEE,
    paddingLeft = 8,
  } = options;

  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const value = String(text ?? "");
  let output = value;

  while (
    ctx.measureText(output).width > width - paddingLeft * 2 &&
    output.length > 3
  ) {
    output = output.slice(0, -2) + "…";
  }

  ctx.fillText(output, x + paddingLeft, y + height / 2);
  ctx.restore();
};

const downloadCanvasPng = (canvas, filename) => {
  const dataUrl = canvas.toDataURL("image/png", 1);
  downloadDataUrl(dataUrl, filename);
};
const handleExportScheduleImage = async () => {
  if (!["month", "week"].includes(activeScheduleTab)) {
    showNotice("Chỉ xuất ảnh ở tab Lịch tháng hoặc Lịch tuần.", "error");
    return;
  }

  try {
    setLoading(true);

    const isWeek = activeScheduleTab === "week";
    const exportDays = isWeek ? weekDays : days;

    const scale = 2.5;

    const paddingX = 28;
    const paddingY = 24;

    const employeeColWidth = isWeek ? 220 : 210;
    const dayColWidth = isWeek ? 120 : 42;
    const totalColWidth = isWeek ? 80 : 70;

    const titleHeight = 76;
    const headerHeight = isWeek ? 52 : 44;
    const rowHeight = isWeek ? 52 : 36;

    const tableWidth =
      employeeColWidth + exportDays.length * dayColWidth + totalColWidth;

    const canvasWidth = paddingX * 2 + tableWidth;
    const canvasHeight =
      paddingY * 2 + titleHeight + headerHeight + filteredEmployees.length * rowHeight;

    const canvas = document.createElement("canvas");

    canvas.width = Math.ceil(canvasWidth * scale);
    canvas.height = Math.ceil(canvasHeight * scale);

    canvas.style.width = `${canvasWidth}px`;
    canvas.style.height = `${canvasHeight}px`;

    const ctx = canvas.getContext("2d");

    ctx.scale(scale, scale);

    // Nền trắng
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    const title = isWeek
      ? `LỊCH LÀM VIỆC TUẦN ${weekDays[0]?.dateKey || ""} ĐẾN ${
          weekDays[6]?.dateKey || ""
        }`
      : `LỊCH LÀM VIỆC THÁNG ${pad2(
          monthDate.getMonth() + 1
        )}/${monthDate.getFullYear()}`;

    // Header tiêu đề
    drawTextLeft(ctx, title, paddingX, paddingY, tableWidth, 28, {
  fontSize: 22,
  fontWeight: 800,
  color: "#0f172a",
  fontFamily: EXPORT_FONT_TITLE,
  paddingLeft: 0,
});

    drawTextLeft(
  ctx,
  `Khoa Dược · ${filteredEmployees.length} nhân viên`,
  paddingX,
  paddingY + 32,
  tableWidth / 2,
  20,
  {
    fontSize: 13,
    fontWeight: 500,
    color: "#64748b",
    fontFamily: EXPORT_FONT_META,
    paddingLeft: 0,
  }
);

    ctx.save();
    ctx.fillStyle = "#64748b";
    ctx.font = "500 12px Arial";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `Xuất lúc ${new Date().toLocaleString("vi-VN")}`,
      paddingX + tableWidth,
      paddingY + 42
    );
    ctx.restore();

    ctx.fillStyle = "#0891b2";
    ctx.fillRect(paddingX, paddingY + 58, tableWidth, 2);

    const tableX = paddingX;
    const tableY = paddingY + titleHeight;

    // Header: nhân viên
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(tableX, tableY, employeeColWidth, headerHeight);
    ctx.strokeStyle = "#e2e8f0";
    ctx.strokeRect(tableX, tableY, employeeColWidth, headerHeight);

    drawTextLeft(ctx, "Nhân viên", tableX, tableY, employeeColWidth, headerHeight, {
  fontSize: 12,
  fontWeight: 800,
  color: "#475569",
  fontFamily: EXPORT_FONT_META,
  paddingLeft: 10,
});

    // Header ngày
    exportDays.forEach((dayItem, dayIndex) => {
      const x = tableX + employeeColWidth + dayIndex * dayColWidth;

      const headerBg =
        dayItem.weekday === 0
          ? "#fef2f2"
          : dayItem.weekday === 6
          ? "#fffbeb"
          : "#ffffff";

      ctx.fillStyle = headerBg;
      ctx.fillRect(x, tableY, dayColWidth, headerHeight);
      ctx.strokeStyle = "#e2e8f0";
      ctx.strokeRect(x, tableY, dayColWidth, headerHeight);

      drawTextCenter(
        ctx,
        getWeekdayLabel(dayItem.weekday),
        x,
        tableY + 5,
        dayColWidth,
        headerHeight / 2 - 2,
        {
          fontSize: isWeek ? 12 : 11,
          fontWeight: 800,
          color: "#0f172a",
        }
      );

      drawTextCenter(
        ctx,
        isWeek
          ? `${pad2(dayItem.day)}/${pad2(dayItem.month)}`
          : pad2(dayItem.day),
        x,
        tableY + headerHeight / 2 + 1,
        dayColWidth,
        headerHeight / 2 - 2,
        {
          fontSize: isWeek ? 11 : 11,
          fontWeight: 800,
          color: "#334155",
        }
      );
    });

    // Header công
    const totalHeaderX = tableX + employeeColWidth + exportDays.length * dayColWidth;

    ctx.fillStyle = "#ecfeff";
    ctx.fillRect(totalHeaderX, tableY, totalColWidth, headerHeight);
    ctx.strokeStyle = "#e2e8f0";
    ctx.strokeRect(totalHeaderX, tableY, totalColWidth, headerHeight);

    drawTextCenter(ctx, "Công", totalHeaderX, tableY, totalColWidth, headerHeight, {
  fontSize: 12,
  fontWeight: 800,
  color: "#155e75",
  fontFamily: EXPORT_FONT_META,
});

    // Body
    filteredEmployees.forEach((employee, employeeIndex) => {
      const y = tableY + headerHeight + employeeIndex * rowHeight;
      const rowBg = employeeIndex % 2 === 0 ? "#ffffff" : "#f8fafc";

      // Tên nhân viên
      ctx.fillStyle = rowBg;
      ctx.fillRect(tableX, y, employeeColWidth, rowHeight);
      ctx.strokeStyle = "#e2e8f0";
      ctx.strokeRect(tableX, y, employeeColWidth, rowHeight);

      drawTextLeft(ctx, employee.full_name, tableX, y, employeeColWidth, rowHeight, {
  fontSize: isWeek ? 13 : 12,
  fontWeight: 700,
  color: "#0f172a",
  fontFamily: EXPORT_FONT_EMPLOYEE,
  paddingLeft: 10,
});

      // Các ngày
      exportDays.forEach((dayItem, dayIndex) => {
        const x = tableX + employeeColWidth + dayIndex * dayColWidth;

        const schedule = getSchedule(dayItem.dateKey, employee.employee_code);
        const shift = getShiftConfigFromSchedule(schedule);
        const text = schedule ? getScheduleDisplayText(schedule) : "";

        const normalBg =
          dayItem.weekday === 0
            ? "#fef2f2"
            : dayItem.weekday === 6
            ? "#fffbeb"
            : rowBg;

        ctx.fillStyle = normalBg;
        ctx.fillRect(x, y, dayColWidth, rowHeight);
        ctx.strokeStyle = "#e2e8f0";
        ctx.strokeRect(x, y, dayColWidth, rowHeight);

        if (text) {
          const bg = shift?.color_bg || "#ffffff";
          const color = shift?.color_text || "#0f172a";
          const borderColor =
            shift?.color_border || shift?.color_text || "#cbd5e1";

          const badgePadding = isWeek ? 5 : 4;
          const badgeX = x + badgePadding;
          const badgeY = y + badgePadding;
          const badgeW = dayColWidth - badgePadding * 2;
          const badgeH = rowHeight - badgePadding * 2;

          drawRoundRect(
            ctx,
            badgeX,
            badgeY,
            badgeW,
            badgeH,
            isWeek ? 10 : 6,
            bg,
            borderColor
          );

          const fontSize = isWeek ? 15 : String(text).length >= 5 ? 9 : 11;

          drawTextCenter(ctx, text, badgeX, badgeY, badgeW, badgeH, {
  fontSize,
  fontWeight: 800,
  color,
  fontFamily: EXPORT_FONT_BADGE,
});
        }
      });

      // Tổng công
      const totalX = totalHeaderX;

      const total = isWeek
        ? exportDays.reduce((sum, dayItem) => {
            const schedule = getSchedule(dayItem.dateKey, employee.employee_code);

            if (!schedule) return sum;

            const shift = getShiftConfigFromSchedule(schedule);
            return sum + (Number(shift?.work_unit) || 0);
          }, 0)
        : getEmployeeMonthTotal(employee.employee_code);

      ctx.fillStyle = employeeIndex % 2 === 0 ? "#ecfeff" : "#cffafe";
      ctx.fillRect(totalX, y, totalColWidth, rowHeight);
      ctx.strokeStyle = "#e2e8f0";
      ctx.strokeRect(totalX, y, totalColWidth, rowHeight);

      drawTextCenter(ctx, formatWorkTotal(total), totalX, y, totalColWidth, rowHeight, {
        fontSize: 13,
        fontWeight: 900,
        color: "#155e75",
      });
    });

    const filename = isWeek
      ? `lich-tuan-${weekDays[0]?.dateKey || monthKey}.png`
      : `lich-thang-${pad2(monthDate.getMonth() + 1)}-${monthDate.getFullYear()}.png`;

    downloadCanvasPng(canvas, filename);

    showNotice("Đã xuất file ảnh lịch PNG.", "success");
  } catch (error) {
    console.error("Lỗi xuất ảnh lịch:", error);
    showNotice(error.message || "Không xuất được file ảnh lịch.", "error");
  } finally {
    setLoading(false);
  }
};

const escapeCsvCell = (value) => {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
};

const handleExportScheduleCsv = () => {
  try {
    const header = [
      "Ngày",
      "Thứ",
      "Mã nhân viên",
      "Tên nhân viên",
      "Tên ca",
      "Mã ca",
      "Công",
      "Ghi chú",
    ];

    const rows = [];

    filteredEmployees.forEach((employee) => {
      days.forEach((dayItem) => {
        const schedule = getSchedule(dayItem.dateKey, employee.employee_code);

        if (!schedule) return;

        const shift = getShiftConfigFromSchedule(schedule);
        const workUnit = Number(shift?.work_unit) || 0;

        rows.push([
          dayItem.dateKey,
          getWeekdayLabel(dayItem.weekday),
          employee.employee_code || "",
          employee.full_name || "",
          schedule.shift_name || "",
          schedule.shift_code || "",
          formatWorkTotal(workUnit),
          schedule.note || "",
        ]);
      });
    });

    const csvContent = [header, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\n");

    // Thêm BOM để Excel đọc tiếng Việt không lỗi font
    const blob = new Blob(["\ufeff" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    downloadBlob(
      blob,
      `lich-lam-viec-${pad2(monthDate.getMonth() + 1)}-${monthDate.getFullYear()}.csv`
    );

    showNotice("Đã xuất file lịch CSV.", "success");
  } catch (error) {
    console.error("Lỗi xuất CSV:", error);
    showNotice(error.message || "Không xuất được file lịch.", "error");
  }
};

const renderScheduleRuleGroup = ({
  groupKey,
  title,
  description,
}) => {
  const selectedItems = getRuleGroup(groupKey);
  const selectedShiftIds = new Set(
    selectedItems.map((item) => String(item.shift_id))
  );

  const availableShifts = shifts.filter(
    (shift) =>
      shift.is_active !== false &&
      !selectedShiftIds.has(String(shift.id))
  );

  const handleAddShiftToGroup = (shiftId) => {
    if (!shiftId) return;

    toggleShiftInRuleGroup(groupKey, shiftId, true);
  };

  const handleRemoveShiftFromGroup = (shiftId) => {
    toggleShiftInRuleGroup(groupKey, shiftId, false);
  };

  return (
    <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="mb-3">
        <div className="text-sm font-bold text-slate-900">
          {title}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          {description}
        </div>
      </div>

      <div className="mb-3 rounded-2xl border border-cyan-100 bg-cyan-50/60 p-3">
        <label className="mb-1 block text-xs font-semibold text-cyan-800">
          Chọn ca để thêm vào quy tắc
        </label>

        <select
          value=""
          disabled={!canManageSchedule || availableShifts.length === 0}
          onChange={(e) => handleAddShiftToGroup(e.target.value)}
          className="h-9 w-full rounded-xl border border-cyan-100 bg-white px-3 text-sm font-bold text-slate-700 outline-none focus:border-cyan-400 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">
            {availableShifts.length === 0
              ? "Đã chọn hết các ca đang sử dụng"
              : "Chọn ca làm việc..."}
          </option>

          {availableShifts.map((shift) => (
            <option key={shift.id} value={shift.id}>
              {shift.shift_name}
              {shift.shift_code ? ` - ${shift.shift_code}` : ""}
            </option>
          ))}
        </select>

        <div className="mt-1 text-[11px] font-semibold text-cyan-700">
          Chỉ những ca được chọn ở đây mới được dùng khi bấm “Tự động xếp”.
        </div>
      </div>

      {selectedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs font-semibold text-slate-500">
          Chưa chọn ca nào cho nhóm này.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                  Ca làm việc
                </th>
                <th className="px-3 py-2 text-center text-xs font-bold uppercase text-slate-500">
                  Tối thiểu/ngày
                </th>
                <th className="px-3 py-2 text-center text-xs font-bold uppercase text-slate-500">
                  Tối đa/ngày
                </th>
                <th className="px-3 py-2 text-right text-xs font-bold uppercase text-slate-500">
                  Thao tác
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {selectedItems.map((item) => {
                const shift = shifts.find(
                  (shiftItem) =>
                    String(shiftItem.id) === String(item.shift_id)
                );

                if (!shift) return null;

                return (
                  <tr key={`${groupKey}_${item.shift_id}`}>
                    <td className="px-3 py-2">
                      <div
                        className="inline-flex min-w-16 justify-center rounded-xl border px-2 py-1 text-xs font-black"
                        style={{
                          backgroundColor: shift.color_bg || "#e0f2fe",
                          color: shift.color_text || "#0369a1",
                          borderColor:
                            shift.color_border ||
                            shift.color_text ||
                            "#0369a1",
                        }}
                      >
                        {shift.shift_name}
                      </div>

                      {shift.shift_code && (
                        <span className="ml-2 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-600">
                          {shift.shift_code}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2 text-center">
                      <input
                        type="number"
                        min="0"
                        disabled={!canManageSchedule}
                        value={item.min ?? 0}
                        onChange={(e) =>
                          updateShiftRuleValue(
                            groupKey,
                            item.shift_id,
                            "min",
                            e.target.value
                          )
                        }
                        className="h-8 w-20 rounded-xl border border-slate-200 px-2 text-center text-sm font-bold outline-none focus:border-cyan-400 disabled:bg-slate-100"
                      />
                    </td>

                    <td className="px-3 py-2 text-center">
                      <input
                        type="number"
                        min="0"
                        disabled={!canManageSchedule}
                        value={item.max ?? 1}
                        onChange={(e) =>
                          updateShiftRuleValue(
                            groupKey,
                            item.shift_id,
                            "max",
                            e.target.value
                          )
                        }
                        className="h-8 w-20 rounded-xl border border-slate-200 px-2 text-center text-sm font-bold outline-none focus:border-cyan-400 disabled:bg-slate-100"
                      />
                    </td>

                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={!canManageSchedule}
                        onClick={() =>
                          handleRemoveShiftFromGroup(item.shift_id)
                        }
                        className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};


  // =========================================================
  // PHẦN 15 — GIAO DIỆN CHÍNH
  // Chức năng:
  // 1. Khung tổng của module
  // 2. Header
  // 3. Bộ lọc
  // 4. Bảng PC
  // 5. Card mobile
  // 6. Modal thêm/sửa ca
  // 7. Modal lịch sử đổi ca
  // =========================================================

  return (
    <div className="h-full min-h-0 w-full overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* =====================================================
            PHẦN 15.1 — HEADER LỊCH LÀM VIỆC
            Chức năng:
            1. Hiển thị tên module
            2. Chuyển tháng
            3. Tải lại dữ liệu
            4. Tự động xếp lịch
        ===================================================== */}
        <div className="shrink-0 border-b border-slate-100 bg-white p-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700">
                  <CalendarDays size={22} />
                </div>

                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-slate-900">
                    Lịch làm việc
                  </h2>
                  <p className="truncate text-xs text-slate-500">
                    Xếp ca, đổi ca, khóa lịch và xem lịch sử thay đổi
                  </p>
                </div>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
             



<button
  type="button"
  onClick={loadData}
  disabled={loading}
  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
>
  <RefreshCw
    size={15}
    className={loading ? "animate-spin" : ""}
  />
  Tải lại
</button>


<button
  type="button"
  onClick={handleExportScheduleCsv}
  disabled={loading}
  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
  title="Xuất lịch tháng hiện tại ra file CSV mở bằng Excel"
>
  <FileSpreadsheet size={15} />
  File
</button>
              {canManageSchedule && (
  <button
    type="button"
    onClick={handleToggleMonthLock}
    disabled={loading || schedules.length === 0}
    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold shadow-sm disabled:opacity-60 ${
      isMonthLocked
        ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
    }`}
    title={
      isMonthLocked
        ? "Lịch tháng đã khóa - bấm để mở khóa"
        : "Lịch tháng chưa khóa - bấm để khóa"
    }
  >
    {isMonthLocked ? <Lock size={15} /> : <LockOpen size={15} />}
    {isMonthLocked ? "Đã khóa" : "Khóa lịch"}
  </button>
)}

              {canManageSchedule && (
  <button
    type="button"
    onClick={handleQuickAutoFill}
    disabled={loading || isMonthLocked}
    title={
      isMonthLocked
        ? "Lịch đã khóa, không thể tự động xếp"
        : "Tự động xếp lịch"
    }
    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white shadow-md hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-40"
  >
    <Plus size={15} />
    Tự động xếp
  </button>
)}
            </div>
          </div>

          {notice.message && (
            <div className="mt-2">
              <Notice type={notice.type}>{notice.message}</Notice>
            </div>
          )}
        </div>

     
{/* =====================================================
    PHẦN 15.2 — BỘ LỌC + TAB ICON GỌN
    Chức năng:
    1. Bên trái: chọn tháng và trạng thái khóa
    2. Ở giữa: các tab chức năng dạng icon
    3. Bên phải: tìm nhân viên và chọn kiểu hiển thị ca
===================================================== */}
<div className="shrink-0 border-b border-slate-100 bg-slate-50 px-3 py-2">
  <div className="grid grid-cols-1 gap-2 lg:grid-cols-[auto_1fr_auto] lg:items-center">
    {/* 1. BÊN TRÁI — THÁNG */}
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm font-bold text-slate-900">
          Tháng
        </label>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMonthPickerOpen((prev) => !prev)}
            className="inline-flex h-8 min-w-32 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 hover:bg-cyan-50"
            title="Chọn tháng lập lịch"
          >
            <span>
              {pad2(monthDate.getMonth() + 1)}/{monthDate.getFullYear()}
            </span>
            <CalendarDays size={15} className="text-slate-500" />
          </button>

          {monthPickerOpen && (
            <div className="absolute left-0 top-10 z-[9999] w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleChangeYear(-1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                  title="Năm trước"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="text-sm font-bold text-slate-900">
                  {monthDate.getFullYear()}
                </div>

                <button
                  type="button"
                  onClick={() => handleChangeYear(1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                  title="Năm sau"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, index) => {
                  const today = new Date();

                  const isSelected = index === monthDate.getMonth();

                  const isThisMonth =
                    index === today.getMonth() &&
                    monthDate.getFullYear() === today.getFullYear();

                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => handlePickMonth(index)}
                      className={`h-9 rounded-xl border text-xs font-bold ${
                        isSelected
                          ? "border-cyan-700 bg-cyan-700 text-white"
                          : isThisMonth
                          ? "border-cyan-300 bg-cyan-50 text-cyan-800"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-cyan-50"
                      }`}
                      title={`Tháng ${pad2(index + 1)}`}
                    >
                      {pad2(index + 1)}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={handleGoThisMonth}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
                  title="Về tháng hiện tại"
                >
                  <CalendarDays size={15} />
                </button>

                {canManageSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isMonthLocked) {
                        showNotice(
                          "Lịch tháng đã khóa. Hãy mở khóa trước khi xóa lịch.",
                          "error"
                        );
                        return;
                      }

                      setClearConfirmOpen(true);
                    }}
                    disabled={loading || isMonthLocked}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                    title="Clear lịch tháng đang xem"
                  >
                    <Trash2 size={15} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMonthPickerOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-700 text-white hover:bg-cyan-800"
                  title="Đóng"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-0.5 whitespace-nowrap text-xs text-slate-500">
        {filteredEmployees.length} nhân viên · {days.length} ngày ·{" "}
        {isMonthLocked ? "Đã khóa lịch" : "Chưa khóa lịch"}
      </div>
    </div>

    {/* 2. Ở GIỮA — TAB ICON */}
    <div className="flex min-w-0 items-center justify-start gap-1.5 overflow-x-auto lg:justify-center">
      {scheduleTabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeScheduleTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveScheduleTab(tab.id)}
            title={tab.label}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
              isActive
                ? "border-cyan-700 bg-cyan-700 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Icon size={17} />
          </button>
        );
      })}
    </div>

    {/* 3. BÊN PHẢI — TÌM KIẾM + KIỂU HIỂN THỊ */}
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
      <div className="relative">
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Tìm nhân viên..."
          className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-cyan-400 sm:w-64"
        />
      </div>
<div className="flex items-center gap-1.5">
  <button
  type="button"
  onClick={resetEmployeeOrder}
  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-yellow-50"
  title="Đưa thứ tự nhân viên về mặc định"
>
  ↕
</button>
  <button
    type="button"
    onClick={handleExportScheduleImage}
    disabled={loading || !["month", "week"].includes(activeScheduleTab)}
    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
    title="Xuất lịch đang xem thành ảnh PNG"
  >
    <ImageDown size={16} />
  </button>

  <button
    type="button"
    onClick={handleExportScheduleCsv}
    disabled={loading}
    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
    title="Xuất lịch tháng ra file CSV"
  >
    <FileSpreadsheet size={16} />
  </button>
</div>
      <select
        value={scheduleDisplayMode}
        onChange={(e) => setScheduleDisplayMode(e.target.value)}
        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-cyan-400"
        title="Chọn kiểu hiển thị trên lịch"
      >
        <option value="name">Tên ca</option>
        <option value="code">Mã ca</option>
      </select>
    </div>
  </div>
</div>
   
        {/* =====================================================
            PHẦN 15.3 — BẢNG LỊCH TRÊN PC
            Chức năng:
            1. Dòng là nhân viên
            2. Cột là ngày trong tháng
            3. Ô lịch hiển thị ca
            4. Có nút sửa, khóa, xem lịch sử
        ===================================================== */}
        {activeScheduleTab === "month" && (
  <div
    ref={exportAreaRef}
    data-export-area="schedule"
    className="block min-h-0 flex-1 overflow-hidden bg-white"
  >
    <div className="h-full overflow-auto overscroll-contain text-[11px]">
      <table
  className="table-fixed border-separate border-spacing-0 text-[11px]"
  style={{
    width: "100%",
    minWidth: `${168 + days.length * 29 + 44}px`,
  }}
>
              <thead className="sticky top-0 z-20 bg-white">
                <tr>
                  <th className="sticky left-0 z-30 w-[168px] min-w-[168px] max-w-[168px] border-b border-r border-slate-200 bg-white px-2 py-1 text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
  Nhân viên
</th>

                  {days.map((dayItem) => {
  const dutyWarnings = getDayDutyWarning(dayItem.dateKey);
  const hasDutyWarning = dutyWarnings.length > 0;

  return (
    <th
      key={dayItem.dateKey}
      className={`w-[29px] min-w-[29px] max-w-[29px] border-b border-r px-0 py-0.5 text-center ${
        hasDutyWarning
          ? "border-red-400 bg-red-100"
          : dayItem.weekday === 0
          ? "border-slate-200 bg-red-50"
          : dayItem.weekday === 6
          ? "border-slate-200 bg-amber-50"
          : "border-slate-200 bg-white"
      }`}
      title={
        hasDutyWarning
          ? dutyWarnings
              .map((item) => `${item.type}: ${item.names.join(", ")}`)
              .join(" | ")
          : ""
      }
    >
      <div
        className={`text-[9px] font-semibold leading-none ${
          hasDutyWarning ? "text-red-700" : "text-slate-500"
        }`}
      >
        {getWeekdayLabel(dayItem.weekday)}
      </div>

      <div
        className={`text-[10px] font-bold leading-tight ${
          hasDutyWarning ? "text-red-800" : "text-slate-900"
        }`}
      >
        {pad2(dayItem.day)}
      </div>

      {hasDutyWarning && (
        <div className="mx-auto mt-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-red-600 text-[8px] font-black leading-none text-white">
          !
        </div>
      )}
    </th>
  );
})}
    <th className="sticky right-0 z-30 w-11 min-w-11 max-w-11 border-b border-l border-slate-200 bg-cyan-50 px-0.5 py-1 text-center text-[9px] font-bold uppercase tracking-wide text-cyan-700">
  Công
</th>
                </tr>
                        </thead>

              <tbody>
                {filteredEmployees.map((employee, employeeIndex) => {
  const rowBgClass =
    employeeIndex % 2 === 0 ? "bg-white" : "bg-slate-50";

  return (
    <tr
      key={employee.id || employee.employee_code}
      className="group h-7 hover:bg-cyan-50/70"
    >
                   <td
  onDragOver={(event) => handleEmployeeDragOver(event, employee)}
  onDrop={(event) => handleEmployeeDrop(event, employee)}
  className={`sticky left-0 z-10 w-[168px] min-w-[168px] max-w-[168px] border-b border-r border-slate-200 px-1 py-1 align-middle transition-colors ${
    dragEmployeeCode === employee.employee_code
      ? "bg-yellow-300 opacity-70"
      : dragOverEmployeeCode === employee.employee_code
      ? "bg-cyan-100 ring-2 ring-inset ring-cyan-400"
      : getEmployeeStatusLabel(employee)
      ? "bg-slate-100 group-hover:bg-slate-200"
      : `${rowBgClass} group-hover:bg-yellow-200`
  }`}
>
  <button
  type="button"
  draggable={!isMonthLocked}
  onDragStart={(event) => handleEmployeeDragStart(event, employee)}
  onDragEnd={handleEmployeeDragEnd}
  className={`flex w-full flex-col items-start justify-center rounded-lg px-1 py-0.5 text-left ${
    isMonthLocked
      ? "cursor-not-allowed opacity-80"
      : "cursor-grab active:cursor-grabbing hover:bg-yellow-100"
  }`}
  title={
    isMonthLocked
      ? "Lịch đã khóa, không thể di chuyển nhân viên"
      : "Nhấn giữ và kéo lên/xuống để đổi vị trí nhân viên"
  }
>
    <span
  className={`truncate text-[11px] font-bold leading-tight ${
    getEmployeeStatusLabel(employee) ? "text-slate-500" : "text-slate-900"
  }`}
>
  {employee.full_name}
</span>

    {getEmployeeStatusLabel(employee) && (
      <span className="mt-0.5 rounded-full bg-slate-200 px-1.5 py-[1px] text-[9px] font-bold leading-none text-slate-600">
        {getEmployeeStatusLabel(employee)}
      </span>
    )}
  </button>
</td>

                    {days.map((dayItem) => {
                      const schedule = getSchedule(
                        dayItem.dateKey,
                        employee.employee_code
                      );
                      const isHighlightedCell =
  highlightTarget.date === dayItem.dateKey &&
  highlightTarget.employee_code &&
  highlightTarget.employee_code === employee.employee_code;
                      const dutyWarnings = getDayDutyWarning(dayItem.dateKey);
const hasDutyWarning = dutyWarnings.length > 0;



                      return (
                       <td
  id={getScheduleCellDomId(dayItem.dateKey, employee.employee_code)}
  key={`${employee.employee_code}_${dayItem.dateKey}`}
  className={`w-[29px] min-w-[29px] max-w-[29px] border-b border-r p-[1px] align-middle transition-colors ${
  isHighlightedCell
    ? "border-yellow-500 bg-yellow-200 ring-2 ring-inset ring-yellow-500 animate-pulse"
    : dayItem.weekday === 0
    ? "border-slate-200 bg-red-50/40 group-hover:bg-yellow-50"
    : dayItem.weekday === 6
    ? "border-slate-200 bg-amber-50/50 group-hover:bg-yellow-50"
    : `border-slate-200 ${rowBgClass} group-hover:bg-yellow-50`
}`}
 
>
      <div
  className={`flex h-6 min-h-6 items-center justify-center overflow-visible rounded-md border px-0 py-0 ${
    isHighlightedCell
      ? "border-yellow-700 bg-yellow-300 text-slate-950 ring-4 ring-yellow-400 animate-pulse"
      : schedule
      ? ""
      : "border-dashed border-slate-200 bg-white text-slate-400"
  }`}
  style={
    isHighlightedCell
      ? {
          backgroundColor: "#fde047",
          color: "#111827",
          borderColor: "#ca8a04",
          boxShadow: "0 0 0 3px #facc15, 0 0 18px 5px rgba(250, 204, 21, 0.9)",
          transform: "scale(1.12)",
          zIndex: 50,
          position: "relative",
        }
      : schedule
      ? getScheduleStyle(schedule)
      : undefined
  }
>
  {schedule ? (
  <button
    type="button"
    onClick={() => {
  if (isMonthLocked || schedule?.is_locked) {
    openHistoryModal(schedule);
    return;
  }

  if (canManageSchedule) {
    openEditModal({
      workDate: dayItem.dateKey,
      employee,
      schedule,
    });
  } else {
    openHistoryModal(schedule);
  }
}}
    className="flex h-full min-h-5 w-full items-center justify-center overflow-hidden text-center leading-none"
    title={`${schedule.shift_name || ""} - Mã ca: ${schedule.shift_code || ""}`}
  >
    <span
      className="block w-full whitespace-nowrap text-center leading-none"
      style={{
        ...getScheduleTextFitStyle(schedule),
        transformOrigin: "center",
      }}
    >
      {getScheduleDisplayText(schedule)}
    </span>
  </button>
) : (
    <button
      type="button"
      onClick={() =>
  openEditModal({
    workDate: dayItem.dateKey,
    employee,
    schedule: null,
  })
}
disabled={!canManageSchedule || isMonthLocked}
      className="flex h-full min-h-5 w-full items-center justify-center rounded-md text-[9px] font-bold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:text-[10px]"
    >
      +
    </button>
  )}
</div>
                        </td>
                      );
                    })}
                         <td
  className={`sticky right-0 z-10 w-11 min-w-11 max-w-11 border-b border-l border-slate-200 px-0.5 py-1 text-center align-middle transition-colors ${
    employeeIndex % 2 === 0 ? "bg-cyan-50" : "bg-cyan-100/60"
  } group-hover:bg-yellow-100`}
>
  <div className="text-[11px] font-bold text-cyan-800">
   {getEmployeeMonthTotalDisplay(employee.employee_code)}
  </div>
</td>
                  </tr>
  );
})}

                {filteredEmployees.length === 0 && (
                  <tr>
                    <td
  colSpan={days.length + 2}
  className="px-4 py-10 text-center text-sm text-slate-500"
>
                      Không có nhân viên phù hợp bộ lọc.
                    </td>
                  </tr>
                )}
                                          </tbody>
            </table>
          </div>
        </div>
)}

        {/* =====================================================
    PHẦN 15.3.1 — TAB LỊCH TUẦN
    Chức năng:
    1. Hiển thị lịch theo tuần từ Thứ 2 đến Chủ nhật
    2. Mỗi dòng là nhân viên
    3. Mỗi cột là một ngày trong tuần
    4. Dễ xem chi tiết hơn lịch tháng
===================================================== */}
{activeScheduleTab === "week" && (
  <div
    ref={exportAreaRef}
    data-export-area="schedule"
    className="min-h-0 flex-1 overflow-hidden bg-white p-0 sm:p-2 lg:p-3"
  >
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-none sm:rounded-2xl sm:border sm:border-slate-100 sm:shadow-sm">
      <div className="flex shrink-0 flex-col gap-2 border-b border-slate-100 px-3 py-2 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Lịch tuần
          </div>
          <div className="text-xs text-slate-500">
            {weekDays[0]?.dateKey} đến {weekDays[6]?.dateKey}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGoPrevWeek}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft size={14} />
            Tuần trước
          </button>

          <button
            type="button"
            onClick={handleGoThisWeek}
            className="h-8 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Tuần này
          </button>

          <button
            type="button"
            onClick={handleGoNextWeek}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Tuần sau
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        <table
  className="border-separate border-spacing-0 text-[9px] sm:text-xs"
  style={{
    width: "100%",
    minWidth: "390px",
  }}
>
          <thead className="sticky top-0 z-20 bg-white">
            <tr>
              <th className="sticky left-0 z-30 w-[92px] min-w-[92px] max-w-[92px] border-b border-r border-slate-200 bg-white px-1 py-1 text-left text-[8px] font-bold uppercase text-slate-500 sm:w-[140px] sm:min-w-[140px] sm:max-w-[140px] sm:text-[10px] lg:w-[190px] lg:min-w-[190px] lg:max-w-[190px]">
  Nhân viên
</th>

              {weekDays.map((dayItem) => {
  const dutyWarnings = getDayDutyWarning(dayItem.dateKey);
  const hasDutyWarning = dutyWarnings.length > 0;

  return (
    <th
      key={dayItem.dateKey}
      className={`w-[34px] min-w-[34px] max-w-[34px] border-b border-r px-0 py-0.5 text-center sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] lg:w-[82px] lg:min-w-[82px] lg:max-w-[82px] ${
        hasDutyWarning
          ? "border-red-400 bg-red-100"
          : dayItem.weekday === 0
          ? "border-slate-200 bg-red-50"
          : dayItem.weekday === 6
          ? "border-slate-200 bg-amber-50"
          : "border-slate-200 bg-white"
      }`}
      title={
        hasDutyWarning
          ? dutyWarnings
              .map((item) => `${item.type}: ${item.names.join(", ")}`)
              .join(" | ")
          : ""
      }
    >
      <div
        className={`text-[8px] font-bold leading-none sm:text-[10px] ${
          hasDutyWarning ? "text-red-700" : "text-slate-500"
        }`}
      >
        {getWeekdayLabel(dayItem.weekday)}
      </div>

      <div
        className={`mt-0.5 text-[9px] font-black leading-none sm:text-xs ${
          hasDutyWarning ? "text-red-800" : "text-slate-900"
        }`}
      >
        {pad2(dayItem.day)}
      </div>

      <div className="hidden text-[8px] font-semibold leading-none text-slate-400 sm:block">
        /{pad2(dayItem.month)}
      </div>

      {hasDutyWarning && (
        <div className="mx-auto mt-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-red-600 text-[8px] font-black leading-none text-white">
          !
        </div>
      )}
    </th>
  );
})}

             <th className="sticky right-0 z-30 w-[40px] min-w-[40px] max-w-[40px] border-b border-l border-slate-200 bg-cyan-50 px-0.5 py-1 text-center text-[8px] font-bold uppercase text-cyan-700 sm:w-[54px] sm:min-w-[54px] sm:max-w-[54px] sm:text-[10px]">
  Công
</th>
            </tr>
          </thead>

          <tbody>
            {filteredEmployees.map((employee, employeeIndex) => {
  const rowBgClass =
    employeeIndex % 2 === 0 ? "bg-white" : "bg-slate-50/60";

              return (
                <tr key={employee.id || employee.employee_code} className="group">
                 <td
  onDragOver={(event) => handleEmployeeDragOver(event, employee)}
  onDrop={(event) => handleEmployeeDrop(event, employee)}
  className={`sticky left-0 z-10 border-b border-r border-slate-200 px-1 py-1 align-middle transition-colors sm:py-2 ${
    dragEmployeeCode === employee.employee_code
      ? "bg-yellow-300 opacity-70"
      : dragOverEmployeeCode === employee.employee_code
      ? "bg-cyan-100 ring-2 ring-inset ring-cyan-400"
      : getEmployeeStatusLabel(employee)
      ? "bg-slate-100 group-hover:bg-slate-200"
      : `${rowBgClass} group-hover:bg-yellow-200`
  }`}
>
 <button
  type="button"
  draggable={!isMonthLocked}
  onDragStart={(event) => handleEmployeeDragStart(event, employee)}
  onDragEnd={handleEmployeeDragEnd}
  className={`flex w-full flex-col items-start justify-center rounded-lg px-1 py-0.5 text-left ${
    isMonthLocked
      ? "cursor-not-allowed opacity-80"
      : "cursor-grab active:cursor-grabbing hover:bg-yellow-100"
  }`}
  title={
    isMonthLocked
      ? "Lịch đã khóa, không thể di chuyển nhân viên"
      : "Nhấn giữ và kéo lên/xuống để đổi vị trí nhân viên"
  }
>
   <span
  className={`line-clamp-2 text-[9px] font-bold leading-tight sm:text-xs ${
    getEmployeeStatusLabel(employee) ? "text-slate-500" : "text-slate-900"
  }`}
  title={employee.full_name}
>
  {employee.full_name}
</span>

    {getEmployeeStatusLabel(employee) && (
      <span className="mt-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold leading-none text-slate-600">
        {getEmployeeStatusLabel(employee)}
      </span>
    )}
  </button>
</td>

                  {weekDays.map((dayItem) => {
                    const schedule = getSchedule(
                      dayItem.dateKey,
                      employee.employee_code
                    );

                   
                    return (
                      <td
  key={`${employee.employee_code}_${dayItem.dateKey}`}
  className={`w-[34px] min-w-[34px] max-w-[34px] border-b border-r p-[1px] align-middle sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] lg:w-[82px] lg:min-w-[82px] lg:max-w-[82px] ${
    dayItem.weekday === 0
      ? "border-slate-200 bg-red-50/40"
      : dayItem.weekday === 6
      ? "border-slate-200 bg-amber-50/40"
      : "border-slate-200 bg-white"
  }`}
>
                        <div
  className={`flex h-6 min-h-6 items-center justify-center overflow-hidden rounded-md border px-0 py-0 sm:h-7 sm:min-h-7 lg:h-9 lg:min-h-9 ${
    schedule ? "" : "border-dashed border-slate-200 bg-white text-slate-400"
  }`}
  style={schedule ? getScheduleStyle(schedule) : undefined}
>
                          {schedule ? (
  <button
    type="button"
    onClick={() => {
  if (isMonthLocked || schedule?.is_locked) {
    openHistoryModal(schedule);
    return;
  }

  if (canManageSchedule) {
    openEditModal({
      workDate: dayItem.dateKey,
      employee,
      schedule,
    });
  } else {
    openHistoryModal(schedule);
  }
}}
   className="flex min-h-6 w-full items-center justify-center overflow-hidden text-center text-[9px] font-black leading-none sm:min-h-7 sm:text-[11px] lg:min-h-9 lg:text-sm"
    title={`${schedule.shift_name || ""} - Mã ca: ${schedule.shift_code || ""}`}
  >
    {getScheduleDisplayText(schedule)}
  </button>
) : (
                            <button
  type="button"
  onClick={() =>
  openEditModal({
    workDate: dayItem.dateKey,
    employee,
    schedule: null,
  })
}
disabled={!canManageSchedule || isMonthLocked}
  className="flex min-h-6 w-full items-center justify-center rounded-md text-[10px] font-bold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-7 sm:text-xs lg:min-h-9"
>
  +
</button>
                          )}
                        </div>
                      </td>
                    );
                  })}

                  <td
  className={`sticky right-0 z-10 border-b border-l border-slate-200 px-2 py-2 text-center align-middle transition-colors ${
    employeeIndex % 2 === 0 ? "bg-cyan-50" : "bg-cyan-100/60"
  } group-hover:bg-yellow-100`}
>
                    <div className="text-[10px] font-bold text-cyan-800 sm:text-xs">
                      {getEmployeeWeekTotalDisplay(employee.employee_code)}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredEmployees.length === 0 && (
              <tr>
                <td
                  colSpan={weekDays.length + 2}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  Không có nhân viên phù hợp bộ lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
)}
        
{/* =====================================================
    PHẦN 15.3.2 — TAB CẤU HÌNH CA
    Chức năng:
    1. Xem mã ca bệnh viện / mã xuất file
    2. Xem tên ca hiển thị trên lịch
    3. Xem giờ vào, giờ ra để liên kết chấm công
    4. Xem hệ số công
    5. Xem ca thứ 7 riêng
===================================================== */}
{activeScheduleTab === "shifts" && (
  <div className="min-h-0 flex-1 overflow-y-auto p-3">
    <div className="mb-3">
  <DriveFileBox
    moduleKey="schedule"
    recordId={monthKey}
    currentUser={currentUser}
    canUpload={canManageSchedule}
    title="File Drive của lịch tháng này"
  />
</div>
    <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Cấu hình ca
          </div>
          <div className="text-xs text-slate-500">
            Tên ca hiển thị trên lịch, mã ca dùng để xuất file/gán lịch bệnh viện
          </div>
        </div>

        {canManageSchedule && (
          <button
  type="button"
  onClick={openCreateShiftModal}
  className="h-8 rounded-xl bg-cyan-700 px-3 text-xs font-bold text-white hover:bg-cyan-800"
>
  + Thêm ca
</button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-slate-50">
            <tr>
  <th className="w-12 px-3 py-2 text-center text-xs font-bold uppercase text-slate-500">
    STT
  </th>

  <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
    Tên ca
  </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                Mã ca BV
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                Giờ vào
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                Giờ ra
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                Công
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
  Chấm công
</th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                T7 riêng
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
  Qua ngày
</th>
<th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
  Tự xếp
</th>
              <th className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">
                Trạng thái
              </th>
              <th className="px-3 py-2 text-right text-xs font-bold uppercase text-slate-500">
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {shifts.map((shift, index) => (
  <tr
  key={shift.id}
  className={`border-b border-slate-100 ${
    shift.is_active === false ? "bg-slate-50 opacity-70" : "bg-white"
  }`}
>
    <td className="px-3 py-2 text-center text-xs font-black text-slate-500">
  {index + 1}
</td>
                <td className="px-3 py-2">
  <span
    className="inline-flex min-w-12 justify-center rounded-xl border px-2 py-1 text-sm font-black"
    style={{
  backgroundColor: shift.color_bg || "#e0f2fe",
  color: shift.color_text || "#0369a1",
  borderColor: shift.color_border || shift.color_text || "#0369a1",
}}
  >
    {shift.shift_name}
  </span>
</td>

                <td className="px-3 py-2">
                  <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-700">
                    {shift.shift_code}
                  </span>
                </td>

                <td className="px-3 py-2 text-slate-600">
                  {formatTime(shift.start_time) || "--:--"}
                </td>

                <td className="px-3 py-2 text-slate-600">
                  {formatTime(shift.end_time) || "--:--"}
                </td>

                <td className="px-3 py-2 font-bold text-slate-700">
                  {formatWorkTotal(Number(shift.work_unit) || 0)}
                </td>
<td className="px-3 py-2">
  {Number(shift.work_unit) <= 0 || shift.attendance_type === "NONE" ? (
    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">
      Không chấm
    </span>
  ) : shift.attendance_type === "DUTY" ? (
    <span className="rounded-full bg-purple-50 px-2 py-1 text-xs font-bold text-purple-700">
      Trực 
    </span>
  ) : (
    <span className="rounded-full bg-cyan-50 px-2 py-1 text-xs font-bold text-cyan-700">
      Hành chính
    </span>
  )}
</td>

                <td className="px-3 py-2">
                  {shift.is_saturday_shift ? (
                    <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">
                      Có
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">
                      Không
                    </span>
                  )}
                </td>
<td className="px-3 py-2">
  {shift.is_overnight_shift ? (
    <span className="rounded-full bg-purple-50 px-2 py-1 text-xs font-bold text-purple-700">
      Có
    </span>
  ) : (
    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">
      Không
    </span>
  )}
</td>
<td className="px-3 py-2">
  <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700">
    {shift.auto_enabled === false ? "Tắt" : shift.auto_role || "NONE"}
  </span>
</td>

                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-bold ${
                      shift.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {shift.is_active ? "Đang dùng" : "Đã tắt"}
                  </span>
                </td>

                <td className="px-3 py-2 text-right">
  {canManageSchedule ? (
    <div className="flex justify-end gap-1">
      <button
        type="button"
        onClick={() => openEditShiftModal(shift)}
        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-white"
      >
        Sửa
      </button>

      <button
        type="button"
        onClick={() => handleDeleteShift(shift)}
        className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
        title="Xóa hoặc tắt ca"
      >
        Xóa
      </button>
    </div>
  ) : (
    <span className="text-xs text-slate-400">Chỉ xem</span>
  )}
</td>
              </tr>
            ))}

            {shifts.length === 0 && (
              <tr>
                <td
  colSpan={12}
  className="px-4 py-8 text-center text-sm text-slate-500"
>
  Chưa có cấu hình ca.
</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
)}
{/* =====================================================
    PHẦN 15.6 — TAB QUY TẮC XẾP LỊCH
    Chức năng:
    1. Cho người dùng chỉnh quy tắc xếp ca trực tiếp
    2. Lưu quy tắc vào Supabase
    3. PC/mobile dùng chung một bộ quy tắc
===================================================== */}
{activeScheduleTab === "rules" && (
  <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-2 pb-20 sm:p-3">
   <div className="mb-3">
  <DriveFileBox
    moduleKey="schedule"
    recordId={monthKey}
    currentUser={currentUser}
    canUpload={canManageSchedule}
    title="File Drive của lịch tháng này"
  />
</div>
    <div className="mx-auto max-w-6xl space-y-3">
      <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Thiết lập quy tắc tự động xếp ca
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Chọn các ca được phép tự động xếp theo từng nhóm ngày. Mỗi ca có thể cấu hình số lượng tối thiểu và tối đa trong một ngày.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveScheduleRules}
            disabled={loading || !canManageSchedule}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
          >
            <Save size={15} />
            Lưu quy tắc
          </button>
        </div>
      </div>

      {renderScheduleRuleGroup({
        groupKey: "weekday",
        title: "1. Ca áp dụng từ Thứ 2 đến Thứ 6",
        description:
          "Chọn các ca được phép xếp trong ngày hành chính. Với mỗi ca, nhập số lượng nhân viên tối thiểu và tối đa cần có trong một ngày.",
      })}

      {renderScheduleRuleGroup({
        groupKey: "saturday",
        title: "2. Ca áp dụng cho Thứ 7",
        description:
          "Chọn các ca được phép xếp vào Thứ 7. Có thể dùng ca riêng cho Thứ 7 hoặc dùng lại ca ngày thường.",
      })}

      {renderScheduleRuleGroup({
        groupKey: "sunday",
        title: "3. Ca áp dụng cho Chủ nhật",
        description:
          "Chọn các ca bắt buộc hoặc được phép xếp vào Chủ nhật. Ví dụ: T, O/NT, C2.",
      })}


      {renderScheduleRuleGroup({
        groupKey: "last_sunday",
        title: "4. Ca áp dụng cho Chủ nhật cuối tháng",
        description:
          "Dùng cho ngày kiểm kê cuối tháng. Các ca trong nhóm này chỉ áp dụng vào Chủ nhật cuối cùng của tháng.",
      })}

    {renderScheduleRuleGroup({
  groupKey: "holiday",
  title: "5. Ca áp dụng cho ngày lễ / ngày nghỉ đặc biệt",
  description:
    "Chọn các ca được phép xếp vào ngày lễ. Nếu một ngày trùng ngày lễ, hệ thống sẽ ưu tiên dùng nhóm quy tắc này thay cho quy tắc ngày thường, Thứ 7 hoặc Chủ nhật.",
})}

<div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
  <div className="mb-3">
    <div className="text-sm font-bold text-slate-900">
      Danh sách ngày lễ / ngày nghỉ đặc biệt
    </div>
    <div className="mt-1 text-xs text-slate-500">
      Khai báo ngày lễ theo lịch dương hoặc lịch âm. Ví dụ: Giỗ Tổ Hùng Vương chọn lịch âm ngày 10/03.
    </div>
  </div>

  <div className="grid gap-3 lg:grid-cols-3">
    <div>
      <label className="text-xs font-semibold text-slate-600">
        Tên ngày lễ
      </label>
      <input
        value={holidayForm.holiday_name}
        onChange={(e) =>
          setHolidayForm((prev) => ({
            ...prev,
            holiday_name: e.target.value,
          }))
        }
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
        placeholder="Ví dụ: Giỗ Tổ Hùng Vương"
      />
    </div>

    <div>
      <label className="text-xs font-semibold text-slate-600">
        Loại lịch
      </label>
      <select
        value={holidayForm.calendar_type}
        onChange={(e) =>
          setHolidayForm((prev) => ({
            ...prev,
            calendar_type: e.target.value,
          }))
        }
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-400"
      >
        <option value="SOLAR">Lịch dương</option>
        <option value="LUNAR">Lịch âm</option>
      </select>
    </div>

    {holidayForm.calendar_type === "SOLAR" ? (
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-semibold text-slate-600">
            Ngày dương
          </label>
          <input
            type="number"
            min="1"
            max="31"
            value={holidayForm.solar_day}
            onChange={(e) =>
              setHolidayForm((prev) => ({
                ...prev,
                solar_day: e.target.value,
              }))
            }
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
            placeholder="01"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600">
            Tháng dương
          </label>
          <input
            type="number"
            min="1"
            max="12"
            value={holidayForm.solar_month}
            onChange={(e) =>
              setHolidayForm((prev) => ({
                ...prev,
                solar_month: e.target.value,
              }))
            }
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
            placeholder="01"
          />
        </div>
      </div>
    ) : (
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-semibold text-slate-600">
            Ngày âm
          </label>
          <input
            type="number"
            min="1"
            max="30"
            value={holidayForm.lunar_day}
            onChange={(e) =>
              setHolidayForm((prev) => ({
                ...prev,
                lunar_day: e.target.value,
              }))
            }
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
            placeholder="10"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600">
            Tháng âm
          </label>
          <input
            type="number"
            min="1"
            max="12"
            value={holidayForm.lunar_month}
            onChange={(e) =>
              setHolidayForm((prev) => ({
                ...prev,
                lunar_month: e.target.value,
              }))
            }
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
            placeholder="3"
          />
        </div>
      </div>
    )}
  </div>

  {holidayForm.calendar_type === "LUNAR" && (
    <label className="mt-3 flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-xs font-semibold text-slate-700">
      <input
        type="checkbox"
        checked={holidayForm.lunar_is_leap_month}
        onChange={(e) =>
          setHolidayForm((prev) => ({
            ...prev,
            lunar_is_leap_month: e.target.checked,
          }))
        }
      />
      Là tháng âm nhuận
    </label>
  )}

  <div className="mt-3 flex justify-end">
    <button
      type="button"
      onClick={handleSaveHoliday}
      disabled={loading || !canManageSchedule}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-cyan-700 px-4 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
    >
      <Plus size={15} />
      Thêm ngày lễ
    </button>
  </div>

  <div className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100">
    {holidays.length === 0 ? (
      <div className="bg-slate-50 px-3 py-4 text-center text-xs font-semibold text-slate-500">
        Chưa có ngày lễ nào.
      </div>
    ) : (
      holidays.map((holiday) => (
        <div
          key={holiday.id}
          className="flex items-center justify-between gap-3 bg-white px-3 py-2"
        >
          <div>
            <div className="text-sm font-bold text-slate-900">
              {holiday.holiday_name}
            </div>
            <div className="text-xs text-slate-500">
              {holiday.calendar_type === "LUNAR"
                ? `Lịch âm: ${pad2(holiday.lunar_day)}/${pad2(holiday.lunar_month)}${
                    holiday.lunar_is_leap_month ? " nhuận" : ""
                  }`
                : `Lịch dương: ${pad2(holiday.solar_day)}/${pad2(holiday.solar_month)}`}
            </div>
          </div>

          {canManageSchedule && (
            <button
              type="button"
              onClick={() => handleDeleteHoliday(holiday)}
              className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              Xóa
            </button>
          )}
        </div>
      ))
    )}
  </div>
</div>

      <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 text-sm font-bold text-slate-900">
          6. Quy tắc tổng công và nghỉ
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Công chuẩn/người/tháng
            </label>
            <input
              type="number"
              step="0.5"
              value={scheduleRules.target_work}
              onChange={(e) =>
                setScheduleRules((prev) => ({
                  ...prev,
                  target_work: e.target.value,
                }))
              }
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
              placeholder="Ví dụ: 26"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Số ngày nghỉ liên tiếp tối đa
            </label>
            <input
              type="number"
              value={scheduleRules.max_consecutive_off_days}
              onChange={(e) =>
                setScheduleRules((prev) => ({
                  ...prev,
                  max_consecutive_off_days: e.target.value,
                }))
              }
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
              placeholder="Ví dụ: 2"
            />
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        <label className="text-xs font-semibold text-slate-600">
          Ghi chú quy tắc
        </label>
        <textarea
          value={scheduleRules.note}
          onChange={(e) =>
            setScheduleRules((prev) => ({
              ...prev,
              note: e.target.value,
            }))
          }
          rows={3}
          className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-400"
          placeholder="Ví dụ: Chủ nhật tối thiểu T, O/NT, C2; Chủ nhật cuối tháng kiểm kê..."
        />
      </div>
    </div>
  </div>
)}
      </div>

      {/* =====================================================
    PHẦN 15.8 — MODAL XÁC NHẬN CLEAR LỊCH
    Chức năng:
    1. Xác nhận xóa lịch trong app
    2. Không dùng window.confirm ngoài trình duyệt
    3. Clear toàn bộ lịch tháng đang xem
===================================================== */}
{clearConfirmOpen && (
  <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="text-base font-bold text-slate-900">
          Xác nhận clear lịch
        </div>
        <div className="mt-1 text-sm text-slate-600">
          Bạn có chắc muốn xóa toàn bộ lịch tháng{" "}
          <span className="font-bold text-red-700">
            {pad2(monthDate.getMonth() + 1)}/{monthDate.getFullYear()}
          </span>{" "}
          không?
        </div>
        <div className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          Thao tác này sẽ xóa lịch và lịch sử liên quan của tháng đang xem.
        </div>
      </div>

      <div className="flex justify-end gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setClearConfirmOpen(false)}
          className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200"
        >
          Hủy
        </button>

        <button
          type="button"
          onClick={handleClearMonthSchedules}
          disabled={loading}
          className="h-9 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {loading ? "Đang xóa..." : "Clear lịch"}
        </button>
      </div>
    </div>
  </div>
)}
{/* =====================================================
    PHẦN 15.8.1 — MODAL XÁC NHẬN XÓA CA 1 Ô LỊCH
    Chức năng:
    1. Xác nhận xóa ca trong app
    2. Không dùng window.confirm ngoài trình duyệt
    3. Xóa ca của 1 nhân viên tại 1 ngày
===================================================== */}
{deleteScheduleConfirmOpen && (
  <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="text-base font-bold text-slate-900">
          Xác nhận xóa ca
        </div>

        <div className="mt-2 text-sm text-slate-600">
          Bạn có chắc muốn xóa ca{" "}
          <span className="font-bold text-red-700">
            {editModal.schedule?.shift_name || ""}
          </span>{" "}
          của{" "}
          <span className="font-bold text-slate-900">
            {editModal.employee?.full_name || editModal.schedule?.employee_name || ""}
          </span>{" "}
          ngày{" "}
          <span className="font-bold text-slate-900">
            {editModal.workDate || editModal.schedule?.work_date || ""}
          </span>
          ?
        </div>

        <div className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          Thao tác này chỉ xóa ca của ô lịch đang chọn, không xóa nhân viên và không xóa cấu hình ca.
        </div>
      </div>

      <div className="flex justify-end gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setDeleteScheduleConfirmOpen(false)}
          className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200"
        >
          Hủy
        </button>

        <button
          type="button"
          onClick={handleDeleteSchedule}
          disabled={loading}
          className="h-9 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {loading ? "Đang xóa..." : "Xóa ca"}
        </button>
      </div>
    </div>
  </div>
)}
      {/* =====================================================
    PHẦN 15.9 — MODAL THÊM / SỬA CẤU HÌNH CA
    Chức năng:
    1. Nhập tên ca hiển thị trên lịch
    2. Nhập mã ca BV/mã xuất file
    3. Nhập giờ vào/giờ ra để liên kết chấm công
    4. Tích chọn ca thứ 7 riêng
===================================================== */}
{shiftModal.open && (
  <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 px-3 py-[1cm]">
    <div className="flex max-h-[calc(100vh-2cm)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <div className="text-base font-bold text-slate-900">
            {shiftModal.mode === "create" ? "Thêm cấu hình ca" : "Sửa cấu hình ca"}
          </div>
          <div className="text-xs text-slate-500">
            Tên ca hiển thị trên lịch, mã ca dùng để xuất file/gán lịch bệnh viện
          </div>
        </div>

        <button
          type="button"
          onClick={closeShiftModal}
          className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSaveShift} className="flex min-h-0 flex-1 flex-col">
  <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
    <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
  {/* 1. Tên ca */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Tên ca hiển thị trên lịch
    </label>
    <input
      value={shiftForm.shift_name}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          shift_name: e.target.value,
        }))
      }
      placeholder="Ví dụ: T, O/NT, C1, C2, NP, ĐH, TS"
      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-cyan-400"
    />
  </div>

  {/* 2. Mã ca */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Mã ca BV / mã xuất file
    </label>
    <input
      value={shiftForm.shift_code}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          shift_code: e.target.value,
        }))
      }
      placeholder="Ví dụ: CA138"
      className="h-9 w-full rounded-xl border border-slate-200 px-3 font-mono text-sm font-bold outline-none focus:border-cyan-400"
    />
  </div>

  {/* 3. Giờ vào */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Giờ vào
    </label>
    <Time24Input
  value={shiftForm.start_time}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      start_time: value,
    }))
  }
/>
  </div>

 {/* 4. Giờ ra */}
<div>
  <label className="mb-1 block text-xs font-semibold text-slate-600">
    Giờ ra
  </label>
  <Time24Input
  value={shiftForm.end_time}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      end_time: value,
    }))
  }
/>
</div>

{/* Cấu hình khoảng chấm công theo ca */}
<div className="sm:col-span-2 rounded-2xl border border-cyan-100 bg-cyan-50/60 p-3">
  <div className="mb-1 text-sm font-bold text-cyan-900">
    Khoảng chấm công theo ca
  </div>

  <div className="mb-3 text-xs font-semibold text-cyan-800">
    Người dùng có thể quét nhiều lần. Hệ thống lưu toàn bộ lịch sử, mỗi khoảng lấy lần hợp lệ đầu tiên; các mốc ghi nhận hợp lệ phải cách nhau tối thiểu theo số phút cấu hình.
  </div>

  <div className="grid gap-3 sm:grid-cols-4">
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600">
        Loại chấm công
      </label>
      <select
        value={Number(shiftForm.work_unit) <= 0 ? "NONE" : shiftForm.attendance_type}
        disabled={Number(shiftForm.work_unit) <= 0}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            attendance_type: e.target.value,
          }))
        }
        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-400 disabled:bg-slate-100"
      >
        <option value="ADMINISTRATIVE">Hành chính</option>
        <option value="DUTY">Trực</option>
        <option value="NONE">Không chấm</option>
      </select>
    </div>

    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600">
        Dung sai phút
      </label>
      <input
        type="number"
        min="0"
        value={shiftForm.attendance_grace_minutes}
        disabled={Number(shiftForm.work_unit) <= 0}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            attendance_grace_minutes: e.target.value,
          }))
        }
        className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400 disabled:bg-slate-100"
      />
    </div>
<div>
  <label className="mb-1 block text-xs font-semibold text-slate-600">
    Cách nhau tối thiểu
  </label>
  <input
    type="number"
    min="1"
    value={shiftForm.min_punch_gap_minutes}
    disabled={Number(shiftForm.work_unit) <= 0}
    onChange={(e) =>
      setShiftForm((prev) => ({
        ...prev,
        min_punch_gap_minutes: e.target.value,
      }))
    }
    className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400 disabled:bg-slate-100"
  />
  <div className="mt-1 text-[10px] font-semibold text-slate-500">
    Mặc định 5 phút
  </div>
</div>
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600">
        Phút yêu cầu
      </label>
      <input
        type="number"
        min="0"
        placeholder="Trống = tự tính"
        value={shiftForm.attendance_required_minutes}
        disabled={Number(shiftForm.work_unit) <= 0}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            attendance_required_minutes: e.target.value,
          }))
        }
        className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400 disabled:bg-slate-100"
      />
    </div>
  </div>


  <div className="mt-3 grid gap-3 sm:grid-cols-2">
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="mb-2 text-xs font-black uppercase text-slate-500">
        {shiftForm.attendance_type === "DUTY" ? "Vào trực" : "Vào 1"}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Từ
          </label>
          <Time24Input
  value={shiftForm.in_1_window_start}
  disabled={Number(shiftForm.work_unit) <= 0}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      in_1_window_start: value,
    }))
  }
/>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Đến
          </label>
          <Time24Input
  value={shiftForm.in_1_window_end}
  disabled={Number(shiftForm.work_unit) <= 0}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      in_1_window_end: value,
    }))
  }
/>
        </div>
      </div>
    </div>

    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="mb-2 text-xs font-black uppercase text-slate-500">
        {shiftForm.attendance_type === "DUTY" ? "Ra trực" : "Ra 1"}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Từ
          </label>
          <Time24Input
  value={shiftForm.out_1_window_start}
  disabled={Number(shiftForm.work_unit) <= 0}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      out_1_window_start: value,
    }))
  }
/>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Đến
          </label>
          <Time24Input
  value={shiftForm.out_1_window_end}
  disabled={Number(shiftForm.work_unit) <= 0}
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      out_1_window_end: value,
    }))
  }
/>
        </div>
      </div>
    </div>

    {shiftForm.attendance_type !== "DUTY" && (
      <>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <div className="mb-2 text-xs font-black uppercase text-slate-500">
            Vào 2
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Từ
              </label>
             <Time24Input
  value={shiftForm.in_2_window_start}
  disabled={
    Number(shiftForm.work_unit) <= 0 ||
    shiftForm.attendance_type !== "ADMINISTRATIVE"
  }
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      in_2_window_start: value,
    }))
  }
/>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Đến
              </label>
              <Time24Input
  value={shiftForm.in_2_window_end}
  disabled={
    Number(shiftForm.work_unit) <= 0 ||
    shiftForm.attendance_type !== "ADMINISTRATIVE"
  }
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      in_2_window_end: value,
    }))
  }
/>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <div className="mb-2 text-xs font-black uppercase text-slate-500">
            Ra 2
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Từ
              </label>
              <Time24Input
  value={shiftForm.out_2_window_start}
  disabled={
    Number(shiftForm.work_unit) <= 0 ||
    shiftForm.attendance_type !== "ADMINISTRATIVE"
  }
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      out_2_window_start: value,
    }))
  }
/>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Đến
              </label>
              <Time24Input
  value={shiftForm.out_2_window_end}
  disabled={
    Number(shiftForm.work_unit) <= 0 ||
    shiftForm.attendance_type !== "ADMINISTRATIVE"
  }
  onChange={(value) =>
    setShiftForm((prev) => ({
      ...prev,
      out_2_window_end: value,
    }))
  }
/>
            </div>
          </div>
        </div>
      </>
    )}
  </div>

  <div className="mt-3 rounded-xl border border-cyan-100 bg-white px-3 py-2 text-xs font-semibold text-cyan-800">
    {Number(shiftForm.work_unit) <= 0 ? (
      <span>Ca này có công = 0 nên không cần chấm công.</span>
    ) : shiftForm.attendance_type === "DUTY" ? (
      <span>Máy trực: lưu mọi lần quét, lấy lần hợp lệ đầu tiên trong khoảng vào trực và ra trực.</span>
    ) : (
      <span>Máy hành chính: lưu mọi lần quét, mỗi khoảng lấy lần hợp lệ đầu tiên; không tính giờ nghỉ trưa.</span>
    )}
  </div>
</div>

{/* 5. Hệ số công */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Hệ số công
    </label>
    <input
      type="number"
      min="0"
      step="0.5"
      value={shiftForm.work_unit}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          work_unit: e.target.value,
        }))
      }
      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
    />
  </div>

  {/* 6. Thứ tự hiển thị */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Thứ tự hiển thị
    </label>
    <input
  type="number"
  min="1"
  value={shiftForm.sort_order}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          sort_order: e.target.value,
        }))
      }
      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
    />
  </div>

  {/* 7. Vai trò tự xếp */}
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      Vai trò tự xếp lịch
    </label>

    <select
      value={shiftForm.auto_role || "NONE"}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          auto_role: e.target.value,
        }))
      }
      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-400"
    >
      <option value="NONE">Không dùng tự xếp</option>
      <option value="DAILY_T">Ca T mỗi ngày, đi kèm O/NT</option>
      <option value="DAILY_ONT">Ca O/NT mỗi ngày, đi kèm T</option>
      <option value="WEEKDAY_C1">Ca 1 ngày thường</option>
      <option value="WEEKDAY_C2">Ca 2 ngày thường</option>
      <option value="SATURDAY_C1">Ca 1 thứ 7</option>
      <option value="SATURDAY_C2">Ca 2 thứ 7</option>
      <option value="INVENTORY">Ca kiểm kê cuối tháng</option>
    </select>
  </div>

  {/* 8. Dùng trong tự động xếp */}
  <label className="mt-5 flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700">
    <input
      type="checkbox"
      checked={shiftForm.auto_enabled}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          auto_enabled: e.target.checked,
        }))
      }
    />
    Dùng trong tự động xếp
  </label>

  {/* 9. Màu hiển thị ca */}
  {/* 9. Màu hiển thị ca */}
<div className="sm:col-span-2">
  <label className="mb-1 block text-xs font-semibold text-slate-600">
    Màu hiển thị ca
  </label>

  <div className="flex flex-wrap items-center gap-2">
    {/* Màu nền */}
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
      <span className="text-xs font-semibold text-slate-500">Nền</span>
      <input
        type="color"
        value={shiftForm.color_bg || "#e0f2fe"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_bg: e.target.value,
          }))
        }
        className="h-7 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
      />
      <input
        value={shiftForm.color_bg || "#e0f2fe"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_bg: e.target.value,
          }))
        }
        className="h-7 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs outline-none focus:border-cyan-400"
      />
    </div>

    {/* Màu chữ */}
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
      <span className="text-xs font-semibold text-slate-500">Chữ</span>
      <input
        type="color"
        value={shiftForm.color_text || "#0369a1"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_text: e.target.value,
          }))
        }
        className="h-7 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
      />
      <input
        value={shiftForm.color_text || "#0369a1"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_text: e.target.value,
          }))
        }
        className="h-7 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs outline-none focus:border-cyan-400"
      />
    </div>

    {/* Màu viền */}
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
      <span className="text-xs font-semibold text-slate-500">Viền</span>
      <input
        type="color"
        value={shiftForm.color_border || "#0369a1"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_border: e.target.value,
          }))
        }
        className="h-7 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
      />
      <input
        value={shiftForm.color_border || "#0369a1"}
        onChange={(e) =>
          setShiftForm((prev) => ({
            ...prev,
            color_border: e.target.value,
          }))
        }
        className="h-7 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs outline-none focus:border-cyan-400"
      />
    </div>

    {/* Xem trước */}
    <div
      className="inline-flex h-8 min-w-24 items-center justify-center rounded-xl border px-3 text-xs font-black"
      style={{
        backgroundColor: shiftForm.color_bg || "#e0f2fe",
        color: shiftForm.color_text || "#0369a1",
        borderColor:
          shiftForm.color_border || shiftForm.color_text || "#0369a1",
      }}
    >
      {shiftForm.shift_name || "Xem trước"}
    </div>
  </div>
</div>
</div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Ghi chú
          </label>
          <input
            value={shiftForm.note}
            onChange={(e) =>
              setShiftForm((prev) => ({
                ...prev,
                note: e.target.value,
              }))
            }
            placeholder="Ví dụ: mã dùng cho file hoán đổi lịch bệnh viện..."
            className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
    <input
      type="checkbox"
      checked={shiftForm.is_saturday_shift}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          is_saturday_shift: e.target.checked,
        }))
      }
    />
    Ca thứ 7 riêng
  </label>

  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
    <input
      type="checkbox"
      checked={shiftForm.is_overnight_shift}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          is_overnight_shift: e.target.checked,
        }))
      }
    />
    Qua ngày hôm sau
  </label>

  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
    <input
      type="checkbox"
      checked={shiftForm.is_active}
      onChange={(e) =>
        setShiftForm((prev) => ({
          ...prev,
          is_active: e.target.checked,
        }))
      }
    />
    Đang sử dụng
  </label>
</div>

            </div>
  </div>

  <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-4 py-3">
          <button
            type="button"
            onClick={closeShiftModal}
            className="inline-flex h-9 items-center rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Hủy
          </button>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-60"
          >
            <Save size={16} />
            {loading ? "Đang lưu..." : "Lưu ca"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

 
      {/* =====================================================
          PHẦN 16 — MODAL THÊM / SỬA CA
          Chức năng:
          1. Chọn ca làm việc
          2. Nhập ghi chú
          3. Nhập lý do đổi ca
          4. Lưu vào work_schedules
      ===================================================== */}
      {editModal.open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <div className="text-base font-bold text-slate-900">
                  {editModal.mode === "create" ? "Thêm ca" : "Sửa ca"}
                </div>
                <div className="text-xs text-slate-500">
                  {editModal.employee?.full_name} · {editModal.workDate}
                </div>
              </div>

              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-4 p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ca làm việc
                </label>

                <select
  value={editModal.shiftId}
  onChange={(e) =>
    setEditModal((prev) => ({
      ...prev,
      shiftId: e.target.value,
    }))
  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-400"
                >
                  <option value="">Chọn ca</option>
                  {shifts
  .filter((shift) => shift.is_active !== false)
  .map((shift) => (
  <option key={shift.id} value={shift.id}>
    {shift.shift_name}
    {shift.shift_code ? ` - ${shift.shift_code}` : ""}
                      {shift.start_time || shift.end_time
                        ? ` (${formatTime(shift.start_time)} - ${formatTime(
                            shift.end_time
                          )})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ghi chú
                </label>

                <input
                  value={editModal.note}
                  onChange={(e) =>
                    setEditModal((prev) => ({
                      ...prev,
                      note: e.target.value,
                    }))
                  }
                  placeholder="Ví dụ: đổi theo phân công khoa..."
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Lý do đổi ca
                </label>

                <textarea
                  value={editModal.reason}
                  onChange={(e) =>
                    setEditModal((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                  placeholder="Nhập lý do nếu là sửa/đổi ca..."
                  rows={3}
                  className="w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex justify-between gap-2 border-t border-slate-100 pt-4">
  <div>
    {editModal.mode === "update" && editModal.schedule?.id && (
      <button
        type="button"
        onClick={() => setDeleteScheduleConfirmOpen(true)}
        disabled={loading || isMonthLocked || editModal.schedule?.is_locked}
        className="inline-flex h-9 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Trash2 size={16} />
        Xóa ca
      </button>
    )}
  </div>

  <div className="flex gap-2">
    <button
      type="button"
      onClick={closeEditModal}
      className="inline-flex h-9 items-center rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200"
    >
      Hủy
    </button>

    <button
      type="submit"
      disabled={loading}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-60"
    >
      <Save size={16} />
      {loading ? "Đang lưu..." : "Lưu lịch"}
    </button>
  </div>
</div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================
          PHẦN 17 — MODAL LỊCH SỬ ĐỔI CA
          Chức năng:
          1. Xem ca cũ
          2. Xem ca mới
          3. Xem người cập nhật
          4. Xem thời gian và lý do đổi ca
      ===================================================== */}
      {historyModal.open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <div className="text-base font-bold text-slate-900">
                  Lịch sử đổi ca
                </div>
                <div className="text-xs text-slate-500">
                  {historyModal.schedule?.employee_name} ·{" "}
                  {historyModal.schedule?.work_date}
                </div>
              </div>

              <button
                type="button"
                onClick={closeHistoryModal}
                className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {historyModal.logs.length > 0 ? (
                <div className="space-y-3">
                  {historyModal.logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {log.old_shift_code || "Chưa có"} →{" "}
                            {log.new_shift_code || "Chưa có"}
                          </div>
                          <div className="text-sm text-slate-600">
                            {log.old_shift_name || "Chưa có ca"} →{" "}
                            {log.new_shift_name || "Chưa có ca"}
                          </div>
                        </div>

                        <div className="text-xs text-slate-500">
                          {formatDateTime(log.changed_at)}
                        </div>
                      </div>

                      {log.reason && (
                        <div className="mt-2 rounded-xl bg-white px-3 py-2 text-sm text-slate-700">
                          Lý do: {log.reason}
                        </div>
                      )}

                      <div className="mt-2 text-xs text-slate-500">
                        Người cập nhật: {log.changed_by_username || "Không rõ"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  Chưa có lịch sử thay đổi.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}