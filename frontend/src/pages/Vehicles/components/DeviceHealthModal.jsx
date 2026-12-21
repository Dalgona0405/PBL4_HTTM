import {
  Activity,
  Camera,
  Cpu,
  Crosshair,
  HardDrive,
  Radio,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import BaseModal from "../../../components/common/BaseModal";
import Button from "../../../components/common/Button";
import dataService from "../../../services/dataService";

export default function DeviceHealthModal({ isOpen, onClose, vehicle }) {
  const [cabinState, setCabinState] = useState({ vehicleId: null, data: null });
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState(null);

  const vehicleId = vehicle?.id ?? null;

  useEffect(() => {
    if (!isOpen || !vehicleId) return;
    let cancelled = false;
    dataService
      .getCabinStatus({ vehicleId })
      .then((res) => {
        if (!cancelled) setCabinState({ vehicleId, data: res });
      })
      .catch(() => {
        if (!cancelled) setCabinState({ vehicleId, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, vehicleId]);

  if (!isOpen || !vehicle) return null;

  const cabin = cabinState.vehicleId === vehicleId ? cabinState.data : null;
  const iot = vehicle.iot_device || vehicle.iotDevice;
  const plate = vehicle.bien_so_xe || vehicle.bien_so || "---";
  const deviceCode =
    cabin?.server_ai_vehicle_id || iot?.ma_thiet_bi || iot?.maThietBi || "--";

  const cpuTempRaw = cabin?.pi?.cpu_temp_c ?? iot?.cpu_temp_c ?? iot?.cpuTempC;
  const cpuTemp =
    cpuTempRaw != null && Number.isFinite(Number(cpuTempRaw))
      ? Number(cpuTempRaw)
      : null;
  const isOverheat = cpuTemp != null && cpuTemp >= 75;

  const freeStorageMb =
    cabin?.pi?.free_storage_mb ?? iot?.free_storage_mb ?? iot?.freeStorageMb;
  const freeStorageGb =
    freeStorageMb != null && Number.isFinite(Number(freeStorageMb))
      ? (Number(freeStorageMb) / 1024).toFixed(1)
      : null;

  const cameraFps = cabin?.camera?.fps;
  const cameraOnline =
    cabin?.camera?.connected === true ||
    String(cabin?.camera?.status || "").toUpperCase() === "ONLINE" ||
    (cameraFps != null && Number(cameraFps) > 0);

  const co2Raw = cabin?.esp?.co2_ppm;
  const co2Ppm =
    co2Raw != null && Number.isFinite(Number(co2Raw)) ? Number(co2Raw) : null;
  const monitoringMode = String(
    cabin?.monitoring?.mode || cabin?.remote_config?.ai_mode || "AUTO",
  ).toUpperCase();

  const isConnected = Boolean(cabin?.connected);
  const serverAiReachable = Boolean(cabin?.server_ai_reachable);
  const loadingInitial = Boolean(
    refreshing || cabinState.vehicleId !== vehicleId,
  );

  const handleRefresh = async () => {
    if (!vehicleId) return;
    setRefreshing(true);
    try {
      const res = await dataService.getCabinStatus({ vehicleId });
      setCabinState({ vehicleId, data: res });
    } catch {
      setCabinState({ vehicleId, data: null });
      toast.error("Không thể lấy trạng thái sống từ Server AI.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleCabinAction = async (action, reason) => {
    if (!vehicleId || busyAction) return;
    setBusyAction(action);
    try {
      const res = await dataService.sendCabinAction({
        vehicleId,
        action,
        detail: { reason },
      });
      if (res?.warning) {
        toast(res.warning, { icon: "⚠️", duration: 4500 });
      } else {
        toast.success(
          `${res?.label || action} thành công${res?.command_id ? ` (#${res.command_id})` : ""}!`,
          { icon: "🎛️" },
        );
      }
      await handleRefresh();
    } catch (err) {
      toast.error(err?.message || "Không thể gửi lệnh xuống buồng lái.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Cpu}
      maxWidth="max-w-2xl"
      title={`Sức khỏe Phần cứng IoT Edge • Xe ${plate}`}
      subtitle={`Thiết bị: ${deviceCode} • Trạng thái: ${
        isConnected
          ? "Pi 4 trực tuyến"
          : serverAiReachable
            ? "Server AI chờ Pi 4"
            : "Ngoại tuyến (hiển thị dữ liệu DB gần nhất)"
      }`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleRefresh}
              disabled={loadingInitial}
              className="text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-brand-blue-sky ${loadingInitial ? "animate-spin" : ""}`}
              />
              <span>Làm mới</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                handleCabinAction(
                  "MUTE_ALERT",
                  "Điều phối viên tắt loa tạm từ modal sức khỏe thiết bị",
                )
              }
              disabled={Boolean(busyAction)}
              className="text-xs"
            >
              <VolumeX className="h-3.5 w-3.5 text-amber-400" />
              <span>Tắt loa tạm (3p)</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                handleCabinAction(
                  "CALIBRATE_LOCK",
                  "Điều phối viên yêu cầu hiệu chuẩn Pi 4",
                )
              }
              disabled={Boolean(busyAction)}
              className="text-xs"
            >
              <Crosshair className="h-3.5 w-3.5 text-sky-400" />
              <span>Hiệu chuẩn Pi 4</span>
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                handleCabinAction(
                  "MODE_AUTO",
                  "Điều phối viên ép bật lại chế độ giám sát AUTO",
                )
              }
              disabled={Boolean(busyAction)}
              className="text-xs"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Ép chế độ AUTO</span>
            </Button>
          </div>

          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      }
    >
      <div className="space-y-4 font-sans text-xs">
        {/* 1. LƯỚI 4 THẺ KPI THỰC TẾ */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div
            className={`rounded-2xl border p-3 ${
              isOverheat
                ? "border-alert-danger/40 bg-alert-danger/15 text-alert-danger"
                : "border-brand-border-dark bg-brand-dark/70 text-alert-safe"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-brand-text-muted flex items-center gap-1 text-[11px]">
                <Thermometer className="h-3.5 w-3.5" /> Nhiệt độ Pi 4
              </span>
              <span className="text-[10px] font-bold">
                {cpuTemp == null ? "--" : isOverheat ? "Nóng" : "Ổn định"}
              </span>
            </div>
            <p className="text-brand-text-primary mt-1.5 font-mono text-xl font-black">
              {cpuTemp != null ? `${cpuTemp.toFixed(1)}°C` : "--"}
            </p>
            <p className="text-brand-text-subtle mt-0.5 text-[10px]">
              Ngưỡng bảo vệ 80°C
            </p>
          </div>

          <div className="border-brand-border-dark bg-brand-dark/70 rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-brand-text-muted flex items-center gap-1 text-[11px]">
                <HardDrive className="text-brand-blue-sky h-3.5 w-3.5" /> Lưu trữ
              </span>
              <span className="text-brand-blue-sky text-[10px] font-bold">
                {freeStorageGb != null ? "Khả dụng" : "--"}
              </span>
            </div>
            <p className="text-brand-text-primary mt-1.5 font-mono text-xl font-black">
              {freeStorageGb != null ? `${freeStorageGb} GB` : "--"}
            </p>
            <p className="text-brand-text-subtle mt-0.5 text-[10px]">
              SQLite Spool 512MB
            </p>
          </div>

          <div className="border-brand-border-dark bg-brand-dark/70 rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-brand-text-muted flex items-center gap-1 text-[11px]">
                <Camera className="h-3.5 w-3.5 text-emerald-400" /> Camera RTSP
              </span>
              <span
                className={`text-[10px] font-bold ${
                  cameraOnline ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {cameraOnline ? "ONLINE" : isConnected ? "OFFLINE" : "--"}
              </span>
            </div>
            <p className="text-brand-text-primary mt-1.5 font-mono text-xl font-black">
              {cameraFps != null ? `${cameraFps} FPS` : "--"}
            </p>
            <p className="text-brand-text-subtle mt-0.5 text-[10px]">
              LAN eth0 (800×448)
            </p>
          </div>

          <div className="border-brand-border-dark bg-brand-dark/70 rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-brand-text-muted flex items-center gap-1 text-[11px]">
                <Wind className="h-3.5 w-3.5 text-sky-400" /> MQ-135 CO2
              </span>
              <span className="text-brand-blue-sky text-[10px] font-bold">
                {monitoringMode}
              </span>
            </div>
            <p className="text-brand-text-primary mt-1.5 font-mono text-xl font-black">
              {co2Ppm != null ? `${Math.round(co2Ppm)} ppm` : "--"}
            </p>
            <p className="text-brand-text-subtle mt-0.5 text-[10px]">
              Chế độ AI hiện tại
            </p>
          </div>
        </div>

        {/* 2. KHỐI DUAL-ESP32 THỰC TẾ */}
        <div className="border-brand-border-dark bg-brand-dark/60 space-y-3 rounded-2xl border p-4">
          <div className="border-brand-border-dark flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-2">
              <Activity className="text-brand-blue-sky h-4 w-4" />
              <h4 className="text-brand-text-primary font-bold">
                Dual-ESP32 qua USB-UART (udev cố định)
              </h4>
            </div>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
              115200 baud • WHOAMI
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="border-brand-border-dark bg-brand-surface/50 rounded-xl border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-brand-text-primary flex items-center gap-1.5 font-bold">
                  <Volume2 className="h-4 w-4 text-amber-400" />
                  ESP32 #1 — AUDIO_MQ135_NODE
                </span>
                <span className="font-mono text-[10px] text-emerald-400">
                  /dev/esp_audio
                </span>
              </div>
              <p className="text-brand-text-subtle mt-1.5 text-[11px] leading-relaxed">
                Loa <b>I2S MAX98357A</b> phản xạ &lt; 5ms (cấp nguồn 5V cô lập
                chống sụt áp brownout) + Cảm biến khí <b>MQ-135</b> (GPIO34 qua
                cầu phân áp 10k/20k + lọc 100nF, làm nóng 25s).
              </p>
            </div>

            <div className="border-brand-border-dark bg-brand-surface/50 rounded-xl border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-brand-text-primary flex items-center gap-1.5 font-bold">
                  <Radio className="text-brand-blue-sky h-4 w-4" />
                  ESP32 #2 — COMMS_BLE_GPS_HUB
                </span>
                <span className="font-mono text-[10px] text-emerald-400">
                  /dev/esp_ble
                </span>
              </div>
              <p className="text-brand-text-subtle mt-1.5 text-[11px] leading-relaxed">
                Module <b>GPS NEO</b> (UART2 GPIO16/17) +{" "}
                <b>On-Demand Wi-Fi Survival Bridge</b> (tự cứu sinh khi Pi 4
                mất kết nối ≥ 3.5s) + Giao diện BLE NUS <i>(hướng phát triển)</i>.
              </p>
            </div>
          </div>
        </div>

        {/* 3. KHỐI LUỒNG TRUYỀN THÔNG & BẢO VỆ DỮ LIỆU EDGE AI */}
        <div className="border-brand-border-dark bg-brand-dark/60 space-y-2.5 rounded-2xl border p-4">
          <div className="border-brand-border-dark flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h4 className="text-brand-text-primary font-bold">
                Luồng truyền thông &amp; Bảo vệ dữ liệu Edge AI
              </h4>
            </div>
            <span className="text-brand-text-subtle text-[10px] font-semibold">
              {iot?.ai_model_version || "PI_AI-YOLO-Tier1"}
            </span>
          </div>

          <div className="space-y-2 text-[11px]">
            <div className="border-brand-border-dark/60 flex items-start justify-between gap-3 border-b pb-2">
              <div>
                <p className="text-brand-text-primary font-semibold">
                  Camera IP RTSP (cổng LAN eth0 — 192.168.1.210:554)
                </p>
                <p className="text-brand-text-subtle text-[10px]">
                  Thu khung 800×448 @ 20 FPS, chạy AI Tầng 1 (YOLO + BlazeFace +
                  cân chỉnh MediaPipe 10s) trên Raspberry Pi 4.
                </p>
              </div>
              <span className="shrink-0 font-bold text-emerald-400">
                {cameraOnline ? `${cameraFps ?? 20} FPS` : "RTSP"}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3 pt-0.5">
              <div>
                <p className="text-brand-text-primary font-semibold">
                  SQLite Spool 512MB &amp; Server AI Bridge
                </p>
                <p className="text-brand-text-subtle text-[10px]">
                  Đệm chuỗi ảnh JPEG burst 10s chống mất gói khi rớt mạng, đồng
                  bộ về Server AI ghép MP4 và đẩy sang Backend PBL4 kèm{" "}
                  <code className="text-brand-blue-sky">Idempotency-Key</code>.
                </p>
              </div>
              <span className="shrink-0 font-bold text-sky-400">HTTP Keep-Alive</span>
            </div>
          </div>
        </div>
      </div>
    </BaseModal>
  );
}
