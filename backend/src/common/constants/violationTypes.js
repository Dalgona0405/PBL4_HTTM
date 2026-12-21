export const VIOLATION_TYPES = {
	MICROSLEEP: {
		id: 1,
		code: 'MICROSLEEP',
		name: 'Ngủ gật (Microsleep)',
		label: 'Ngủ gật (Microsleep)',
		icon: '🚨',
		color: '#ef4444',
		defaultPoints: 10,
		default_penalty: 10,
		muc_do_nghiem_trong: 'CRITICAL',
		need_video: true,
		dieuKien: 'YOLO + BlazeFace trên Pi 4 báo mắt nhắm liên tục >= 2.0s (kích hoạt leo thang 3 lần)',
		xuLyOffline:
			'ESP32 #1 phát giọng nói & còi đánh thức qua Loa I2S MAX98357A (< 5ms); Pi 4 gom burst 10s gửi Server AI ghép MP4',
		description:
			'YOLO26 phát hiện mắt nhắm liên tục >= 1.8s. Kích hoạt còi báo động khẩn cấp.',
	},
	YAWNING_FATIGUE: {
		id: 2,
		code: 'YAWNING_FATIGUE',
		name: 'Ngáp dài mệt mỏi',
		label: 'Ngáp dài mệt mỏi',
		icon: '🥱',
		color: '#f59e0b',
		defaultPoints: 5,
		default_penalty: 5,
		muc_do_nghiem_trong: 'MEDIUM',
		need_video: false,
		dieuKien: 'Cửa sổ trượt: 3 lần yawn (>= 1.5s) trong 5 phút',
		xuLyOffline:
			'ESP32 #1 phát giọng nhắc nghỉ ngơi qua Loa I2S MAX98357A và đề xuất trạm dừng gần nhất',
		description:
			'Phát hiện ngáp mệt mỏi liên tục trong 5 phút. Gợi ý trạm dừng chân gần nhất.',
	},
	HIGH_CO2: {
		id: 3,
		code: 'HIGH_CO2',
		name: 'Nồng độ CO2 buồng lái cao',
		label: 'CO2 buồng lái cao',
		icon: '⚠️',
		color: '#eab308',
		defaultPoints: 2,
		default_penalty: 2,
		muc_do_nghiem_trong: 'LOW',
		need_video: false,
		dieuKien:
			'Cảm biến MQ-135 đo nồng độ CO2 buồng lái > 1200 ppm kéo dài quá 5 phút',
		xuLyOffline:
			'ESP32 #1 phát giọng nhắc mở cửa lấy gió ngoài qua Loa I2S MAX98357A khi MQ-135 vượt ngưỡng',
		description:
			'Cảm biến MQ-135 ghi nhận nồng độ CO2 cabin vượt ngưỡng (> 1200 ppm), nguy cơ gây buồn ngủ.',
	},
	PHONE_DISTRACTION: {
		id: 4,
		code: 'PHONE_DISTRACTION',
		name: 'Mất tập trung / Dùng điện thoại',
		label: 'Mất tập trung / Dùng ĐT',
		icon: '📱',
		color: '#f97316',
		defaultPoints: 5,
		default_penalty: 5,
		muc_do_nghiem_trong: 'MEDIUM',
		need_video: true,
		dieuKien: 'Pi 4 phát hiện tài xế dùng điện thoại hoặc quay đầu mất tập trung kéo dài',
		xuLyOffline:
			'ESP32 #1 phát giọng nhắc tập trung lái xe qua Loa I2S MAX98357A; Pi 4 gom burst 10s gửi Server AI',
		description:
			'Phát hiện tài xế sử dụng điện thoại hoặc quay đầu mất tập trung khi đang điều khiển phương tiện.',
	},
	DEVICE_TAMPERING: {
		id: 5,
		code: 'DEVICE_TAMPERING',
		name: 'Che / Rút cáp thiết bị',
		label: 'Che / Rút cáp thiết bị',
		icon: '📷',
		color: '#a855f7',
		defaultPoints: 15,
		default_penalty: 15,
		muc_do_nghiem_trong: 'CRITICAL',
		need_video: false,
		dieuKien:
			'Mất tín hiệu Camera IP RTSP (eth0) hoặc che khuất thiết bị giám sát khi xe đang vận hành',
		xuLyOffline:
			'ESP32 #1 phát cảnh báo qua Loa I2S MAX98357A; ESP32 #2 bật Wi-Fi Survival Bridge nếu Pi 4 mất kết nối >= 3.5s',
		description:
			'Phát hiện hành vi che khuất camera hoặc can thiệp phần cứng giám sát khi xe đang chạy.',
	},
};

export const getViolationTypeById = (id) => {
	if (!id) return null;
	const numId = parseInt(id, 10);
	return Object.values(VIOLATION_TYPES).find((t) => t.id === numId) || null;
};

export const getViolationTypeByCode = (code) => {
	if (!code) return null;
	const upper = String(code).toUpperCase().trim();

	if (VIOLATION_TYPES[upper]) return VIOLATION_TYPES[upper];

	if (
		upper.includes('MICROSLEEP') ||
		upper.includes('DROWSY') ||
		upper.includes('EYES_CLOSED') ||
		upper.includes('NGỦ GẬT') ||
		upper.includes('BUON_NGU')
	) {
		return VIOLATION_TYPES.MICROSLEEP;
	}
	if (
		upper.includes('PHONE') ||
		upper.includes('DISTRACT') ||
		upper.includes('SMOK') ||
		upper.includes('ĐIỆN THOẠI') ||
		upper.includes('DIEN_THOAI')
	) {
		return VIOLATION_TYPES.PHONE_DISTRACTION;
	}
	if (
		upper.includes('YAWN') ||
		upper.includes('NGÁP') ||
		upper.includes('MET_MOI') ||
		upper.includes('FATIGUE')
	) {
		return VIOLATION_TYPES.YAWNING_FATIGUE;
	}
	if (upper.includes('CO2')) {
		return VIOLATION_TYPES.HIGH_CO2;
	}
	if (
		upper.includes('TAMPER') ||
		upper.includes('CHE') ||
		upper.includes('RÚT') ||
		upper.includes('OCCLUD') ||
		upper.includes('CAMERA') ||
		upper.includes('SPEED') ||
		upper.includes('TỐC ĐỘ') ||
		upper.includes('QUA_TOC_DO')
	) {
		return VIOLATION_TYPES.DEVICE_TAMPERING;
	}

	return null;
};

export const resolveViolationFromFlag = ({
	aiViolationFlag,
	co2,
	speed,
	co2Threshold = 1200,
}) => {
	if (aiViolationFlag) {
		const matched = getViolationTypeByCode(aiViolationFlag);
		if (matched) return matched;
	}
	if (co2 && co2 > co2Threshold && !aiViolationFlag) {
		return VIOLATION_TYPES.HIGH_CO2;
	}
	return null;
};

export const getAllViolationTypes = () => Object.values(VIOLATION_TYPES);
