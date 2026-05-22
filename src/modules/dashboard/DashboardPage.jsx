import { AlertTriangle, ClipboardCheck, PackageSearch, Workflow } from "lucide-react";

function StatCard({ title, value, note, icon: Icon }) {
  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-400">{note}</p>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-700 flex items-center justify-center">
          <Icon size={24} />
        </div>
      </div>
    </div>
  );
}

function DashboardPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Tổng quan hệ thống</h2>
        <p className="text-sm text-slate-500 mt-1">
          Theo dõi nhanh các nghiệp vụ chính của Khoa Dược.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Phiếu chưa trả"
          value="0"
          note="Cần kiểm tra trong ngày"
          icon={ClipboardCheck}
        />

        <StatCard
          title="Tồn cần chú ý"
          value="0"
          note="Thuốc/vật tư dưới mức cảnh báo"
          icon={AlertTriangle}
        />

        <StatCard
          title="Mã hàng đang quản lý"
          value="0"
          note="Từ danh mục HIS"
          icon={PackageSearch}
        />

        <StatCard
          title="Quy trình đang chạy"
          value="0"
          note="Nghiệp vụ cần xử lý"
          icon={Workflow}
        />
      </div>

      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
        <h3 className="font-bold text-lg">Khu vực thông báo</h3>
        <p className="text-sm text-slate-500 mt-2">
          Tất cả thông báo sẽ hiển thị trong app, không tràn ra ngoài màn hình.
        </p>
      </div>
    </div>
  );
}

export default DashboardPage;