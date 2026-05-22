import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CheckCheck,
  Trash2,
  X,
  Square,
  CheckSquare,
  BellRing,
} from "lucide-react";
import { supabase } from "../services/supabaseClient";
import { registerPushNotification } from "../services/pushNotification";

const getCurrentEmployeeCode = (currentUser) => {
  return (
    currentUser?.employees?.employee_code ||
    currentUser?.employee_code ||
    currentUser?.username ||
    ""
  );
};

const formatNotifyTime = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
};

export default function NotificationBell({ currentUser, onOpenModule }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notice, setNotice] = useState("");

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const longPressTimerRef = useRef(null);

  const employeeCode = useMemo(
    () => getCurrentEmployeeCode(currentUser),
    [currentUser]
  );

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  const selectedCount = selectedIds.length;

  const showSmallNotice = (message) => {
    setNotice(message);

    window.setTimeout(() => {
      setNotice("");
    }, 2500);
  };

  const loadNotifications = async () => {
    if (!employeeCode) return;

    const { data, error } = await supabase
      .from("app_notifications")
      .select("*")
      .eq("receiver_employee_code", employeeCode)
      .eq("deleted_by_receiver", false)
      .order("created_at", { ascending: false })
      .limit(80);

    if (error) {
      console.error("Không tải được thông báo:", error);
      return;
    }

    setNotifications(data || []);
  };

  const handleEnablePush = async () => {
    try {
      setLoading(true);

      await registerPushNotification({ currentUser });

      showSmallNotice("Đã bật thông báo trên thiết bị này.");
    } catch (error) {
      console.error("Không bật được thông báo:", error);
      showSmallNotice(error.message || "Không bật được thông báo.");
    } finally {
      setLoading(false);
    }
  };

  const markOneAsRead = async (item) => {
    if (!item?.id || item.is_read) return;

    setNotifications((prev) =>
      prev.map((notification) =>
        notification.id === item.id
          ? {
              ...notification,
              is_read: true,
              read_at: new Date().toISOString(),
            }
          : notification
      )
    );

    const { error } = await supabase
      .from("app_notifications")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (error) {
      console.error("Không đánh dấu đã đọc:", error);
      await loadNotifications();
    }
  };

  const markAllAsRead = async () => {
    if (!employeeCode) return;

    const unreadIds = notifications
      .filter((item) => !item.is_read)
      .map((item) => item.id);

    if (unreadIds.length === 0) return;

    setNotifications((prev) =>
      prev.map((item) => ({
        ...item,
        is_read: true,
        read_at: item.read_at || new Date().toISOString(),
      }))
    );

    const { error } = await supabase
      .from("app_notifications")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .in("id", unreadIds);

    if (error) {
      console.error("Không đánh dấu tất cả đã đọc:", error);
      await loadNotifications();
    }
  };

  const toggleSelectItem = (itemId) => {
    setSelectedIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }

      return [...prev, itemId];
    });
  };

  const enterSelectMode = (itemId) => {
    setSelectMode(true);
    setSelectedIds((prev) => {
      if (prev.includes(itemId)) return prev;
      return [...prev, itemId];
    });
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
  };

  const selectAllNotifications = () => {
    setSelectMode(true);
    setSelectedIds(notifications.map((item) => item.id));
  };

  const deleteNotification = async (item) => {
    if (!item?.id) return;

    setNotifications((prev) =>
      prev.filter((notification) => notification.id !== item.id)
    );

    const { error } = await supabase
      .from("app_notifications")
      .update({
        deleted_by_receiver: true,
        deleted_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (error) {
      console.error("Không xóa được thông báo:", error);
      await loadNotifications();
    }
  };

  const deleteSelectedNotifications = async () => {
    if (selectedIds.length === 0) return;

    const idsToDelete = [...selectedIds];

    setNotifications((prev) =>
      prev.filter((notification) => !idsToDelete.includes(notification.id))
    );

    exitSelectMode();

    const { error } = await supabase
      .from("app_notifications")
      .update({
        deleted_by_receiver: true,
        deleted_at: new Date().toISOString(),
      })
      .in("id", idsToDelete);

    if (error) {
      console.error("Không xóa được thông báo đã chọn:", error);
      showSmallNotice("Không xóa được thông báo đã chọn.");
      await loadNotifications();
      return;
    }

    showSmallNotice(`Đã xóa ${idsToDelete.length} thông báo.`);
  };

  const markSelectedAsRead = async () => {
    if (selectedIds.length === 0) return;

    const idsToMark = [...selectedIds];

    setNotifications((prev) =>
      prev.map((item) =>
        idsToMark.includes(item.id)
          ? {
              ...item,
              is_read: true,
              read_at: item.read_at || new Date().toISOString(),
            }
          : item
      )
    );

    exitSelectMode();

    const { error } = await supabase
      .from("app_notifications")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .in("id", idsToMark);

    if (error) {
      console.error("Không đánh dấu đã đọc thông báo đã chọn:", error);
      showSmallNotice("Không đánh dấu đã đọc được.");
      await loadNotifications();
      return;
    }

    showSmallNotice(`Đã đánh dấu ${idsToMark.length} thông báo là đã đọc.`);
  };

const getModuleFromTargetUrl = (targetUrl) => {
  const url = String(targetUrl || "").toLowerCase();

  if (url.includes("schedule")) return "schedule";
  if (url.includes("attendance")) return "attendance";
  if (url.includes("tickets")) return "tickets";
  if (url.includes("inventory")) return "inventory";
  if (url.includes("drugs")) return "drugs";
  if (url.includes("settings")) return "settings";
  if (url.includes("dashboard")) return "dashboard";

  return "";
};

const getTargetDetailFromUrl = (targetUrl) => {
  const raw = String(targetUrl || "");

  const queryText = raw.includes("?") ? raw.split("?")[1] : "";
  const params = new URLSearchParams(queryText);

  return {
  target_url: raw,
  tab: params.get("tab") || "",
  date: params.get("date") || "",
  id: params.get("id") || "",
  action: params.get("action") || "",
  employee_code: params.get("employee_code") || "",
};
};

const openTarget = async (item) => {
  if (selectMode) {
    toggleSelectItem(item.id);
    return;
  }
  if (item.is_withdrawn) {
  await markOneAsRead(item);
  showSmallNotice("Thông báo này đã được thu hồi vì nội dung không còn tồn tại.");
  return;
}

  await markOneAsRead(item);

  const targetUrl = item?.target_url || "/";
  const moduleId = getModuleFromTargetUrl(targetUrl);
  const targetDetail = getTargetDetailFromUrl(targetUrl);

  if (targetUrl && targetUrl !== "/") {
    window.history.pushState({}, "", targetUrl);
  }

  if (moduleId && typeof onOpenModule === "function") {
    onOpenModule(moduleId, targetDetail);
  }

  setOpen(false);
};

  const handleTouchStart = (item) => {
    window.clearTimeout(longPressTimerRef.current);

    longPressTimerRef.current = window.setTimeout(() => {
      enterSelectMode(item.id);
    }, 550);
  };

  const handleTouchEnd = () => {
    window.clearTimeout(longPressTimerRef.current);
  };

  const handleMouseDown = (item) => {
    window.clearTimeout(longPressTimerRef.current);

    longPressTimerRef.current = window.setTimeout(() => {
      enterSelectMode(item.id);
    }, 650);
  };

  const handleMouseUp = () => {
    window.clearTimeout(longPressTimerRef.current);
  };

  useEffect(() => {
    if (!employeeCode) return;

    loadNotifications();

    const channel = supabase
      .channel(`pis_notifications_${employeeCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "app_notifications",
          filter: `receiver_employee_code=eq.${employeeCode}`,
        },
        () => {
          loadNotifications();
        }
      )
      .subscribe();

    const handleFocus = () => {
      loadNotifications();
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pageshow", handleFocus);
      window.clearTimeout(longPressTimerRef.current);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeCode]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-cyan-50"
        title="Thông báo"
      >
        <Bell size={18} />

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-[9999] flex max-h-[calc(100vh-90px)] w-[380px] max-w-[calc(100vw-20px)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            {selectMode ? (
              <div>
                <div className="text-sm font-black text-slate-900">
                  Đã chọn {selectedCount}
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  Chọn thông báo để xóa hoặc đánh dấu đã đọc
                </div>
              </div>
            ) : (
              <div>
                <div className="text-sm font-black text-slate-900">
                  Thông báo
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  {unreadCount > 0
                    ? `${unreadCount} thông báo chưa đọc`
                    : "Không có thông báo mới"}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={selectMode ? exitSelectMode : () => setOpen(false)}
              className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
              title={selectMode ? "Hủy chọn" : "Đóng"}
            >
              <X size={16} />
            </button>
          </div>

          {notice && (
            <div className="mx-3 mt-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              {notice}
            </div>
          )}

          {selectMode ? (
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <button
                type="button"
                onClick={selectAllNotifications}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Chọn tất cả
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markSelectedAsRead}
                  disabled={selectedCount === 0}
                  className="inline-flex items-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-100 disabled:opacity-40"
                >
                  <CheckCheck size={14} />
                  Đã đọc
                </button>

                <button
                  type="button"
                  onClick={deleteSelectedNotifications}
                  disabled={selectedCount === 0}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40"
                >
                  <Trash2 size={14} />
                  Xóa
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-100 disabled:opacity-50"
              >
                <BellRing size={14} />
                Bật thông báo thiết bị
              </button>

              <button
                type="button"
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <CheckCheck size={14} />
                Đã đọc hết
              </button>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm font-semibold text-slate-500">
                Chưa có thông báo nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((item) => {
                  const checked = selectedIds.includes(item.id);

                  return (
                    <div
                      key={item.id}
                      className={`group flex gap-2 px-3 py-3 ${
                        checked
                          ? "bg-cyan-100"
                          : item.is_read
                          ? "bg-white"
                          : "bg-cyan-50/60"
                      }`}
                      onTouchStart={() => handleTouchStart(item)}
                      onTouchEnd={handleTouchEnd}
                      onTouchMove={handleTouchEnd}
                      onMouseDown={() => handleMouseDown(item)}
                      onMouseUp={handleMouseUp}
                      onMouseLeave={handleMouseUp}
                    >
                      {selectMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item.id)}
                          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-cyan-700"
                          title="Chọn thông báo"
                        >
                          {checked ? (
                            <CheckSquare size={19} />
                          ) : (
                            <Square size={19} />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openTarget(item)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`line-clamp-1 text-sm ${
  item.is_withdrawn
    ? "font-bold text-slate-400 line-through"
    : item.is_read
    ? "font-bold text-slate-800"
    : "font-black text-slate-900"
}`}
                          >
                            {item.title}
                          </div>

                          <div className="shrink-0 text-[10px] font-semibold text-slate-400">
                            {formatNotifyTime(item.created_at)}
                          </div>
                        </div>

                        <div
  className={`mt-1 line-clamp-2 text-xs font-medium ${
    item.is_withdrawn ? "text-slate-400 line-through" : "text-slate-600"
  }`}
>
  {item.is_withdrawn
    ? item.withdrawn_reason || "Thông báo này đã được thu hồi."
    : item.body}
</div>

                        {!item.is_read && (
                          <div className="mt-2 inline-flex rounded-full bg-cyan-700 px-2 py-0.5 text-[10px] font-bold text-white">
                            Mới
                          </div>
                        )}
                      </button>

                      {!selectMode && (
                        <button
                          type="button"
                          onClick={() => deleteNotification(item)}
                          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-100 bg-red-50 text-red-600 hover:bg-red-100"
                          title="Xóa thông báo này"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!selectMode && notifications.length > 0 && (
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-center text-[11px] font-semibold text-slate-500">
              Mẹo: nhấn giữ một thông báo để chọn nhiều và xóa hàng loạt.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
