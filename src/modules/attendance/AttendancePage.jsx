// =========================================================
// FILE: src/modules/attendance/AttendancePage.jsx
// MODULE: CHẤM CÔNG
// Component: AttendancePage
// Mục đích:
// 1. Nhân viên bấm chấm công trong app
// 2. Liên kết với lịch làm việc work_schedules
// 3. Không có lịch vẫn cho chấm nhưng không tính công
// 4. Có lịch sử, giải trình công, xuất file
// =========================================================

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  History,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldAlert,
  Timer,
} from "lucide-react";

import { supabase } from "../../services/supabaseClient";

// =========================================================
// PHẦN 1 — HÀM TIỆN ÍCH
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

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
};

const formatTime = (value) => {
  if (!value) return "--:--:--";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--:--:--";

  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
};

const formatLiveTime = (date) => {
  if (!date) return "--:--:--";

  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const formatLiveDate = (date) => {
  if (!date) return "";

  return date.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const formatMinutesToHourText = (minutes) => {
  const value = Number(minutes) || 0;
  const hours = Math.floor(value / 60);
  const mins = value % 60;

  if (hours <= 0) return `${mins} phút`;
  if (mins <= 0) return `${hours} giờ`;

  return `${hours} giờ ${mins} phút`;
};

const formatWorkTotal = (value) => {
  const number = Number(value) || 0;

  return Number.isInteger(number)
    ? String(number)
    : String(number).replace(".", ",");
};
const getAttendanceTypeLabel = (attendanceType) => {
  if (attendanceType === "DUTY") return "Chấm trực";
  return "Chấm hành chính";
};

const getAttendanceTypeRequiredCount = (attendanceType) => {
  if (attendanceType === "DUTY") return 2;
  return 4;
};
const getPunchLabel = (punchType, attendanceType = "ADMINISTRATIVE") => {
  if (attendanceType === "DUTY") {
    const dutyLabels = {
      IN_1: "Vào trực",
      OUT_1: "Ra trực",
      IN_2: "Vào 2",
      OUT_2: "Ra 2",
    };

    return dutyLabels[punchType] || punchType;
  }

  const labels = {
    IN_1: "Vào sáng",
    OUT_1: "Ra sáng",
    IN_2: "Vào chiều",
    OUT_2: "Ra chiều",
  };

  return labels[punchType] || punchType;
};

const getPunchTypesByRequiredCount = (requiredCount, hasSchedule) => {
  if (!hasSchedule) {
    return ["IN_1", "OUT_1", "IN_2", "OUT_2"];
  }

  if (requiredCount === 2) {
    return ["IN_1", "OUT_1"];
  }

  if (requiredCount === 4) {
    return ["IN_1", "OUT_1", "IN_2", "OUT_2"];
  }

  return [];
};
const parseTimeToMinutes = (timeText) => {
  if (!timeText) return null;

  const [hour, minute] = String(timeText).slice(0, 5).split(":").map(Number);

  if (Number.isNaN(hour) || Number.isNaN(minute)) return null;

  return hour * 60 + minute;
};

const getRequiredMinutesFromShift = (shift) => {
  if (!shift) return 0;

  // Nếu cấu hình ca có nhập phút yêu cầu thì ưu tiên dùng số này.
  // Ví dụ 24 giờ = 1440 phút.
  if (Number(shift.attendance_required_minutes) > 0) {
    return Number(shift.attendance_required_minutes);
  }

  const startMinutes = parseTimeToMinutes(shift.start_time);
  const endMinutes = parseTimeToMinutes(shift.end_time);

  if (startMinutes === null || endMinutes === null) return 0;

  let diff = endMinutes - startMinutes;

  // Nếu tích "Qua ngày hôm sau" thì giờ ra thuộc ngày hôm sau.
  // Ví dụ 17:00 -> 07:00 = 14 giờ.
  // Ví dụ 07:30 -> 07:30 = 24 giờ.
  if (shift.is_overnight_shift === true) {
    diff += 24 * 60;
  }

  // Nếu không tích qua ngày nhưng giờ ra nhỏ hơn giờ vào,
  // vẫn xử lý an toàn như ca qua đêm.
  if (diff < 0) {
    diff += 24 * 60;
  }

  return Math.max(0, diff);
};

const getMinutesBetweenPunches = (startValue, endValue) => {
  if (!startValue || !endValue) return 0;

  const start = new Date(startValue);
  const end = new Date(endValue);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;

  let diff = Math.floor((end.getTime() - start.getTime()) / 60000);

  // Nếu dữ liệu ra trực đang lưu cùng ngày nên nhỏ hơn giờ vào,
  // xử lý an toàn bằng cách cộng 24 giờ.
  if (diff < 0) {
    diff += 24 * 60;
  }

  return Math.max(0, diff);
};

const calculateWorkedMinutes = (logs, requiredCount) => {
  const logMap = new Map(
    (logs || []).map((item) => [item.punch_type, item.punch_time])
  );

  if (requiredCount === 2) {
    return getMinutesBetweenPunches(logMap.get("IN_1"), logMap.get("OUT_1"));
  }

  if (requiredCount === 4) {
    return (
      getMinutesBetweenPunches(logMap.get("IN_1"), logMap.get("OUT_1")) +
      getMinutesBetweenPunches(logMap.get("IN_2"), logMap.get("OUT_2"))
    );
  }

  return 0;
};

const getStatusInfo = (status) => {
  if (status === "OK") {
    return {
      label: "Đủ chấm công",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  }

  if (status === "NO_SCHEDULE") {
    return {
      label: "Chấm ngoài lịch",
      className: "border-amber-200 bg-amber-50 text-amber-700",
    };
  }

  if (status === "ABSENT") {
    return {
      label: "Có lịch chưa chấm",
      className: "border-red-200 bg-red-50 text-red-700",
    };
  }

  if (status === "MISSING_PUNCH") {
    return {
      label: "Thiếu lượt chấm",
      className: "border-orange-200 bg-orange-50 text-orange-700",
    };
  }

  if (status === "APPROVED_EXPLANATION") {
    return {
      label: "Đã duyệt giải trình",
      className: "border-cyan-200 bg-cyan-50 text-cyan-700",
    };
  }

  if (status === "NOT_ENOUGH_HOURS") {
  return {
    label: "Chưa đủ giờ",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  };
}

return {
  label: "Cần giải trình",
  className: "border-slate-200 bg-slate-50 text-slate-700",
};
};

const escapeCsvCell = (value) => {
  const text = String(value ?? "");

  return `"${text.replaceAll('"', '""')}"`;
};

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

function Notice({ type = "success", children }) {
  const cls =
    type === "error"
      ? "border-red-200 bg-red-50 text-red-700"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return <div className={`rounded-xl border px-3 py-2 text-xs ${cls}`}>{children}</div>;
}

// =========================================================
// PHẦN 2 — COMPONENT CHÍNH
// =========================================================

export default function AttendancePage({ currentUser }) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const monthKey = useMemo(() => getMonthKey(new Date()), []);

  const employee = currentUser?.employees || {};
  const role = currentUser?.roles || {};

  const isAdmin = role.role_code === "ADMIN";

  const currentEmployeeCode =
    employee.employee_code || currentUser?.employee_code || currentUser?.username || "";

  const currentEmployeeName =
    employee.full_name ||
    currentUser?.full_name ||
    currentUser?.display_name ||
    currentUser?.username ||
    "";

  const currentDepartmentName =
    employee.department_name ||
    employee.department ||
    currentUser?.department_name ||
    "Khoa Dược";

  const [activeTab, setActiveTab] = useState("punch");
  const [loading, setLoading] = useState(false);
  const [activeAttendanceType, setActiveAttendanceType] = useState("ADMINISTRATIVE");
  const [now, setNow] = useState(() => new Date());

  const [todaySchedule, setTodaySchedule] = useState(null);
  const [todayShift, setTodayShift] = useState(null);
  const [todayLogs, setTodayLogs] = useState([]);
  const [todayResult, setTodayResult] = useState(null);

  const [monthResults, setMonthResults] = useState([]);
  const [explanations, setExplanations] = useState([]);
  const [reviewExplanations, setReviewExplanations] = useState([]);

const [reviewModal, setReviewModal] = useState({
  open: false,
  explanation: null,
  approved_counted_work: "",
  approved_apply_work_date: "",
  approved_note: "",
});

  const [explanationForm, setExplanationForm] = useState({
  work_date: todayKey,
  schedule_id: null,
  result_id: null,
  attendance_type: "ADMINISTRATIVE",

  requested_counted_work: "",
  reason_type: "FORGOT_PUNCH",
  reason_text: "",
});

  const [notice, setNotice] = useState({
    type: "",
    message: "",
  });

  const showNotice = (message, type = "success") => {
    setNotice({ message, type });

    window.setTimeout(() => {
      setNotice({ message: "", type: "" });
    }, 3500);
  };

  // =========================================================
  // PHẦN 3 — TÍNH TRẠNG THÁI HÔM NAY
  // =========================================================

  const hasSchedule = Boolean(todaySchedule);
const scheduleAttendanceType =
  todayShift?.attendance_type || "ADMINISTRATIVE";

// Có lịch đúng với máy chấm công đang chọn hay không
const activeHasSchedule =
  Boolean(todaySchedule) && scheduleAttendanceType === activeAttendanceType;

// Nếu lịch hôm nay là ca trực nhưng đang chọn máy hành chính
// thì hành chính vẫn chấm được nhưng coi là ngoài lịch, không tự tính công.
const activeShift = activeHasSchedule ? todayShift : null;
const activeSchedule = activeHasSchedule ? todaySchedule : null;
  const requiredCount = useMemo(() => {
  // Không có lịch đúng loại thì vẫn cho chấm:
  // - Máy trực: 2 lần
  // - Máy hành chính: 4 lần
  // Nhưng không tính công tự động.
  if (!activeHasSchedule) {
    return getAttendanceTypeRequiredCount(activeAttendanceType);
  }

  const workUnit = Number(activeShift?.work_unit) || 0;

  if (workUnit <= 0) return 0;
  if (activeShift?.is_attendance_required === false) return 0;
  if (activeShift?.attendance_type === "NONE") return 0;

  if (activeShift?.attendance_type === "DUTY") return 2;

  return 4;
}, [activeHasSchedule, activeShift, activeAttendanceType]);

  const punchTypes = useMemo(() => {
    return getPunchTypesByRequiredCount(requiredCount, hasSchedule);
  }, [requiredCount, hasSchedule]);
  const activePunchTypes = useMemo(() => {
  if (requiredCount === 0 && activeHasSchedule) return [];

  if (activeAttendanceType === "DUTY") {
    return ["IN_1", "OUT_1"];
  }

  return ["IN_1", "OUT_1", "IN_2", "OUT_2"];
}, [activeAttendanceType, requiredCount, activeHasSchedule]);

  const nextPunchType = useMemo(() => {
    const usedTypes = new Set(todayLogs.map((item) => item.punch_type));

    return punchTypes.find((type) => !usedTypes.has(type)) || "";
  }, [todayLogs, punchTypes]);

  const punchedCount = useMemo(() => {
  return activePunchTypes.filter((type) =>
    todayLogs.some(
      (item) => item.is_valid_window && item.punch_type === type
    )
  ).length;
}, [todayLogs, activePunchTypes]);

  const displayStatus = useMemo(() => {
    if (!hasSchedule && punchedCount > 0) return "NO_SCHEDULE";

    if (!hasSchedule) return "NO_SCHEDULE";

    if (requiredCount === 0) return "OK";

    if (punchedCount === 0) return "ABSENT";

    if (punchedCount < requiredCount) return "MISSING_PUNCH";

    return "OK";
  }, [hasSchedule, punchedCount, requiredCount]);

  const statusInfo = getStatusInfo(displayStatus);

  // =========================================================
  // PHẦN 4 — TẢI DỮ LIỆU
  // =========================================================

  const loadTodayAttendance = async () => {
    if (!currentEmployeeCode) return;

    try {
      setLoading(true);

      const { data: scheduleData, error: scheduleError } = await supabase
        .from("work_schedules")
        .select("*")
        .eq("work_date", todayKey)
        .eq("employee_code", currentEmployeeCode)
        .maybeSingle();

      if (scheduleError) throw scheduleError;

      setTodaySchedule(scheduleData || null);

      let shiftData = null;

      if (scheduleData?.shift_id) {
        const { data, error } = await supabase
          .from("work_shifts")
          .select("*")
          .eq("id", scheduleData.shift_id)
          .maybeSingle();

        if (error) throw error;

        shiftData = data || null;
      }

      setTodayShift(shiftData);

      const { data: logData, error: logError } = await supabase
  .from("attendance_logs")
  .select("*")
  .eq("work_date", todayKey)
  .eq("employee_code", currentEmployeeCode)
  .eq("attendance_type", activeAttendanceType)
  .order("punch_time", { ascending: true });

      if (logError) throw logError;

      setTodayLogs(logData || []);

      const { data: resultData, error: resultError } = await supabase
  .from("attendance_daily_results")
  .select("*")
  .eq("work_date", todayKey)
  .eq("employee_code", currentEmployeeCode)
  .eq("attendance_type", activeAttendanceType)
  .maybeSingle();
      if (resultError) throw resultError;

      setTodayResult(resultData || null);
    } catch (error) {
      console.error("Lỗi tải chấm công hôm nay:", error);
      showNotice(error.message || "Không tải được dữ liệu chấm công.", "error");
    } finally {
      setLoading(false);
    }
  };

  const loadMonthResults = async () => {
    if (!currentEmployeeCode) return;

    try {
      const monthStart = `${monthKey}-01`;
      const monthEndDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      const monthEnd = toDateKey(monthEndDate);

      const { data, error } = await supabase
  .from("attendance_daily_results")
  .select("*")
  .gte("work_date", monthStart)
  .lte("work_date", monthEnd)
  .eq("employee_code", currentEmployeeCode)
  .eq("attendance_type", activeAttendanceType)
  .order("work_date", { ascending: false });

      if (error) throw error;

      setMonthResults(data || []);
    } catch (error) {
      console.error("Lỗi tải lịch sử chấm công:", error);
      showNotice(error.message || "Không tải được lịch sử chấm công.", "error");
    }
  };

  const loadExplanations = async () => {
    if (!currentEmployeeCode) return;

    try {
      const { data, error } = await supabase
        .from("attendance_explanations")
        .select("*")
        .eq("employee_code", currentEmployeeCode)
        .order("submitted_at", { ascending: false });

      if (error) throw error;

      setExplanations(data || []);
    } catch (error) {
      console.error("Lỗi tải giải trình:", error);
      showNotice(error.message || "Không tải được danh sách giải trình.", "error");
    }
  };
  const loadReviewExplanations = async () => {
  if (!isAdmin) return;

  try {
    const { data, error } = await supabase
      .from("attendance_explanations")
      .select("*")
      .order("submitted_at", { ascending: false });

    if (error) throw error;

    setReviewExplanations(data || []);
  } catch (error) {
    console.error("Lỗi tải danh sách duyệt giải trình:", error);
    showNotice(
      error.message || "Không tải được danh sách duyệt giải trình.",
      "error"
    );
  }
};

  const loadData = async () => {
  await loadTodayAttendance();
  await loadMonthResults();
  await loadExplanations();

  if (isAdmin) {
    await loadReviewExplanations();
  }
};

  useEffect(() => {
  const timer = window.setInterval(() => {
    setNow(new Date());
  }, 1000);

  return () => window.clearInterval(timer);
}, []);
  useEffect(() => {
  loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [currentEmployeeCode, activeAttendanceType]);

  // =========================================================
  // PHẦN 5 — CẬP NHẬT KẾT QUẢ NGÀY
  // =========================================================

  const upsertDailyResult = async ({ logs }) => {
    const latestLogs = logs || todayLogs;

   const nextRequiredCount = hasSchedule
  ? Number(todayShift?.work_unit) <= 0 ||
    todayShift?.is_attendance_required === false ||
    todayShift?.attendance_type === "NONE"
    ? 0
    : todayShift?.attendance_type === "DUTY"
    ? 2
    : 4
  : 0;

    const nextPunchedCount = latestLogs.length;

const requiredMinutes = activeHasSchedule
  ? getRequiredMinutesFromShift(activeShift)
  : 0;

const workedMinutes = calculateWorkedMinutes(latestLogs, nextRequiredCount);

const graceMinutes = Number(activeShift?.attendance_grace_minutes) || 0;

const isEnoughMinutes =
  activeHasSchedule &&
  requiredMinutes > 0 &&
  workedMinutes + graceMinutes >= requiredMinutes;

const missingMinutes = Math.max(0, requiredMinutes - workedMinutes);

let status = "NEED_EXPLANATION";
let countedWork = 0;
let isCountedWork = false;
let needExplanation = false;

    if (!hasSchedule) {
      status = "NO_SCHEDULE";
      countedWork = 0;
      isCountedWork = false;
      needExplanation = nextPunchedCount > 0;
    } else if (nextRequiredCount === 0) {
      status = "OK";
      countedWork = 0;
      isCountedWork = false;
      needExplanation = false;
    } else if (nextPunchedCount === 0) {
      status = "ABSENT";
      countedWork = 0;
      isCountedWork = false;
      needExplanation = true;
    } else if (nextPunchedCount < nextRequiredCount) {
      status = "MISSING_PUNCH";
      countedWork = 0;
      isCountedWork = false;
      needExplanation = true;
    } else if (!isEnoughMinutes) {
  status = "NOT_ENOUGH_HOURS";
  countedWork = 0;
  isCountedWork = false;
  needExplanation = true;
} else {
  status = "OK";
  countedWork = Number(todayShift?.work_unit) || 0;
  isCountedWork = true;
  needExplanation = false;
}

    const logMap = new Map(latestLogs.map((item) => [item.punch_type, item.punch_time]));

    const payload = {
      work_date: todayKey,

      employee_id: employee.id || null,
      employee_code: currentEmployeeCode,
      employee_name: currentEmployeeName,
      department_name: currentDepartmentName,
      

      attendance_type: activeAttendanceType,

schedule_id: activeSchedule?.id || null,
shift_id: activeShift?.id || activeSchedule?.shift_id || null,
shift_code: activeShift?.shift_code || activeSchedule?.shift_code || "",
shift_name: activeShift?.shift_name || activeSchedule?.shift_name || "",

has_schedule: activeHasSchedule,

      required_count: nextRequiredCount,
      punched_count: nextPunchedCount,

      check_in_1: logMap.get("IN_1") || null,
      check_out_1: logMap.get("OUT_1") || null,
      check_in_2: logMap.get("IN_2") || null,
      check_out_2: logMap.get("OUT_2") || null,

      status,
counted_work: countedWork,
is_counted_work: isCountedWork,
need_explanation: needExplanation,

required_minutes: requiredMinutes,
worked_minutes: workedMinutes,
is_enough_minutes: isEnoughMinutes,
missing_minutes: missingMinutes,

      updated_by: currentUser?.id || null,
      updated_by_username: currentUser?.username || "",
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("attendance_daily_results")
      .upsert(payload, {
        onConflict: "work_date,employee_code,attendance_type",
      })
      .select()
      .single();

    if (error) throw error;

    setTodayResult(data);
    return data;
  };

  // =========================================================
  // PHẦN 6 — BẤM CHẤM CÔNG
  // =========================================================

  const handlePunchNow = async () => {
    if (!currentEmployeeCode) {
      showNotice("Không xác định được mã nhân viên để chấm công.", "error");
      return;
    }

    if (!nextPunchType) {
  if (requiredCount === 0 && hasSchedule) {
    showNotice("Ca này không cần chấm công.", "error");
    return;
  }

  showNotice("Hôm nay đã đủ số lần chấm công.", "error");
  return;
}

    try {
  setLoading(true);

  const punchTime = new Date().toISOString();
  const safePunchType = nextPunchType || "RAW";

  const payload = {
        work_date: todayKey,

        employee_id: employee.id || null,
        employee_code: currentEmployeeCode,
        employee_name: currentEmployeeName,
        department_name: currentDepartmentName,

        attendance_type: activeAttendanceType,

punch_type: safePunchType,
punch_time: punchTime,
raw_punch_time: punchTime,

matched_window: safePunchType === "RAW" ? "" : safePunchType,
is_valid_window: safePunchType !== "RAW",
match_note:
  safePunchType === "RAW"
    ? "Ghi nhận ngoài khoảng hoặc chưa phân loại."
    : `Ghi nhận ${getPunchLabel(safePunchType, activeAttendanceType)}.`,

schedule_id: activeSchedule?.id || null,
shift_id: activeShift?.id || activeSchedule?.shift_id || null,
shift_code: activeShift?.shift_code || activeSchedule?.shift_code || "",
shift_name: activeShift?.shift_name || activeSchedule?.shift_name || "",

has_schedule: activeHasSchedule,
is_counted_work: activeHasSchedule,

        source_type: "app",
        device_info: window.navigator?.userAgent || "",
        note: activeHasSchedule
  ? ""
  : `${getAttendanceTypeLabel(activeAttendanceType)} ngoài lịch, không tính công tự động.`,

        created_by: currentUser?.id || null,
        created_by_username: currentUser?.username || "",
      };

      const { data, error } = await supabase
        .from("attendance_logs")
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      const nextLogs = [...todayLogs, data].sort(
        (a, b) => new Date(a.punch_time) - new Date(b.punch_time)
      );

      setTodayLogs(nextLogs);

      await upsertDailyResult({ logs: nextLogs });
      await loadMonthResults();

      showNotice(
  safePunchType === "RAW"
    ? "Đã lưu lịch sử chấm công nhưng chưa phân loại mốc hợp lệ."
    : `Đã chấm công: ${getPunchLabel(safePunchType, activeAttendanceType)}.`,
  safePunchType === "RAW" ? "error" : "success"
);
    } catch (error) {
      console.error("Lỗi chấm công:", error);
      showNotice(error.message || "Không chấm công được.", "error");
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // PHẦN 7 — GỬI GIẢI TRÌNH
  // =========================================================

const openExplanationFromResult = (item) => {
  if (!item?.work_date) {
    showNotice("Không xác định được ngày cần giải trình.", "error");
    return;
  }

  setExplanationForm({
    work_date: item.work_date,
    schedule_id: item.schedule_id || null,
    result_id: item.id || null,
    attendance_type: item.attendance_type || activeAttendanceType,

    requested_counted_work: "",
    reason_type:
      item.status === "NO_SCHEDULE"
        ? "OUTSIDE_SCHEDULE"
        : item.status === "MISSING_PUNCH"
        ? "FORGOT_PUNCH"
        : item.status === "NOT_ENOUGH_HOURS"
        ? "OTHER"
        : "FORGOT_PUNCH",
    reason_text: "",
  });

  setActiveAttendanceType(item.attendance_type || activeAttendanceType);
  setActiveTab("explain");

  showNotice(`Đang tạo giải trình cho ngày ${item.work_date}.`, "success");
};

  const handleSubmitExplanation = async (e) => {
    e.preventDefault();

    if (!explanationForm.reason_text.trim()) {
      showNotice("Bạn chưa nhập nội dung giải trình.", "error");
      return;
    }

    try {
      setLoading(true);

      const explainWorkDate = explanationForm.work_date || todayKey;
const requestedWork = Number(explanationForm.requested_counted_work) || 0;

const payload = {
  work_date: explainWorkDate,
 

  employee_id: employee.id || null,
  employee_code: currentEmployeeCode,
  employee_name: currentEmployeeName,
  department_name: currentDepartmentName,

  attendance_type: explanationForm.attendance_type || activeAttendanceType,

schedule_id: explanationForm.schedule_id || null,
result_id: explanationForm.result_id || null,

  reason_type: explanationForm.reason_type,
  reason_text: explanationForm.reason_text.trim(),

  requested_counted_work: requestedWork,

  status: "PENDING",

        submitted_by: currentUser?.id || null,
        submitted_by_username: currentUser?.username || "",
      };

      const { error } = await supabase.from("attendance_explanations").insert(payload);

      if (error) throw error;

      setExplanationForm({
  work_date: todayKey,
  schedule_id: todaySchedule?.id || null,
  result_id: todayResult?.id || null,
  attendance_type: activeAttendanceType,

  requested_counted_work: "",
  reason_type: "FORGOT_PUNCH",
  reason_text: "",
});

      await loadExplanations();

      showNotice("Đã gửi giải trình công.", "success");
    } catch (error) {
      console.error("Lỗi gửi giải trình:", error);
      showNotice(error.message || "Không gửi được giải trình.", "error");
    } finally {
      setLoading(false);
    }
  };
const openReviewModal = (item) => {
  setReviewModal({
    open: true,
    explanation: item,

    approved_counted_work:
      item.requested_counted_work === null ||
      item.requested_counted_work === undefined
        ? ""
        : String(item.requested_counted_work),

    // Tự điền ngày cộng công = ngày giải trình
    approved_apply_work_date: item.work_date || todayKey,

    approved_note: "",
  });
};

const closeReviewModal = () => {
  setReviewModal({
    open: false,
    explanation: null,
    approved_counted_work: "",
    approved_apply_work_date: "",
    approved_note: "",
  });
};

const handleApproveExplanation = async () => {
  const item = reviewModal.explanation;

  if (!item?.id) {
    showNotice("Không xác định được giải trình cần duyệt.", "error");
    return;
  }

  const approvedWork = Number(reviewModal.approved_counted_work) || 0;
  const applyDate = reviewModal.approved_apply_work_date || item.work_date;
  const attendanceType = item.attendance_type || "ADMINISTRATIVE";

  if (!applyDate) {
    showNotice("Chưa chọn ngày cộng công.", "error");
    return;
  }

  try {
    setLoading(true);

    const { error: updateExplanationError } = await supabase
      .from("attendance_explanations")
      .update({
        status: "APPROVED",
        approved_counted_work: approvedWork,
        approved_apply_work_date: applyDate,
        approved_note: reviewModal.approved_note || "",
        reviewed_by: currentUser?.id || null,
        reviewed_by_username: currentUser?.username || "",
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (updateExplanationError) throw updateExplanationError;

    const resultPayload = {
      work_date: applyDate,

      employee_id: item.employee_id || null,
      employee_code: item.employee_code || "",
      employee_name: item.employee_name || "",
      department_name: item.department_name || "",

      attendance_type: attendanceType,

      schedule_id: item.schedule_id || null,
      

      has_schedule: Boolean(item.schedule_id),

      required_count: 0,
      punched_count: 0,

      status: "APPROVED_EXPLANATION",
      counted_work: approvedWork,
      is_counted_work: approvedWork > 0,
      need_explanation: false,
      explanation_status: "APPROVED",

      note: `Duyệt giải trình ngày ${item.work_date}. ${
        reviewModal.approved_note || ""
      }`,

      updated_by: currentUser?.id || null,
      updated_by_username: currentUser?.username || "",
      updated_at: new Date().toISOString(),
    };

    const { error: upsertResultError } = await supabase
      .from("attendance_daily_results")
      .upsert(resultPayload, {
        onConflict: "work_date,employee_code,attendance_type",
      });

    if (upsertResultError) throw upsertResultError;

    showNotice("Đã duyệt giải trình và cập nhật công.", "success");

    closeReviewModal();
    await loadData();
  } catch (error) {
    console.error("Lỗi duyệt giải trình:", error);
    showNotice(error.message || "Không duyệt được giải trình.", "error");
  } finally {
    setLoading(false);
  }
};

const handleRejectExplanation = async (item) => {
  if (!item?.id) return;

  try {
    setLoading(true);

    const { error } = await supabase
      .from("attendance_explanations")
      .update({
        status: "REJECTED",
        reviewed_by: currentUser?.id || null,
        reviewed_by_username: currentUser?.username || "",
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (error) throw error;

    showNotice("Đã từ chối giải trình.", "success");
    await loadData();
  } catch (error) {
    console.error("Lỗi từ chối giải trình:", error);
    showNotice(error.message || "Không từ chối được giải trình.", "error");
  } finally {
    setLoading(false);
  }
};
  // =========================================================
  // PHẦN 8 — XUẤT CSV
  // =========================================================

  const handleExportCsv = () => {
    try {
      const header = [
        "Ngày",
        "Mã nhân viên",
        "Tên nhân viên",
        "Ca",
        "Mã ca",
        "Cần chấm",
        "Đã chấm",
        "Vào 1",
        "Ra 1",
        "Vào 2",
        "Ra 2",
        "Trạng thái",
        "Tính công",
        "Phút yêu cầu",
"Phút thực làm",
"Thiếu phút",
"Đủ giờ",
"Công tính",
"Ghi chú",
      ];

      const rows = monthResults.map((item) => [
        item.work_date,
        item.employee_code,
        item.employee_name,
        item.shift_name || "",
        item.shift_code || "",
        item.required_count,
        item.punched_count,
        formatDateTime(item.check_in_1),
        formatDateTime(item.check_out_1),
        formatDateTime(item.check_in_2),
        formatDateTime(item.check_out_2),
        getStatusInfo(item.status).label,
        item.is_counted_work ? "Có" : "Không",
item.required_minutes,
item.worked_minutes,
item.missing_minutes,
item.is_enough_minutes ? "Có" : "Không",
formatWorkTotal(item.counted_work),
item.note || "",
      ]);

      const csvContent = [header, ...rows]
        .map((row) => row.map(escapeCsvCell).join(","))
        .join("\n");

      const blob = new Blob(["\ufeff" + csvContent], {
        type: "text/csv;charset=utf-8;",
      });

      downloadBlob(blob, `cham-cong-${monthKey}-${currentEmployeeCode}.csv`);

      showNotice("Đã xuất file chấm công CSV.", "success");
    } catch (error) {
      console.error("Lỗi xuất CSV:", error);
      showNotice(error.message || "Không xuất được file.", "error");
    }
  };

  // =========================================================
  // PHẦN 9 — GIAO DIỆN
  // =========================================================

  return (
    <div className="h-full min-h-0 w-full overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* HEADER */}
        <div className="shrink-0 border-b border-slate-100 bg-white p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700">
                <Clock size={22} />
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-slate-900">
                  Chấm công
                </h2>
                <p className="truncate text-xs text-slate-500">
                  Bấm chấm công, xem lịch sử và gửi giải trình công
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                Tải lại
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={loading}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <FileSpreadsheet size={15} />
                Xuất file
              </button>
            </div>
          </div>

          {notice.message && (
            <div className="mt-2">
              <Notice type={notice.type}>{notice.message}</Notice>
            </div>
          )}
        </div>

        {/* TAB */}
        <div className="shrink-0 border-b border-slate-100 bg-slate-50 p-2">
          <div className="flex gap-1.5 overflow-x-auto">
            {[
  { id: "punch", label: "Chấm công", icon: Timer },
  { id: "history", label: "Lịch sử", icon: History },
  { id: "explain", label: "Giải trình", icon: MessageSquareText },
  ...(isAdmin
    ? [{ id: "review", label: "Duyệt giải trình", icon: CheckCircle2 }]
    : []),
].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                    active
                      ? "border-cyan-700 bg-cyan-700 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon size={15} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* BODY */}
        <div className="min-h-0 flex-1 overflow-hidden bg-slate-50">
  <div className="h-full min-h-0 overflow-y-auto overflow-x-hidden p-3 pb-24">
          {activeTab === "punch" && (
            <div className="mx-auto w-full max-w-2xl min-w-0 space-y-3 overflow-hidden">
              <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
                <div className="mb-4 overflow-hidden rounded-3xl border border-cyan-100 bg-gradient-to-br from-cyan-700 to-emerald-600 p-4 text-white shadow-md">
 {/* Chọn máy chấm công */}
<div className="mb-4 rounded-3xl border border-slate-100 bg-slate-50 p-2">
  <div className="mb-2 flex items-center justify-between px-1">
    <div className="text-xs font-black uppercase tracking-wide text-slate-500">
      Chọn máy chấm công
    </div>

    <div
      className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
        activeAttendanceType === "DUTY"
          ? "bg-purple-100 text-purple-700"
          : "bg-cyan-100 text-cyan-700"
      }`}
    >
      Đang chọn:{" "}
      {activeAttendanceType === "DUTY" ? "Máy trực" : "Máy hành chính"}
    </div>
  </div>

  <div className="grid grid-cols-2 gap-2">
    <button
      type="button"
      onClick={() => setActiveAttendanceType("ADMINISTRATIVE")}
      className={`relative rounded-2xl border px-3 py-3 text-left transition ${
        activeAttendanceType === "ADMINISTRATIVE"
          ? "border-cyan-700 bg-cyan-700 text-white shadow-lg ring-4 ring-cyan-100"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {activeAttendanceType === "ADMINISTRATIVE" && (
        <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-cyan-700">
          <CheckCircle2 size={15} />
        </div>
      )}

      <div className="text-sm font-black">Máy hành chính</div>
      <div className="mt-1 text-xs opacity-90">
              </div>
    </button>

    <button
      type="button"
      onClick={() => setActiveAttendanceType("DUTY")}
      className={`relative rounded-2xl border px-3 py-3 text-left transition ${
        activeAttendanceType === "DUTY"
          ? "border-purple-700 bg-purple-700 text-white shadow-lg ring-4 ring-purple-100"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {activeAttendanceType === "DUTY" && (
        <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-purple-700">
          <CheckCircle2 size={15} />
        </div>
      )}

      <div className="text-sm font-black">Máy trực</div>
      <div className="mt-1 text-xs opacity-90"></div>
    </button>
  </div>
</div>
  <div className="flex items-center justify-between gap-3">
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-cyan-100">
        Thời gian hiện tại
      </div>

      <div className="mt-1 font-mono text-4xl font-black leading-none tracking-tight sm:text-5xl">
        {formatLiveTime(now)}
      </div>

      <div className="mt-2 text-sm font-semibold text-cyan-50">
        {formatLiveDate(now)}
      </div>
    </div>

    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-white/15 text-white ring-1 ring-white/20">
      <Clock size={38} />
    </div>
  </div>
</div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {currentEmployeeName}
                    </div>
                    <div className="text-xs text-slate-500">
                      Mã NV: {currentEmployeeCode || "Chưa có"} · {currentDepartmentName}
                    </div>
                  </div>

                  <div
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusInfo.className}`}
                  >
                    {statusInfo.label}
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                      <CalendarDays size={14} />
                      Hôm nay
                    </div>
                    <div className="mt-1 text-lg font-black text-slate-900">
                      {todayKey}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="text-xs font-bold text-slate-500">
                      Ca theo lịch
                    </div>

                    {todaySchedule ? (
                      <div className="mt-1">
                        <div className="text-lg font-black text-cyan-800">
                          {todayShift?.shift_name || todaySchedule.shift_name || "Có lịch"}
                        </div>
                        <div className="text-xs text-slate-500">
  {todayShift?.attendance_type === "DUTY"
    ? "Chấm trực"
    : todayShift?.attendance_type === "ADMINISTRATIVE"
    ? "Chấm hành chính"
    : "Không cần chấm"}{" "}
  · Cần chấm {requiredCount} lần · Công{" "}
  {formatWorkTotal(Number(todayShift?.work_unit) || 0)}
</div>
                      </div>
                    ) : (
                      <div className="mt-1">
                        <div className="text-lg font-black text-amber-700">
                          Không có lịch
                        </div>
                        <div className="text-xs text-amber-700">
                          Vẫn chấm được nhưng không tính công
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {!todaySchedule && (
                  <div className="mt-3 flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-700">
                    <ShieldAlert size={16} className="shrink-0" />
                    Hôm nay bạn chưa có lịch làm việc. Lượt chấm sẽ được ghi nhận là
                    chấm công ngoài lịch và không tự động tính công.
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePunchNow}
                  disabled={loading || !nextPunchType}
                  className={`mt-4 flex h-20 w-full items-center justify-center rounded-3xl text-xl font-black shadow-lg transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    hasSchedule
                      ? "bg-cyan-700 text-white hover:bg-cyan-800"
                      : "bg-amber-500 text-white hover:bg-amber-600"
                  }`}
                >
                  {nextPunchType
  ? `${getAttendanceTypeLabel(activeAttendanceType).toUpperCase()} ${
      activeHasSchedule ? "" : "NGOÀI LỊCH"
    } · ${getPunchLabel(nextPunchType, activeAttendanceType)}`
  : requiredCount === 0
  ? "CA NÀY KHÔNG CẦN CHẤM CÔNG"
  : "ĐÃ ĐỦ LƯỢT CHẤM"}
                </button>

                <div
  className={`mt-4 grid gap-2 ${
    activeAttendanceType === "DUTY"
      ? "grid-cols-2"
      : "grid-cols-2 sm:grid-cols-4"
  }`}
>
  {activePunchTypes.map((type) => {
    const log = todayLogs.find(
      (item) => item.is_valid_window && item.punch_type === type
    );

    return (
      <div
        key={type}
        className={`rounded-2xl border p-3 ${
          log
            ? "border-emerald-200 bg-emerald-50"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="text-xs font-bold text-slate-500">
          {getPunchLabel(type, activeAttendanceType)}
        </div>

        <div
          className={`mt-1 text-base font-black ${
            log ? "text-emerald-700" : "text-slate-400"
          }`}
        >
          {log ? formatTime(log.punch_time) : "--:--:--"}
        </div>
      </div>
    );
  })}
</div>

                <div className="mt-4 rounded-2xl bg-slate-50 p-3">
                  <div className="text-xs font-bold text-slate-500">
                    Tiến độ hôm nay
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">
  Đã ghi nhận {punchedCount}/{activePunchTypes.length} mốc hợp lệ
</div>

{hasSchedule && todayResult && (
  <div className="mt-1 text-xs font-semibold text-slate-600">
    Giờ làm:{" "}
    <span className="font-bold text-slate-900">
      {formatMinutesToHourText(todayResult.worked_minutes)}
    </span>{" "}
    / yêu cầu{" "}
    <span className="font-bold text-slate-900">
      {formatMinutesToHourText(todayResult.required_minutes)}
    </span>
  </div>
)}

{todayResult?.status === "NOT_ENOUGH_HOURS" && (
  <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
    Đã đủ lượt chấm nhưng chưa đủ giờ làm. Còn thiếu{" "}
    {formatMinutesToHourText(todayResult.missing_minutes)}.
  </div>
)}
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-cyan-600"
                      style={{
                        width: `${Math.min(
                          100,
                          (punchedCount / Math.max(1, hasSchedule ? requiredCount : 4)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "history" && (
  <div className="space-y-3">
    <div className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm">
      <div className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">
        Lịch sử theo máy chấm công
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setActiveAttendanceType("ADMINISTRATIVE")}
          className={`rounded-2xl border px-3 py-3 text-left transition ${
            activeAttendanceType === "ADMINISTRATIVE"
              ? "border-cyan-700 bg-cyan-700 text-white shadow-md"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <div className="text-sm font-black">Máy hành chính</div>
          <div className="mt-1 text-xs opacity-80">
            
                      </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveAttendanceType("DUTY")}
          className={`rounded-2xl border px-3 py-3 text-left transition ${
            activeAttendanceType === "DUTY"
              ? "border-purple-700 bg-purple-700 text-white shadow-md"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <div className="text-sm font-black">Máy trực</div>
          <div className="mt-1 text-xs opacity-80">
            
          </div>
        </button>
      </div>
    </div>
              {monthResults.map((item) => {
                const info = getStatusInfo(item.status);

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">
                          {item.work_date} · {item.shift_name || "Không có ca"}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
  Chấm {item.punched_count}/{item.required_count} · Giờ làm{" "}
  {formatMinutesToHourText(item.worked_minutes)} /{" "}
  {formatMinutesToHourText(item.required_minutes)} · Công tính{" "}
  {formatWorkTotal(item.counted_work)}
</div>
                      </div>

                      {item.need_explanation ||
["NO_SCHEDULE", "ABSENT", "MISSING_PUNCH", "NOT_ENOUGH_HOURS", "NEED_EXPLANATION"].includes(
  item.status
) ? (
  <button
    type="button"
    onClick={() => openExplanationFromResult(item)}
    className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-100"
    title={`Gửi giải trình cho ngày ${item.work_date}`}
  >
    Cần giải trình
  </button>
) : (
  <div
    className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold ${info.className}`}
  >
    {info.label}
  </div>
)}
                    </div>

                    <div
  className={`mt-3 grid gap-2 ${
    item.attendance_type === "DUTY"
      ? "grid-cols-2"
      : "grid-cols-2 sm:grid-cols-4"
  }`}
>
  {(item.attendance_type === "DUTY"
    ? [
        ["Vào trực", item.check_in_1],
        ["Ra trực", item.check_out_1],
      ]
    : [
        ["Vào sáng", item.check_in_1],
        ["Ra sáng", item.check_out_1],
        ["Vào chiều", item.check_in_2],
        ["Ra chiều", item.check_out_2],
      ]
  ).map(([label, value]) => (
    <div key={label} className="rounded-xl bg-slate-50 px-2 py-2">
      <div className="text-[10px] font-bold text-slate-500">
        {label}
      </div>
      <div className="text-xs font-bold text-slate-900">
        {formatTime(value)}
      </div>
    </div>
  ))}
</div>
                  </div>
                );
              })}

              {monthResults.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Chưa có lịch sử chấm công trong tháng này.
                </div>
              )}
            </div>
          )}

          {activeTab === "explain" && (
            <div className="w-full min-w-0 overflow-hidden rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
              <form
                onSubmit={handleSubmitExplanation}
                className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <MessageSquareText size={18} />
                  {explanationForm.work_date === todayKey
  ? "Gửi giải trình công hôm nay"
  : `Gửi giải trình công ngày ${explanationForm.work_date}`}
                </div>
<div className="mt-3 rounded-2xl border border-cyan-100 bg-cyan-50 px-3 py-2">
  <div className="text-xs font-bold text-cyan-800">
    Ngày đang giải trình
  </div>
  <div className="mt-1 text-sm font-black text-slate-900">
    {explanationForm.work_date || todayKey}
  </div>
</div>
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Lý do
                  </label>
                  <select
                    value={explanationForm.reason_type}
                    onChange={(e) =>
                      setExplanationForm((prev) => ({
                        ...prev,
                        reason_type: e.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-400"
                  >
                    <option value="FORGOT_PUNCH">Quên chấm công</option>
                    <option value="DEVICE_ERROR">Thiết bị lỗi</option>
                    <option value="APP_ERROR">App lỗi</option>
                    <option value="OUTSIDE_SCHEDULE">Đi làm ngoài lịch</option>
                    <option value="SHIFT_CHANGED">Đổi ca chưa cập nhật lịch</option>
                    <option value="BUSINESS_TRIP">Đi công tác</option>
                    <option value="PERSONAL">Lý do cá nhân</option>
                    <option value="OTHER">Khác</option>
                  </select>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Nội dung giải trình
                  </label>
                  <textarea
                    value={explanationForm.reason_text}
                    onChange={(e) =>
                      setExplanationForm((prev) => ({
                        ...prev,
                        reason_text: e.target.value,
                      }))
                    }
                    rows={4}
                    placeholder="Nhập nội dung giải trình..."
                    className="w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60"
                >
                  <Send size={16} />
                  Gửi giải trình
                </button>
              </form>

              <div className="space-y-2">
                {explanations.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">
                          {item.work_date} · {item.reason_type}
                        </div>
                        <div className="mt-1 text-sm text-slate-600">
                          {item.reason_text}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          Gửi lúc {formatDateTime(item.submitted_at)}
                        </div>
                      </div>

                      <div
                        className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                          item.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700"
                            : item.status === "REJECTED"
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {item.status === "APPROVED"
                          ? "Đã duyệt"
                          : item.status === "REJECTED"
                          ? "Từ chối"
                          : "Chờ duyệt"}
                      </div>
                    </div>
                  </div>
                ))}

                {explanations.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    Chưa có giải trình nào.
                  </div>
                )}
              </div>
            </div>
          )}
          {activeTab === "review" && isAdmin && (
  <div className="mx-auto max-w-4xl space-y-3">
    <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="text-sm font-black text-slate-900">
        Duyệt giải trình công
      </div>
      <div className="mt-1 text-xs text-slate-500">
        Admin chọn số công được duyệt và ngày cộng công.
      </div>
    </div>

    {reviewExplanations.map((item) => (
      <div
        key={item.id}
        className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="font-black text-slate-900">
              {item.employee_name} · {item.employee_code}
            </div>

            <div className="mt-1 text-xs font-semibold text-slate-500">
              Giải trình ngày:{" "}
<span className="text-slate-900">{item.work_date}</span>
              {" · "}
              Loại:{" "}
              <span className="text-slate-900">
                {item.attendance_type === "DUTY" ? "Trực" : "Hành chính"}
              </span>
            </div>

            <div className="mt-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
              {item.reason_text}
            </div>

            <div className="mt-2 text-xs font-bold text-cyan-700">
              Đề nghị cộng: {formatWorkTotal(item.requested_counted_work)} công
            </div>

            {item.status !== "PENDING" && (
              <div className="mt-2 text-xs font-bold text-slate-500">
                Trạng thái: {item.status} · Đã duyệt:{" "}
                {formatWorkTotal(item.approved_counted_work)} công
              </div>
            )}
          </div>

          <div className="flex shrink-0 gap-2">
            {item.status === "PENDING" ? (
              <>
                <button
                  type="button"
                  onClick={() => openReviewModal(item)}
                  className="h-9 rounded-xl bg-cyan-700 px-3 text-xs font-bold text-white hover:bg-cyan-800"
                >
                  Duyệt
                </button>

                <button
                  type="button"
                  onClick={() => handleRejectExplanation(item)}
                  className="h-9 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  Từ chối
                </button>
              </>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
                Đã xử lý
              </span>
            )}
          </div>
        </div>
      </div>
    ))}

    {reviewExplanations.length === 0 && (
      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Chưa có giải trình nào.
      </div>
    )}
  </div>
)}

        </div>
        {reviewModal.open && (
  <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="text-base font-black text-slate-900">
          Duyệt giải trình công
        </div>
        <div className="mt-1 text-xs text-slate-500">
          {reviewModal.explanation?.employee_name} · Giải trình ngày{" "}
          {reviewModal.explanation?.work_date}
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div>
  <label className="mb-1 block text-xs font-bold text-slate-600">
    Ngày cộng công
  </label>
  <input
    type="date"
    value={reviewModal.approved_apply_work_date}
    onChange={(e) =>
      setReviewModal((prev) => ({
        ...prev,
        approved_apply_work_date: e.target.value,
      }))
    }
    className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
  />
</div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">
            Công được duyệt
          </label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={reviewModal.approved_counted_work}
            onChange={(e) =>
              setReviewModal((prev) => ({
                ...prev,
                approved_counted_work: e.target.value,
              }))
            }
            className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">
            Ghi chú duyệt
          </label>
          <textarea
            rows={3}
            value={reviewModal.approved_note}
            onChange={(e) =>
              setReviewModal((prev) => ({
                ...prev,
                approved_note: e.target.value,
              }))
            }
            className="w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-400"
            placeholder="Ví dụ: duyệt do quên chấm ra trực..."
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3">
        <button
          type="button"
          onClick={closeReviewModal}
          className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-700 hover:bg-slate-200"
        >
          Hủy
        </button>

        <button
          type="button"
          onClick={handleApproveExplanation}
          disabled={loading}
          className="h-9 rounded-xl bg-cyan-700 px-4 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60"
        >
          Duyệt công
        </button>
      </div>
    </div>
  </div>
)}
      </div>
      </div>
    </div>
  );
}