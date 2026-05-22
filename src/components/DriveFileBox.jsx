import { useEffect, useState } from "react";
import { FileUp, Eye, Trash2, RefreshCw, X } from "lucide-react";
import { supabase } from "../services/supabaseClient";
import {
  listDriveFiles,
  deleteDriveFileAndSoftDelete,
  uploadFileToDriveAndSave,
} from "../services/googleDriveScriptService";

const formatFileSize = (size) => {
  const value = Number(size || 0);

  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
};

export default function DriveFileBox({
  moduleKey = "general",
  recordId = "",
  currentUser = null,
  canUpload = true,
  title = "Tệp đính kèm",
}) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [previewFile, setPreviewFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);

  const loadFiles = async () => {
    try {
      setLoading(true);

      const rows = await listDriveFiles({
        moduleKey,
        recordId,
      });

      setFiles(rows);
    } catch (error) {
      console.error("Không tải được danh sách file:", error);
      setNotice(error.message || "Không tải được danh sách file.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
      setLoading(true);
      setNotice("Đang tải file lên Google Drive...");

      await uploadFileToDriveAndSave({
        file,
        moduleKey,
        recordId,
        currentUser,
      });

      setNotice("Đã tải file lên Google Drive.");
      await loadFiles();
    } catch (error) {
      console.error("Không upload được file:", error);
      setNotice(error.message || "Không upload được file.");
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  };

  const handleDelete = async () => {
    if (!deleteFile) return;

    const fileToDelete = deleteFile;

    try {
      setLoading(true);
      setNotice("Đang xóa file khỏi Google Drive...");

      await deleteDriveFileAndSoftDelete(fileToDelete);

      // Ẩn ngay trên giao diện, không chờ realtime.
      setFiles((prev) => prev.filter((item) => item.id !== fileToDelete.id));

      setDeleteFile(null);

      if (previewFile?.id === fileToDelete.id) {
        setPreviewFile(null);
      }

      setNotice("Đã xóa file khỏi app và đưa vào thùng rác Google Drive.");

      // Tải lại để đồng bộ chắc chắn với Supabase.
      await loadFiles();
    } catch (error) {
      console.error("Không xóa được file:", error);
      setNotice(error.message || "Không xóa được file.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let refreshTimer = null;

    const safeLoadFiles = () => {
      window.clearTimeout(refreshTimer);

      refreshTimer = window.setTimeout(() => {
        loadFiles();
      }, 300);
    };

    loadFiles();

    const channel = supabase
      .channel(`pis_files_sync_${moduleKey}_${recordId || "all"}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pis_files",
          filter: `module_key=eq.${moduleKey}`,
        },
        (payload) => {
          const newRecordId = payload.new?.record_id || "";
          const oldRecordId = payload.old?.record_id || "";

          if (
            !recordId ||
            newRecordId === recordId ||
            oldRecordId === recordId
          ) {
            console.log("Có thay đổi file Drive, tải lại danh sách:", payload);
            safeLoadFiles();
          }
        }
      )
      .subscribe((status) => {
        console.log("Drive files realtime status:", status);
      });

    return () => {
      window.clearTimeout(refreshTimer);
      supabase.removeChannel(channel);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleKey, recordId]);

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-black text-slate-900">{title}</div>
          <div className="text-xs font-semibold text-slate-500">
            File lưu ở Google Drive, app chỉ lưu thông tin trong Supabase.
          </div>
        </div>

        <button
          type="button"
          onClick={loadFiles}
          disabled={loading}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          title="Tải lại danh sách file"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {canUpload && (
        <label className="mb-3 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-cyan-200 bg-cyan-50 px-3 py-4 text-sm font-bold text-cyan-700 hover:bg-cyan-100">
          <FileUp size={18} />
          Chọn file tải lên Drive
          <input
            type="file"
            className="hidden"
            disabled={loading}
            onChange={handleUpload}
          />
        </label>
      )}

      {notice && (
        <div className="mb-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
          {notice}
        </div>
      )}

      {files.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-5 text-center text-xs font-semibold text-slate-500">
          Chưa có file đính kèm.
        </div>
      ) : (
        <div className="space-y-2">
          {files.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-800">
                  {item.file_name}
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  {formatFileSize(item.file_size)} ·{" "}
                  {item.uploaded_by_username || "Không rõ người tải"}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {item.drive_file_id && (
                  <button
                    type="button"
                    onClick={() => setPreviewFile(item)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-100 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                    title="Xem file trong app"
                  >
                    <Eye size={15} />
                  </button>
                )}

                {canUpload && (
                  <button
                    type="button"
                    onClick={() => setDeleteFile(item)}
                    disabled={loading}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-100 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50"
                    title="Xóa khỏi danh sách"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {deleteFile && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow-2xl">
            <div className="text-base font-black text-slate-900">
              Xóa file khỏi Drive?
            </div>

            <div className="mt-2 text-sm font-medium text-slate-600">
              File này sẽ được đưa vào thùng rác Google Drive và ẩn khỏi app.
            </div>

            <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2">
              <div className="truncate text-sm font-bold text-slate-800">
                {deleteFile.file_name}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-500">
                {formatFileSize(deleteFile.file_size)}
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteFile(null)}
                disabled={loading}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>

              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {loading ? "Đang xóa..." : "Xóa file"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewFile && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/60 p-2 sm:p-4">
          <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-black text-slate-900">
                  {previewFile.file_name}
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  Xem trực tiếp từ Google Drive
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {previewFile.drive_web_view_link && (
                  <a
                    href={previewFile.drive_web_view_link}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Mở ngoài
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                  title="Đóng"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 bg-slate-100">
              <iframe
                title={previewFile.file_name || "Drive preview"}
                src={`https://drive.google.com/file/d/${previewFile.drive_file_id}/preview`}
                className="h-full w-full border-0"
                allow="autoplay"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}