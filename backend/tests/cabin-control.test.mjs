import assert from 'node:assert/strict';
import http from 'node:http';
import {
	ALLOWED_CABIN_ACTIONS,
	DRIVER_ALLOWED_CABIN_ACTIONS,
	createCabinControlService,
} from '../src/modules/iot/cabinControl.service.js';

const TEST_OPERATOR_TOKEN = 'test_server_ai_operator_token_123456';

const createMockServerAi = () => {
	const receivedActions = [];
	const requestedPaths = [];
	let mode = 'ONLINE';
	let mockVehicles = [{ vehicle_id: 'XE-01', status: 'ONLINE' }];

	const server = http.createServer(async (req, res) => {
		const url = new URL(req.url, 'http://127.0.0.1');
		requestedPaths.push({ method: req.method, path: url.pathname + url.search });

		if (req.headers.authorization !== `Bearer ${TEST_OPERATOR_TOKEN}`) {
			res.writeHead(401, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ detail: 'Invalid operator token' }));
			return;
		}

		if (mode === 'ERROR') {
			res.writeHead(503, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ detail: 'Server AI mock unavailable' }));
			return;
		}

		if (req.method === 'GET' && url.pathname === '/api/v1/vehicles') {
			res.writeHead(200, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ vehicles: mockVehicles }));
			return;
		}

		if (req.method === 'GET' && url.pathname === '/api/v1/phone/status') {
			const vehicleId = url.searchParams.get('vehicle_id') || 'XE-01';
			res.writeHead(200, { 'Content-Type': 'application/json' });
			res.end(
				JSON.stringify({
					ok: true,
					source: 'server_http',
					vehicle_id: vehicleId,
					vehicle_status: 'ONLINE',
					last_seen: 1795599000,
					camera: { fps: 24, connected: true },
					driver_state: {
						state: 'NORMAL',
						monitoring: { mode: 'AUTO', paused_until: null },
						drowsy_escalation: { level: 0, alarm_active: false },
						calibration: { locked: true, pitch_offset: 1.5 },
					},
					calibration: { locked: true, pitch_offset: 1.5 },
					drowsy_escalation: { level: 0, alarm_active: false },
					monitoring: { mode: 'AUTO', paused_until: null },
					esp: { buzzer: false, co2_ppm: 640 },
					gps: { lat: 16.0544, lon: 108.2022, speed_kmh: 52 },
					pi: { cpu_temp_c: 58.2, free_storage_mb: 18200 },
					remote_config: { ai_mode: 'AUTO' },
				}),
			);
			return;
		}

		if (req.method === 'POST' && url.pathname === '/api/v1/phone/action') {
			const chunks = [];
			for await (const chunk of req) chunks.push(chunk);
			const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
			receivedActions.push(body);
			const cmdId = `cmd-${receivedActions.length}`;
			res.writeHead(200, { 'Content-Type': 'application/json' });
			res.end(
				JSON.stringify({
					ok: true,
					action: body.action,
					command_id: cmdId,
					cmd_uid: cmdId,
				}),
			);
			return;
		}

		res.writeHead(404, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify({ detail: 'Not found' }));
	});

	return {
		server,
		receivedActions,
		requestedPaths,
		setMode: (nextMode) => {
			mode = nextMode;
		},
		setVehicles: (list) => {
			mockVehicles = list;
		},
		listen: () =>
			new Promise((resolve) => {
				server.listen(0, '127.0.0.1', () => {
					const addr = server.address();
					resolve(`http://127.0.0.1:${addr.port}`);
				});
			}),
		close: () =>
			new Promise((resolve, reject) => {
				server.close((err) => (err ? reject(err) : resolve()));
			}),
	};
};

const createMockDeps = (serverAiUrl, { tripOverrides = {} } = {}) => {
	const emittedEvents = [];
	const auditEntries = [];

	const vehiclesDb = [
		{
			id: 1,
			bienSo: '43C-123.45',
			loaiXe: 'Đầu kéo Container 40ft',
			trangThai: 'IN_USE',
			iotDevice: {
				id: 10,
				maThietBi: 'IOT-DN-01',
				macAddress: 'AA:BB:CC:DD:EE:01',
				trangThaiKetNoi: 'ONLINE',
				cpuTempC: 61.5,
				freeStorageMb: 22000,
				aiModelVersion: 'yolo26n-v1.1',
				lastHeartbeatAt: new Date(),
			},
		},
		{
			id: 2,
			bienSo: '43H-567.89',
			loaiXe: 'Xe tải thùng 8 tấn',
			trangThai: 'IN_USE',
			iotDevice: {
				id: 11,
				maThietBi: 'IOT-DN-02',
				macAddress: 'AA:BB:CC:DD:EE:02',
				trangThaiKetNoi: 'ONLINE',
				cpuTempC: 66.0,
				freeStorageMb: 17500,
				aiModelVersion: 'yolo26n-v1.1',
				lastHeartbeatAt: new Date(),
			},
		},
	];

	const tripsDb = [
		{
			id: 101,
			driverId: 5,
			vehicleId: 1,
			trangThai: 'IN_PROGRESS',
			thoiGianBatDau: new Date(),
			vehicle: vehiclesDb[0],
			route: { id: 1, tenTuyen: 'Đà Nẵng - Huế' },
			...tripOverrides,
		},
	];

	const prismaMock = {
		trip: {
			findFirst: async ({ where }) => {
				return (
					tripsDb.find((t) => {
						if (where.driverId && t.driverId !== where.driverId) return false;
						if (where.vehicleId && t.vehicleId !== where.vehicleId) return false;
						if (where.trangThai?.in && !where.trangThai.in.includes(t.trangThai)) {
							return false;
						}
						return true;
					}) || null
				);
			},
		},
		shift: {
			findFirst: async () => null,
		},
		vehicle: {
			findUnique: async ({ where }) =>
				vehiclesDb.find((v) => v.id === where.id) || null,
			findFirst: async ({ where }) => {
				if (where?.iotDevice?.isNot === null) {
					return vehiclesDb.find((v) => Boolean(v.iotDevice)) || null;
				}
				if (Array.isArray(where?.OR)) {
					for (const cond of where.OR) {
						if (cond.bienSo) {
							const hit = vehiclesDb.find((v) => v.bienSo === cond.bienSo);
							if (hit) return hit;
						}
						if (cond.iotDevice?.is?.maThietBi) {
							const code = cond.iotDevice.is.maThietBi;
							const hit = vehiclesDb.find(
								(v) => v.iotDevice?.maThietBi === code,
							);
							if (hit) return hit;
						}
					}
				}
				return null;
			},
		},
	};

	const service = createCabinControlService({
		prismaClient: prismaMock,
		getSocket: () => ({
			emit: (event, payload) => {
				emittedEvents.push({ event, payload });
			},
		}),
		getConfig: () => ({
			serverAiUrl,
			operatorToken: TEST_OPERATOR_TOKEN,
			defaultVehicleId: '',
			timeoutMs: 2500,
		}),
		auditLogger: async (entry) => {
			auditEntries.push(entry);
			return { id: auditEntries.length, ...entry };
		},
	});

	return { service, emittedEvents, auditEntries };
};

const run = async () => {
	const mockServer = createMockServerAi();
	const baseUrl = await mockServer.listen();
	let passed = 0;

	try {
		const driverWithTrip = {
			id: 5,
			username: 'tx01',
			hoTen: 'Lê Minh Tuấn',
			role: 'DRIVER',
		};
		const driverWithoutTrip = {
			id: 99,
			username: 'tx99',
			hoTen: 'Tài xế Rảnh',
			role: 'DRIVER',
		};
		const adminUser = {
			id: 1,
			username: 'admin',
			hoTen: 'Nguyễn Quản Trị',
			role: 'ADMIN',
		};

		// 1. Online getCabinStatus + automatic single-vehicle mapping (IOT-DN-01 -> XE-01)
		{
			const { service } = createMockDeps(baseUrl);
			const status = await service.getCabinStatus(driverWithTrip);
			assert.equal(status.server_ai_reachable, true);
			assert.equal(status.connected, true);
			assert.equal(status.server_ai_vehicle_id, 'XE-01');
			assert.equal(status.vehicle_status, 'ONLINE');
			assert.equal(status.vehicle.bien_so, '43C-123.45');
			assert.equal(status.iot_device.ma_thiet_bi, 'IOT-DN-01');
			assert.equal(status.trip_id, 101);
			assert.equal(status.monitoring.mode, 'AUTO');
			assert.equal(status.calibration.locked, true);
			assert.deepEqual(status.allowed_actions, DRIVER_ALLOWED_CABIN_ACTIONS);
			passed++;
			console.log('PASS [1/9]: getCabinStatus online & auto XE-01 mapping');
		}

		// 2. Offline graceful fallback when server_ai is unreachable
		{
			const unreachableUrl = 'http://127.0.0.1:1';
			const { service } = createMockDeps(unreachableUrl);
			const status = await service.getCabinStatus(driverWithTrip);
			assert.equal(status.server_ai_reachable, false);
			assert.equal(status.connected, false);
			assert.equal(status.vehicle_status, 'OFFLINE');
			assert.equal(status.server_ai_vehicle_id, 'IOT-DN-01');
			assert.equal(status.vehicle.id, 1);
			assert.ok(status.error_message);
			passed++;
			console.log('PASS [2/9]: getCabinStatus offline fallback without 500');
		}

		// 3. sendCabinAction forwards action with Bearer token, logs audit, emits socket
		{
			mockServer.receivedActions.length = 0;
			const { service, emittedEvents, auditEntries } = createMockDeps(baseUrl);
			for (const action of [
				'MUTE_ALERT',
				'DISMISS_DROWSY_ALARM',
				'ACK_AWAKE',
				'CALIBRATE_LOCK',
			]) {
				const res = await service.sendCabinAction(
					driverWithTrip,
					{ action, detail: { reason: `Test ${action}` } },
					{ ipAddress: '127.0.0.1' },
				);
				assert.equal(res.delivered, true);
				assert.equal(res.server_ai_reachable, true);
				assert.equal(res.server_ai_vehicle_id, 'XE-01');
				assert.ok(res.command_id);
			}
			assert.equal(mockServer.receivedActions.length, 4);
			assert.equal(auditEntries.length, 4);
			assert.equal(auditEntries[0].hanhDong, 'CABIN_ACTION_MUTE_ALERT');
			assert.equal(emittedEvents.length, 4);
			assert.equal(emittedEvents[0].event, 'cabin:action');
			passed++;
			console.log('PASS [3/9]: sendCabinAction forwards commands, logs audit, emits socket');
		}

		// 4. Reject invalid action with 400 BadRequestException
		{
			const { service } = createMockDeps(baseUrl);
			await assert.rejects(
				() => service.sendCabinAction(driverWithTrip, { action: 'SELF_DESTRUCT' }),
				(err) => err.status === 400 && err.code === 'BAD_REQUEST',
			);
			passed++;
			console.log('PASS [4/9]: invalid cabin action rejected with HTTP 400');
		}

		// 5. Ownership guard blocks driver from controlling another vehicle (HTTP 403)
		{
			const { service } = createMockDeps(baseUrl);
			await assert.rejects(
				() => service.getCabinStatus(driverWithTrip, { vehicleId: '2' }),
				(err) => err.status === 403 && err.code === 'FORBIDDEN',
			);
			await assert.rejects(
				() =>
					service.sendCabinAction(driverWithTrip, {
						action: 'MUTE_ALERT',
						deviceCode: 'IOT-DN-02',
					}),
				(err) => err.status === 403 && err.code === 'FORBIDDEN',
			);
			passed++;
			console.log('PASS [5/9]: ownership guard blocks cross-vehicle access with HTTP 403');
		}

		// 6. SOS succeeds with audit & socket broadcasts even when server_ai offline and no active trip
		{
			const { service, emittedEvents, auditEntries } = createMockDeps(
				'http://127.0.0.1:1',
			);
			const res = await service.sendCabinAction(driverWithoutTrip, {
				action: 'SOS',
				detail: { gps: { lat: 16.06, lon: 108.21 } },
			});
			assert.equal(res.action, 'SOS');
			assert.equal(res.server_ai_reachable, false);
			assert.equal(res.delivered, false);
			assert.equal(res.sos_broadcasted, true);
			assert.ok(res.warning);
			assert.equal(auditEntries.length, 1);
			assert.equal(auditEntries[0].hanhDong, 'CABIN_ACTION_SOS');
			const eventNames = emittedEvents.map((e) => e.event);
			assert.ok(eventNames.includes('cabin:action'));
			assert.ok(eventNames.includes('cabin:sos'));
			assert.ok(eventNames.includes('notification:sos'));
			passed++;
			console.log('PASS [6/9]: SOS broadcasts emergency alert & logs audit even offline');
		}

		// 7. ADMIN/DISPATCHER can inspect and control any specified vehicleId (including AI modes)
		{
			mockServer.setVehicles([
				{ vehicle_id: 'IOT-DN-01', status: 'ONLINE' },
				{ vehicle_id: 'IOT-DN-02', status: 'ONLINE' },
			]);
			const { service } = createMockDeps(baseUrl);
			const status = await service.getCabinStatus(adminUser, { vehicleId: '2' });
			assert.equal(status.vehicle.id, 2);
			assert.equal(status.server_ai_vehicle_id, 'IOT-DN-02');
			assert.deepEqual(status.allowed_actions, ALLOWED_CABIN_ACTIONS);
			for (const modeAction of ['MODE_PAUSE_30M', 'MODE_AUTO']) {
				const actionRes = await service.sendCabinAction(adminUser, {
					vehicleId: '2',
					action: modeAction,
				});
				assert.equal(actionRes.delivered, true);
				assert.equal(actionRes.server_ai_vehicle_id, 'IOT-DN-02');
			}
			passed++;
			console.log('PASS [7/9]: ADMIN controls target vehicleId=2 cleanly');
		}

		// 8. RBAC blocks DRIVER from changing AI monitoring modes (HTTP 403)
		{
			mockServer.receivedActions.length = 0;
			const { service, auditEntries } = createMockDeps(baseUrl);
			for (const forbiddenAction of [
				'MODE_AUTO',
				'MODE_PAUSE_30M',
				'MODE_REST_OFF',
			]) {
				await assert.rejects(
					() =>
						service.sendCabinAction(driverWithTrip, {
							action: forbiddenAction,
						}),
					(err) => err.status === 403 && err.code === 'FORBIDDEN',
				);
			}
			assert.equal(mockServer.receivedActions.length, 0);
			assert.equal(auditEntries.length, 0);
			passed++;
			console.log('PASS [8/9]: DRIVER blocked from changing AI monitoring modes (403)');
		}

		// 9. CALIBRATE_LOCK blocked mid-trip (>5m) for DRIVER, allowed on RESTING or for ADMIN
		{
			const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
			const { service: activeService } = createMockDeps(baseUrl, {
				tripOverrides: {
					trangThai: 'IN_PROGRESS',
					thoiGianBatDau: fifteenMinutesAgo,
				},
			});
			await assert.rejects(
				() =>
					activeService.sendCabinAction(driverWithTrip, {
						action: 'CALIBRATE_LOCK',
					}),
				(err) => err.status === 403 && err.code === 'FORBIDDEN',
			);

			const adminCalib = await activeService.sendCabinAction(adminUser, {
				vehicleId: '1',
				action: 'CALIBRATE_LOCK',
			});
			assert.equal(adminCalib.delivered, true);

			const { service: restingService } = createMockDeps(baseUrl, {
				tripOverrides: {
					trangThai: 'RESTING',
					thoiGianBatDau: fifteenMinutesAgo,
				},
			});
			const restCalib = await restingService.sendCabinAction(driverWithTrip, {
				action: 'CALIBRATE_LOCK',
			});
			assert.equal(restCalib.delivered, true);
			passed++;
			console.log('PASS [9/9]: mid-trip CALIBRATE_LOCK guarded for DRIVER, allowed when RESTING/ADMIN');
		}

		console.log(`ALL_CABIN_CONTROL_TESTS_PASS: ${passed}/9 scenarios OK`);
	} finally {
		await mockServer.close();
	}
};

run().catch((err) => {
	console.error('CABIN_CONTROL_TEST_FAILED:', err);
	process.exit(1);
});
