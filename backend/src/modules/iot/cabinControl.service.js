import { logAuditAction } from '../../common/audit.service.js';
import {
	BadRequestException,
	ForbiddenException,
	NotFoundException,
} from '../../common/exceptions/index.js';
import prisma from '../../common/prisma.js';
import logger from '../../common/utils/logger.js';
import { getSocketIO } from './iot.service.js';

export const ALLOWED_CABIN_ACTIONS = Object.freeze([
	'MUTE_ALERT',
	'DISMISS_DROWSY_ALARM',
	'ACK_AWAKE',
	'MODE_AUTO',
	'MODE_PAUSE_30M',
	'MODE_REST_OFF',
	'REST_BREAK_START',
	'REST_BREAK_END',
	'CALIBRATE_LOCK',
	'SOS',
]);

export const DISPATCHER_ONLY_CABIN_ACTIONS = Object.freeze([
	'MODE_AUTO',
	'MODE_PAUSE_30M',
	'MODE_REST_OFF',
]);

export const DRIVER_ALLOWED_CABIN_ACTIONS = Object.freeze([
	'MUTE_ALERT',
	'DISMISS_DROWSY_ALARM',
	'ACK_AWAKE',
	'REST_BREAK_START',
	'REST_BREAK_END',
	'CALIBRATE_LOCK',
	'SOS',
]);

const ALLOWED_ACTION_SET = new Set(ALLOWED_CABIN_ACTIONS);
const DRIVER_ALLOWED_ACTION_SET = new Set(DRIVER_ALLOWED_CABIN_ACTIONS);
const CALIBRATION_START_GRACE_MS = 5 * 60 * 1000;

export const CABIN_ACTION_LABELS = Object.freeze({
	MUTE_ALERT: 'Tắt tiếng cảnh báo buồng lái',
	DISMISS_DROWSY_ALARM: 'Xác nhận đã tỉnh táo & tắt còi buồn ngủ',
	ACK_AWAKE: 'Xác nhận tài xế đang tỉnh táo',
	MODE_AUTO: 'Chế độ giám sát AI tự động',
	MODE_PAUSE_30M: 'Tạm dừng nhắc nhở AI 30 phút',
	MODE_REST_OFF: 'Tắt giám sát AI khi nghỉ ngơi',
	REST_BREAK_START: 'Bắt đầu nghỉ ngơi tại trạm dừng',
	REST_BREAK_END: 'Kết thúc nghỉ ngơi & tiếp tục giám sát',
	CALIBRATE_LOCK: 'Yêu cầu hiệu chuẩn lại tư thế chuẩn (Pi 4)',
	SOS: 'Gửi tín hiệu khẩn cấp SOS tới điều phối viên',
});

const ACTIVE_TRIP_STATUSES = ['IN_PROGRESS', 'RESTING'];
const ACTIVE_SHIFT_STATUSES = ['IN_PROGRESS', 'ACCEPTED', 'SCHEDULED'];
const DISPATCH_ROLES = new Set(['ADMIN', 'MANAGER', 'DISPATCHER']);
const VEHICLE_LIST_CACHE_TTL_MS = 15000;

const defaultGetConfig = () => {
	const rawTimeout = parseInt(process.env.SERVER_AI_TIMEOUT_MS || '4000', 10);
	return {
		serverAiUrl: (process.env.SERVER_AI_URL || 'http://server-ai:5000').replace(
			/\/+$/,
			'',
		),
		operatorToken:
			process.env.SERVER_AI_OPERATOR_TOKEN ||
			process.env.SERVER_OPERATOR_TOKEN ||
			'pbl4_server_ai_operator_token_2026_dev',
		defaultVehicleId: (process.env.SERVER_AI_DEFAULT_VEHICLE_ID || '').trim(),
		timeoutMs: Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 4000,
	};
};

const pickTrimmed = (...values) => {
	for (const val of values) {
		if (val !== undefined && val !== null) {
			const trimmed = String(val).trim();
			if (trimmed) return trimmed;
		}
	}
	return '';
};

const parsePositiveInt = (val) => {
	if (val === undefined || val === null || val === '') return null;
	const str = String(val).trim();
	if (!/^\d+$/.test(str)) return null;
	const num = parseInt(str, 10);
	return num > 0 ? num : null;
};

const serializeVehicleSummary = (vehicle, iotDevice) => {
	if (!vehicle && !iotDevice) return null;
	return {
		id: vehicle?.id ?? null,
		bien_so: vehicle?.bienSo ?? null,
		loai_xe: vehicle?.loaiXe ?? null,
		trang_thai: vehicle?.trangThai ?? null,
		ma_thiet_bi: iotDevice?.maThietBi ?? null,
		trang_thai_ket_noi: iotDevice?.trangThaiKetNoi ?? null,
	};
};

const serializeDeviceSummary = (iotDevice) => {
	if (!iotDevice) return null;
	return {
		id: iotDevice.id,
		ma_thiet_bi: iotDevice.maThietBi,
		mac_address: iotDevice.macAddress,
		trang_thai_ket_noi: iotDevice.trangThaiKetNoi,
		cpu_temp_c: iotDevice.cpuTempC ?? null,
		free_storage_mb: iotDevice.freeStorageMb ?? null,
		ai_model_version: iotDevice.aiModelVersion ?? null,
		last_heartbeat_at: iotDevice.lastHeartbeatAt ?? null,
	};
};

const matchesDriverOwnedVehicle = (vehicle, iotDevice, selectors) => {
	if (!vehicle) return false;
	if (selectors.vehicleIdInt !== null && vehicle.id !== selectors.vehicleIdInt) {
		return false;
	}
	if (selectors.deviceCode) {
		const targetCode = selectors.deviceCode.toLowerCase();
		const ownedCode = (iotDevice?.maThietBi || '').toLowerCase();
		const ownedPlate = (vehicle.bienSo || '').toLowerCase();
		if (targetCode !== ownedCode && targetCode !== ownedPlate) {
			return false;
		}
	}
	if (selectors.bienSo) {
		if (selectors.bienSo.toLowerCase() !== (vehicle.bienSo || '').toLowerCase()) {
			return false;
		}
	}
	return true;
};

const buildDefaultCabinPayload = ({
	serverAiReachable = false,
	connected = false,
	serverAiVehicleId = null,
	vehicleStatus = 'OFFLINE',
	context = {},
	allowedActions = ALLOWED_CABIN_ACTIONS,
	errorMessage = null,
} = {}) => ({
	server_ai_reachable: serverAiReachable,
	connected,
	server_ai_vehicle_id: serverAiVehicleId,
	vehicle_status: vehicleStatus,
	last_seen: null,
	vehicle: serializeVehicleSummary(context.vehicle, context.iotDevice),
	iot_device: serializeDeviceSummary(context.iotDevice),
	trip_id: context.trip?.id ?? null,
	shift_id: context.shift?.id ?? null,
	monitoring: {},
	drowsy_escalation: {},
	calibration: {},
	camera: {},
	driver_state: {},
	esp: {},
	gps: {},
	pi: {},
	remote_config: {},
	recent_events: [],
	allowed_actions: allowedActions,
	...(errorMessage ? { error_message: errorMessage } : {}),
});

/**
 * Create a Cabin IoT Control service bound to injectable dependencies for clean testing.
 */
export const createCabinControlService = ({
	prismaClient = prisma,
	getSocket = getSocketIO,
	fetchFn = globalThis.fetch,
	getConfig = defaultGetConfig,
	auditLogger = logAuditAction,
} = {}) => {
	let cachedVehicles = { fetchedAt: 0, items: [] };

	const fetchServerAiJson = async (path, { method = 'GET', body = null } = {}) => {
		if (typeof fetchFn !== 'function') {
			throw new Error('Global fetch API is unavailable in current Node runtime.');
		}
		const config = getConfig();
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), config.timeoutMs);

		try {
			const headers = {
				Authorization: `Bearer ${config.operatorToken}`,
			};
			const init = {
				method,
				headers,
				signal: controller.signal,
			};
			if (body !== null && body !== undefined) {
				headers['Content-Type'] = 'application/json';
				init.body = JSON.stringify(body);
			}

			const response = await fetchFn(`${config.serverAiUrl}${path}`, init);
			const text = await response.text();
			let data = {};
			if (text) {
				try {
					data = JSON.parse(text);
				} catch {
					data = { raw: text };
				}
			}
			if (!response.ok) {
				const detail = data?.detail || data?.message || `HTTP ${response.status}`;
				const err = new Error(`server_ai error (${response.status}): ${detail}`);
				err.status = response.status;
				err.payload = data;
				throw err;
			}
			return data;
		} finally {
			clearTimeout(timer);
		}
	};

	const listServerAiVehicles = async () => {
		const now = Date.now();
		if (now - cachedVehicles.fetchedAt < VEHICLE_LIST_CACHE_TTL_MS) {
			return cachedVehicles.items;
		}
		try {
			const data = await fetchServerAiJson('/api/v1/vehicles');
			const items = Array.isArray(data?.vehicles) ? data.vehicles : [];
			cachedVehicles = { fetchedAt: now, items };
			return items;
		} catch (err) {
			logger.warn(`Could not list server_ai vehicles for mapping: ${err.message}`);
			return [];
		}
	};

	const resolveCabinContext = async (reqUser, params = {}) => {
		if (!reqUser || !reqUser.id) {
			throw new ForbiddenException('Không xác định được thông tin người dùng.');
		}

		const role = String(reqUser.role || '').toUpperCase();
		const rawVehicleParam = pickTrimmed(params.vehicleId, params.vehicle_id);
		const vehicleIdInt = parsePositiveInt(rawVehicleParam);
		const deviceCode = pickTrimmed(
			params.deviceCode,
			params.ma_thiet_bi,
			params.maThietBi,
			vehicleIdInt === null ? rawVehicleParam : '',
		);
		const bienSo = pickTrimmed(params.bienSo, params.bien_so);
		const explicitServerAiVehicleId = pickTrimmed(
			params.serverAiVehicleId,
			params.server_ai_vehicle_id,
		);
		const hasVehicleSelector = Boolean(
			vehicleIdInt !== null || deviceCode || bienSo,
		);

		if (role === 'DRIVER') {
			const driverId = parseInt(reqUser.id, 10);
			const activeTrip = await prismaClient.trip.findFirst({
				where: {
					driverId,
					trangThai: { in: ACTIVE_TRIP_STATUSES },
				},
				include: {
					vehicle: { include: { iotDevice: true } },
					route: true,
				},
				orderBy: { createdAt: 'desc' },
			});

			let activeShift = null;
			if (!activeTrip) {
				activeShift = await prismaClient.shift.findFirst({
					where: {
						driverId,
						trangThai: { in: ACTIVE_SHIFT_STATUSES },
					},
					include: {
						vehicle: { include: { iotDevice: true } },
						route: true,
					},
					orderBy: { thoiGianBatDauDuKien: 'desc' },
				});
			}

			const vehicle = activeTrip?.vehicle || activeShift?.vehicle || null;
			const iotDevice = vehicle?.iotDevice || null;

			if (!vehicle) {
				if (hasVehicleSelector) {
					throw new ForbiddenException(
						'Bạn chưa có chuyến đi hoặc ca trực đang hoạt động để điều khiển xe khác.',
					);
				}
				return {
					hasActiveVehicle: false,
					role,
					vehicle: null,
					iotDevice: null,
					trip: null,
					shift: null,
					explicitServerAiVehicleId: '',
				};
			}

			if (
				hasVehicleSelector &&
				!matchesDriverOwnedVehicle(vehicle, iotDevice, {
					vehicleIdInt,
					deviceCode,
					bienSo,
				})
			) {
				throw new ForbiddenException(
					'Bạn không có quyền xem hoặc điều khiển thiết bị IoT của xe không thuộc chuyến hiện tại.',
				);
			}

			return {
				hasActiveVehicle: true,
				role,
				vehicle,
				iotDevice,
				trip: activeTrip || null,
				shift: activeShift || null,
				// Drivers cannot spoof arbitrary server_ai vehicle_id values.
				explicitServerAiVehicleId: '',
			};
		}

		if (!DISPATCH_ROLES.has(role)) {
			throw new ForbiddenException(
				'Vai trò của bạn không có quyền truy cập điều khiển buồng lái IoT.',
			);
		}

		let vehicle = null;
		if (vehicleIdInt !== null) {
			vehicle = await prismaClient.vehicle.findUnique({
				where: { id: vehicleIdInt },
				include: { iotDevice: true },
			});
			if (!vehicle) {
				throw new NotFoundException(
					`Không tìm thấy phương tiện với ID ${vehicleIdInt}.`,
				);
			}
		} else if (deviceCode || bienSo) {
			const lookupConditions = [];
			if (deviceCode) {
				lookupConditions.push({
					iotDevice: { is: { maThietBi: deviceCode } },
				});
				lookupConditions.push({ bienSo: deviceCode });
			}
			if (bienSo) {
				lookupConditions.push({ bienSo });
			}
			vehicle = await prismaClient.vehicle.findFirst({
				where: { OR: lookupConditions },
				include: { iotDevice: true },
			});
			if (!vehicle && !explicitServerAiVehicleId) {
				throw new NotFoundException(
					`Không tìm thấy phương tiện hoặc thiết bị IoT '${deviceCode || bienSo}'.`,
				);
			}
		} else {
			vehicle = await prismaClient.vehicle.findFirst({
				where: { iotDevice: { isNot: null } },
				include: { iotDevice: true },
				orderBy: { id: 'asc' },
			});
		}

		let activeTrip = null;
		if (vehicle?.id) {
			activeTrip = await prismaClient.trip.findFirst({
				where: {
					vehicleId: vehicle.id,
					trangThai: { in: ACTIVE_TRIP_STATUSES },
				},
				orderBy: { createdAt: 'desc' },
			});
		}

		return {
			hasActiveVehicle: Boolean(vehicle || explicitServerAiVehicleId),
			role,
			vehicle: vehicle || null,
			iotDevice: vehicle?.iotDevice || null,
			trip: activeTrip,
			shift: null,
			explicitServerAiVehicleId,
		};
	};

	const resolveServerAiVehicleId = async (context) => {
		if (context.explicitServerAiVehicleId) {
			return context.explicitServerAiVehicleId;
		}
		const config = getConfig();
		if (config.defaultVehicleId) {
			return config.defaultVehicleId;
		}

		const dbDeviceCode = context.iotDevice?.maThietBi?.trim() || '';
		const dbPlate = context.vehicle?.bienSo?.trim() || '';
		const serverVehicles = await listServerAiVehicles();

		if (serverVehicles.length > 0) {
			if (dbDeviceCode) {
				const byDeviceCode = serverVehicles.find(
					(v) =>
						String(v?.vehicle_id || '').toLowerCase() ===
						dbDeviceCode.toLowerCase(),
				);
				if (byDeviceCode?.vehicle_id) return byDeviceCode.vehicle_id;
			}
			if (dbPlate) {
				const byPlate = serverVehicles.find(
					(v) =>
						String(v?.vehicle_id || '').toLowerCase() === dbPlate.toLowerCase(),
				);
				if (byPlate?.vehicle_id) return byPlate.vehicle_id;
			}
			// Single connected edge vehicle in lab/demo environment (e.g. XE-01)
			if (serverVehicles.length === 1 && serverVehicles[0]?.vehicle_id) {
				return serverVehicles[0].vehicle_id;
			}
		}

		return dbDeviceCode || dbPlate || 'XE-01';
	};

	const getCabinStatus = async (reqUser, query = {}) => {
		const context = await resolveCabinContext(reqUser, query);
		const allowedActions =
			context.role === 'DRIVER'
				? DRIVER_ALLOWED_CABIN_ACTIONS
				: ALLOWED_CABIN_ACTIONS;

		if (!context.hasActiveVehicle) {
			return buildDefaultCabinPayload({
				serverAiReachable: false,
				connected: false,
				serverAiVehicleId: null,
				vehicleStatus: 'NO_ACTIVE_TRIP',
				context,
				allowedActions,
				errorMessage: 'Hiện chưa có chuyến đi hoặc ca trực đang hoạt động.',
			});
		}

		const serverAiVehicleId = await resolveServerAiVehicleId(context);

		try {
			const statusPayload = await fetchServerAiJson(
				`/api/v1/phone/status?vehicle_id=${encodeURIComponent(serverAiVehicleId)}`,
			);
			const vehicleStatus = statusPayload?.vehicle_status || 'OFFLINE';
			const isConnected =
				Boolean(statusPayload?.ok) &&
				!['OFFLINE', 'DISCONNECTED', 'UNKNOWN'].includes(
					String(vehicleStatus).toUpperCase(),
				);

			return {
				...buildDefaultCabinPayload({
					serverAiReachable: true,
					connected: isConnected,
					serverAiVehicleId:
						statusPayload?.vehicle_id || serverAiVehicleId,
					vehicleStatus,
					context,
					allowedActions,
				}),
				last_seen: statusPayload?.last_seen ?? null,
				camera: statusPayload?.camera || {},
				driver_state: statusPayload?.driver_state || {},
				calibration: statusPayload?.calibration || {},
				drowsy_escalation: statusPayload?.drowsy_escalation || {},
				monitoring: statusPayload?.monitoring || {},
				esp: statusPayload?.esp || {},
				gps: statusPayload?.gps || {},
				pi: statusPayload?.pi || {},
				remote_config: statusPayload?.remote_config || {},
				recent_events: statusPayload?.recent_events || [],
			};
		} catch (err) {
			logger.warn(
				`[CabinControl] server_ai status unreachable for ${serverAiVehicleId}: ${err.message}`,
			);
			return buildDefaultCabinPayload({
				serverAiReachable: false,
				connected: false,
				serverAiVehicleId,
				vehicleStatus: 'OFFLINE',
				context,
				allowedActions,
				errorMessage:
					'Không thể kết nối tới Server AI buồng lái (có thể đang khởi động hoặc ngoại tuyến).',
			});
		}
	};

	const sendCabinAction = async (reqUser, body = {}, meta = {}) => {
		const action = String(body?.action || '').trim().toUpperCase();
		if (!action || !ALLOWED_ACTION_SET.has(action)) {
			throw new BadRequestException(
				`Hành động buồng lái không hợp lệ '${action || ''}'. Cho phép: ${ALLOWED_CABIN_ACTIONS.join(', ')}.`,
			);
		}

		const context = await resolveCabinContext(reqUser, body);

		if (context.role === 'DRIVER') {
			if (!DRIVER_ALLOWED_ACTION_SET.has(action)) {
				throw new ForbiddenException(
					`Tài xế không có quyền thực hiện lệnh '${action}'. Chỉ Điều phối viên hoặc Quản trị viên mới được thay đổi chế độ giám sát AI.`,
				);
			}
			if (
				action === 'CALIBRATE_LOCK' &&
				context.trip?.trangThai === 'IN_PROGRESS'
			) {
				const startedAtMs = context.trip.thoiGianBatDau
					? new Date(context.trip.thoiGianBatDau).getTime()
					: null;
				if (
					startedAtMs !== null &&
					Number.isFinite(startedAtMs) &&
					Date.now() - startedAtMs > CALIBRATION_START_GRACE_MS
				) {
					throw new ForbiddenException(
						'Chỉ được hiệu chuẩn khuôn mặt trước khi khởi hành, ngay đầu chuyến hoặc khi xe đang dừng nghỉ (RESTING).',
					);
				}
			}
		}

		if (!context.hasActiveVehicle && action !== 'SOS') {
			throw new BadRequestException(
				'Bạn chưa có chuyến đi hoặc ca trực đang hoạt động để gửi lệnh tới thiết bị IoT.',
			);
		}

		const serverAiVehicleId = context.hasActiveVehicle
			? await resolveServerAiVehicleId(context)
			: getConfig().defaultVehicleId || 'XE-01';

		const extraDetail =
			body?.detail && typeof body.detail === 'object' && !Array.isArray(body.detail)
				? body.detail
				: {};

		const detail = {
			...extraDetail,
			source: 'BACKEND_PROXY',
			actor_user_id: reqUser.id,
			actor_role: reqUser.role,
			driver_id: reqUser.role === 'DRIVER' ? reqUser.id : extraDetail.driver_id || null,
			driver_name: reqUser.hoTen || reqUser.username || 'Tài xế',
			trip_id: context.trip?.id ?? null,
			shift_id: context.shift?.id ?? null,
			vehicle_id_db: context.vehicle?.id ?? null,
			bien_so_xe: context.vehicle?.bienSo ?? null,
			ma_thiet_bi: context.iotDevice?.maThietBi ?? null,
		};

		let serverAiReachable = false;
		let delivered = false;
		let commandId = null;
		let warning = null;

		try {
			const response = await fetchServerAiJson('/api/v1/phone/action', {
				method: 'POST',
				body: {
					vehicle_id: serverAiVehicleId,
					action,
					detail,
				},
			});
			serverAiReachable = true;
			delivered = Boolean(response?.ok ?? true);
			commandId = response?.command_id || response?.cmd_uid || null;
		} catch (err) {
			logger.warn(
				`[CabinControl] Failed to forward ${action} to server_ai (${serverAiVehicleId}): ${err.message}`,
			);
			warning =
				action === 'SOS'
					? 'Đã phát cảnh báo SOS tới trung tâm điều phối, nhưng Server AI hiện không phản hồi.'
					: 'Server AI hiện không kết nối — lệnh chưa được chuyển xuống Raspberry Pi 4.';
		}

		const targetType = context.iotDevice
			? 'IOT_DEVICE'
			: context.vehicle
				? 'VEHICLE'
				: 'CABIN';
		const targetId =
			context.iotDevice?.maThietBi ||
			context.vehicle?.bienSo ||
			serverAiVehicleId;

		await auditLogger({
			userId: reqUser.id,
			userName: reqUser.hoTen || reqUser.username,
			actorType: 'USER',
			hanhDong: `CABIN_ACTION_${action}`,
			doiTuongLoai: targetType,
			doiTuongId: targetId,
			giaTriSau: {
				action,
				server_ai_vehicle_id: serverAiVehicleId,
				delivered,
				server_ai_reachable: serverAiReachable,
				command_id: commandId,
				trip_id: context.trip?.id ?? null,
				ip_address: meta.ipAddress || null,
			},
			lyDo: extraDetail.reason || CABIN_ACTION_LABELS[action],
		});

		const eventPayload = {
			action,
			label: CABIN_ACTION_LABELS[action],
			server_ai_vehicle_id: serverAiVehicleId,
			vehicle_id: context.vehicle?.id ?? null,
			bien_so_xe: context.vehicle?.bienSo ?? serverAiVehicleId,
			ma_thiet_bi: context.iotDevice?.maThietBi ?? null,
			trip_id: context.trip?.id ?? null,
			driver_id: reqUser.role === 'DRIVER' ? reqUser.id : null,
			actor_name: reqUser.hoTen || reqUser.username || 'Tài xế',
			actor_role: reqUser.role,
			command_id: commandId,
			delivered,
			server_ai_reachable: serverAiReachable,
			timestamp: new Date().toISOString(),
		};

		const io = getSocket?.();
		let sosBroadcasted = false;
		if (io) {
			io.emit('cabin:action', eventPayload);
			if (action === 'SOS') {
				const sosPayload = {
					...eventPayload,
					severity: 'CRITICAL',
					message: `KHẨN CẤP SOS: Tài xế ${eventPayload.actor_name} (${eventPayload.bien_so_xe}) vừa kích hoạt nút SOS trên ứng dụng!`,
					gps: extraDetail.gps || null,
				};
				io.emit('cabin:sos', sosPayload);
				io.emit('notification:sos', sosPayload);
				sosBroadcasted = true;
			}
		}

		return {
			action,
			label: CABIN_ACTION_LABELS[action],
			delivered,
			server_ai_reachable: serverAiReachable,
			server_ai_vehicle_id: serverAiVehicleId,
			command_id: commandId,
			vehicle: serializeVehicleSummary(context.vehicle, context.iotDevice),
			iot_device: serializeDeviceSummary(context.iotDevice),
			trip_id: context.trip?.id ?? null,
			sos_broadcasted: sosBroadcasted,
			...(warning ? { warning } : {}),
		};
	};

	return {
		getCabinStatus,
		sendCabinAction,
		resolveCabinContext,
		resolveServerAiVehicleId,
	};
};

const defaultService = createCabinControlService();

export const getCabinStatus = defaultService.getCabinStatus;
export const sendCabinAction = defaultService.sendCabinAction;
