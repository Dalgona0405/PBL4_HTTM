import {
  BellOff,
  CheckCircle2,
  Cpu,
  Crosshair,
  PauseCircle,
  PowerOff,
  RefreshCw,
  ShieldAlert,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS } from "../../../mobileConfig";
import AppButton from "../../components/common/AppButton";
import AppCard from "../../components/common/AppCard";
import StatusBadge from "../../components/common/StatusBadge";

const MONITORING_MODES = [
  { key: "AUTO", action: "MODE_AUTO", label: "Tự động", icon: Zap },
  { key: "PAUSE_30M", action: "MODE_PAUSE_30M", label: "Tạm dừng 30p", icon: PauseCircle },
  { key: "REST_OFF", action: "MODE_REST_OFF", label: "Nghỉ (Tắt AI)", icon: PowerOff },
];

export default function CabinControlCard({
  cabinStatus,
  hasActiveVehicle = true,
  isOfflineMode = false,
  onRefresh,
  onCabinAction,
}) {
  const [busyAction, setBusyAction] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastFeedback, setLastFeedback] = useState(null);

  const serverReachable = Boolean(cabinStatus?.server_ai_reachable);
  const isConnected = Boolean(cabinStatus?.connected);
  const serverAiVehicleId =
    cabinStatus?.server_ai_vehicle_id ||
    cabinStatus?.iot_device?.ma_thiet_bi ||
    "--";

  const monitoringMode = String(
    cabinStatus?.monitoring?.mode ||
      cabinStatus?.remote_config?.ai_mode ||
      "AUTO",
  ).toUpperCase();

  const drowsy = cabinStatus?.drowsy_escalation || {};
  const isDrowsyAlarmActive = Boolean(
    drowsy.alarm_ringing ||
      drowsy.active ||
      drowsy.alarm_active ||
      Number(drowsy.level || 0) >= 2,
  );

  const piTemp =
    cabinStatus?.pi?.cpu_temp_c ?? cabinStatus?.iot_device?.cpu_temp_c;
  const cameraFps = cabinStatus?.camera?.fps;
  const espCo2 = cabinStatus?.esp?.co2_ppm;

  const executeAction = async (action, detail = {}) => {
    if (!onCabinAction || busyAction) return;
    setBusyAction(action);
    try {
      const res = await onCabinAction(action, detail);
      const okDelivered = Boolean(res?.delivered);
      const isSos = action === "SOS";
      setLastFeedback({
        ok: okDelivered || Boolean(res?.sos_broadcasted),
        warning: Boolean(res?.warning),
        text:
          res?.warning ||
          (isSos
            ? "Đã phát tín hiệu khẩn cấp SOS tới Điều phối viên!"
            : `${res?.label || action} thành công${res?.command_id ? ` (#${res.command_id})` : ""}`),
      });
    } catch (err) {
      const msg = err?.message || "Không thể gửi lệnh điều khiển buồng lái.";
      setLastFeedback({ ok: false, warning: false, text: msg });
      Alert.alert("Lỗi điều khiển buồng lái", msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handlePressSos = () => {
    const title = "Xác nhận gửi tín hiệu SOS";
    const msg =
      "Hệ thống sẽ báo động khẩn cấp ngay lập tức tới Trung tâm Điều phối viên và buồng lái IoT. Bạn có chắc muốn gửi SOS?";

    if (Platform.OS === "web" && typeof window !== "undefined" && window.confirm) {
      if (window.confirm(`${title}\n\n${msg}`)) {
        executeAction("SOS", { reason: "Tài xế bấm nút SOS trên ứng dụng" });
      }
      return;
    }

    Alert.alert(title, msg, [
      { text: "Hủy", style: "cancel" },
      {
        text: "Gửi SOS ngay",
        style: "destructive",
        onPress: () =>
          executeAction("SOS", { reason: "Tài xế bấm nút SOS trên ứng dụng" }),
      },
    ]);
  };

  const controlsDisabled =
    !hasActiveVehicle || isOfflineMode || Boolean(busyAction);

  return (
    <AppCard variant={isDrowsyAlarmActive ? "danger" : "default"}>
      {/* Header trạng thái Server AI / Pi 4 */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Cpu size={18} color={COLORS.brandBlueSky} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Điều khiển Buồng lái IoT (Pi 4)</Text>
            <Text style={styles.subTitle}>
              Thiết bị Server AI: {serverAiVehicleId}
              {piTemp !== undefined && piTemp !== null ? ` • CPU ${Math.round(Number(piTemp))}°C` : ""}
              {cameraFps !== undefined && cameraFps !== null ? ` • ${cameraFps} FPS` : ""}
              {espCo2 !== undefined && espCo2 !== null ? ` • CO2 ${espCo2} ppm` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <StatusBadge
            label={
              isOfflineMode
                ? "NGOẠI TUYẾN"
                : isConnected
                  ? "TRỰC TUYẾN"
                  : serverReachable
                    ? "CHỜ PI 4"
                    : "MẤT KẾT NỐI"
            }
            type={
              isConnected ? "safe" : serverReachable ? "warning" : "danger"
            }
          />
          {onRefresh && (
            <TouchableOpacity
              onPress={handleRefresh}
              disabled={refreshing}
              style={styles.refreshBtn}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={COLORS.brandBlueSky} />
              ) : (
                <RefreshCw size={16} color={COLORS.brandBlueSky} />
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Banner báo động buồn ngủ khẩn cấp từ Pi 4 / ESP32 */}
      {isDrowsyAlarmActive && (
        <View style={styles.alarmBanner}>
          <Text style={styles.alarmText}>
            CẢNH BÁO BUỒN NGỦ ĐANG KÍCH HOẠT (Mức {drowsy.level || 2}) — Hãy tấp xe an toàn hoặc xác nhận tỉnh táo để tắt còi buồng lái.
          </Text>
          <AppButton
            title="Tôi đã tỉnh — Tắt còi buồn ngủ"
            variant="safe"
            icon={CheckCircle2}
            isLoading={busyAction === "DISMISS_DROWSY_ALARM"}
            disabled={controlsDisabled}
            onPress={() =>
              executeAction("DISMISS_DROWSY_ALARM", {
                alert_type: "DROWSY",
                reason: "Tài xế xác nhận đã tỉnh táo",
              })
            }
          />
        </View>
      )}

      {hasActiveVehicle ? (
        <>
          {/* Hàng nút điều khiển phần cứng nhanh */}
          <View style={styles.quickRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={controlsDisabled}
              onPress={() =>
                executeAction("MUTE_ALERT", {
                  reason: "Tài xế tắt loa cảnh báo tạm thời",
                })
              }
              style={[
                styles.quickBtn,
                controlsDisabled && styles.disabledBtn,
              ]}
            >
              {busyAction === "MUTE_ALERT" ? (
                <ActivityIndicator size="small" color={COLORS.brandBlueSky} />
              ) : (
                <VolumeX size={18} color={COLORS.alertWarning} />
              )}
              <Text style={styles.quickBtnText}>Tắt loa (3p)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={controlsDisabled}
              onPress={() =>
                executeAction("DISMISS_DROWSY_ALARM", {
                  alert_type: "DROWSY",
                  reason: "Tắt còi buồn ngủ từ Mobile App",
                })
              }
              style={[
                styles.quickBtn,
                controlsDisabled && styles.disabledBtn,
              ]}
            >
              {busyAction === "DISMISS_DROWSY_ALARM" ? (
                <ActivityIndicator size="small" color={COLORS.brandBlueSky} />
              ) : (
                <BellOff size={18} color={COLORS.alertSafe} />
              )}
              <Text style={styles.quickBtnText}>Tắt còi ngủ</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={controlsDisabled}
              onPress={() =>
                executeAction("CALIBRATE_LOCK", {
                  reason: "Tài xế yêu cầu khóa lại tư thế chuẩn",
                })
              }
              style={[
                styles.quickBtn,
                controlsDisabled && styles.disabledBtn,
              ]}
            >
              {busyAction === "CALIBRATE_LOCK" ? (
                <ActivityIndicator size="small" color={COLORS.brandBlueSky} />
              ) : (
                <Crosshair size={18} color={COLORS.brandBlueSky} />
              )}
              <Text style={styles.quickBtnText}>Hiệu chuẩn Pi 4</Text>
            </TouchableOpacity>
          </View>

          {/* Chế độ giám sát AI trên Pi 4 */}
          <Text style={styles.groupLabel}>Chế độ giám sát AI buồng lái</Text>
          <View style={styles.modeRow}>
            {MONITORING_MODES.map((m) => {
              const Icon = m.icon;
              const isSelected = monitoringMode.includes(m.key);
              const isBusy = busyAction === m.action;
              return (
                <TouchableOpacity
                  key={m.action}
                  activeOpacity={0.8}
                  disabled={controlsDisabled}
                  onPress={() =>
                    executeAction(m.action, {
                      reason: `Đổi chế độ giám sát sang ${m.label}`,
                    })
                  }
                  style={[
                    styles.modePill,
                    isSelected && styles.modePillActive,
                    controlsDisabled && styles.disabledBtn,
                  ]}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={COLORS.textPrimary} />
                  ) : (
                    <Icon
                      size={14}
                      color={isSelected ? COLORS.textPrimary : COLORS.textMuted}
                    />
                  )}
                  <Text
                    style={[
                      styles.modePillText,
                      isSelected && styles.modePillTextActive,
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      ) : (
        <View style={styles.noTripNote}>
          {isOfflineMode ? (
            <WifiOff size={15} color={COLORS.alertWarning} />
          ) : (
            <Wifi size={15} color={COLORS.textMuted} />
          )}
          <Text style={styles.noTripText}>
            Các nút điều khiển loa/AI sẽ mở khóa khi bạn có ca trực hoặc chuyến xe đang hoạt động. Nút SOS luôn sẵn sàng bên dưới.
          </Text>
        </View>
      )}

      {/* Nút SOS khẩn cấp luôn khả dụng */}
      <AppButton
        title="KHẨN CẤP (SOS) — BÁO ĐIỀU PHỐI VIÊN"
        variant="danger"
        icon={ShieldAlert}
        isLoading={busyAction === "SOS"}
        disabled={Boolean(busyAction)}
        onPress={handlePressSos}
        style={{ marginTop: 12 }}
      />

      {lastFeedback && (
        <View
          style={[
            styles.feedbackBar,
            lastFeedback.warning
              ? styles.feedbackWarn
              : lastFeedback.ok
                ? styles.feedbackOk
                : styles.feedbackErr,
          ]}
        >
          <Text style={styles.feedbackText}>{lastFeedback.text}</Text>
        </View>
      )}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "800",
  },
  subTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  refreshBtn: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: COLORS.brandDark,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  alarmBanner: {
    backgroundColor: "rgba(185, 28, 28, 0.35)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.7)",
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  alarmText: {
    color: "#fecaca",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  quickRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  quickBtn: {
    flex: 1,
    backgroundColor: COLORS.brandDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  quickBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  groupLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 8,
  },
  modeRow: {
    flexDirection: "row",
    gap: 8,
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: COLORS.brandDark,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  modePillActive: {
    backgroundColor: COLORS.brandPrimaryDark,
    borderColor: COLORS.brandBlueSky,
  },
  modePillText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  modePillTextActive: {
    color: COLORS.textPrimary,
  },
  disabledBtn: {
    opacity: 0.48,
  },
  noTripNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.brandDark,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  noTripText: {
    flex: 1,
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  feedbackBar: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: COLORS.alertSafeBg,
    borderColor: "rgba(52, 211, 153, 0.45)",
  },
  feedbackWarn: {
    backgroundColor: COLORS.alertWarningBg,
    borderColor: "rgba(251, 191, 36, 0.45)",
  },
  feedbackErr: {
    backgroundColor: COLORS.alertDangerBg,
    borderColor: "rgba(248, 113, 113, 0.45)",
  },
  feedbackText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
});
