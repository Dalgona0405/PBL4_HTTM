import { AlertTriangle, Award, Flag, Gauge, Wind } from "lucide-react";
import { useState } from "react";
import BaseModal from "../../../components/common/BaseModal";
import Button from "../../../components/common/Button";
import { formatTimeOnly } from "../../../utils/formatDateTime";

const DEFAULT_FORCE_COMPLETE_REASON =
  "Xe đã về bãi, tài xế quên bấm hoàn thành ca";

const formatOverdueLabel = (minutes) => {
  const mins = Number(minutes || 0);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `+${h}g ${m}p` : `+${h}g`;
  }
  return `+${mins}p`;
};

export default function RealTripsTable({ trips = [], onCompleteTrip }) {
  const [targetTrip, setTargetTrip] = useState(null);
  const [reason, setReason] = useState(DEFAULT_FORCE_COMPLETE_REASON);
  const [submitting, setSubmitting] = useState(false);

  const openConfirmModal = (trip) => {
    setTargetTrip(trip);
    setReason(DEFAULT_FORCE_COMPLETE_REASON);
  };

  const closeConfirmModal = () => {
    if (submitting) return;
    setTargetTrip(null);
  };

  const handleConfirmComplete = async () => {
    if (!targetTrip || !onCompleteTrip || submitting) return;
    setSubmitting(true);
    try {
      await onCompleteTrip(
        targetTrip,
        reason.trim() || DEFAULT_FORCE_COMPLETE_REASON,
      );
      setTargetTrip(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="card-glass border-brand-border rounded-3xl border p-6 shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-brand-border-dark bg-brand-dark/70 text-brand-text-muted border-b text-xs font-bold tracking-wider uppercase">
                <th className="rounded-tl-2xl px-4 py-4">Mã Chuyến</th>
                <th className="px-4 py-4">Tài xế &amp; Phương tiện</th>
                <th className="px-4 py-4">Hành trình thực tế</th>
                <th className="px-4 py-4">Chỉ số Telemetry hiện thời</th>
                <th className="px-4 py-4 text-center">Trạng thái chuyến</th>
                <th className="px-4 py-4 text-center">Xét Thưởng Điểm</th>
                <th className="rounded-tr-2xl px-4 py-4 text-center">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-brand-border-dark/60 divide-y">
              {trips.map((trip) => {
                const driverName = trip.driver?.user?.ho_ten || "Lê Minh Tuấn";
                const plate = trip.vehicle?.bien_so_xe || "43C-123.45";
                const routeName = trip.route?.ten_tuyen || "Đà Nẵng - Huế";
                const tele = trip.latest_telemetry;
                const hasTelemetry =
                  tele &&
                  tele.toc_do_kmh !== undefined &&
                  tele.toc_do_kmh !== null;
                const status = trip.trang_thai || trip.trangThai;
                const isProgress = status === "IN_PROGRESS";
                const isResting = status === "RESTING";
                const isCompleted = status === "COMPLETED";
                const isOverdue =
                  (isProgress || isResting) && Boolean(trip.is_overdue);
                const hasActiveViolation = (trip.violations || []).some((v) =>
                  [
                    "CONFIRMED",
                    "MANUALLY_CONFIRMED",
                    "PENDING_MANUAL_REVIEW",
                  ].includes(
                    v.trang_thai_xac_thuc || v.trangThai || v.trang_thai,
                  ),
                );
                const bonusPoints =
                  Number(trip.route?.khoang_cach_km ?? 0) >= 100 ? 10 : 5;

                return (
                  <tr
                    key={trip.id}
                    className="hover:bg-brand-surface/80 transition-colors"
                  >
                    {/* Mã Chuyến */}
                    <td className="text-brand-blue-sky px-4 py-4 text-xs font-bold">
                      #{trip.id}
                      <div className="text-brand-text-subtle text-[10px]">
                        Ca #{trip.shift_id}
                      </div>
                    </td>

                    {/* Tài xế & Xe */}
                    <td className="px-4 py-4">
                      <p className="text-brand-text-primary text-xs font-bold">
                        {driverName}
                      </p>
                      <p className="text-brand-text-subtle text-[11px]">
                        {plate}
                      </p>
                    </td>

                    {/* Tuyến đường & Giờ xuất phát */}
                    <td className="px-4 py-4 text-xs">
                      <p className="text-brand-text-secondary font-semibold">
                        {routeName}
                      </p>
                      <p className="text-brand-text-subtle mt-0.5">
                        Bắt đầu:{" "}
                        <span className="text-slate-300">
                          {formatTimeOnly(trip.thoi_gian_bat_dau)}
                        </span>
                      </p>
                    </td>

                    {/* Telemetry hiện thời */}
                    <td className="px-4 py-4">
                      {hasTelemetry ? (
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-brand-text-primary flex items-center gap-1 font-bold">
                            <Gauge className="h-3.5 w-3.5 text-blue-400" />
                            {tele.toc_do_kmh} km/h
                          </span>
                          <span
                            className={`flex items-center gap-1 font-bold ${
                              tele.co2_ppm != null && tele.co2_ppm > 1000
                                ? "text-rose-400"
                                : tele.co2_ppm != null
                                  ? "text-emerald-400"
                                  : "text-brand-text-muted"
                            }`}
                          >
                            <Wind className="h-3.5 w-3.5" />
                            {tele.co2_ppm != null
                              ? `${Math.round(tele.co2_ppm)} ppm`
                              : "--"}
                          </span>
                        </div>
                      ) : (
                        <span className="text-brand-text-subtle text-xs italic">
                          {isProgress || isResting
                            ? "Đang chờ telemetry..."
                            : "Đã về bãi"}
                        </span>
                      )}
                    </td>

                    {/* Trạng thái chuyến */}
                    <td className="px-4 py-4 text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        {isProgress ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/50 px-3 py-1 text-xs font-bold text-emerald-400">
                            <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400"></span>
                            Đang lăn bánh
                          </span>
                        ) : isResting ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-950/50 px-3 py-1 text-xs font-bold text-amber-400">
                            Đang tạm nghỉ
                          </span>
                        ) : isCompleted ? (
                          <span className="border-brand-border bg-brand-surface text-brand-text-muted rounded-full border px-3 py-1 text-xs font-semibold">
                            Hoàn thành
                          </span>
                        ) : (
                          <span className="rounded-full border border-rose-500/30 bg-rose-950/40 px-3 py-1 text-xs font-semibold text-rose-300">
                            Đã hủy
                          </span>
                        )}

                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                            <AlertTriangle className="h-3 w-3" />
                            Quá giờ dự kiến (
                            {formatOverdueLabel(trip.overdue_minutes)})
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Xét thưởng điểm sau chuyến (SRS § 5.3) */}
                    <td className="px-4 py-4 text-center">
                      {isProgress || isResting ? (
                        hasActiveViolation ? (
                          <span className="inline-flex items-center rounded-lg border border-amber-500/30 bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                            Đã có vi phạm (Không xét thưởng)
                          </span>
                        ) : (
                          <span className="text-brand-text-subtle text-[11px] italic">
                            Đang giám sát sạch lỗi
                          </span>
                        )
                      ) : isCompleted && !hasActiveViolation ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1 text-xs font-bold text-emerald-400">
                          <Award className="h-3.5 w-3.5 text-emerald-400" />+
                          {bonusPoints}đ Thưởng An toàn
                        </span>
                      ) : isCompleted ? (
                        <span className="text-[11px] font-semibold text-amber-400">
                          Không đạt (Có vi phạm)
                        </span>
                      ) : (
                        <span className="text-brand-text-subtle text-[11px] italic">
                          Không áp dụng
                        </span>
                      )}
                    </td>

                    {/* Thao tác Điều phối viên (Force Complete) */}
                    <td className="px-4 py-4 text-center">
                      {isProgress || isResting ? (
                        <button
                          type="button"
                          onClick={() => openConfirmModal(trip)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                            isOverdue
                              ? "border-rose-500/50 bg-rose-600/90 text-white hover:bg-rose-500"
                              : "border-emerald-500/40 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          }`}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          <span>Kết thúc chuyến</span>
                        </button>
                      ) : (
                        <span className="text-brand-text-subtle text-[11px]">
                          Đã chốt
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal xác nhận cưỡng chế kết thúc chuyến hộ tài xế */}
      <BaseModal
        isOpen={Boolean(targetTrip)}
        onClose={closeConfirmModal}
        icon={Flag}
        title={`Kết thúc Chuyến #${targetTrip?.id || ""}`}
        subtitle={`Tài xế: ${targetTrip?.driver?.user?.ho_ten || ""} • Xe: ${targetTrip?.vehicle?.bien_so_xe || ""}`}
        footer={
          <div className="flex w-full items-center justify-end gap-2.5">
            <Button
              variant="secondary"
              onClick={closeConfirmModal}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              isLoading={submitting}
              onClick={handleConfirmComplete}
            >
              <Flag className="h-4 w-4" />
              <span>Xác nhận kết thúc</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {targetTrip?.is_overdue && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-3 text-rose-200">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                Chuyến xe đã quá giờ kết thúc dự kiến (
                {formatOverdueLabel(targetTrip.overdue_minutes)}).
              </p>
            </div>
          )}

          <p className="text-brand-text-muted leading-relaxed">
            Thao tác này sẽ chốt chuyến đi sang <b>Hoàn thành</b>, trả phương
            tiện &amp; tài xế về trạng thái <b>Sẵn sàng</b>, đồng thời ghi nhận
            vào <b>Audit Log</b> và đồng bộ xuống Mobile App của tài xế.
          </p>

          <div>
            <label className="text-brand-text-muted mb-1.5 block font-bold">
              Lý do kết thúc hộ tài xế (Lưu vết Audit Log)
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={DEFAULT_FORCE_COMPLETE_REASON}
              className="border-brand-border bg-brand-dark text-brand-text-primary focus:border-brand-primary w-full rounded-xl border p-2.5 text-xs outline-none"
            />
          </div>
        </div>
      </BaseModal>
    </>
  );
}
