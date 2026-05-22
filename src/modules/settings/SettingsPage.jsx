import { useEffect, useMemo, useState } from "react";
import {
  Users,
  UserCog,
  ShieldCheck,
  Save,
  RefreshCw,
  Search,
  Lock,
} from "lucide-react";
import { supabase } from "../../services/supabaseClient";
import SignatureBox from "../../components/SignatureBox";

const permissionGroups = [
  {
    title: "Hệ thống",
    items: [
      ["can_view_dashboard", "Xem tổng quan"],
      ["can_manage_employees", "Quản lý nhân viên"],
      ["can_manage_users", "Quản lý tài khoản"],
      ["can_manage_roles", "Quản lý phân quyền"],
      ["can_view_system_logs", "Xem nhật ký hệ thống"],
    ],
  },
  {
    title: "Danh mục thuốc/vật tư",
    items: [
      ["can_view_drug_catalog", "Xem danh mục"],
      ["can_import_drug_catalog", "Import danh mục"],
      ["can_edit_drug_catalog", "Sửa danh mục"],
      ["can_delete_drug_catalog", "Xóa danh mục"],
    ],
  },
  {
    title: "Tồn kho",
    items: [
      ["can_view_inventory", "Xem tồn kho"],
      ["can_import_inventory", "Import tồn kho"],
      ["can_edit_inventory", "Sửa tồn kho"],
      ["can_delete_inventory", "Xóa tồn kho"],
    ],
  },
  {
    title: "Phiếu",
    items: [
      ["can_view_tickets", "Xem phiếu"],
      ["can_create_tickets", "Tạo phiếu"],
      ["can_confirm_tickets", "Xác nhận phiếu"],
      ["can_delete_tickets", "Xóa phiếu"],
    ],
  },
  {
    title: "Lịch trực / chấm công",
    items: [
      ["can_view_schedule", "Xem lịch"],
      ["can_manage_schedule", "Quản lý lịch"],
      ["can_check_attendance", "Chấm công"],
    ],
  },
];

function Notice({ type = "info", children }) {
  const style =
    type === "error"
      ? "border-red-200 bg-red-50 text-red-700"
      : type === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-cyan-200 bg-cyan-50 text-cyan-700";

  return (
    <div className={`rounded-xl border px-3 py-2 text-xs ${style}`}>
      {children}
    </div>
  );
}
function PersonalAccountPanel({
  currentUser,
  loading,
  onOpenSignature,
  onOpenSignatureHistory,
  signatureRefreshKey = 0,
}) {
  const [mySignatureRequests, setMySignatureRequests] = useState([]);

  const [passwordForm, setPasswordForm] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [profileForm, setProfileForm] = useState({
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
});

  const [departmentSigners, setDepartmentSigners] = useState([]);
  const [departmentSignerForm, setDepartmentSignerForm] = useState({
  employee_code: "",
  full_name: "",
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
  signer_password: "",
  request_reason: "Tạo nhân viên/người ký cho tài khoản khoa/phòng",
});
const [signerPasswordModal, setSignerPasswordModal] = useState({
  open: false,
  signerId: "",
  employeeCode: "",
  fullName: "",
  oldPassword: "",
  newPassword: "",
  confirmPassword: "",
});
const [signatureHistoryModal, setSignatureHistoryModal] = useState({
  open: false,
  signer: null,
});
  
  const [profileNotice, setProfileNotice] = useState("");
  const [profileNoticeType, setProfileNoticeType] = useState("info");
  const employee = currentUser?.employees || {};
const role = currentUser?.roles || {};
const isDepartmentAccount = currentUser?.account_type === "department";

const employeeCode = isDepartmentAccount
  ? currentUser?.username || ""
  : employee.employee_code || currentUser?.username || "";

const fullName = isDepartmentAccount
  ? currentUser?.display_name || currentUser?.username || ""
  : employee.full_name || currentUser?.display_name || currentUser?.username || "";

const department = isDepartmentAccount
  ? currentUser?.department_name || currentUser?.display_name || "Khoa/phòng"
  : employee.department || currentUser?.department_name || "Khoa Dược";
    useEffect(() => {
  const loadProfileData = async () => {
    if (!currentUser?.id || !employeeCode) return;

    const { data, error } = await supabase.rpc("pis_get_my_signature_requests", {
      p_actor_id: currentUser.id,
      p_owner_code: employeeCode,
    });

    if (!error) {
      setMySignatureRequests(data || []);
    }

    if (currentUser?.account_type !== "department") return;

    const { data: signerData, error: signerError } = await supabase.rpc(
      "pis_get_department_account_signers",
      {
        p_actor_id: currentUser.id,
      }
    );

    if (signerError) {
      console.error(signerError);
      setDepartmentSigners([]);
      return;
    }

    const nextDepartmentSigners = signerData || [];

    const signerIds = nextDepartmentSigners
      .map((item) => item.id)
      .filter(Boolean);

    const signerCodes = nextDepartmentSigners
      .map((item) => item.employee_code)
      .filter(Boolean);

    let allSignatureRequests = [];

    if (signerIds.length > 0) {
      const { data: byIdData, error: byIdError } = await supabase
        .from("signature_requests")
        .select("*")
        .eq("owner_type", "department_signer")
        .in("owner_id", signerIds)
        .order("requested_at", { ascending: false });

      if (!byIdError) {
        allSignatureRequests = [...allSignatureRequests, ...(byIdData || [])];
      }
    }

    if (signerCodes.length > 0) {
      const { data: byCodeData, error: byCodeError } = await supabase
        .from("signature_requests")
        .select("*")
        .eq("owner_type", "department_signer")
        .in("owner_code", signerCodes)
        .order("requested_at", { ascending: false });

      if (!byCodeError) {
        allSignatureRequests = [...allSignatureRequests, ...(byCodeData || [])];
      }
    }

    const uniqueSignatureRequests = Array.from(
      new Map(allSignatureRequests.map((item) => [item.id, item])).values()
    ).sort(
      (a, b) =>
        new Date(b.requested_at || b.reviewed_at || 0) -
        new Date(a.requested_at || a.reviewed_at || 0)
    );

    setMySignatureRequests((prev) => {
      const otherRequests = (prev || []).filter(
        (item) => item.owner_type !== "department_signer"
      );

      return [...otherRequests, ...uniqueSignatureRequests];
    });

    const enrichedSigners = nextDepartmentSigners.map((signer) => {
      const history = uniqueSignatureRequests.filter(
        (request) =>
          request.owner_id === signer.id ||
          request.owner_code === signer.employee_code
      );

      const latestRequest = history[0] || null;
      const pendingRequest =
        history.find((request) => request.status === "pending") || null;
      const approvedRequest =
        history.find((request) => request.status === "approved") || null;
      const rejectedRequest =
        history.find((request) => request.status === "rejected") || null;

      return {
        ...signer,
        signature_history: history,
        latest_signature_request: latestRequest,
        pending_signature_request: pendingRequest,
        approved_signature_request: approvedRequest,
        rejected_signature_request: rejectedRequest,
      };
    });

    setDepartmentSigners(enrichedSigners);
  };

  loadProfileData();
}, [
  currentUser?.id,
  employeeCode,
  currentUser?.account_type,
  signatureRefreshKey,
]);
 
useEffect(() => {
  if (isDepartmentAccount) {
    setProfileForm({
      phone: currentUser?.phone || "",
      email: currentUser?.email || "",
      position_title: currentUser?.position_title || "",
      professional_title: currentUser?.professional_title || "",
    });
    return;
  }

  setProfileForm({
    phone: employee.phone || "",
    email: employee.email || "",
    position_title: employee.position_title || "",
    professional_title: employee.professional_title || "",
  });
}, [
  isDepartmentAccount,
  currentUser?.phone,
  currentUser?.email,
  currentUser?.position_title,
  currentUser?.professional_title,
  employee.phone,
  employee.email,
  employee.position_title,
  employee.professional_title,
]);
  const showProfileNotice = (message, type = "info") => {
  setProfileNotice(message);
  setProfileNoticeType(type);
  window.setTimeout(() => setProfileNotice(""), 3500);
};
const handleChangeMyPassword = async (e) => {
  e.preventDefault();

  if (!passwordForm.old_password || !passwordForm.new_password) {
    showProfileNotice("Vui lòng nhập mật khẩu cũ và mật khẩu mới.", "error");
    return;
  }

  if (passwordForm.new_password !== passwordForm.confirm_password) {
    showProfileNotice("Mật khẩu mới nhập lại chưa khớp.", "error");
    return;
  }

  const { error } = await supabase.rpc("pis_change_my_password", {
    p_actor_id: currentUser.id,
    p_old_password: passwordForm.old_password,
    p_new_password: passwordForm.new_password,
  });

  if (error) {
    console.error(error);
    showProfileNotice(error.message || "Không đổi được mật khẩu.", "error");
    return;
  }

  showProfileNotice("Đã đổi mật khẩu đăng nhập.", "success");

  setPasswordForm({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
};

const handleSaveMyProfile = async (e) => {
  e.preventDefault();

  const { error } = await supabase.rpc("pis_update_my_profile", {
    p_actor_id: currentUser.id,
    p_phone: profileForm.phone,
    p_email: profileForm.email,
    p_position_title: profileForm.position_title,
    p_professional_title: profileForm.professional_title,
  });

  if (error) {
    console.error(error);
    showProfileNotice(error.message || "Không lưu được thông tin cá nhân.", "error");
    return;
  }

  showProfileNotice("Đã lưu thông tin cá nhân. Đăng xuất rồi đăng nhập lại để tải lại dữ liệu mới.", "success");
};
const handleSubmitDepartmentSignerRequest = async (e) => {
  e.preventDefault();

  if (!departmentSignerForm.employee_code) {
    showProfileNotice("Vui lòng nhập mã nhân viên.", "error");
    return;
  }

  if (!departmentSignerForm.full_name) {
    showProfileNotice("Vui lòng nhập họ tên nhân viên.", "error");
    return;
  }

  if (!departmentSignerForm.signer_password) {
    showProfileNotice("Vui lòng nhập mật khẩu ký riêng cho nhân viên.", "error");
    return;
  }

  try {
    const { error } = await supabase.from("department_signer_requests").insert({
      department_account_id: currentUser.id,
      department_username: currentUser.username || "",
      department_name:
        currentUser.department_name || currentUser.display_name || department,

      employee_code: departmentSignerForm.employee_code,
      full_name: departmentSignerForm.full_name,
      phone: departmentSignerForm.phone || "",
      email: departmentSignerForm.email || "",
      position_title: departmentSignerForm.position_title || "",
      professional_title: departmentSignerForm.professional_title || "",

      signer_password: departmentSignerForm.signer_password,
      request_reason:
        departmentSignerForm.request_reason ||
        "Tạo nhân viên/người ký cho tài khoản khoa/phòng",

      status: "pending",
      requested_by: currentUser.id,
      requested_by_username: currentUser.username || "",
      requested_at: new Date().toISOString(),

      reviewed_by: null,
      reviewed_by_username: null,
      reviewed_at: null,
      review_note: null,
    });

    if (error) {
      console.error(error);
      showProfileNotice(
        error.message || "Không gửi được yêu cầu tạo nhân viên/người ký.",
        "error"
      );
      return;
    }

    showProfileNotice(
      "Đã gửi yêu cầu tạo nhân viên/người ký chờ quản trị duyệt.",
      "success"
    );

    setDepartmentSignerForm({
      employee_code: "",
      full_name: "",
      phone: "",
      email: "",
      position_title: "",
      professional_title: "",
      signer_password: "",
      request_reason: "Tạo nhân viên/người ký cho tài khoản khoa/phòng",
    });
  } catch (error) {
    console.error(error);
    showProfileNotice("Có lỗi khi gửi yêu cầu tạo nhân viên/người ký.", "error");
  }
};
const handleChangeSignerPassword = async (e) => {
  e.preventDefault();

  if (!signerPasswordModal.signerId) {
    showProfileNotice("Không xác định được người ký cần đổi mật khẩu.", "error");
    return;
  }

  if (!signerPasswordModal.oldPassword) {
    showProfileNotice("Vui lòng nhập mật khẩu ký cũ.", "error");
    return;
  }

  if (!signerPasswordModal.newPassword) {
    showProfileNotice("Vui lòng nhập mật khẩu ký mới.", "error");
    return;
  }

  if (signerPasswordModal.newPassword !== signerPasswordModal.confirmPassword) {
    showProfileNotice("Mật khẩu ký mới nhập lại chưa khớp.", "error");
    return;
  }

  try {
    const { data: signerRow, error: getError } = await supabase
      .from("department_signer_requests")
      .select("id, signer_password")
      .eq("id", signerPasswordModal.signerId)
      .single();

    if (getError) {
      console.error(getError);
      showProfileNotice("Không kiểm tra được mật khẩu ký cũ.", "error");
      return;
    }

    if ((signerRow?.signer_password || "") !== signerPasswordModal.oldPassword) {
      showProfileNotice("Mật khẩu ký cũ không đúng.", "error");
      return;
    }

    const { error: updateError } = await supabase
      .from("department_signer_requests")
      .update({
        signer_password: signerPasswordModal.newPassword,
      })
      .eq("id", signerPasswordModal.signerId);

    if (updateError) {
      console.error(updateError);
      showProfileNotice("Không đổi được mật khẩu ký.", "error");
      return;
    }

    showProfileNotice("Đã đổi mật khẩu ký.", "success");

    setSignerPasswordModal({
      open: false,
      signerId: "",
      employeeCode: "",
      fullName: "",
      oldPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  } catch (error) {
    console.error(error);
    showProfileNotice("Có lỗi khi đổi mật khẩu ký.", "error");
  }
};
  return (
  <div className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-3">
  <div className="text-sm font-bold text-slate-900">
    Thông tin tài khoản
  </div>
  <div className="mt-1 text-xs text-slate-500">
    Có thể sửa thông tin cá nhân, trừ mã nhân viên và họ tên.
  </div>

<form onSubmit={handleSaveMyProfile} className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-sm">
    <div className="rounded-2xl bg-white p-3">
      <div className="text-xs text-slate-400">Mã nhân viên / tài khoản</div>
      <div className="font-semibold text-slate-800">{employeeCode}</div>
    </div>

    <div className="rounded-2xl bg-white p-3">
      <div className="text-xs text-slate-400">
  {isDepartmentAccount ? "Tên tài khoản/khoa phòng" : "Họ tên"}
</div>
      <div className="font-semibold text-slate-800">{fullName}</div>
    </div>

    <div>
      <label className="text-xs font-semibold text-slate-600">
        Số điện thoại
      </label>
      <input
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
        value={profileForm.phone}
        onChange={(e) =>
          setProfileForm((prev) => ({
            ...prev,
            phone: e.target.value,
          }))
        }
      />
    </div>

    <div>
      <label className="text-xs font-semibold text-slate-600">
        Email
      </label>
      <input
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
        value={profileForm.email}
        onChange={(e) =>
          setProfileForm((prev) => ({
            ...prev,
            email: e.target.value,
          }))
        }
      />
    </div>

    <div>
      <label className="text-xs font-semibold text-slate-600">
  {isDepartmentAccount ? "Người/đơn vị phụ trách" : "Chức vụ"}
</label>
      <input
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
        value={profileForm.position_title}
        onChange={(e) =>
          setProfileForm((prev) => ({
            ...prev,
            position_title: e.target.value,
          }))
        }
      />
    </div>

    <div>
      <label className="text-xs font-semibold text-slate-600">
  {isDepartmentAccount ? "Ghi chú / mô tả" : "Chức danh chuyên môn"}
</label>
      <input
        className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
        value={profileForm.professional_title}
        onChange={(e) =>
          setProfileForm((prev) => ({
            ...prev,
            professional_title: e.target.value,
          }))
        }
      />
    </div>

    <div className="rounded-2xl bg-white p-3">
      <div className="text-xs text-slate-400">Khoa/phòng</div>
      <div className="font-semibold text-slate-800">
        {department || "Chưa có"}
      </div>
    </div>

    <div className="rounded-2xl bg-white p-3">
      <div className="text-xs text-slate-400">Vai trò</div>
      <div className="font-semibold text-slate-800">
        {role.role_name || "Chưa có"}
      </div>
    </div>

    <button
      type="submit"
      className="h-9 rounded-xl bg-cyan-700 px-4 text-xs font-semibold text-white"
    >
      Lưu thông tin cá nhân
    </button>
  </form>

  <form
    onSubmit={handleChangeMyPassword}
    className="mt-3 rounded-2xl bg-white p-3"
  >
    <div className="mb-2 text-sm font-bold text-slate-900">
      Đổi mật khẩu đăng nhập
    </div>

    <div className="space-y-2">
      <input
        type="password"
        className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
        placeholder="Mật khẩu cũ"
        value={passwordForm.old_password}
        onChange={(e) =>
          setPasswordForm((prev) => ({
            ...prev,
            old_password: e.target.value,
          }))
        }
      />

      <input
        type="password"
        className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
        placeholder="Mật khẩu mới"
        value={passwordForm.new_password}
        onChange={(e) =>
          setPasswordForm((prev) => ({
            ...prev,
            new_password: e.target.value,
          }))
        }
      />

      <input
        type="password"
        className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
        placeholder="Nhập lại mật khẩu mới"
        value={passwordForm.confirm_password}
        onChange={(e) =>
          setPasswordForm((prev) => ({
            ...prev,
            confirm_password: e.target.value,
          }))
        }
      />
    </div>

    <button
      type="submit"
      className="mt-3 h-9 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
    >
      Đổi mật khẩu
    </button>
  </form>
</div>
      {!isDepartmentAccount && (
  <div className="rounded-3xl border border-slate-100 bg-white p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="text-sm font-bold text-slate-900">
              Chữ ký cá nhân
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Chữ ký mới hoặc tạo lại đều phải được quản trị duyệt trước khi sử dụng.
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenSignature({
                ownerType: "employee",
                ownerId: employee.id,
                ownerCode: employeeCode,
                ownerName: fullName,
                ownerDepartment: department,
                oldFilePath: employee.signature_file_path,
                oldPublicUrl: employee.signature_public_url,
                signatureName: employee.signature_name || fullName,
              })
            }
            disabled={loading || !employeeCode || !fullName}
            className="h-9 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white disabled:opacity-50"
          >
            {employee.signature_public_url ? "Tạo lại chữ ký" : "Đăng ký chữ ký"}
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="mb-2 text-xs font-semibold text-slate-500">
            Chữ ký đang được duyệt / đã duyệt
          </div>

          {employee.signature_public_url ? (
  <button
    type="button"
    onClick={() =>
      onOpenSignatureHistory({
        ownerType: "employee",
        ownerId: employee.id,
        ownerCode: employeeCode,
        ownerName: fullName,
        currentSignatureUrl: employee.signature_public_url,
        currentSignatureDate: employee.signature_approved_at,
      })
    }
    className="rounded-xl bg-white p-1 hover:bg-cyan-50"
    title="Xem lịch sử thay đổi chữ ký"
  >
    <img
      src={employee.signature_public_url}
      alt="Chữ ký hiện tại"
      className="h-16 max-w-[260px] object-contain"
    />
  </button>
) : (
            <div className="text-sm text-slate-400">
              Chưa có chữ ký đã duyệt.
            </div>
            
          )}
        </div>
{mySignatureRequests.length > 0 && (
  <div className="mt-3 rounded-2xl border border-amber-100 bg-amber-50 p-3">
    <div className="mb-2 text-xs font-bold text-amber-700">
      Lịch sử / trạng thái chữ ký
    </div>

    <div className="space-y-2">
      {mySignatureRequests.map((item) => (
        <div
          key={item.id}
          className="rounded-xl bg-white p-2 text-xs text-slate-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">
              {item.status === "pending"
                ? "Đang chờ duyệt"
                : item.status === "approved"
                ? "Đã duyệt"
                : "Đã từ chối"}
            </span>

            <span className="text-slate-400">
              {item.requested_at
                ? new Date(item.requested_at).toLocaleString("vi-VN")
                : ""}
            </span>
          </div>

          {item.new_signature_public_url && (
            <img
              src={item.new_signature_public_url}
              alt="Chữ ký đã gửi"
              className="mt-2 h-10 max-w-[180px] object-contain"
            />
          )}

          {item.request_reason && (
            <div className="mt-1 text-slate-500">
              Lý do: {item.request_reason}
            </div>
          )}

          {item.review_note && (
            <div className="mt-1 text-slate-500">
              Ghi chú duyệt: {item.review_note}
            </div>
          )}
        </div>
      ))}
    </div>
  </div>
)}
        <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs text-amber-700">
          Sau khi gửi chữ ký, tài khoản quản trị cần vào mục Duyệt chữ ký để phê duyệt.
          Chữ ký cũ vẫn giữ nguyên cho đến khi chữ ký mới được duyệt.
        </div>
        </div>
      )}
      {isDepartmentAccount && (
  <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-3">
    <div className="mb-3 shrink-0">
      <div className="text-sm font-bold text-slate-900">
        Nhân viên của khoa/phòng
      </div>
      <div className="mt-1 text-xs text-slate-500">
        Thêm nhân viên được phép ký phiếu cho tài khoản khoa/phòng. Mỗi nhân viên có mật khẩu ký riêng và phải chờ quản trị duyệt.
      </div>
    </div>
<div className="min-h-0 flex-1 overflow-y-auto pr-1">
    <form
      onSubmit={handleSubmitDepartmentSignerRequest}
      className="mb-3 rounded-2xl bg-white p-3"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
  <div>
    <label className="text-xs font-semibold text-slate-600">
      Mã nhân viên
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Ví dụ: 002166"
      value={departmentSignerForm.employee_code}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          employee_code: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Họ tên nhân viên
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Nhập họ tên"
      value={departmentSignerForm.full_name}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          full_name: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Số điện thoại
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Số điện thoại"
      value={departmentSignerForm.phone}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          phone: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Email
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Email nếu có"
      value={departmentSignerForm.email}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          email: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Chức vụ
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Ví dụ: Điều dưỡng trưởng"
      value={departmentSignerForm.position_title}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          position_title: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Chức danh chuyên môn
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Ví dụ: Dược sĩ, Bác sĩ, Điều dưỡng"
      value={departmentSignerForm.professional_title}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          professional_title: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Mật khẩu ký riêng
    </label>
    <input
      type="password"
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      placeholder="Mật khẩu dùng khi ký phiếu"
      value={departmentSignerForm.signer_password}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          signer_password: e.target.value,
        }))
      }
    />
  </div>

  <div>
    <label className="text-xs font-semibold text-slate-600">
      Khoa/phòng
    </label>
    <div className="mt-1 flex h-9 items-center rounded-xl border border-slate-100 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
      {department}
    </div>
  </div>

  <div className="sm:col-span-2">
    <label className="text-xs font-semibold text-slate-600">
      Lý do yêu cầu
    </label>
    <input
      className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
      value={departmentSignerForm.request_reason}
      onChange={(e) =>
        setDepartmentSignerForm((prev) => ({
          ...prev,
          request_reason: e.target.value,
        }))
      }
    />
  </div>
</div>

<button
  type="submit"
  className="mt-3 h-9 rounded-xl bg-cyan-700 px-4 text-xs font-semibold text-white"
>
  Gửi quản trị duyệt
</button>
    </form>

    <div className="rounded-2xl bg-white p-3">
      <div className="mb-2 text-xs font-bold text-slate-600">
        Danh sách nhân viên/người ký của khoa phòng
      </div>

      {departmentSigners.length === 0 ? (
        <div className="text-xs text-slate-400">
          Chưa có nhân viên nào được duyệt cho tài khoản khoa/phòng này.
        </div>
      ) : (
        <div className="space-y-2">
          {departmentSigners.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-100 p-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
  <div className="text-sm font-semibold text-slate-800">
    {item.employee_code} - {item.full_name}
  </div>

  <div className="text-xs text-slate-400">
    {item.phone || ""} · {item.department_name || ""}
  </div>

  <button
    type="button"
    onClick={() =>
      setSignerPasswordModal({
        open: true,
        signerId: item.id,
        employeeCode: item.employee_code || "",
        fullName: item.full_name || "",
        oldPassword: "",
        newPassword: "",
        confirmPassword: "",
      })
    }
    className="mt-2 h-7 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200"
  >
    Đổi mật khẩu ký
  </button>
</div>

              <div className="flex flex-col items-end gap-2">
  {(() => {
    const pendingRequest = item.pending_signature_request;
    const latestRequest = item.latest_signature_request;
    const rejectedRequest = item.rejected_signature_request;

    const approvedDate =
      item.signature_approved_at ||
      item.approved_signature_request?.reviewed_at ||
      item.approved_signature_request?.requested_at ||
      "";

    if (pendingRequest) {
      return (
        <div className="flex flex-col items-end gap-1">
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
            Đang chờ duyệt chữ ký
          </div>

          {pendingRequest.new_signature_public_url && (
            <button
              type="button"
              onClick={() =>
                setSignatureHistoryModal({
                  open: true,
                  signer: item,
                })
              }
              className="rounded-xl bg-white p-1"
            >
              <img
                src={pendingRequest.new_signature_public_url}
                alt="Chữ ký đang chờ duyệt"
                className="h-8 max-w-[120px] object-contain"
              />
            </button>
          )}

          <div className="text-[11px] text-slate-400">
            Gửi lúc:{" "}
            {pendingRequest.requested_at
              ? new Date(pendingRequest.requested_at).toLocaleString("vi-VN")
              : ""}
          </div>
        </div>
      );
    }

    return (
      <>
        <div className="flex items-center gap-2">
          {item.signature_public_url ? (
            <button
              type="button"
              onClick={() =>
                setSignatureHistoryModal({
                  open: true,
                  signer: item,
                })
              }
              className="rounded-xl bg-white p-1"
              title="Xem lịch sử chữ ký"
            >
              <img
                src={item.signature_public_url}
                alt="Chữ ký"
                className="h-8 max-w-[120px] object-contain"
              />
            </button>
          ) : (
            <button
  type="button"
  onClick={() =>
    onOpenSignatureHistory({
      ownerType: "department_signer",
      ownerId: item.id,
      ownerCode: item.employee_code,
      ownerName: item.full_name,
      currentSignatureUrl: item.signature_public_url,
      currentSignatureDate: item.signature_approved_at,
    })
  }
  className="text-xs text-amber-600 hover:text-cyan-700"
>
  Chưa có chữ ký duyệt
</button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenSignature({
                ownerType: "department_signer",
                ownerId: item.id,
                ownerCode: item.employee_code,
                ownerName: item.full_name,
                ownerDepartment: item.department_name || department,
                oldFilePath: item.signature_file_path || "",
                oldPublicUrl: item.signature_public_url || "",
                signatureName: item.signature_name || item.full_name,
              })
            }
            className="h-8 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
          >
            {item.signature_public_url ? "Tạo lại chữ ký" : "Đăng ký chữ ký"}
          </button>
        </div>

        {approvedDate && (
          <button
            type="button"
            onClick={() =>
              setSignatureHistoryModal({
                open: true,
                signer: item,
              })
            }
            className="text-[11px] text-slate-400 hover:text-cyan-700"
          >
            Cập nhật chữ ký:{" "}
            {new Date(approvedDate).toLocaleString("vi-VN")}
          </button>
        )}

        {!approvedDate && latestRequest?.requested_at && (
          <button
            type="button"
            onClick={() =>
              setSignatureHistoryModal({
                open: true,
                signer: item,
              })
            }
            className="text-[11px] text-slate-400 hover:text-cyan-700"
          >
            Lần gửi gần nhất:{" "}
            {new Date(latestRequest.requested_at).toLocaleString("vi-VN")}
          </button>
        )}

        {rejectedRequest && (
          <div className="text-xs text-red-600">
            Có chữ ký từng bị từ chối.
          </div>
        )}
      </>
    );
  })()}
</div>
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  </div>
)}
{signerPasswordModal.open && (
  <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="w-full max-w-[420px] rounded-3xl bg-white p-4 shadow-2xl">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Đổi mật khẩu ký
          </h3>
          <p className="text-xs text-slate-500">
            {signerPasswordModal.employeeCode} - {signerPasswordModal.fullName}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setSignerPasswordModal({
              open: false,
              signerId: "",
              employeeCode: "",
              fullName: "",
              oldPassword: "",
              newPassword: "",
              confirmPassword: "",
            })
          }
          className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
        >
          Đóng
        </button>
      </div>

      <form onSubmit={handleChangeSignerPassword} className="space-y-2">
        <div>
          <label className="text-xs font-semibold text-slate-600">
            Mật khẩu ký cũ
          </label>
          <input
            type="password"
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
            value={signerPasswordModal.oldPassword}
            onChange={(e) =>
              setSignerPasswordModal((prev) => ({
                ...prev,
                oldPassword: e.target.value,
              }))
            }
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600">
            Mật khẩu ký mới
          </label>
          <input
            type="password"
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
            value={signerPasswordModal.newPassword}
            onChange={(e) =>
              setSignerPasswordModal((prev) => ({
                ...prev,
                newPassword: e.target.value,
              }))
            }
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600">
            Nhập lại mật khẩu ký mới
          </label>
          <input
            type="password"
            className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
            value={signerPasswordModal.confirmPassword}
            onChange={(e) =>
              setSignerPasswordModal((prev) => ({
                ...prev,
                confirmPassword: e.target.value,
              }))
            }
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() =>
              setSignerPasswordModal({
                open: false,
                signerId: "",
                employeeCode: "",
                fullName: "",
                oldPassword: "",
                newPassword: "",
                confirmPassword: "",
              })
            }
            className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-600"
          >
            Hủy
          </button>

          <button
            type="submit"
            className="h-9 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white"
          >
            Lưu mật khẩu ký
          </button>
        </div>
      </form>
    </div>
  </div>
)}
        {signatureHistoryModal.open && signatureHistoryModal.signer && (
  <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="flex max-h-[85vh] w-full max-w-[620px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="shrink-0 border-b border-slate-100 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Lịch sử thay đổi chữ ký
            </h3>
            <p className="text-xs text-slate-500">
              {signatureHistoryModal.signer.employee_code} -{" "}
              {signatureHistoryModal.signer.full_name}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setSignatureHistoryModal({
                open: false,
                signer: null,
              })
            }
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
          >
            Đóng
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {signatureHistoryModal.signer.signature_public_url && (
          <div className="mb-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
            <div className="mb-2 text-xs font-bold text-emerald-700">
              Chữ ký hiện đang sử dụng
            </div>
            <img
              src={signatureHistoryModal.signer.signature_public_url}
              alt="Chữ ký hiện tại"
              className="h-14 max-w-[220px] object-contain"
            />
            {signatureHistoryModal.signer.signature_approved_at && (
              <div className="mt-2 text-xs text-emerald-700">
                Cập nhật:{" "}
                {new Date(
                  signatureHistoryModal.signer.signature_approved_at
                ).toLocaleString("vi-VN")}
              </div>
            )}
          </div>
        )}

        {(signatureHistoryModal.signer.signature_history || []).length === 0 ? (
          <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-400">
            Chưa có lịch sử thay đổi chữ ký.
          </div>
        ) : (
          <div className="space-y-3">
            {(signatureHistoryModal.signer.signature_history || []).map(
              (request) => (
                <div
                  key={request.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        request.status === "pending"
                          ? "bg-amber-100 text-amber-700"
                          : request.status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {request.status === "pending"
                        ? "Đang chờ duyệt"
                        : request.status === "approved"
                        ? "Đã duyệt"
                        : "Đã từ chối"}
                    </div>

                    <div className="text-xs text-slate-400">
                      Gửi:{" "}
                      {request.requested_at
                        ? new Date(request.requested_at).toLocaleString("vi-VN")
                        : ""}
                    </div>
                  </div>

                  {request.new_signature_public_url && (
                    <img
                      src={request.new_signature_public_url}
                      alt="Chữ ký trong lịch sử"
                      className="mb-2 h-12 max-w-[220px] object-contain"
                    />
                  )}

                  <div className="grid grid-cols-1 gap-1 text-xs text-slate-500 sm:grid-cols-2">
                    <div>
                      Người gửi: {request.requested_by_username || ""}
                    </div>
                    <div>
                      Người duyệt: {request.reviewed_by_username || ""}
                    </div>
                    <div>
                      Duyệt lúc:{" "}
                      {request.reviewed_at
                        ? new Date(request.reviewed_at).toLocaleString("vi-VN")
                        : "Chưa duyệt"}
                    </div>
                    <div>
                      Lý do: {request.request_reason || ""}
                    </div>
                  </div>

                  {request.review_note && (
                    <div className="mt-2 text-xs text-slate-500">
                      Ghi chú duyệt: {request.review_note}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  </div>
)}
        {profileNotice && (
  <div
    className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
      profileNoticeType === "error"
        ? "border-red-200 bg-red-50 text-red-700"
        : profileNoticeType === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-cyan-200 bg-cyan-50 text-cyan-700"
    }`}
  >
    {profileNotice}
  </div>
)}   
      
    </div>
  );
}
function SettingsPage({ currentUser }) {
  const [activeTab, setActiveTab] = useState("users");
  const [employees, setEmployees] = useState([]);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [departmentAccounts, setDepartmentAccounts] = useState([]);
const [signers, setSigners] = useState([]);
const [signatureRequests, setSignatureRequests] = useState([]);
const [departmentSignerRequests, setDepartmentSignerRequests] = useState([]);
const [approvedDepartmentSigners, setApprovedDepartmentSigners] = useState([]);
const [adminDeptSignerForm, setAdminDeptSignerForm] = useState({
  department_account_id: "",
  employee_code: "",
  full_name: "",
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
  signer_password: "",
  request_reason: "Admin tạo nhân viên/người ký cho khoa/phòng",
});  

  const [keyword, setKeyword] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("info");
  const [loading, setLoading] = useState(false);
  const [signatureRefreshKey, setSignatureRefreshKey] = useState(0);

  const [employeeForm, setEmployeeForm] = useState({
  id: "",
  employee_code: "",
  full_name: "",
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
  signature_file_path: "",
  signature_public_url: "",
  signature_name: "",
  is_active: true,
});
  const [departmentForm, setDepartmentForm] = useState({
  username: "",
  display_name: "",
  department_name: "",
  role_id: "",
  password: "",
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
  is_active: true,
});

const [signerForm, setSignerForm] = useState({
  id: "",
  employee_code: "",
  full_name: "",
  department: "",
  signer_password: "",
  signature_file_path: "",
  signature_public_url: "",
  signature_name: "",
  is_active: true,
  source_type: "signer",
});
const [signatureModal, setSignatureModal] = useState({
  open: false,
  ownerType: "",
  ownerId: "",
  ownerCode: "",
  ownerName: "",
  ownerDepartment: "",
  oldFilePath: "",
  oldPublicUrl: "",
  signatureName: "",
  dataUrl: "",
  reason: "",
});
  const [userForm, setUserForm] = useState({
    employee_id: "",
    role_id: "",
    password: "",
    is_active: true,
  });

  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [roleDraft, setRoleDraft] = useState({});
  const [roleForm, setRoleForm] = useState({
    role_code: "",
    role_name: "",
    description: "",
  });

  const actorId = currentUser?.id;
  const isAdmin = currentUser?.roles?.role_code === "ADMIN";
  const dataUrlToBlob = async (dataUrl) => {
  const response = await fetch(dataUrl);
  return await response.blob();
};

const cleanFileName = (text) => {
  return String(text || "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\w.-]/g, "");
};

const uploadSignatureToStorage = async ({ dataUrl, ownerType, ownerCode, department }) => {
  if (!dataUrl || !dataUrl.startsWith("data:image")) {
    return {
      filePath: "",
      publicUrl: "",
    };
  }

  const blob = await dataUrlToBlob(dataUrl);

  const safeCode = cleanFileName(ownerCode);
  const safeDepartment = cleanFileName(department || "general");
  const timestamp = Date.now();

  const filePath =
    ownerType === "employee"
      ? `employees/${safeCode}_${timestamp}.png`
      : `signers/${safeDepartment}/${safeCode}_${timestamp}.png`;

  const { error: uploadError } = await supabase.storage
    .from("signatures")
    .upload(filePath, blob, {
      contentType: "image/png",
      upsert: true,
    });

  if (uploadError) {
    console.error(uploadError);
    throw new Error("Không upload được chữ ký.");
  }

  const { data } = supabase.storage
    .from("signatures")
    .getPublicUrl(filePath);

  return {
    filePath,
    publicUrl: data.publicUrl,
  };
};
const openSignatureModal = (payload) => {
  setSignatureModal({
    open: true,
    ownerType: payload.ownerType || "",
    ownerId: payload.ownerId || "",
    ownerCode: payload.ownerCode || "",
    ownerName: payload.ownerName || "",
    ownerDepartment: payload.ownerDepartment || "",
    oldFilePath: payload.oldFilePath || "",
    oldPublicUrl: payload.oldPublicUrl || "",
    signatureName: payload.signatureName || "",
    dataUrl: "",
    reason: payload.oldPublicUrl ? "Tạo lại chữ ký" : "Đăng ký chữ ký lần đầu",
  });
};

const closeSignatureModal = () => {
  setSignatureModal({
    open: false,
    ownerType: "",
    ownerId: "",
    ownerCode: "",
    ownerName: "",
    ownerDepartment: "",
    oldFilePath: "",
    oldPublicUrl: "",
    signatureName: "",
    dataUrl: "",
    reason: "",
  });
};
const [signatureHistoryViewer, setSignatureHistoryViewer] = useState({
  open: false,
  title: "",
  ownerType: "",
  ownerId: "",
  ownerCode: "",
  ownerName: "",
  currentSignatureUrl: "",
  currentSignatureDate: "",
  history: [],
});

const openSignatureHistoryViewer = async ({
  ownerType,
  ownerId,
  ownerCode,
  ownerName,
  currentSignatureUrl,
  currentSignatureDate,
}) => {
  try {
    setLoading(true);

    let query = supabase
      .from("signature_requests")
      .select("*")
      .order("requested_at", { ascending: false });

    if (ownerType) {
      query = query.eq("owner_type", ownerType);
    }

    if (ownerId) {
      query = query.eq("owner_id", ownerId);
    } else if (ownerCode) {
      query = query.eq("owner_code", ownerCode);
    }

    const { data, error } = await query;

    if (error) {
      console.error(error);
      showNotice("Không tải được lịch sử chữ ký.", "error");
      return;
    }

    setSignatureHistoryViewer({
      open: true,
      title: "Lịch sử thay đổi chữ ký",
      ownerType: ownerType || "",
      ownerId: ownerId || "",
      ownerCode: ownerCode || "",
      ownerName: ownerName || "",
      currentSignatureUrl: currentSignatureUrl || "",
      currentSignatureDate: currentSignatureDate || "",
      history: data || [],
    });
  } catch (error) {
    console.error(error);
    showNotice("Có lỗi khi mở lịch sử chữ ký.", "error");
  } finally {
    setLoading(false);
  }
};



  const showNotice = (message, type = "info") => {
    setNotice(message);
    setNoticeType(type);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const loadData = async () => {
  if (!actorId) return;

  try {
    setLoading(true);

    const { data, error } = await supabase.rpc("pis_admin_list_settings", {
      p_actor_id: actorId,
    });

    if (error) {
      console.error(error);
      showNotice(error.message || "Không tải được dữ liệu cài đặt.", "error");
      return;
    }

    const nextEmployees = data?.employees || [];
    const nextRoles = data?.roles || [];
    const nextUsers = data?.users || [];
    const nextDepartmentAccounts = data?.department_accounts || [];
    const baseSigners = data?.signers || [];

    setEmployees(nextEmployees);
    setRoles(nextRoles);
    setUsers(nextUsers);
    setDepartmentAccounts(nextDepartmentAccounts);

    // Lấy thêm người ký là nhân viên khoa/phòng đã duyệt
    const { data: approvedDeptSigners, error: approvedDeptSignersError } =
      await supabase
        .from("department_signer_requests")
        .select("*")
        .eq("status", "approved")
        .order("reviewed_at", { ascending: false });

    if (approvedDeptSignersError) {
      console.error(approvedDeptSignersError);
      setSigners(baseSigners);
    } else {
      const mappedDepartmentSigners = (approvedDeptSigners || []).map(
        (item) => ({
          id: item.id,
          employee_code: item.employee_code,
          full_name: item.full_name,
          department: item.department_name,
          phone: item.phone,
          email: item.email,
          position_title: item.position_title,
          professional_title: item.professional_title,
          signature_file_path: item.signature_file_path,
          signature_public_url: item.signature_public_url,
          signature_name: item.signature_name,
          signature_approved_at: item.signature_approved_at,
          is_active: true,
          source_type: "department_signer",
        })
      );

      setSigners([...mappedDepartmentSigners, ...baseSigners]);
    }

    // Danh sách chữ ký chờ duyệt
    const { data: signatureRequestData, error: signatureRequestError } =
      await supabase.rpc("pis_admin_list_signature_requests", {
        p_actor_id: actorId,
      });

    if (signatureRequestError) {
      console.error(signatureRequestError);
      showNotice(
        signatureRequestError.message ||
          "Không tải được danh sách chữ ký chờ duyệt.",
        "error"
      );
      setSignatureRequests([]);
    } else {
      setSignatureRequests(signatureRequestData || []);
    }

    // Danh sách yêu cầu nhân viên khoa/phòng chờ duyệt
    const { data: deptSignerRequestData, error: deptSignerRequestError } =
      await supabase.rpc("pis_admin_list_department_signer_requests", {
        p_actor_id: actorId,
      });

    if (deptSignerRequestError) {
      console.error(deptSignerRequestError);
      showNotice(
        deptSignerRequestError.message ||
          "Không tải được yêu cầu nhân viên khoa/phòng.",
        "error"
      );
      setDepartmentSignerRequests([]);
    } else {
      setDepartmentSignerRequests(deptSignerRequestData || []);
    }

    // Danh sách nhân viên khoa/phòng đã duyệt
    const { data: approvedDeptSignerData, error: approvedDeptSignerError } =
      await supabase
        .from("department_signer_requests")
        .select("*")
        .eq("status", "approved")
        .order("reviewed_at", { ascending: false });

    if (approvedDeptSignerError) {
      console.error(approvedDeptSignerError);
      setApprovedDepartmentSigners([]);
    } else {
      setApprovedDepartmentSigners(approvedDeptSignerData || []);
    }

    // Nạp vai trò mặc định cho tab phân quyền
    if (nextRoles.length > 0) {
      const currentRole =
        nextRoles.find((item) => item.id === selectedRoleId) || nextRoles[0];

      setSelectedRoleId(currentRole.id);
      setRoleDraft(currentRole);
    }
  } catch (error) {
    console.error(error);
    showNotice("Có lỗi khi tải dữ liệu.", "error");
  } finally {
    setLoading(false);
  }
};

  useEffect(() => {
    loadData();
  }, [actorId]);

  const filteredEmployees = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return employees;

    return employees.filter((item) => {
      return (
        item.employee_code?.toLowerCase().includes(q) ||
        item.full_name?.toLowerCase().includes(q) ||
        item.phone?.toLowerCase().includes(q)
      );
    });
  }, [employees, keyword]);

  const filteredUsers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return users;

    return users.filter((item) => {
      return (
        item.username?.toLowerCase().includes(q) ||
        item.full_name?.toLowerCase().includes(q) ||
        item.phone?.toLowerCase().includes(q) ||
        item.role_name?.toLowerCase().includes(q)
      );
    });
  }, [users, keyword]);
const handleSubmitSignatureRequest = async () => {
  if (!signatureModal.dataUrl?.startsWith("data:image")) {
    showNotice("Vui lòng ký trong khung trước khi gửi duyệt.", "error");
    return;
  }

  if (!signatureModal.ownerCode || !signatureModal.ownerName) {
    showNotice("Thiếu thông tin người sở hữu chữ ký.", "error");
    return;
  }

  try {
    setLoading(true);

    const uploaded = await uploadSignatureToStorage({
      dataUrl: signatureModal.dataUrl,
      ownerType: signatureModal.ownerType,
      ownerCode: signatureModal.ownerCode,
      department: signatureModal.ownerDepartment,
    });

    if (!uploaded?.filePath || !uploaded?.publicUrl) {
      showNotice("Upload chữ ký chưa thành công, chưa có đường dẫn file.", "error");
      return;
    }

    const { error } = await supabase.rpc("pis_submit_signature_request", {
      p_actor_id: actorId,
      p_owner_type: signatureModal.ownerType,
      p_owner_id: signatureModal.ownerId || null,
      p_owner_code: signatureModal.ownerCode,
      p_owner_name: signatureModal.ownerName,
      p_owner_department: signatureModal.ownerDepartment,
      p_old_signature_file_path: signatureModal.oldFilePath || "",
      p_old_signature_public_url: signatureModal.oldPublicUrl || "",
      p_new_signature_file_path: uploaded.filePath,
      p_new_signature_public_url: uploaded.publicUrl,
      p_new_signature_name: signatureModal.signatureName || signatureModal.ownerName,
      p_request_reason: signatureModal.reason || "Đăng ký chữ ký",
    });

    if (error) {
      console.error("Lỗi gửi yêu cầu duyệt chữ ký:", error);
      showNotice(error.message || "Không gửi được yêu cầu duyệt chữ ký.", "error");
      return;
    }

    showNotice("Đã gửi chữ ký chờ quản trị duyệt.", "success");
closeSignatureModal();

setSignatureRefreshKey((prev) => prev + 1);

await loadData();
  } catch (error) {
    console.error("Lỗi khi gửi chữ ký:", error);
    showNotice(
      error?.message || "Có lỗi khi upload hoặc gửi chữ ký chờ duyệt.",
      "error"
    );
  } finally {
    setLoading(false);
  }
};
  const handleSaveEmployee = async (e) => {
  e.preventDefault();

  if (!employeeForm.employee_code || !employeeForm.full_name) {
    showNotice("Vui lòng nhập mã nhân viên và họ tên.", "error");
    return;
  }

  try {
    setLoading(true);

    let signatureFilePath = employeeForm.signature_file_path || "";
    let signaturePublicUrl = employeeForm.signature_public_url || "";

    if (employeeForm.signature_data_url?.startsWith("data:image")) {
      const uploaded = await uploadSignatureToStorage({
        dataUrl: employeeForm.signature_data_url,
        ownerType: "employee",
        ownerCode: employeeForm.employee_code,
      });

      signatureFilePath = uploaded.filePath;
      signaturePublicUrl = uploaded.publicUrl;
    }

    const { error } = await supabase.rpc("pis_admin_upsert_employee", {
      p_actor_id: actorId,
      p_employee_code: employeeForm.employee_code,
      p_full_name: employeeForm.full_name,
      p_phone: employeeForm.phone,
      p_email: employeeForm.email,
      p_position_title: employeeForm.position_title,
      p_professional_title: employeeForm.professional_title,
      p_signature_file_path: signatureFilePath,
      p_signature_public_url: signaturePublicUrl,
      p_signature_name: employeeForm.signature_name,
      p_is_active: employeeForm.is_active,
    });

    if (error) {
      console.error(error);
      showNotice(error.message || "Không lưu được nhân viên.", "error");
      return;
    }

    showNotice("Đã lưu nhân viên và chữ ký.", "success");

    setEmployeeForm({
      employee_code: "",
      full_name: "",
      phone: "",
      email: "",
      position_title: "",
      professional_title: "",
      signature_file_path: "",
      signature_public_url: "",
      signature_name: "",
      signature_data_url: "",
      is_active: true,
    });

    await loadData();
  } finally {
    setLoading(false);
  }
};

  const handleSaveUser = async (e) => {
    e.preventDefault();

    if (!userForm.employee_id || !userForm.role_id) {
      showNotice("Vui lòng chọn nhân viên và vai trò.", "error");
      return;
    }

    try {
      setLoading(true);

      const { error } = await supabase.rpc("pis_admin_upsert_user", {
        p_actor_id: actorId,
        p_employee_id: userForm.employee_id,
        p_role_id: userForm.role_id,
        p_password: userForm.password,
        p_is_active: userForm.is_active,
      });

      if (error) {
        console.error(error);
        showNotice(error.message || "Không lưu được tài khoản.", "error");
        return;
      }

      showNotice("Đã lưu tài khoản.", "success");

      setUserForm({
        employee_id: "",
        role_id: "",
        password: "",
        is_active: true,
      });

      await loadData();
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();

    if (!roleForm.role_code || !roleForm.role_name) {
      showNotice("Vui lòng nhập mã vai trò và tên vai trò.", "error");
      return;
    }

    try {
      setLoading(true);

      const { error } = await supabase.rpc("pis_admin_create_role", {
        p_actor_id: actorId,
        p_role_code: roleForm.role_code,
        p_role_name: roleForm.role_name,
        p_description: roleForm.description,
      });

      if (error) {
        console.error(error);
        showNotice(error.message || "Không tạo được vai trò.", "error");
        return;
      }

      showNotice("Đã tạo vai trò. Hãy tích quyền cho vai trò mới.", "success");

      setRoleForm({
        role_code: "",
        role_name: "",
        description: "",
      });

      await loadData();
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRole = (roleId) => {
    const role = roles.find((item) => item.id === roleId);
    setSelectedRoleId(roleId);
    setRoleDraft(role || {});
  };

  const handleTogglePermission = (key) => {
    setRoleDraft((prev) => ({
      ...prev,
      [key]: !Boolean(prev[key]),
    }));
  };
const handleSaveDepartmentAccount = async (e) => {
  e.preventDefault();

  if (
  !departmentForm.username ||
  !departmentForm.display_name ||
  !departmentForm.department_name ||
  !departmentForm.role_id
) {
  showNotice(
    "Vui lòng nhập đủ tài khoản, tên hiển thị, khoa/phòng và vai trò.",
    "error"
  );
  return;
}

  try {
    setLoading(true);

    const { error } = await supabase.rpc("pis_admin_upsert_department_account", {
  p_actor_id: actorId,
  p_username: departmentForm.username,
  p_display_name: departmentForm.display_name,
  p_department_name: departmentForm.department_name,
  p_role_id: departmentForm.role_id,
  p_password: departmentForm.password,
  p_phone: departmentForm.phone,
  p_email: departmentForm.email,
  p_position_title: departmentForm.position_title,
  p_professional_title: departmentForm.professional_title,
  p_is_active: departmentForm.is_active,
});

    if (error) {
      console.error(error);
      showNotice(error.message || "Không lưu được tài khoản khoa/phòng.", "error");
      return;
    }

    showNotice("Đã lưu tài khoản khoa/phòng.", "success");

    setDepartmentForm({
  username: "",
  display_name: "",
  department_name: "",
  role_id: "",
  password: "",
  phone: "",
  email: "",
  position_title: "",
  professional_title: "",
  is_active: true,
});

    await loadData();
  } finally {
    setLoading(false);
  }
};
const handleSaveSigner = async (e) => {
  e.preventDefault();

  if (
    !signerForm.employee_code ||
    !signerForm.full_name ||
    !signerForm.department
  ) {
    showNotice("Vui lòng nhập mã nhân viên, họ tên và khoa/phòng.", "error");
    return;
  }

  try {
    setLoading(true);

    let signatureFilePath = signerForm.signature_file_path || "";
    let signaturePublicUrl = signerForm.signature_public_url || "";

    if (signerForm.signature_data_url?.startsWith("data:image")) {
      const uploaded = await uploadSignatureToStorage({
        dataUrl: signerForm.signature_data_url,
        ownerType: "signer",
        ownerCode: signerForm.employee_code,
        department: signerForm.department,
      });

      signatureFilePath = uploaded.filePath;
      signaturePublicUrl = uploaded.publicUrl;
    }

    const { error } = await supabase.rpc("pis_admin_upsert_signer", {
      p_actor_id: actorId,
      p_employee_code: signerForm.employee_code,
      p_full_name: signerForm.full_name,
      p_department: signerForm.department,
      p_signer_password: signerForm.signer_password,
      p_signature_file_path: signatureFilePath,
      p_signature_public_url: signaturePublicUrl,
      p_signature_name: signerForm.signature_name,
      p_is_active: signerForm.is_active,
    });

    if (error) {
      console.error(error);
      showNotice(error.message || "Không lưu được người ký.", "error");
      return;
    }

    showNotice("Đã lưu người ký và chữ ký.", "success");

    setSignerForm({
      employee_code: "",
      full_name: "",
      department: "",
      signer_password: "",
      signature_file_path: "",
      signature_public_url: "",
      signature_name: "",
      signature_data_url: "",
      is_active: true,
    });

    await loadData();
  } finally {
    setLoading(false);
  }
};
const handleReviewSignatureRequest = async (requestId, action) => {
  try {
    setLoading(true);

    const { error } = await supabase.rpc("pis_admin_review_signature_request", {
      p_actor_id: actorId,
      p_request_id: requestId,
      p_action: action,
      p_review_note:
        action === "approved" ? "Đã duyệt chữ ký" : "Từ chối chữ ký",
    });

    if (error) {
      console.error(error);
      showNotice(error.message || "Không xử lý được yêu cầu chữ ký.", "error");
      return;
    }

    showNotice(
      action === "approved" ? "Đã duyệt chữ ký." : "Đã từ chối chữ ký.",
      "success"
    );

    await loadData();
  } finally {
    setLoading(false);
  }
};
const handleReviewDepartmentSignerRequest = async (requestId, action) => {
  try {
    setLoading(true);

    const { error } = await supabase.rpc(
      "pis_admin_review_department_signer_request",
      {
        p_actor_id: actorId,
        p_request_id: requestId,
        p_action: action,
        p_review_note:
          action === "approved"
            ? "Đã duyệt nhân viên khoa/phòng"
            : "Từ chối nhân viên khoa/phòng",
      }
    );

    if (error) {
      console.error(error);
      showNotice(
        error.message || "Không xử lý được yêu cầu nhân viên khoa/phòng.",
        "error"
      );
      return;
    }

    showNotice(
      action === "approved"
        ? "Đã duyệt nhân viên khoa/phòng."
        : "Đã từ chối nhân viên khoa/phòng.",
      "success"
    );

    await loadData();
  } finally {
    setLoading(false);
  }
};
const handleAdminCreateDepartmentSignerRequest = async (e) => {
  e.preventDefault();

  const selectedDepartment = departmentAccounts.find(
    (item) => item.id === adminDeptSignerForm.department_account_id
  );

  if (!selectedDepartment) {
    showNotice("Vui lòng chọn tài khoản khoa/phòng.", "error");
    return;
  }

  if (!adminDeptSignerForm.employee_code || !adminDeptSignerForm.full_name) {
    showNotice("Vui lòng nhập mã nhân viên và họ tên.", "error");
    return;
  }

  if (!adminDeptSignerForm.signer_password) {
    showNotice("Vui lòng nhập mật khẩu ký riêng.", "error");
    return;
  }

  try {
    setLoading(true);

    const { error } = await supabase.from("department_signer_requests").insert({
      department_account_id: selectedDepartment.id,
      department_username: selectedDepartment.username || "",
      department_name: selectedDepartment.department_name || "",

      employee_code: adminDeptSignerForm.employee_code,
      full_name: adminDeptSignerForm.full_name,
      phone: adminDeptSignerForm.phone || "",
      email: adminDeptSignerForm.email || "",
      position_title: adminDeptSignerForm.position_title || "",
      professional_title: adminDeptSignerForm.professional_title || "",
      signer_password: adminDeptSignerForm.signer_password,

      request_reason:
        adminDeptSignerForm.request_reason ||
        "Admin tạo nhân viên/người ký cho khoa/phòng",

      status: "pending",
      requested_by: actorId,
      requested_by_username: currentUser?.username || "admin",
      requested_at: new Date().toISOString(),

      reviewed_by: null,
      reviewed_by_username: null,
      reviewed_at: null,
      review_note: null,
    });

    if (error) {
      console.error(error);
      showNotice(error.message || "Không tạo được yêu cầu nhân viên khoa/phòng.", "error");
      return;
    }

    showNotice("Đã tạo yêu cầu nhân viên khoa/phòng. Vào tab Duyệt NV khoa/phòng để duyệt.", "success");

    setAdminDeptSignerForm({
      department_account_id: "",
      employee_code: "",
      full_name: "",
      phone: "",
      email: "",
      position_title: "",
      professional_title: "",
      signer_password: "",
      request_reason: "Admin tạo nhân viên/người ký cho khoa/phòng",
    });

    await loadData();
  } finally {
    setLoading(false);
  }
};
  const handleSaveRole = async () => {
    if (!selectedRoleId) {
      showNotice("Vui lòng chọn vai trò.", "error");
      return;
    }

    try {
      setLoading(true);

      const permissions = {};

      permissionGroups.forEach((group) => {
        group.items.forEach(([key]) => {
          permissions[key] = Boolean(roleDraft[key]);
        });
      });

      const { error } = await supabase.rpc("pis_admin_update_role_permissions", {
        p_actor_id: actorId,
        p_role_id: selectedRoleId,
        p_permissions: permissions,
      });

      if (error) {
        console.error(error);
        showNotice(error.message || "Không lưu được phân quyền.", "error");
        return;
      }

      showNotice("Đã cập nhật phân quyền.", "success");
      await loadData();
    } finally {
      setLoading(false);
    }
  };

  const fillEmployeeForm = (item) => {
  setActiveTab("employees");
  setEmployeeForm({
    id: item.id || "",
    employee_code: item.employee_code || "",
    full_name: item.full_name || "",
    phone: item.phone || "",
    email: item.email || "",
    position_title: item.position_title || "",
    professional_title: item.professional_title || "",
    signature_file_path: item.signature_file_path || "",
    signature_public_url: item.signature_public_url || "",
    signature_name: item.signature_name || "",
    is_active: item.is_active ?? true,
  });
};

  const fillUserForm = (item) => {
    setActiveTab("users");
    setUserForm({
      employee_id: item.employee_id || "",
      role_id: item.role_id || "",
      password: "",
      is_active: item.is_active ?? true,
    });
  };

  if (!isAdmin) {
  return (
    <div className="h-full max-h-full overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-slate-100 bg-white p-3">
          <h2 className="truncate text-lg font-bold text-slate-900">
            Tài khoản cá nhân
          </h2>
          <p className="truncate text-xs text-slate-500">
            Xem thông tin cá nhân và gửi chữ ký chờ quản trị duyệt.
          </p>

          {notice && (
            <div className="mt-2">
              <Notice type={noticeType}>{notice}</Notice>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 pb-24">
         <PersonalAccountPanel
  currentUser={currentUser}
  loading={loading}
  onOpenSignature={openSignatureModal}
  onOpenSignatureHistory={openSignatureHistoryViewer}
  signatureRefreshKey={signatureRefreshKey}
/>
        </div>

        {signatureModal.open && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
            <div className="w-full max-w-[520px] rounded-3xl bg-white p-4 shadow-2xl">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Tạo chữ ký chờ duyệt
                  </h3>
                  <p className="text-xs text-slate-500">
                    {signatureModal.ownerCode} - {signatureModal.ownerName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeSignatureModal}
                  className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Đóng
                </button>
              </div>

              <div className="mb-3">
                <label className="text-xs font-semibold text-slate-600">
                  Tên dưới chữ ký
                </label>
                <input
                  className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
                  value={signatureModal.signatureName}
                  onChange={(e) =>
                    setSignatureModal((prev) => ({
                      ...prev,
                      signatureName: e.target.value,
                    }))
                  }
                />
              </div>

              <SignatureBox
                value={signatureModal.dataUrl}
                onChange={(dataUrl) =>
                  setSignatureModal((prev) => ({
                    ...prev,
                    dataUrl,
                  }))
                }
                height={150}
              />

              <div className="mt-3">
                <label className="text-xs font-semibold text-slate-600">
                  Lý do tạo / tạo lại chữ ký
                </label>
                <input
                  className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
                  placeholder="Ví dụ: đăng ký lần đầu, đổi chữ ký..."
                  value={signatureModal.reason}
                  onChange={(e) =>
                    setSignatureModal((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeSignatureModal}
                  className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-600"
                >
                  Hủy
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSubmitSignatureRequest();
                  }}
                  disabled={loading}
                  className="h-10 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white shadow-md hover:bg-cyan-800 disabled:opacity-60"
                >
                  {loading ? "Đang gửi..." : "Gửi quản trị duyệt"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

  return (
  <div className="h-full max-h-full overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-slate-100 bg-white p-2 sm:p-3">
         <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
  <div className="min-w-0 shrink-0">
    <h2 className="truncate text-lg font-bold text-slate-900">
      Cài đặt hệ thống
    </h2>
    <p className="truncate text-xs text-slate-500">
      Quản lý nhân viên, tài khoản và phân quyền.
    </p>
  </div>

  <div className="flex min-w-0 flex-1 items-center justify-start gap-2 overflow-x-auto lg:justify-center scrollbar-hide">
    <button
      onClick={() => setActiveTab("users")}
      className={`flex h-8 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
        activeTab === "users"
          ? "bg-cyan-700 text-white"
          : "bg-slate-50 text-slate-600"
      }`}
    >
      <UserCog size={15} />
      Tài khoản
    </button>

    <button
      onClick={() => setActiveTab("employees")}
      className={`flex h-8 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
        activeTab === "employees"
          ? "bg-cyan-700 text-white"
          : "bg-slate-50 text-slate-600"
      }`}
    >
      <Users size={15} />
      Nhân viên
    </button>

    <button
      onClick={() => setActiveTab("roles")}
      className={`flex h-8 min-w-[96px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
        activeTab === "roles"
          ? "bg-cyan-700 text-white"
          : "bg-slate-50 text-slate-600"
      }`}
    >
      <ShieldCheck size={15} />
      Phân quyền
    </button>

    <button
      onClick={() => setActiveTab("departments")}
      className={`flex h-8 min-w-[100px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
        activeTab === "departments"
          ? "bg-cyan-700 text-white"
          : "bg-slate-50 text-slate-600"
      }`}
    >
      Khoa/phòng
    </button>

    <button
      onClick={() => setActiveTab("signers")}
      className={`flex h-8 min-w-[90px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
        activeTab === "signers"
          ? "bg-cyan-700 text-white"
          : "bg-slate-50 text-slate-600"
      }`}
    >
      Người ký
    </button>
    <button
  onClick={() => setActiveTab("signature_approvals")}
  className={`flex h-8 min-w-[110px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
    activeTab === "signature_approvals"
      ? "bg-cyan-700 text-white"
      : "bg-slate-50 text-slate-600"
  }`}
>
  Duyệt chữ ký
  {signatureRequests.length > 0 && (
    <span className="ml-1 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white">
      {signatureRequests.length}
    </span>
  )}
</button>
<button
  onClick={() => setActiveTab("department_signer_approvals")}
  className={`flex h-8 min-w-[145px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold ${
    activeTab === "department_signer_approvals"
      ? "bg-cyan-700 text-white"
      : "bg-slate-50 text-slate-600"
  }`}
>
  Duyệt NV khoa/phòng
  {departmentSignerRequests.length > 0 && (
    <span className="ml-1 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white">
      {departmentSignerRequests.length}
    </span>
  )}
</button>
  </div>

  <button
    onClick={loadData}
    disabled={loading}
    className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
  >
    <RefreshCw size={14} />
    Làm mới
  </button>
</div>



          

          {notice && (
            <div className="mt-2">
              <Notice type={noticeType}>{notice}</Notice>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-hidden p-2 sm:p-3">
          {activeTab === "users" && (
            <div className="grid h-full min-h-0 grid-cols-1 grid-rows-[auto_1fr] gap-2 overflow-hidden lg:grid-cols-[300px_1fr] lg:grid-rows-1">
              <form
                onSubmit={handleSaveUser}
                className="overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-2 lg:flex lg:h-full lg:min-h-0 lg:flex-col"
              >
                <h3 className="mb-2 flex shrink-0 items-center gap-2 text-sm font-bold">
                  <Lock size={15} />
                  Tạo / sửa tài khoản
                </h3>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-1 lg:overflow-y-auto lg:pr-1">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Nhân viên
                    </label>
                   
                    <select
                      className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
                      value={userForm.employee_id}
                      onChange={(e) =>
                        setUserForm((prev) => ({
                          ...prev,
                          employee_id: e.target.value,
                        }))
                      }
                    >
                      <option value="">Chọn nhân viên</option>
                      {employees.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.employee_code} - {item.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Vai trò
                    </label>
                    <select
                      className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
                      value={userForm.role_id}
                      onChange={(e) =>
                        setUserForm((prev) => ({
                          ...prev,
                          role_id: e.target.value,
                        }))
                      }
                    >
                      <option value="">Chọn vai trò</option>
                      {roles.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.role_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Mật khẩu mới
                    </label>
                    <input
                      className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
                      placeholder="Để trống nếu không đổi"
                      value={userForm.password}
                      onChange={(e) =>
                        setUserForm((prev) => ({
                          ...prev,
                          password: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <label className="flex h-8 items-center gap-2 rounded-xl bg-white px-3 text-xs">
                    <input
                      type="checkbox"
                      checked={userForm.is_active}
                      onChange={(e) =>
                        setUserForm((prev) => ({
                          ...prev,
                          is_active: e.target.checked,
                        }))
                      }
                    />
                    Tài khoản đang hoạt động
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 flex h-8 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white shadow-md disabled:opacity-60"
                >
                  <Save size={14} />
                  Lưu tài khoản
                </button>
              </form>

              <div className="min-h-0 overflow-hidden rounded-3xl border border-slate-100">
                <div className="max-h-[55vh] overflow-auto pb-16">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Mã NV</th>
                        <th className="px-3 py-2">Họ tên</th>
                        <th className="px-3 py-2">SĐT</th>
                        <th className="px-3 py-2">Vai trò</th>
                        <th className="px-3 py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => fillUserForm(item)}
                          className="cursor-pointer border-t border-slate-100 hover:bg-cyan-50"
                        >
                          <td className="px-3 py-2 font-semibold">
                            {item.username}
                          </td>
                          <td className="px-3 py-2">{item.full_name}</td>
                          <td className="px-3 py-2">{item.phone || ""}</td>
                          <td className="px-3 py-2">{item.role_name}</td>
                          <td className="px-3 py-2">
                            {item.is_active ? "Đang mở" : "Đã khóa"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "employees" && (
  <div className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-hidden xl:grid-cols-[420px_1fr]">
    {/* CỘT TRÁI: FORM NHÂN VIÊN */}
    <form
      onSubmit={handleSaveEmployee}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-3"
    >
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Users size={16} />
            Thêm / sửa nhân viên
          </h3>
          <p className="text-xs text-slate-500">
            Chọn một dòng bên phải để sửa.
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white shadow-md disabled:opacity-60"
        >
          <Save size={15} />
          Lưu
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 pb-20">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Mã nhân viên
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.employee_code}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  employee_code: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Họ tên
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.full_name}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  full_name: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Số điện thoại
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.phone}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  phone: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Email
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.email}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  email: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Chức vụ
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.position_title}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  position_title: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Chức danh chuyên môn
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.professional_title}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  professional_title: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Tên dưới chữ ký
            </label>
            <input
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={employeeForm.signature_name || ""}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  signature_name: e.target.value,
                }))
              }
            />
          </div>

          <label className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <input
              type="checkbox"
              checked={employeeForm.is_active}
              onChange={(e) =>
                setEmployeeForm((prev) => ({
                  ...prev,
                  is_active: e.target.checked,
                }))
              }
            />
            Nhân viên đang làm việc
          </label>
        </div>

        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
  <div className="mb-2 flex items-center justify-between gap-2">
    <div>
      <div className="text-xs font-semibold text-slate-600">
        Chữ ký nhân viên
      </div>
      <div className="text-[11px] text-slate-400">
        Chữ ký mới phải được quản trị duyệt trước khi dùng.
      </div>
    </div>

    <button
      type="button"
      onClick={() =>
        openSignatureModal({
          ownerType: "employee",
          ownerId: employeeForm.id,
          ownerCode: employeeForm.employee_code,
          ownerName: employeeForm.full_name,
          ownerDepartment: "Khoa Dược",
          oldFilePath: employeeForm.signature_file_path,
          oldPublicUrl: employeeForm.signature_public_url,
          signatureName: employeeForm.signature_name || employeeForm.full_name,
        })
      }
      disabled={!employeeForm.employee_code || !employeeForm.full_name}
      className="h-8 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-50"
    >
      {employeeForm.signature_public_url ? "Tạo lại chữ ký" : "Tạo chữ ký"}
    </button>
  </div>

  {employeeForm.signature_public_url ? (
    <img
      src={employeeForm.signature_public_url}
      alt="Chữ ký hiện tại"
      className="h-12 max-w-[220px] object-contain"
    />
  ) : (
    <div className="text-xs text-slate-400">Chưa có chữ ký đã duyệt.</div>
  )}
</div>
      </div>
    </form>

    {/* CỘT PHẢI: DANH SÁCH NHÂN VIÊN */}
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white">
      <div className="shrink-0 border-b border-slate-100 bg-slate-50 px-3 py-2">
        <div className="text-sm font-bold text-slate-800">
          Danh sách nhân viên
        </div>
        <div className="text-xs text-slate-500">
          Bấm vào dòng để nạp dữ liệu sang form bên trái.
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-20">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">Mã NV</th>
              <th className="px-3 py-2">Họ tên</th>
              <th className="px-3 py-2">SĐT</th>
              <th className="px-3 py-2">Chức vụ</th>
              <th className="px-3 py-2">Chữ ký</th>
              
              <th className="px-3 py-2">Trạng thái</th>
            </tr>
          </thead>

          <tbody>
            {filteredEmployees.map((item) => (
              <tr
                key={item.id}
                onClick={() => fillEmployeeForm(item)}
                className="cursor-pointer border-t border-slate-100 hover:bg-cyan-50"
              >
                <td className="px-3 py-2 font-semibold">
                  {item.employee_code}
                </td>
                <td className="px-3 py-2">{item.full_name}</td>
                <td className="px-3 py-2">{item.phone || ""}</td>
                <td className="px-3 py-2">{item.position_title || ""}</td>
<td className="px-3 py-2">
  {item.signature_public_url ? (
    <img
      src={item.signature_public_url}
      alt="Chữ ký"
      className="h-8 max-w-[120px] object-contain"
    />
  ) : (
    <span className="text-xs text-slate-400">Chưa có</span>
  )}
</td>
<td className="px-3 py-2">
  {item.is_active ? "Đang làm" : "Nghỉ/khóa"}
</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
)}

          {activeTab === "roles" && (
   <div className="grid h-full min-h-0 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-[260px_1fr]">
             <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-2">
                <h3 className="mb-2 shrink-0 text-sm font-bold">Vai trò</h3>

                <form
  onSubmit={handleCreateRole}
  className="mb-2 shrink-0 rounded-2xl bg-white p-1.5"
>
                  <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                    <input
                     className="h-7 w-full rounded-lg border border-slate-200 px-2 text-[11px] outline-none"
                      placeholder="Mã vai trò"
                      value={roleForm.role_code}
                      onChange={(e) =>
                        setRoleForm((prev) => ({
                          ...prev,
                          role_code: e.target.value,
                        }))
                      }
                    />

                    <input
                     className="h-7 w-full rounded-lg border border-slate-200 px-2 text-[11px] outline-none"
                      placeholder="Tên vai trò"
                      value={roleForm.role_name}
                      onChange={(e) =>
                        setRoleForm((prev) => ({
                          ...prev,
                          role_name: e.target.value,
                        }))
                      }
                    />

                    <input
                      className="col-span-2 h-8 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none lg:col-span-1"
                      placeholder="Mô tả"
                      value={roleForm.description}
                      onChange={(e) =>
                        setRoleForm((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                    />

                    <button
                      type="submit"
                      disabled={loading}
                     className="col-span-2 h-7 rounded-lg bg-cyan-700 px-3 text-[11px] font-semibold text-white disabled:opacity-60 lg:col-span-1"
                    >
                      Tạo vai trò
                    </button>
                  </div>
                </form>

                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 pb-20">
  {roles.map((role) => (
                    <button
                      key={role.id}
                      onClick={() => handleSelectRole(role.id)}
                      className={`w-full rounded-2xl px-3 py-2 text-left text-sm ${
                        selectedRoleId === role.id
                          ? "bg-cyan-700 text-white"
                          : "bg-white text-slate-700 hover:bg-cyan-50"
                      }`}
                    >
                      <div className="font-semibold leading-tight">
                        {role.role_name}
                      </div>
                      <div className="text-[10px] opacity-80">
                        {role.role_code}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 overflow-hidden rounded-3xl border border-slate-100 p-2">
                <div className="flex h-full min-h-0 flex-col overflow-hidden">
                 <div className="shrink-0 border-b border-slate-100 bg-white pb-2">
  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold">
                        {roleDraft?.role_name || "Chọn vai trò"}
                      </h3>
                      <p className="truncate text-xs text-slate-500">
                        Tích mô-đun/chức năng được phép dùng.
                      </p>
                    </div>

                    <button
                      onClick={handleSaveRole}
                      disabled={loading || !selectedRoleId}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      <Save size={14} />
                      Lưu
                    </button>
                  </div>
                  </div>

                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 pb-16">
                    {permissionGroups.map((group) => (
                      <div
                        key={group.title}
                        className="rounded-2xl border border-slate-100 bg-slate-50 p-2"
                      >
                        <h4 className="mb-2 text-sm font-bold text-slate-700">
                          {group.title}
                        </h4>

                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                          {group.items.map(([key, label]) => (
                            <label
                              key={key}
                              className="flex min-h-8 items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-sm"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(roleDraft[key])}
                                onChange={() => handleTogglePermission(key)}
                              />
                              <span className="leading-tight">{label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        {activeTab === "departments" && (
  <div className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[320px_minmax(0,1fr)]">
    {/* CỘT TRÁI: TÀI KHOẢN KHOA/PHÒNG + DANH SÁCH */}
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white">
      <form
        onSubmit={handleSaveDepartmentAccount}
        className="flex min-h-0 max-h-[52%] flex-col overflow-hidden border-b border-slate-100 bg-slate-50 p-2"
      >
        <h3 className="mb-2 shrink-0 text-sm font-bold">
          Tạo / sửa tài khoản khoa phòng
        </h3>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1 pb-3">
          {[
            ["username", "Tài khoản, ví dụ KHOA_NOI"],
            ["display_name", "Tên hiển thị"],
            ["department_name", "Tên khoa/phòng"],
            ["phone", "Số điện thoại"],
            ["email", "Email"],
            ["position_title", "Người/đơn vị phụ trách"],
            ["professional_title", "Ghi chú / mô tả"],
            ["password", "Mật khẩu đăng nhập"],
          ].map(([key, label]) => (
            <div key={key} className="mb-2">
              <label className="text-xs font-semibold text-slate-600">
                {label}
              </label>

              <input
                className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
                value={departmentForm[key]}
                onChange={(e) =>
                  setDepartmentForm((prev) => ({
                    ...prev,
                    [key]: e.target.value,
                  }))
                }
              />
            </div>
          ))}

          <div className="mb-2">
            <label className="text-xs font-semibold text-slate-600">
              Vai trò / phân quyền
            </label>

            <select
              className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
              value={departmentForm.role_id}
              onChange={(e) =>
                setDepartmentForm((prev) => ({
                  ...prev,
                  role_id: e.target.value,
                }))
              }
            >
              <option value="">Chọn vai trò</option>
              {roles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.role_name}
                </option>
              ))}
            </select>
          </div>

          <label className="mb-2 flex h-8 items-center gap-2 rounded-xl bg-white px-3 text-xs">
            <input
              type="checkbox"
              checked={departmentForm.is_active}
              onChange={(e) =>
                setDepartmentForm((prev) => ({
                  ...prev,
                  is_active: e.target.checked,
                }))
              }
            />
            Tài khoản đang hoạt động
          </label>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex h-8 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Save size={14} />
          Lưu khoa/phòng
        </button>
      </form>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
        <div className="shrink-0 border-b border-slate-100 bg-slate-50 px-3 py-2">
          <div className="text-xs font-bold text-slate-600">
            Danh sách tài khoản khoa/phòng
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">Tài khoản</th>
                <th className="px-3 py-2">Tên hiển thị</th>
                <th className="px-3 py-2">Khoa/phòng</th>
                <th className="px-3 py-2">Trạng thái</th>
              </tr>
            </thead>

            <tbody>
              {departmentAccounts.map((item) => (
                <tr
                  key={item.id}
                  onClick={() =>
                    setDepartmentForm({
                      username: item.username || "",
                      display_name: item.display_name || "",
                      department_name: item.department_name || "",
                      role_id: item.role_id || "",
                      password: "",
                      phone: item.phone || "",
                      email: item.email || "",
                      position_title: item.position_title || "",
                      professional_title: item.professional_title || "",
                      is_active: item.is_active ?? true,
                    })
                  }
                  className="cursor-pointer border-t border-slate-100 hover:bg-cyan-50"
                >
                  <td className="px-3 py-2 font-semibold">
                    {item.username}
                  </td>
                  <td className="px-3 py-2">
                    {item.display_name}
                  </td>
                  <td className="px-3 py-2">
                    {item.department_name}
                  </td>
                  <td className="px-3 py-2">
                    {item.is_active ? "Đang mở" : "Đã khóa"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    {/* CỘT PHẢI: TẠO NHÂN VIÊN CHO KHOA/PHÒNG */}
    <form
      onSubmit={handleAdminCreateDepartmentSignerRequest}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-amber-100 bg-amber-50 p-3"
    >
      <div className="shrink-0 border-b border-amber-100 pb-3">
        <h3 className="text-base font-bold text-amber-800">
          Tạo nhân viên cho khoa/phòng
        </h3>
        <p className="mt-1 text-xs text-amber-700">
          Admin tạo nhân viên/người ký trực tiếp cho tài khoản khoa/phòng, sau đó duyệt ở mục Duyệt NV khoa/phòng.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 pt-3">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
          <div className="xl:col-span-2 2xl:col-span-3">
            <label className="text-xs font-semibold text-slate-600">
              Tài khoản khoa/phòng
            </label>
            <select
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.department_account_id}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  department_account_id: e.target.value,
                }))
              }
            >
              <option value="">Chọn khoa/phòng</option>
              {departmentAccounts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.username} - {item.department_name || item.display_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Mã nhân viên
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.employee_code}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  employee_code: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Họ tên
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.full_name}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  full_name: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Số điện thoại
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.phone}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  phone: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Email
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.email}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  email: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Chức vụ
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.position_title}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  position_title: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Chức danh chuyên môn
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.professional_title}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  professional_title: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">
              Mật khẩu ký riêng
            </label>
            <input
              type="password"
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.signer_password}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  signer_password: e.target.value,
                }))
              }
            />
          </div>

          <div className="xl:col-span-2 2xl:col-span-3">
            <label className="text-xs font-semibold text-slate-600">
              Lý do / ghi chú
            </label>
            <input
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none"
              value={adminDeptSignerForm.request_reason}
              onChange={(e) =>
                setAdminDeptSignerForm((prev) => ({
                  ...prev,
                  request_reason: e.target.value,
                }))
              }
            />
          </div>
        </div>
      </div>

      <div className="mt-3 shrink-0 border-t border-amber-100 pt-3">
        <button
          type="submit"
          disabled={loading}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          <Save size={16} />
          {loading ? "Đang tạo..." : "Tạo yêu cầu nhân viên khoa/phòng"}
        </button>
      </div>
    </form>
  </div>
)}
{activeTab === "signers" && (
  <div className="grid h-full min-h-0 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-[320px_1fr]">
    <form
      onSubmit={handleSaveSigner}
      className="overflow-hidden rounded-3xl border border-slate-100 bg-slate-50 p-2"
    >
      <h3 className="mb-2 text-sm font-bold">Người ký & chữ ký</h3>

      {[
  ["employee_code", "Mã nhân viên người ký"],
  ["full_name", "Họ tên người ký"],
  ["department", "Khoa/phòng"],
  ["signer_password", "Mật khẩu ký"],
  ["signature_name", "Tên dưới chữ ký"],
].map(([key, label]) => (
        <div key={key} className="mb-2">
          <label className="text-xs font-semibold text-slate-600">{label}</label>
          <input
            className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none"
            value={signerForm[key]}
            onChange={(e) =>
              setSignerForm((prev) => ({
                ...prev,
                [key]: e.target.value,
              }))
            }
          />
        </div>
      ))}
      <div className="mb-2 rounded-2xl border border-slate-200 bg-white p-3">
  <div className="mb-2 flex items-center justify-between gap-2">
    <div>
      <div className="text-xs font-semibold text-slate-600">
        Chữ ký người ký
      </div>
      <div className="text-[11px] text-slate-400">
        Chữ ký mới phải được quản trị duyệt trước khi dùng.
      </div>
    </div>

    <button
      type="button"
      onClick={() =>
        openSignatureModal({
  ownerType:
    signerForm.source_type === "department_signer"
      ? "department_signer"
      : "signer",
  ownerId: signerForm.id,
  ownerCode: signerForm.employee_code,
  ownerName: signerForm.full_name,
  ownerDepartment: signerForm.department,
  oldFilePath: signerForm.signature_file_path,
  oldPublicUrl: signerForm.signature_public_url,
  signatureName: signerForm.signature_name || signerForm.full_name,
})
      }
      disabled={!signerForm.employee_code || !signerForm.full_name || !signerForm.department}
      className="h-8 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-50"
    >
      {signerForm.signature_public_url ? "Tạo lại chữ ký" : "Tạo chữ ký"}
    </button>
  </div>

  {signerForm.signature_public_url ? (
    <img
      src={signerForm.signature_public_url}
      alt="Chữ ký hiện tại"
      className="h-12 max-w-[220px] object-contain"
    />
  ) : (
    <div className="text-xs text-slate-400">Chưa có chữ ký đã duyệt.</div>
  )}
</div>

      <label className="mb-2 flex h-8 items-center gap-2 rounded-xl bg-white px-3 text-xs">
        <input
          type="checkbox"
          checked={signerForm.is_active}
          onChange={(e) =>
            setSignerForm((prev) => ({
              ...prev,
              is_active: e.target.checked,
            }))
          }
        />
        Người ký đang hoạt động
      </label>

      <button
        type="submit"
        disabled={loading}
        className="flex h-8 w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white"
      >
        <Save size={14} />
        Lưu người ký
      </button>
    </form>

    <div className="min-h-0 overflow-hidden rounded-3xl border border-slate-100">
      <div className="max-h-[55vh] overflow-auto pb-16">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">Mã NV</th>
              <th className="px-3 py-2">Họ tên</th>
              <th className="px-3 py-2">Khoa/phòng</th>
              <th className="px-3 py-2">Chữ ký</th>
              <th className="px-3 py-2">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {signers.map((item) => (
              <tr
                key={item.id}
                onClick={() =>
                 setSignerForm({
  id: item.id || "",
  employee_code: item.employee_code || "",
  full_name: item.full_name || "",
  department: item.department || item.department_name || "",
  signer_password: "",
  signature_file_path: item.signature_file_path || "",
  signature_public_url: item.signature_public_url || "",
  signature_name: item.signature_name || "",
  is_active: item.is_active ?? true,
  source_type: item.source_type || "signer",
})
                }
                className="cursor-pointer border-t border-slate-100 hover:bg-cyan-50"
              >
                <td className="px-3 py-2 font-semibold">{item.employee_code}</td>
                <td className="px-3 py-2">{item.full_name}</td>
                <td className="px-3 py-2">{item.department}</td>
                <td className="px-3 py-2">
                  {item.signature_public_url ? (
  <img
    src={item.signature_public_url}
                      alt="Chữ ký"
                      className="h-8 max-w-[120px] object-contain"
                    />
                  ) : (
                    "Chưa có"
                  )}
                </td>
                <td className="px-3 py-2">
                  {item.is_active ? "Đang mở" : "Đã khóa"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
)}

{activeTab === "signature_approvals" && (
  <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white">
    <div className="shrink-0 border-b border-slate-100 bg-slate-50 px-3 py-2">
      <div className="text-sm font-bold text-slate-800">
        Chữ ký chờ duyệt
      </div>
      <div className="text-xs text-slate-500">
        Quản trị kiểm tra chữ ký trước khi cho phép sử dụng chính thức.
      </div>
    </div>

    <div className="min-h-0 flex-1 overflow-auto pb-20">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2">Loại</th>
            <th className="px-3 py-2">Mã</th>
            <th className="px-3 py-2">Người ký</th>
            <th className="px-3 py-2">Khoa/phòng</th>
            <th className="px-3 py-2">Chữ ký mới</th>
            <th className="px-3 py-2">Lý do</th>
            <th className="px-3 py-2">Người gửi</th>
            <th className="px-3 py-2">Thao tác</th>
          </tr>
        </thead>

        <tbody>
          {signatureRequests.length === 0 && (
            <tr>
              <td
                colSpan={8}
                className="px-3 py-6 text-center text-sm text-slate-400"
              >
                Không có chữ ký nào đang chờ duyệt.
              </td>
            </tr>
          )}

          {signatureRequests.map((item) => (
            <tr
              key={item.id}
              className="border-t border-slate-100 hover:bg-cyan-50"
            >
              <td className="px-3 py-2">
                {item.owner_type === "employee" ? "Nhân viên" : "Người ký"}
              </td>

              <td className="px-3 py-2 font-semibold">
                {item.owner_code}
              </td>

              <td className="px-3 py-2">
                {item.owner_name}
              </td>

              <td className="px-3 py-2">
                {item.owner_department || ""}
              </td>

              <td className="px-3 py-2">
                {item.new_signature_public_url ? (
                  <img
                    src={item.new_signature_public_url}
                    alt="Chữ ký mới"
                    className="h-10 max-w-[160px] object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Không có ảnh</span>
                )}
              </td>

              <td className="px-3 py-2 text-xs text-slate-500">
                {item.request_reason || ""}
              </td>

              <td className="px-3 py-2 text-xs text-slate-500">
                {item.requested_by_username || ""}
              </td>

              <td className="px-3 py-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleReviewSignatureRequest(item.id, "approved")
                    }
                    className="h-8 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    Duyệt
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleReviewSignatureRequest(item.id, "rejected")
                    }
                    className="h-8 rounded-xl bg-red-50 px-3 text-xs font-semibold text-red-600 disabled:opacity-60"
                  >
                    Từ chối
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)}
{activeTab === "department_signer_approvals" && (
  <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white">
    <div className="shrink-0 border-b border-slate-100 bg-slate-50 px-3 py-2">
      <div className="text-sm font-bold text-slate-800">
        Duyệt nhân viên khoa/phòng
      </div>
      <div className="text-xs text-slate-500">
        Duyệt nhân viên được phép ký phiếu cho từng tài khoản khoa/phòng.
      </div>
    </div>

    <div className="min-h-0 flex-1 overflow-auto pb-20">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2">Tài khoản khoa/phòng</th>
            <th className="px-3 py-2">Khoa/phòng</th>
            <th className="px-3 py-2">Mã NV</th>
            <th className="px-3 py-2">Họ tên</th>
            <th className="px-3 py-2">SĐT</th>
            <th className="px-3 py-2">Lý do</th>
            <th className="px-3 py-2">Người gửi</th>
            <th className="px-3 py-2">Thao tác</th>
          </tr>
        </thead>

        <tbody>
          {departmentSignerRequests.length === 0 && (
            <tr>
              <td
                colSpan={8}
                className="px-3 py-6 text-center text-sm text-slate-400"
              >
                Không có yêu cầu nhân viên khoa/phòng nào đang chờ duyệt.
              </td>
            </tr>
          )}

          {departmentSignerRequests.map((item) => (
            <tr
              key={item.id}
              className="border-t border-slate-100 hover:bg-cyan-50"
            >
              <td className="px-3 py-2 font-semibold">
                {item.department_username}
              </td>

              <td className="px-3 py-2">
                {item.department_name || ""}
              </td>

              <td className="px-3 py-2 font-semibold">
                {item.employee_code}
              </td>

              <td className="px-3 py-2">
                {item.full_name}
              </td>

              <td className="px-3 py-2">
                {item.phone || ""}
              </td>

              <td className="px-3 py-2 text-xs text-slate-500">
                {item.request_reason || ""}
              </td>

              <td className="px-3 py-2 text-xs text-slate-500">
                {item.requested_by_username || ""}
              </td>

              <td className="px-3 py-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleReviewDepartmentSignerRequest(item.id, "approved")
                    }
                    className="h-8 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    Duyệt
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleReviewDepartmentSignerRequest(item.id, "rejected")
                    }
                    className="h-8 rounded-xl bg-red-50 px-3 text-xs font-semibold text-red-600 disabled:opacity-60"
                  >
                    Từ chối
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-3">
  <div className="mb-2 text-sm font-bold text-slate-800">
    Danh sách nhân viên khoa/phòng đã duyệt
  </div>

  {approvedDepartmentSigners.length === 0 ? (
    <div className="rounded-xl bg-white p-3 text-sm text-slate-400">
      Chưa có nhân viên khoa/phòng nào đã duyệt.
    </div>
  ) : (
    <div className="overflow-auto rounded-2xl bg-white">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2">Tài khoản khoa/phòng</th>
            <th className="px-3 py-2">Khoa/phòng</th>
            <th className="px-3 py-2">Mã NV</th>
            <th className="px-3 py-2">Họ tên</th>
            <th className="px-3 py-2">SĐT</th>
            <th className="px-3 py-2">Trạng thái</th>
          </tr>
        </thead>

        <tbody>
          {approvedDepartmentSigners.map((item) => (
            <tr key={item.id} className="border-t border-slate-100">
              <td className="px-3 py-2 font-semibold">
                {item.department_username || ""}
              </td>
              <td className="px-3 py-2">
                {item.department_name || ""}
              </td>
              <td className="px-3 py-2 font-semibold">
                {item.employee_code}
              </td>
              <td className="px-3 py-2">
                {item.full_name}
              </td>
              <td className="px-3 py-2">
                {item.phone || ""}
              </td>
              <td className="px-3 py-2 text-emerald-600">
                Đã duyệt
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )}
</div>
    </div>
  </div>
)}
{signatureHistoryViewer.open && (
  <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/40 p-3">
    <div className="flex max-h-[86vh] w-full max-w-[720px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="shrink-0 border-b border-slate-100 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {signatureHistoryViewer.title}
            </h3>
            <p className="text-xs text-slate-500">
              {signatureHistoryViewer.ownerCode} - {signatureHistoryViewer.ownerName}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setSignatureHistoryViewer({
                open: false,
                title: "",
                ownerType: "",
                ownerId: "",
                ownerCode: "",
                ownerName: "",
                currentSignatureUrl: "",
                currentSignatureDate: "",
                history: [],
              })
            }
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
          >
            Đóng
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {signatureHistoryViewer.currentSignatureUrl && (
          <div className="mb-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
            <div className="mb-2 text-xs font-bold text-emerald-700">
              Chữ ký hiện đang sử dụng
            </div>

            <img
              src={signatureHistoryViewer.currentSignatureUrl}
              alt="Chữ ký hiện tại"
              className="h-14 max-w-[260px] object-contain"
            />

            {signatureHistoryViewer.currentSignatureDate && (
              <div className="mt-2 text-xs text-emerald-700">
                Cập nhật:{" "}
                {new Date(signatureHistoryViewer.currentSignatureDate).toLocaleString("vi-VN")}
              </div>
            )}
          </div>
        )}

        {signatureHistoryViewer.history.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-400">
            Chưa có lịch sử thay đổi chữ ký.
          </div>
        ) : (
          <div className="space-y-3">
            {signatureHistoryViewer.history.map((request) => (
              <div
                key={request.id}
                className="rounded-2xl border border-slate-100 bg-slate-50 p-3"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${
                      request.status === "pending"
                        ? "bg-amber-100 text-amber-700"
                        : request.status === "approved"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {request.status === "pending"
                      ? "Đang chờ duyệt"
                      : request.status === "approved"
                      ? "Đã duyệt"
                      : "Đã từ chối"}
                  </div>

                  <div className="text-xs text-slate-400">
                    Gửi:{" "}
                    {request.requested_at
                      ? new Date(request.requested_at).toLocaleString("vi-VN")
                      : ""}
                  </div>
                </div>

                {request.new_signature_public_url && (
                  <img
                    src={request.new_signature_public_url}
                    alt="Chữ ký trong lịch sử"
                    className="mb-2 h-12 max-w-[240px] object-contain"
                  />
                )}

                <div className="grid grid-cols-1 gap-1 text-xs text-slate-500 sm:grid-cols-2">
                  <div>Loại: {request.owner_type || ""}</div>
                  <div>Người gửi: {request.requested_by_username || ""}</div>
                  <div>Người duyệt: {request.reviewed_by_username || ""}</div>
                  <div>
                    Duyệt lúc:{" "}
                    {request.reviewed_at
                      ? new Date(request.reviewed_at).toLocaleString("vi-VN")
                      : "Chưa duyệt"}
                  </div>
                  <div className="sm:col-span-2">
                    Lý do: {request.request_reason || ""}
                  </div>
                </div>

                {request.review_note && (
                  <div className="mt-2 text-xs text-slate-500">
                    Ghi chú duyệt: {request.review_note}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  </div>
)}
        {signatureModal.open && (
  <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 p-3">
            <div className="w-full max-w-[520px] rounded-3xl bg-white p-4 shadow-2xl">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Tạo chữ ký chờ duyệt
                  </h3>
                  <p className="text-xs text-slate-500">
                    {signatureModal.ownerCode} - {signatureModal.ownerName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeSignatureModal}
                  className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Đóng
                </button>
              </div>

              <div className="mb-3">
                <label className="text-xs font-semibold text-slate-600">
                  Tên dưới chữ ký
                </label>
                <input
                  className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
                  value={signatureModal.signatureName}
                  onChange={(e) =>
                    setSignatureModal((prev) => ({
                      ...prev,
                      signatureName: e.target.value,
                    }))
                  }
                />
              </div>

              <SignatureBox
                value={signatureModal.dataUrl}
                onChange={(dataUrl) =>
                  setSignatureModal((prev) => ({
                    ...prev,
                    dataUrl,
                  }))
                }
                height={150}
              />

              <div className="mt-3">
                <label className="text-xs font-semibold text-slate-600">
                  Lý do tạo / tạo lại chữ ký
                </label>
                <input
                  className="mt-1 h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none"
                  placeholder="Ví dụ: đăng ký lần đầu, đổi chữ ký..."
                  value={signatureModal.reason}
                  onChange={(e) =>
                    setSignatureModal((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeSignatureModal}
                  className="h-9 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-600"
                >
                  Hủy
                </button>

                <button
  type="button"
  onClick={(e) => {
    e.preventDefault();
    e.stopPropagation();
    handleSubmitSignatureRequest();
  }}
  disabled={loading}
  className="h-10 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white shadow-md hover:bg-cyan-800 disabled:opacity-60"
>
  {loading ? "Đang gửi..." : "Gửi quản trị duyệt"}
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

export default SettingsPage;