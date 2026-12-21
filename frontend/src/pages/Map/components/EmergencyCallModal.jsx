import { BellOff, PhoneCall, RefreshCw, X } from "lucide-react";

export default function EmergencyCallModal({
  isOpen,
  onClose,
  vehicle,
  busyCabinAction = null,
  onSendCabinAction,
}) {
  if (!isOpen) return null;

  const driverName =
    vehicle?.driverName ||
    vehicle?.driver ||
    vehicle?.tai_xe_hien_tai ||
    "Tài xế";
  const plate = vehicle?.bien_so_xe || vehicle?.plate || "---";
  const phone = vehicle?.driverPhone || vehicle?.sdt || "";
  const telHref = phone ? `tel:${String(phone).replace(/\s+/g, "")}` : null;
  const isDismissing = busyCabinAction === "DISMISS_DROWSY_ALARM";

  const handleConfirmCalledAndDismiss = async () => {
    if (onSendCabinAction) {
      await onSendCabinAction("DISMISS_DROWSY_ALARM", {
        alert_type: "DROWSY",
        reason: "Điều phối viên đã gọi liên lạc trực tiếp với tài xế",
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="card-glass border-brand-border animate-fade-in-up w-full max-w-sm rounded-3xl border p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/20 text-amber-400">
            <PhoneCall className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-brand-text-muted cursor-pointer rounded-full p-1 transition hover:text-white"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="text-brand-text-primary mt-4 text-base font-black">
          Liên lạc Khẩn cấp Buồng lái
        </h3>
        <p className="text-brand-text-muted mt-1 text-xs">
          Tài xế: <b className="text-brand-text-primary">{driverName}</b> • Xe{" "}
          <b className="text-brand-text-primary">{plate}</b>
        </p>

        <div className="border-brand-border-dark bg-brand-dark/70 mt-4 rounded-2xl border p-3.5 text-center">
          <p className="text-brand-text-subtle text-[10px] font-bold tracking-wider uppercase">
            Số điện thoại tài xế
          </p>
          <p className="text-brand-blue-sky mt-1 font-mono text-xl font-black tracking-wide">
            {phone || "Chưa cập nhật SĐT"}
          </p>
        </div>

        <div className="mt-5 space-y-2.5">
          {telHref && (
            <a
              href={telHref}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:bg-amber-400"
            >
              <PhoneCall className="h-4 w-4" />
              Gọi trực tiếp ({phone})
            </a>
          )}

          <button
            type="button"
            disabled={isDismissing || !vehicle}
            onClick={handleConfirmCalledAndDismiss}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {isDismissing ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
            Xác nhận đã gọi &amp; Tắt còi ngủ
          </button>

          <button
            type="button"
            onClick={onClose}
            className="border-brand-border bg-brand-surface text-brand-text-muted w-full cursor-pointer rounded-xl border py-2 text-xs font-bold transition hover:text-white"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
