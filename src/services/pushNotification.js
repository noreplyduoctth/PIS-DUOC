import { supabase } from "./supabaseClient";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || "";

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = `${base64String}${padding}`
    .replaceAll("-", "+")
    .replaceAll("_", "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
};

export const isPushSupported = () => {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
};

export const registerPushNotification = async ({ currentUser }) => {
  if (!isPushSupported()) {
    throw new Error("Thiết bị hoặc trình duyệt chưa hỗ trợ thông báo đẩy.");
  }

  if (!VAPID_PUBLIC_KEY) {
    throw new Error("Chưa cấu hình VITE_VAPID_PUBLIC_KEY.");
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error("Bạn chưa cho phép nhận thông báo.");
  }

  const registration = await navigator.serviceWorker.register("/PIS-sw.js", {
  scope: "/",
});

// Chờ service worker active hẳn rồi mới subscribe.
// Nếu không có dòng này sẽ dễ lỗi: no active Service Worker.
await navigator.serviceWorker.ready;

const activeRegistration = await navigator.serviceWorker.ready;

let subscription = await activeRegistration.pushManager.getSubscription();

if (!subscription) {
  subscription = await activeRegistration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
}

  const employee = currentUser?.employees || {};

  const payload = {
    user_id: currentUser?.id || null,
    employee_code:
      employee.employee_code ||
      currentUser?.employee_code ||
      currentUser?.username ||
      "",
    username: currentUser?.username || "",
    endpoint: subscription.endpoint,
    subscription_json: subscription.toJSON(),
    device_label: "Điện thoại / trình duyệt",
    user_agent: window.navigator?.userAgent || "",
    is_active: true,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("push_subscriptions").upsert(payload, {
    onConflict: "endpoint",
  });

  if (error) throw error;

  return subscription;
};

export const createAppNotification = async ({
  receiverUserId = null,
  receiverEmployeeCode = "",
  title,
  body,
  moduleKey = "schedule",
  actionKey = "",
  targetUrl = "",
  currentUser = null,
}) => {
  const { error } = await supabase.from("app_notifications").insert({
    receiver_user_id: receiverUserId,
    receiver_employee_code: receiverEmployeeCode,
    title,
    body,
    module_key: moduleKey,
    action_key: actionKey,
    target_url: targetUrl,
    created_by: currentUser?.id || null,
    created_by_username: currentUser?.username || "",
  });

  if (error) throw error;
};
export const sendPushNotification = async ({
  receiverEmployeeCode,
  title,
  body,
  moduleKey = "schedule",
  actionKey = "test_push",
  targetUrl = "/",
  targetTable = "",
  targetId = "",
}) => {
  const { data, error } = await supabase.functions.invoke(
    "send-push-notification",
    {
      body: {
        receiver_employee_code: receiverEmployeeCode,
        title,
        body,
        module_key: moduleKey,
        action_key: actionKey,
        target_url: targetUrl,
        target_table: targetTable || null,
        target_id: targetId ? String(targetId) : null,
      },
    }
  );

  console.log("send-push-notification response:", { data, error });

  if (error) throw error;

  if (!data?.ok) {
    throw new Error(data?.error || "Edge Function trả về lỗi.");
  }

  return data;
};
export const notifyEmployee = async ({
  receiverEmployeeCode,
  title,
  body,
  moduleKey = "system",
  actionKey = "notification",
  targetUrl = "/",
  targetTable = "",
  targetId = "",
}) => {
  if (!receiverEmployeeCode) return null;

  const result = await sendPushNotification({
    receiverEmployeeCode,
    title,
    body,
    moduleKey,
    actionKey,
    targetUrl,
    targetTable,
    targetId,
  });

  return result;
};