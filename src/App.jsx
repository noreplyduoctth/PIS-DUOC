import { useEffect, useState } from "react";
import { supabase } from "./services/supabaseClient";
import NotificationBell from "./components/NotificationBell";
import {
  LayoutDashboard,
  Pill,
  Boxes,
  FileCheck,
  CalendarDays,
  Settings,
  LogOut,
  Clock,
} from "lucide-react";

import DashboardPage from "./modules/dashboard/DashboardPage";
import DrugCatalogPage from "./modules/drugs/DrugCatalogPage";
import InventoryPage from "./modules/inventory/InventoryPage";
import TicketPage from "./modules/tickets/TicketPage";
import SchedulePage from "./modules/schedule/SchedulePage";
import SettingsPage from "./modules/settings/SettingsPage";
import AttendancePage from "./modules/attendance/AttendancePage";

const getNotificationTargetFromLocation = () => {
  const pathname = String(window.location.pathname || "").toLowerCase();
  const searchParams = new URLSearchParams(window.location.search || "");

  let moduleId = "";

  if (pathname.includes("schedule")) moduleId = "schedule";
  else if (pathname.includes("attendance")) moduleId = "attendance";
  else if (pathname.includes("tickets")) moduleId = "tickets";
  else if (pathname.includes("inventory")) moduleId = "inventory";
  else if (pathname.includes("drugs")) moduleId = "drugs";
  else if (pathname.includes("settings")) moduleId = "settings";
  else if (pathname.includes("dashboard")) moduleId = "dashboard";

  if (!moduleId) return null;

  return {
    moduleId,
    target: {
      target_url: `${window.location.pathname}${window.location.search}`,
      tab: searchParams.get("tab") || "",
      date: searchParams.get("date") || "",
      id: searchParams.get("id") || "",
      action: searchParams.get("action") || "",
    },
  };
};

const modules = [
  {
    id: "dashboard",
    name: "Tổng quan",
    icon: LayoutDashboard,
    component: DashboardPage,
    permission: "can_view_dashboard",
  },
  {
    id: "drugs",
    name: "Danh mục",
    icon: Pill,
    component: DrugCatalogPage,
    permission: "can_view_drug_catalog",
  },
  {
    id: "inventory",
    name: "Tồn kho",
    icon: Boxes,
    component: InventoryPage,
    permission: "can_view_inventory",
  },
  {
    id: "tickets",
    name: "Phiếu",
    icon: FileCheck,
    component: TicketPage,
    permission: "can_view_tickets",
  },
 {
  id: "attendance",
  name: "Chấm công",
  icon: Clock,
  component: AttendancePage,
  permission: "can_check_attendance",
},
{
  id: "schedule",
  name: "Lịch làm việc",
  icon: CalendarDays,
  component: SchedulePage,
  permission: "can_view_schedule",
},
  {
  id: "settings",
  name: "Cài đặt",
  icon: Settings,
  component: SettingsPage,
  permission: "always",
}
];
// =========================================================
// PHẦN 1.1 — LƯU PHIÊN ĐĂNG NHẬP KHI F5
// Chức năng:
// 1. Lưu currentUser vào localStorage
// 2. Không lưu mật khẩu
// 3. F5 / reload trang vẫn giữ đăng nhập
// =========================================================

const PIS_CURRENT_USER_KEY = "pis_current_user";

const readSavedCurrentUser = () => {
  try {
    const savedUser = localStorage.getItem(PIS_CURRENT_USER_KEY);

    if (!savedUser) return null;

    return JSON.parse(savedUser);
  } catch (error) {
    console.error("Không đọc được phiên đăng nhập:", error);
    localStorage.removeItem(PIS_CURRENT_USER_KEY);
    return null;
  }
};

const saveCurrentUserSession = (user) => {
  localStorage.setItem(PIS_CURRENT_USER_KEY, JSON.stringify(user));
};

const clearCurrentUserSession = () => {
  localStorage.removeItem(PIS_CURRENT_USER_KEY);
};
function App() {
  const [currentUser, setCurrentUser] = useState(() => readSavedCurrentUser());

const [isLoggedIn, setIsLoggedIn] = useState(() => {
  return Boolean(readSavedCurrentUser());
});

const [username, setUsername] = useState("");
const [password, setPassword] = useState("");
const [activeModule, setActiveModule] = useState("dashboard");
const [notificationTarget, setNotificationTarget] = useState(null);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const allowedModules = isLoggedIn
  ? modules.filter((item) => {
      if (item.permission === "always") return true;
      if (!item.permission) return true;
      return Boolean(currentUser?.roles?.[item.permission]);
    })
  : modules;

  const safeActiveModule =
    allowedModules.find((item) => item.id === activeModule)?.id ||
    allowedModules[0]?.id ||
    "dashboard";

  const currentModule =
    allowedModules.find((item) => item.id === safeActiveModule) ||
    allowedModules[0];

  const CurrentPage = currentModule?.component || DashboardPage;

  
 const handleOpenNotificationTarget = (moduleId, target = {}) => {
  if (moduleId) {
    setActiveModule(moduleId);
  }

  setNotificationTarget({
    ...target,
    module_id: moduleId,
    opened_at: Date.now(),
  });
};

useEffect(() => {
  if (!isLoggedIn) return;

  const openFromCurrentUrl = () => {
    const parsed = getNotificationTargetFromLocation();

    if (!parsed) return;

    handleOpenNotificationTarget(parsed.moduleId, parsed.target);
  };

  openFromCurrentUrl();

  window.addEventListener("popstate", openFromCurrentUrl);

  return () => {
    window.removeEventListener("popstate", openFromCurrentUrl);
  };
}, [isLoggedIn]);
  

  const handleLogin = async (e) => {
  e.preventDefault();

  const employeeCode = username.trim();
  const inputPassword = password.trim();

  setLoginError("");

  if (!employeeCode || !inputPassword) {
    setLoginError("Vui lòng nhập mã nhân viên và mật khẩu.");
    return;
  }

  try {
    setIsLoggingIn(true);

    const { data, error } = await supabase.rpc("login_pis_user", {
      p_username: employeeCode,
      p_password: inputPassword,
    });

    if (error) {
      console.error(error);
      setLoginError("Không kết nối được dữ liệu đăng nhập.");
      return;
    }

    if (!data || data.length === 0) {
      setLoginError("Không tìm thấy mã nhân viên, sai mật khẩu hoặc tài khoản đã bị khóa.");
      return;
    }

    const user = data[0];

    const loggedInUser = {
  id: user.user_id,
  username: user.username,
  display_name: user.display_name,
  account_type: user.account_type || "employee",
  department_name: user.department_name || "",
  phone: user.phone || "",
  email: user.email || "",
  position_title: user.position_title || "",
  professional_title: user.professional_title || "",

  employees: {
    id: user.employee_id || "",
    employee_code: user.employee_code || "",
    full_name: user.full_name || "",
    phone: user.phone || "",
    email: user.email || "",
    department: user.department || "",
    position_title: user.position_title || "",
    professional_title: user.professional_title || "",
    signature_file_path: user.signature_file_path || "",
    signature_public_url: user.signature_public_url || "",
    signature_name: user.signature_name || "",
  },

  roles: {
    id: user.role_id,
    role_code: user.role_code,
    role_name: user.role_name,

    can_view_dashboard: user.can_view_dashboard,
    can_manage_employees: user.can_manage_employees,
    can_manage_users: user.can_manage_users,
    can_manage_roles: user.can_manage_roles,

    can_view_drug_catalog: user.can_view_drug_catalog,
    can_import_drug_catalog: user.can_import_drug_catalog,
    can_edit_drug_catalog: user.can_edit_drug_catalog,
    can_delete_drug_catalog: user.can_delete_drug_catalog,

    can_view_inventory: user.can_view_inventory,
    can_import_inventory: user.can_import_inventory,
    can_edit_inventory: user.can_edit_inventory,
    can_delete_inventory: user.can_delete_inventory,

    can_view_tickets: user.can_view_tickets,
    can_create_tickets: user.can_create_tickets,
    can_confirm_tickets: user.can_confirm_tickets,
    can_delete_tickets: user.can_delete_tickets,

    can_view_schedule: user.can_view_schedule,
    can_manage_schedule: user.can_manage_schedule,
    can_check_attendance: user.can_check_attendance,

    can_view_system_logs: user.can_view_system_logs,
  },
};

setCurrentUser(loggedInUser);
saveCurrentUserSession(loggedInUser);
setIsLoggedIn(true);
setPassword("");
  } catch (error) {
    console.error(error);
    setLoginError("Có lỗi khi đăng nhập.");
  } finally {
    setIsLoggingIn(false);
  }
};

  if (!isLoggedIn) {
    return (
      <div className="h-screen overflow-hidden bg-gradient-to-br from-sky-50 via-white to-emerald-50 flex items-center justify-center p-3">
        <div className="w-full max-w-[380px] max-h-[94vh] bg-white rounded-[1.5rem] shadow-2xl border border-slate-100 overflow-hidden">
          <div className="bg-gradient-to-br from-cyan-700 to-emerald-600 px-5 py-6 text-white">
  <div className="flex flex-col items-center text-center">
    <div className="h-15 w-30 rounded-[50rem] bg-white p-1 shadow-xl border border-white/50">
      <img
        src="https://i.postimg.cc/FFC0hmJ6/Chat-GPT-Image-20-11-52-16-thg-5-2026-removebg-preview.png"
        alt="PIS Logo"
        className="w-full h-full object-cover object-center scale-[2.6] "
      />
    </div>

    <p className="mt-4 text-sm font-semibold text-cyan-50">
      Pharmacy Information System
    </p>

    <p className="mt-1 text-xs text-cyan-100">
      Hệ thống quản lý nghiệp vụ Khoa Dược
    </p>
  </div>
</div>

          <form onSubmit={handleLogin} className="p-5 space-y-3">
            <div>
              <label className="text-sm font-semibold text-slate-700">
                Mã nhân viên
              </label>
              <input
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                placeholder="Nhập mã nhân viên"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-700">
                Mật khẩu
              </label>
              <input
                type="password"
                className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {loginError && (
  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
    {loginError}
  </div>
)}

            <button
  type="submit"
  disabled={isLoggingIn}
  className="w-full rounded-xl bg-gradient-to-r from-cyan-700 to-emerald-600 text-white py-2.5 text-sm font-semibold shadow-lg hover:opacity-95 active:scale-[0.99] disabled:opacity-60"
>
  {isLoggingIn ? "Đang đăng nhập..." : "Đăng nhập hệ thống"}
</button>

            <p className="text-xs text-center text-slate-400">
              Bản nội bộ dùng cho Khoa Dược
            </p>
          </form>
        </div>
      </div>
    );
  }

 return (
  <div className="h-screen overflow-hidden bg-[#f4f8fb] text-slate-900">
    {/* CHUÔNG THÔNG BÁO GÓC PHẢI */}
    <div className="fixed right-3 top-3 z-[9998]">
      <NotificationBell
  currentUser={currentUser}
  onOpenModule={handleOpenNotificationTarget}
/>
    </div>

    <div className="h-screen overflow-hidden bg-[#f4f8fb] text-slate-900 md:pl-[104px]">
  <div className="h-full max-w-7xl mx-auto px-1 sm:px-4 pt-1 sm:pt-3 pb-18 md:pb-4 overflow-hidden">
    <main className="h-full overflow-y-auto overflow-x-hidden pr-0 sm:pr-1">
      <CurrentPage
  currentUser={currentUser}
  notificationTarget={notificationTarget}
/>
    </main>
  </div>
</div>

    
      {/* SIDEBAR PC */}
<aside className="hidden md:flex fixed left-3 top-3 bottom-3 z-50 w-[88px] flex-col items-center rounded-[2rem] border border-white/70 bg-white/90 px-2 py-3 shadow-xl backdrop-blur-xl">
  <div className="flex flex-col items-center gap-2">
    <img
      src="https://i.postimg.cc/FFC0hmJ6/Chat-GPT-Image-20-11-52-16-thg-5-2026-removebg-preview.png"
      alt="PIS"
      className="h-11 w-11 rounded-2xl object-cover shadow-sm"
    />

    <div className="text-center">
      <div className="text-[11px] font-bold leading-tight text-slate-900">
        PIS
      </div>
      <div className="text-[9px] leading-tight text-slate-400">
        Khoa Dược
      </div>
    </div>
  </div>

  <div className="mt-5 flex w-full flex-1 flex-col items-center gap-2 overflow-y-auto scrollbar-hide">
    {allowedModules.map((item) => {
      const Icon = item.icon;
      const isActive = safeActiveModule === item.id;

      return (
        <button
          key={item.id}
          onClick={() => setActiveModule(item.id)}
          className={[
            "flex w-full flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 transition-all duration-200",
            isActive
              ? "bg-cyan-700 text-white shadow-md"
              : "text-slate-500 hover:bg-slate-100",
          ].join(" ")}
        >
          <Icon size={19} strokeWidth={isActive ? 2.5 : 2} />

          <span className="max-w-full truncate text-[10px] font-semibold leading-none">
            {item.name}
          </span>
        </button>
      );
    })}
  </div>

  <div className="w-full border-t border-slate-100 pt-2">
    <button
      onClick={() => {
  clearCurrentUserSession();
  setIsLoggedIn(false);
  setCurrentUser(null);
  setUsername("");
  setPassword("");
  setActiveModule("dashboard");
}}
      className="flex w-full flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
    >
      <LogOut size={18} />
      <span className="text-[10px] font-semibold">Thoát</span>
    </button>
  </div>
</aside>

{/* DOCK MOBILE */}
<nav className="md:hidden fixed bottom-2 left-1/2 z-50 w-[calc(100%-16px)] max-w-[620px] -translate-x-1/2">
  <div className="mx-auto flex items-center justify-start gap-1.5 overflow-x-auto rounded-3xl border border-white/70 bg-white/90 px-2 py-1.5 shadow-xl backdrop-blur-xl scrollbar-hide">
    {allowedModules.map((item) => {
      const Icon = item.icon;
      const isActive = safeActiveModule === item.id;

      return (
        <button
          key={item.id}
          onClick={() => setActiveModule(item.id)}
          className={[
            "relative flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1.5 transition-all duration-200",
            isActive
              ? "bg-cyan-700 text-white shadow-md"
              : "text-slate-600 hover:bg-slate-100",
          ].join(" ")}
        >
          <Icon size={isActive ? 20 : 18} strokeWidth={isActive ? 2.5 : 2} />

          <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
            {item.name}
          </span>
        </button>
      );
    })}
    <button
  type="button"
  onClick={() => {
    clearCurrentUserSession();
    setIsLoggedIn(false);
    setCurrentUser(null);
    setUsername("");
    setPassword("");
    setActiveModule("dashboard");
  }}
  className="relative flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1.5 text-red-600 transition-all duration-200 hover:bg-red-50"
>
  <LogOut size={18} />
  <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
    Thoát
  </span>
</button>
  </div>
</nav>
    </div>
  );
}

export default App;