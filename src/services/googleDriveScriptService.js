import { supabase } from "./supabaseClient";

const GOOGLE_SCRIPT_UPLOAD_URL =
  import.meta.env.VITE_GOOGLE_SCRIPT_UPLOAD_URL || "";

const GOOGLE_SCRIPT_UPLOAD_TOKEN =
  import.meta.env.VITE_GOOGLE_SCRIPT_UPLOAD_TOKEN || "";

const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };

    reader.onerror = () => {
      reject(new Error("Không đọc được file."));
    };

    reader.readAsDataURL(file);
  });
};

export const uploadFileToGoogleDrive = async ({
  file,
  moduleKey = "general",
  recordId = "",
}) => {
  if (!GOOGLE_SCRIPT_UPLOAD_URL) {
    throw new Error("Chưa cấu hình VITE_GOOGLE_SCRIPT_UPLOAD_URL.");
  }

  if (!GOOGLE_SCRIPT_UPLOAD_TOKEN) {
    throw new Error("Chưa cấu hình VITE_GOOGLE_SCRIPT_UPLOAD_TOKEN.");
  }

  if (!file) {
    throw new Error("Chưa chọn file.");
  }

  const fileBase64 = await fileToBase64(file);

  const formData = new FormData();

  formData.append("token", GOOGLE_SCRIPT_UPLOAD_TOKEN);
  formData.append("module_key", moduleKey);
  formData.append("record_id", recordId || "");
  formData.append("file_name", file.name || "file");
  formData.append("mime_type", file.type || "application/octet-stream");
  formData.append("file_base64", fileBase64);

  const response = await fetch(GOOGLE_SCRIPT_UPLOAD_URL, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (!data?.ok) {
    throw new Error(data?.error || "Không upload được file lên Google Drive.");
  }

  return data.file;
};

export const uploadFileToDriveAndSave = async ({
  file,
  moduleKey = "general",
  recordId = "",
  currentUser = null,
}) => {
  const driveFile = await uploadFileToGoogleDrive({
    file,
    moduleKey,
    recordId,
  });

  const { data, error } = await supabase
    .from("pis_files")
    .insert({
      module_key: moduleKey,
      record_id: recordId || null,

      file_name: driveFile.file_name || file.name || "file",
      mime_type: driveFile.mime_type || file.type || "application/octet-stream",
      file_size: Number(driveFile.file_size || file.size || 0),

      drive_file_id: driveFile.drive_file_id,
      drive_web_view_link: driveFile.drive_web_view_link,
      drive_web_content_link: driveFile.drive_web_content_link || null,

      uploaded_by: currentUser?.id || null,
      uploaded_by_username: currentUser?.username || "",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data;
};

export const listDriveFiles = async ({
  moduleKey = "general",
  recordId = "",
}) => {
  let query = supabase
    .from("pis_files")
    .select("*")
    .eq("module_key", moduleKey)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });

  if (recordId) {
    query = query.eq("record_id", recordId);
  }

  const { data, error } = await query;

  if (error) throw error;

  return data || [];
};

export const deleteDriveFileAndSoftDelete = async (fileRow) => {
  if (!fileRow?.id) {
    throw new Error("Không xác định được file cần xóa.");
  }

  let driveWarning = "";

  if (fileRow.drive_file_id) {
    try {
      if (!GOOGLE_SCRIPT_UPLOAD_URL) {
        throw new Error("Chưa cấu hình VITE_GOOGLE_SCRIPT_UPLOAD_URL.");
      }

      if (!GOOGLE_SCRIPT_UPLOAD_TOKEN) {
        throw new Error("Chưa cấu hình VITE_GOOGLE_SCRIPT_UPLOAD_TOKEN.");
      }

      const formData = new FormData();

      formData.append("token", GOOGLE_SCRIPT_UPLOAD_TOKEN);
      formData.append("action", "delete");
      formData.append("drive_file_id", fileRow.drive_file_id);

      const response = await fetch(GOOGLE_SCRIPT_UPLOAD_URL, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Không xóa được file trên Google Drive.");
      }

      if (data.warning) {
        driveWarning = data.warning;
        console.warn("Drive delete warning:", data.warning);
      }
    } catch (error) {
      driveWarning = error.message || String(error);
      console.warn("Không xóa được trên Drive, vẫn ẩn khỏi app:", driveWarning);
    }
  }

  const { error } = await supabase
    .from("pis_files")
    .update({
      is_deleted: true,
      deleted_at: new Date().toISOString(),
    })
    .eq("id", fileRow.id);

  if (error) throw error;

  return {
    ok: true,
    driveWarning,
  };
};