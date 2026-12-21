import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// Tạo thời gian chuẩn theo múi giờ Việt Nam (UTC+7), độc lập với TZ của container
const daysAgoAt = (daysAgo, hour, minute = 0) => {
  const now = new Date();
  const vnDate = new Date(now.getTime() + 7 * 3600 * 1000);
  return new Date(
    Date.UTC(
      vnDate.getUTCFullYear(),
      vnDate.getUTCMonth(),
      vnDate.getUTCDate() - daysAgo,
      hour - 7,
      minute,
      0,
      0,
    ),
  );
};

const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000);
const minutesAgo = (m) => new Date(Date.now() - m * 60 * 1000);
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000);

async function main() {
  console.log('🌱 Seeding CLEAN DEMO dataset for PBL4 defense (30/12)...');

  // 1. Làm sạch toàn bộ bảng theo đúng thứ tự khóa ngoại
  await prisma.auditLog.deleteMany();
  await prisma.dispute.deleteMany();
  await prisma.driverCalibrationData.deleteMany();
  await prisma.driverBiometricProfile.deleteMany();
  await prisma.driverScoreLog.deleteMany();
  await prisma.violation.deleteMany();
  await prisma.iotDataLog.deleteMany();
  await prisma.trip.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.iotDevice.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.route.deleteMany();
  await prisma.driver.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemConfig.deleteMany();

  const commonPassword = await bcrypt.hash('password123', 10);

  // 2. SystemConfig khớp với cấu hình phần cứng Pi 4 + Dual-ESP32 thật
  console.log('⚙️ Creating SystemConfig...');
  await prisma.systemConfig.create({
    data: {
      fleetScope: 'GLOBAL',
      microsleepEyeClosedSec: 2.0,
      headDownSec: 1.5,
      yawnCountThreshold: 3,
      phoneUseSec: 1.5,
      co2WarningThresholdPpm: 1200.0,
      mq135WarmupSec: 25,
      autoConfirmMin: 0.85,
      manualReviewMin: 0.55,
      weightLandmarks: 0.4,
      weightCnn: 0.4,
      weightEdge: 0.2,
      penaltyCapPerTrip: 30,
      penaltyCapPerDay: 50,
      manualReviewSlaHours: 24,
      disputeWindowHours: 48,
      minRestHours: 8.0,
      timezone: 'Asia/Ho_Chi_Minh',
    },
  });

  // 3. Users & Drivers (4 tài xế, không trùng SĐT, đủ 3 phân cấp an toàn)
  console.log('👥 Creating Users & Drivers...');
  const adminUser = await prisma.user.create({
    data: {
      username: 'admin',
      passwordHash: commonPassword,
      hoTen: 'Nguyễn Quản Trị',
      sdt: '0905111222',
      role: 'ADMIN',
      trangThai: 'ACTIVE',
    },
  });

  const dispatcherUser = await prisma.user.create({
    data: {
      username: 'dieuphoi',
      passwordHash: commonPassword,
      hoTen: 'Trần Điều Phối',
      sdt: '0905222333',
      role: 'DISPATCHER',
      trangThai: 'ACTIVE',
    },
  });

  // Lê Minh Tuấn: đang lái xe gắn hộp mạch thật IOT-DN-01 (43C-123.45), chuyến hiện tại sạch lỗi
  const driverTuan = await prisma.user.create({
    data: {
      username: 'tx_minhtuan',
      passwordHash: commonPassword,
      hoTen: 'Lê Minh Tuấn',
      sdt: '0905333444',
      role: 'DRIVER',
      trangThai: 'ACTIVE',
      driver: {
        create: {
          bangLai: 'FC-790012345',
          hangBangLai: 'FC',
          uyTin: 95,
          capCanhBao: 'NORMAL',
          trangThaiTaiXe: 'ON_TRIP',
        },
      },
    },
    include: { driver: true },
  });

  // Phạm Hoàng Nam: mức cảnh cáo vàng (62đ), đang lái xe 43H-567.89 (IOT-DN-02)
  const driverNam = await prisma.user.create({
    data: {
      username: 'tx_hoangnam',
      passwordHash: commonPassword,
      hoTen: 'Phạm Hoàng Nam',
      sdt: '0905444555',
      role: 'DRIVER',
      trangThai: 'ACTIVE',
      driver: {
        create: {
          bangLai: 'C-430054321',
          hangBangLai: 'C',
          uyTin: 62,
          capCanhBao: 'WARNING_YELLOW',
          trangThaiTaiXe: 'ON_TRIP',
        },
      },
    },
    include: { driver: true },
  });

  // Đặng Văn Hùng: mức báo động đỏ (15đ), bị khóa nhận ca để demo HARD_BLOCK
  const driverHung = await prisma.user.create({
    data: {
      username: 'tx_vanhung',
      passwordHash: commonPassword,
      hoTen: 'Đặng Văn Hùng',
      sdt: '0905555666',
      role: 'DRIVER',
      trangThai: 'LOCKED',
      driver: {
        create: {
          bangLai: 'FC-430098765',
          hangBangLai: 'FC',
          uyTin: 15,
          capCanhBao: 'SUSPENDED_RED',
          trangThaiTaiXe: 'OFF_DUTY',
        },
      },
    },
    include: { driver: true },
  });

  // Võ Quốc Bảo: bình thường (90đ), sẵn sàng nhận ca mới hoặc đổi tài phụ
  const driverBao = await prisma.user.create({
    data: {
      username: 'tx_quocbao',
      passwordHash: commonPassword,
      hoTen: 'Võ Quốc Bảo',
      sdt: '0905666777',
      role: 'DRIVER',
      trangThai: 'ACTIVE',
      driver: {
        create: {
          bangLai: 'C-920011223',
          hangBangLai: 'C',
          uyTin: 90,
          capCanhBao: 'NORMAL',
          trangThaiTaiXe: 'AVAILABLE',
        },
      },
    },
    include: { driver: true },
  });

  // 4. Vehicles & IoT Devices (khớp đúng phần cứng thật)
  console.log('🚚 Creating Vehicles & IoT Devices...');
  const vehicle1 = await prisma.vehicle.create({
    data: {
      bienSo: '43C-123.45',
      loaiXe: 'Đầu kéo Container 40ft',
      taiTrongTan: 32.5,
      trangThai: 'IN_USE',
      iotDevice: {
        create: {
          macAddress: '00:1A:2B:3C:4D:5E',
          maThietBi: 'IOT-DN-01',
          cpuSerial: '10000000a1b2c3d4',
          phienBan: 'PI_AI-3.0',
          aiModelVersion: 'PI_AI-YOLO-Tier1',
          trangThaiKetNoi: 'ONLINE',
          cpuTempC: 58.2,
          freeStorageMb: 24200,
          lastHeartbeatAt: new Date(),
        },
      },
    },
    include: { iotDevice: true },
  });

  const vehicle2 = await prisma.vehicle.create({
    data: {
      bienSo: '43H-567.89',
      loaiXe: 'Xe tải thùng 8 tấn',
      taiTrongTan: 8.0,
      trangThai: 'IN_USE',
      iotDevice: {
        create: {
          macAddress: '00:1A:2B:3C:99:88',
          maThietBi: 'IOT-DN-02',
          cpuSerial: '10000000e5f6a7b8',
          phienBan: 'PI_AI-3.0',
          aiModelVersion: 'PI_AI-YOLO-Tier1',
          trangThaiKetNoi: 'ONLINE',
          cpuTempC: 63.8,
          freeStorageMb: 18500,
          lastHeartbeatAt: minutesAgo(2),
        },
      },
    },
    include: { iotDevice: true },
  });

  const vehicle3 = await prisma.vehicle.create({
    data: {
      bienSo: '92C-888.99',
      loaiXe: 'Xe tải ISUZU 5 tấn',
      taiTrongTan: 5.0,
      trangThai: 'AVAILABLE',
      iotDevice: {
        create: {
          macAddress: '00:1A:2B:3C:77:66',
          maThietBi: 'IOT-QN-01',
          cpuSerial: '100000009c8b7a6f',
          phienBan: 'PI_AI-3.0',
          aiModelVersion: 'PI_AI-YOLO-Tier1',
          trangThaiKetNoi: 'OFFLINE',
          cpuTempC: 51.0,
          freeStorageMb: 28900,
          lastHeartbeatAt: hoursAgo(12),
        },
      },
    },
    include: { iotDevice: true },
  });

  const vehicle4 = await prisma.vehicle.create({
    data: {
      bienSo: '43C-999.00',
      loaiXe: 'Đầu kéo Hyundai Xcient',
      taiTrongTan: 30.0,
      trangThai: 'MAINTENANCE',
      iotDevice: {
        create: {
          macAddress: '00:1A:2B:3C:55:44',
          maThietBi: 'IOT-DN-03',
          cpuSerial: '10000000d4c3b2a1',
          phienBan: 'PI_AI-3.0',
          aiModelVersion: 'PI_AI-YOLO-Tier1',
          trangThaiKetNoi: 'OFFLINE',
          cpuTempC: 41.5,
          freeStorageMb: 27400,
          lastHeartbeatAt: hoursAgo(20),
        },
      },
    },
    include: { iotDevice: true },
  });

  // 5. Routes (3 tuyến thực tế miền Trung)
  console.log('🛣️ Creating Routes...');
  const route1 = await prisma.route.create({
    data: {
      tenTuyen: 'Cảng Tiên Sa (Đà Nẵng) - KCN Phú Bài (Huế)',
      khoangCachKm: 95.5,
      danhSachTramDungChan: JSON.stringify([
        { ten: 'Trạm dừng nghỉ Nam Hải Vân (Km 22)', vi_do: 16.1485, kinh_do: 108.1322, km_marker: 22 },
        { ten: 'Trạm dừng nghỉ Bắc Hải Vân (Lăng Cô)', vi_do: 16.2331, kinh_do: 108.0789, km_marker: 38 },
        { ten: 'Trạm dịch vụ Hòa Nhơn', vi_do: 16.3210, kinh_do: 107.8215, km_marker: 65 },
      ]),
    },
  });

  const route2 = await prisma.route.create({
    data: {
      tenTuyen: 'KCN Hòa Khánh (Đà Nẵng) - KCN VSIP (Quảng Ngãi)',
      khoangCachKm: 138.0,
      danhSachTramDungChan: JSON.stringify([
        { ten: 'Trạm dừng nghỉ Cao tốc CT01 (Km 36)', vi_do: 15.7921, kinh_do: 108.3105, km_marker: 36 },
        { ten: 'Trạm dịch vụ Tam Kỳ (Km 72)', vi_do: 15.5642, kinh_do: 108.4812, km_marker: 72 },
      ]),
    },
  });

  const route3 = await prisma.route.create({
    data: {
      tenTuyen: 'Cảng Liên Chiểu (Đà Nẵng) - KCN Chu Lai (Quảng Nam)',
      khoangCachKm: 88.0,
      danhSachTramDungChan: JSON.stringify([
        { ten: 'Trạm dừng nghỉ Điện Bàn (Km 28)', vi_do: 15.8915, kinh_do: 108.2541, km_marker: 28 },
        { ten: 'Trạm xăng dầu Núi Thành (Km 70)', vi_do: 15.4310, kinh_do: 108.6512, km_marker: 70 },
      ]),
    },
  });

  // 6. Lịch sử Ca & Chuyến đi (rải trong 9 ngày gần nhất + hôm nay)
  console.log('📅 Creating Shifts & Trips...');

  // 6a. Chuyến đã hoàn thành của Tuấn (9 ngày trước, sạch lỗi +5đ: 85 -> 90)
  const shiftTuanDone1 = await prisma.shift.create({
    data: {
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route1.id,
      thoiGianBatDauDuKien: daysAgoAt(9, 7, 0),
      thoiGianKetThucDuKien: daysAgoAt(9, 11, 0),
      trangThai: 'COMPLETED',
      createdBy: dispatcherUser.id,
      canhBaoKhiTao: JSON.stringify([]),
    },
  });
  const tripTuanDone1 = await prisma.trip.create({
    data: {
      shiftId: shiftTuanDone1.id,
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route1.id,
      thoiGianBatDau: daysAgoAt(9, 7, 5),
      thoiGianKetThuc: daysAgoAt(9, 10, 50),
      trangThai: 'COMPLETED',
    },
  });

  // 6b. Chuyến đã hoàn thành của Hùng (8 ngày trước, vi phạm nặng -> đình chỉ 15đ)
  const shiftHungDone = await prisma.shift.create({
    data: {
      driverId: driverHung.id,
      vehicleId: vehicle4.id,
      routeId: route2.id,
      thoiGianBatDauDuKien: daysAgoAt(8, 1, 0),
      thoiGianKetThucDuKien: daysAgoAt(8, 5, 0),
      trangThai: 'COMPLETED',
      createdBy: dispatcherUser.id,
      lyDoOverride: 'Ca hàng gấp xuất cảng rạng sáng.',
      canhBaoKhiTao: JSON.stringify([
        'Ca chạy giao thoa với khung giờ yếu sinh học (01:00 - 04:00).',
      ]),
    },
  });
  const tripHungDone = await prisma.trip.create({
    data: {
      shiftId: shiftHungDone.id,
      driverId: driverHung.id,
      vehicleId: vehicle4.id,
      routeId: route2.id,
      thoiGianBatDau: daysAgoAt(8, 1, 0),
      thoiGianKetThuc: daysAgoAt(8, 4, 40),
      trangThai: 'COMPLETED',
    },
  });

  // 6c. Chuyến đã hoàn thành của Bảo (4 ngày trước, sạch lỗi +5đ: 85 -> 90)
  const shiftBaoDone = await prisma.shift.create({
    data: {
      driverId: driverBao.id,
      vehicleId: vehicle3.id,
      routeId: route3.id,
      thoiGianBatDauDuKien: daysAgoAt(4, 13, 0),
      thoiGianKetThucDuKien: daysAgoAt(4, 16, 30),
      trangThai: 'COMPLETED',
      createdBy: dispatcherUser.id,
      canhBaoKhiTao: JSON.stringify([]),
    },
  });
  const tripBaoDone = await prisma.trip.create({
    data: {
      shiftId: shiftBaoDone.id,
      driverId: driverBao.id,
      vehicleId: vehicle3.id,
      routeId: route3.id,
      thoiGianBatDau: daysAgoAt(4, 13, 5),
      thoiGianKetThuc: daysAgoAt(4, 16, 20),
      trangThai: 'COMPLETED',
    },
  });

  // 6d. Chuyến đã hoàn thành của Tuấn (3 ngày trước, sạch lỗi +5đ: 90 -> 95)
  const shiftTuanDone2 = await prisma.shift.create({
    data: {
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route3.id,
      thoiGianBatDauDuKien: daysAgoAt(3, 8, 0),
      thoiGianKetThucDuKien: daysAgoAt(3, 11, 30),
      trangThai: 'COMPLETED',
      createdBy: dispatcherUser.id,
      canhBaoKhiTao: JSON.stringify([]),
    },
  });
  const tripTuanDone2 = await prisma.trip.create({
    data: {
      shiftId: shiftTuanDone2.id,
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route3.id,
      thoiGianBatDau: daysAgoAt(3, 8, 0),
      thoiGianKetThuc: daysAgoAt(3, 11, 20),
      trangThai: 'COMPLETED',
    },
  });

  // 6e. Chuyến đã hoàn thành của Nam (1 ngày trước, có nhiều vi phạm lịch sử)
  const shiftNamDone = await prisma.shift.create({
    data: {
      driverId: driverNam.id,
      vehicleId: vehicle2.id,
      routeId: route2.id,
      thoiGianBatDauDuKien: daysAgoAt(1, 12, 30),
      thoiGianKetThucDuKien: daysAgoAt(1, 17, 0),
      trangThai: 'COMPLETED',
      createdBy: dispatcherUser.id,
      lyDoOverride: 'Tài xế cam kết nghỉ 20 phút tại trạm dừng Tam Kỳ.',
      canhBaoKhiTao: JSON.stringify([
        'Thời lượng ca vượt mức khuyến nghị của Hồ sơ sinh học (180 phút).',
        'Ca chạy giao thoa với khung giờ yếu sinh học (13:00 - 15:00).',
      ]),
    },
  });
  const tripNamDone = await prisma.trip.create({
    data: {
      shiftId: shiftNamDone.id,
      driverId: driverNam.id,
      vehicleId: vehicle2.id,
      routeId: route2.id,
      thoiGianBatDau: daysAgoAt(1, 12, 35),
      thoiGianKetThuc: daysAgoAt(1, 16, 50),
      trangThai: 'COMPLETED',
    },
  });

  // 6f. Chuyến ĐANG CHẠY hôm nay của Lê Minh Tuấn (xe 43C-123.45 / IOT-DN-01 — SẠCH LỖI sẵn sàng nhận vi phạm thật từ Pi 4)
  const shiftTuanActive = await prisma.shift.create({
    data: {
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route1.id,
      thoiGianBatDauDuKien: hoursAgo(1),
      thoiGianKetThucDuKien: hoursFromNow(3),
      trangThai: 'IN_PROGRESS',
      createdBy: dispatcherUser.id,
      canhBaoKhiTao: JSON.stringify([]),
    },
  });
  const tripTuanActive = await prisma.trip.create({
    data: {
      shiftId: shiftTuanActive.id,
      driverId: driverTuan.id,
      vehicleId: vehicle1.id,
      routeId: route1.id,
      thoiGianBatDau: hoursAgo(1),
      trangThai: 'IN_PROGRESS',
    },
  });

  // 6g. Chuyến ĐANG CHẠY hôm nay của Phạm Hoàng Nam (xe 43H-567.89 / IOT-DN-02)
  const shiftNamActive = await prisma.shift.create({
    data: {
      driverId: driverNam.id,
      vehicleId: vehicle2.id,
      routeId: route2.id,
      thoiGianBatDauDuKien: hoursAgo(1.5),
      thoiGianKetThucDuKien: hoursFromNow(2.5),
      trangThai: 'IN_PROGRESS',
      createdBy: dispatcherUser.id,
      lyDoOverride: 'Tăng cường tuyến Đà Nẵng - Quảng Ngãi.',
      canhBaoKhiTao: JSON.stringify([
        'Tài xế đang ở mức Cảnh cáo Vàng (62đ).',
      ]),
    },
  });
  const tripNamActive = await prisma.trip.create({
    data: {
      shiftId: shiftNamActive.id,
      driverId: driverNam.id,
      vehicleId: vehicle2.id,
      routeId: route2.id,
      thoiGianBatDau: hoursAgo(1.5),
      trangThai: 'IN_PROGRESS',
    },
  });

  // 6h. 1 ca SCHEDULED chờ tài xế Võ Quốc Bảo nhận trên Mobile App
  await prisma.shift.create({
    data: {
      driverId: driverBao.id,
      vehicleId: vehicle3.id,
      routeId: route3.id,
      thoiGianBatDauDuKien: hoursFromNow(2),
      thoiGianKetThucDuKien: hoursFromNow(5.5),
      trangThai: 'SCHEDULED',
      createdBy: dispatcherUser.id,
      canhBaoKhiTao: JSON.stringify([]),
    },
  });

  // 7. Telemetry IoT mới nhất (khớp tọa độ tuyến Đà Nẵng)
  console.log('📡 Generating Telemetry Logs...');
  await prisma.iotDataLog.createMany({
    data: [
      {
        tripId: tripTuanActive.id,
        deviceId: vehicle1.iotDevice.id,
        kinhDo: 108.1328,
        viDo: 16.1564,
        tocDo: 52.0,
        co2Level: 640.0,
        thoiGianGhiNhan: minutesAgo(1),
      },
      {
        tripId: tripNamActive.id,
        deviceId: vehicle2.iotDevice.id,
        kinhDo: 108.2542,
        viDo: 15.8825,
        tocDo: 74.0,
        co2Level: 1280.0,
        thoiGianGhiNhan: minutesAgo(2),
      },
    ],
  });

  // 8. Vi phạm lịch sử (KHÔNG dùng video mẫu hoạt hình Google; videoUrl: null để clip thật 100% từ Pi 4)
  console.log('🚨 Creating realistic historical violations (no fake cartoon videos)...');
  const vHung1 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-hung-001',
      tripId: tripHungDone.id,
      driverId: driverHung.id,
      loaiViPham: 'MICROSLEEP',
      maLoai: 'MICROSLEEP',
      tenLoai: 'Ngủ gật (Microsleep)',
      diemTru: 10,
      videoUrl: null,
      videoDuration: 10,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'AI',
      aiConfidenceScore: 0.93,
      thoiGianBatDauTheoDoi: daysAgoAt(8, 1, 40),
      thoiGianChotViPham: daysAgoAt(8, 1, 40),
      thoiGianViPham: daysAgoAt(8, 1, 40),
      moTa: '[Bản ghi lịch sử] Pi 4 phát hiện mắt nhắm kéo dài > 2.0s trong khung giờ yếu sinh học (01:40). Clip gốc đã lưu trữ ngoài.',
    },
  });

  const vHung2 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-hung-002',
      tripId: tripHungDone.id,
      driverId: driverHung.id,
      loaiViPham: 'DEVICE_TAMPERING',
      maLoai: 'DEVICE_TAMPERING',
      tenLoai: 'Che / Rút cáp thiết bị',
      diemTru: 15,
      videoUrl: null,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'SYSTEM_RULE',
      aiConfidenceScore: 1.0,
      thoiGianBatDauTheoDoi: daysAgoAt(8, 2, 55),
      thoiGianChotViPham: daysAgoAt(8, 2, 55),
      thoiGianViPham: daysAgoAt(8, 2, 55),
      moTa: '[Bản ghi lịch sử] Mất luồng Camera IP RTSP (eth0) bất thường khi xe đang vận hành lúc 02:55.',
    },
  });

  const vNam1 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-001',
      tripId: tripNamDone.id,
      driverId: driverNam.id,
      loaiViPham: 'MICROSLEEP',
      maLoai: 'MICROSLEEP',
      tenLoai: 'Ngủ gật (Microsleep)',
      diemTru: 10,
      videoUrl: null,
      videoDuration: 10,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'AI',
      aiConfidenceScore: 0.91,
      thoiGianBatDauTheoDoi: daysAgoAt(1, 2, 15),
      thoiGianChotViPham: daysAgoAt(1, 2, 15),
      thoiGianViPham: daysAgoAt(1, 2, 15),
      moTa: '[Bản ghi lịch sử] Cảnh báo buồn ngủ kéo dài (nhắm mắt > 2.0s). Loa ESP32 #1 đã phát nhắc nhở và tài xế đã tỉnh lại.',
    },
  });

  const vNam2 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-002',
      tripId: tripNamDone.id,
      driverId: driverNam.id,
      loaiViPham: 'YAWNING_FATIGUE',
      maLoai: 'YAWNING_FATIGUE',
      tenLoai: 'Ngáp dài mệt mỏi',
      diemTru: 5,
      videoUrl: null,
      videoDuration: 10,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'AI',
      aiConfidenceScore: 0.88,
      thoiGianBatDauTheoDoi: daysAgoAt(1, 13, 20),
      thoiGianChotViPham: daysAgoAt(1, 13, 20),
      thoiGianViPham: daysAgoAt(1, 13, 20),
      moTa: '[Bản ghi lịch sử] Phát hiện dấu hiệu ngáp mệt mỏi liên tiếp trong khung giờ đầu chiều (13:20).',
    },
  });

  const vNam3 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-003',
      tripId: tripNamDone.id,
      driverId: driverNam.id,
      loaiViPham: 'HIGH_CO2',
      maLoai: 'HIGH_CO2',
      tenLoai: 'Nồng độ CO2 buồng lái cao',
      diemTru: 2,
      videoUrl: null,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'SYSTEM_RULE',
      aiConfidenceScore: 1.0,
      thoiGianBatDauTheoDoi: daysAgoAt(1, 14, 10),
      thoiGianChotViPham: daysAgoAt(1, 14, 10),
      thoiGianViPham: daysAgoAt(1, 14, 10),
      moTa: '[Cảm biến MQ-135] Nồng độ khí CO2 buồng lái vượt 1,200 ppm kéo dài quá 5 phút.',
    },
  });

  // Vi phạm đã duyệt bởi dieuphoi trong vòng 48h -> sẵn sàng demo Four-Eyes Check với tài khoản admin
  const vNamDispute = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-004',
      tripId: tripNamDone.id,
      driverId: driverNam.id,
      loaiViPham: 'PHONE_DISTRACTION',
      maLoai: 'PHONE_DISTRACTION',
      tenLoai: 'Mất tập trung / Dùng điện thoại',
      diemTru: 5,
      videoUrl: null,
      videoDuration: 10,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'DISPATCHER',
      reviewedBy: dispatcherUser.id,
      reviewedAt: hoursAgo(14),
      aiConfidenceScore: 0.78,
      thoiGianBatDauTheoDoi: hoursAgo(20),
      thoiGianChotViPham: hoursAgo(20),
      thoiGianViPham: hoursAgo(20),
      moTa: '[Hậu kiểm Điều phối] Phát hiện quay đầu mất tập trung / nghi cầm điện thoại trong 2.4 giây khi xe đang lưu thông.',
    },
  });

  // Vi phạm cảm biến CO2 gần đây của chuyến đang chạy của Nam
  const vNamActiveCo2 = await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-005',
      tripId: tripNamActive.id,
      driverId: driverNam.id,
      loaiViPham: 'HIGH_CO2',
      maLoai: 'HIGH_CO2',
      tenLoai: 'Nồng độ CO2 buồng lái cao',
      diemTru: 2,
      videoUrl: null,
      trangThai: 'CONFIRMED',
      trangThaiDiem: 'APPLIED',
      nguonQuyetDinh: 'SYSTEM_RULE',
      aiConfidenceScore: 1.0,
      thoiGianBatDauTheoDoi: minutesAgo(45),
      thoiGianChotViPham: minutesAgo(45),
      thoiGianViPham: minutesAgo(45),
      moTa: '[Cảm biến MQ-135] Ghi nhận nồng độ CO2 đạt 1,280 ppm. ESP32 #1 đã phát nhắc mở cửa lấy gió ngoài.',
    },
  });

  // 1 vi phạm PENDING_MANUAL_REVIEW để demo duyệt tay trên Web Dashboard
  await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-nam-006',
      tripId: tripNamActive.id,
      driverId: driverNam.id,
      loaiViPham: 'PHONE_DISTRACTION',
      maLoai: 'PHONE_DISTRACTION',
      tenLoai: 'Mất tập trung / Dùng điện thoại',
      diemTru: 5,
      videoUrl: null,
      videoDuration: 10,
      trangThai: 'PENDING_MANUAL_REVIEW',
      trangThaiDiem: 'NOT_APPLIED',
      nguonQuyetDinh: null,
      aiConfidenceScore: 0.72,
      thoiGianBatDauTheoDoi: minutesAgo(25),
      thoiGianChotViPham: minutesAgo(25),
      thoiGianViPham: minutesAgo(25),
      moTa: '[Chờ duyệt tay] Pi 4 nghi ngờ tài xế quay đầu mất tập trung (độ tin cậy 72%). Cần Điều phối viên xác nhận.',
    },
  });

  // 1 báo động giả của Bảo đã được dieuphoi bác bỏ (0đ, giữ nguyên thưởng an toàn)
  await prisma.violation.create({
    data: {
      clientEventId: 'demo-hist-bao-001',
      tripId: tripBaoDone.id,
      driverId: driverBao.id,
      loaiViPham: 'HIGH_CO2',
      maLoai: 'HIGH_CO2',
      tenLoai: 'Nồng độ CO2 buồng lái cao',
      diemTru: 2,
      videoUrl: null,
      trangThai: 'REJECTED',
      trangThaiDiem: 'NOT_APPLIED',
      nguonQuyetDinh: 'DISPATCHER',
      reviewedBy: dispatcherUser.id,
      reviewedAt: daysAgoAt(4, 15, 0),
      ghiChuDuyet: 'Xác nhận nhiễu cảm biến khi xe dừng cạnh trạm cân; bác bỏ trừ điểm.',
      aiConfidenceScore: 0.52,
      thoiGianBatDauTheoDoi: daysAgoAt(4, 14, 35),
      thoiGianChotViPham: daysAgoAt(4, 14, 35),
      thoiGianViPham: daysAgoAt(4, 14, 35),
      moTa: '[Báo động giả] Nhiễu nhất thời cảm biến MQ-135 khi chờ cân tải trọng.',
    },
  });

  // 9. Khiếu nại OPEN duy nhất (demo nguyên tắc Four-Eyes với admin)
  console.log('⚖️ Creating 1 open dispute for Four-Eyes Check demo...');
  await prisma.dispute.create({
    data: {
      violationId: vNamDispute.id,
      driverId: driverNam.id,
      maLyDo: 'FALSE_DETECTION',
      tenLyDo: 'AI nhận diện nhầm hành vi',
      noiDungGiaiTrinh:
        'Thời điểm đó xe đi qua trạm thu phí, tôi chỉ quay sang lấy vé và chỉnh gương chiếu hậu chứ không sử dụng điện thoại. Nhờ Quản trị viên kiểm tra lại theo quy trình Four-Eyes.',
      trangThai: 'OPEN',
      khieuNaiLuc: hoursAgo(10),
    },
  });

  // 10. Sổ cái DriverScoreLog khớp toán học 100% với điểm uy tín của từng tài xế
  console.log('📈 Creating mathematically consistent DriverScoreLogs...');
  await prisma.driverScoreLog.createMany({
    data: [
      // Lê Minh Tuấn: 85 -> 90 -> 95
      {
        driverId: driverTuan.id,
        loaiThayDoi: 'CONG_DIEM_THUONG',
        soDiemThayDoi: 5,
        diemTruoc: 85,
        diemSau: 90,
        lyDo: 'Thưởng hoàn thành chuyến đi an toàn (Cảng Tiên Sa - KCN Phú Bài)',
        tripId: tripTuanDone1.id,
        createdAt: daysAgoAt(9, 11, 0),
      },
      {
        driverId: driverTuan.id,
        loaiThayDoi: 'CONG_DIEM_THUONG',
        soDiemThayDoi: 5,
        diemTruoc: 90,
        diemSau: 95,
        lyDo: 'Thưởng hoàn thành chuyến đi an toàn (Cảng Liên Chiểu - KCN Chu Lai)',
        tripId: tripTuanDone2.id,
        createdAt: daysAgoAt(3, 11, 30),
      },
      // Võ Quốc Bảo: 85 -> 90
      {
        driverId: driverBao.id,
        loaiThayDoi: 'CONG_DIEM_THUONG',
        soDiemThayDoi: 5,
        diemTruoc: 85,
        diemSau: 90,
        lyDo: 'Thưởng hoàn thành chuyến đi an toàn (Cảng Liên Chiểu - KCN Chu Lai)',
        tripId: tripBaoDone.id,
        createdAt: daysAgoAt(4, 16, 30),
      },
      // Đặng Văn Hùng: 40 -> 30 -> 15
      {
        driverId: driverHung.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -10,
        diemTruoc: 40,
        diemSau: 30,
        lyDo: 'Vi phạm MICROSLEEP: Ngủ gật (Microsleep)',
        violationId: vHung1.id,
        tripId: tripHungDone.id,
        createdAt: daysAgoAt(8, 1, 41),
      },
      {
        driverId: driverHung.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -15,
        diemTruoc: 30,
        diemSau: 15,
        lyDo: 'Vi phạm DEVICE_TAMPERING: Mất kết nối Camera IP RTSP bất thường',
        violationId: vHung2.id,
        tripId: tripHungDone.id,
        createdAt: daysAgoAt(8, 2, 56),
      },
      // Phạm Hoàng Nam: 86 -> 76 -> 71 -> 69 -> 64 -> 62
      {
        driverId: driverNam.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -10,
        diemTruoc: 86,
        diemSau: 76,
        lyDo: 'Vi phạm MICROSLEEP: Ngủ gật (Microsleep)',
        violationId: vNam1.id,
        tripId: tripNamDone.id,
        createdAt: daysAgoAt(1, 2, 16),
      },
      {
        driverId: driverNam.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -5,
        diemTruoc: 76,
        diemSau: 71,
        lyDo: 'Vi phạm YAWNING_FATIGUE: Ngáp dài mệt mỏi',
        violationId: vNam2.id,
        tripId: tripNamDone.id,
        createdAt: daysAgoAt(1, 13, 21),
      },
      {
        driverId: driverNam.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -2,
        diemTruoc: 71,
        diemSau: 69,
        lyDo: 'Vi phạm HIGH_CO2: Nồng độ CO2 buồng lái cao (> 1,200 ppm)',
        violationId: vNam3.id,
        tripId: tripNamDone.id,
        createdAt: daysAgoAt(1, 14, 11),
      },
      {
        driverId: driverNam.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -5,
        diemTruoc: 69,
        diemSau: 64,
        lyDo: 'Vi phạm PHONE_DISTRACTION: Mất tập trung / Dùng điện thoại',
        violationId: vNamDispute.id,
        tripId: tripNamDone.id,
        createdAt: hoursAgo(14),
      },
      {
        driverId: driverNam.id,
        loaiThayDoi: 'TRU_DIEM',
        soDiemThayDoi: -2,
        diemTruoc: 64,
        diemSau: 62,
        lyDo: 'Vi phạm HIGH_CO2: Cảm biến CO2 buồng lái cao (1,280 ppm)',
        violationId: vNamActiveCo2.id,
        tripId: tripNamActive.id,
        createdAt: minutesAgo(45),
      },
    ],
  });

  // 11. Hồ sơ sinh học 30 ngày cho cả 4 tài xế
  console.log('🧬 Creating 30-day biometric profiles...');
  const bioStart = daysAgoAt(30, 0, 0);
  const bioEnd = new Date();
  await prisma.driverBiometricProfile.createMany({
    data: [
      {
        driverId: driverTuan.id,
        khungGioYeuSinhHoc: JSON.stringify(['02:00 - 04:00']),
        thoiGianLaiToiDaKhuyenNghi: 240,
        thoiGianLaiTrungBinhTruocMetMoi: 215,
        tanSuatViPham30Ngay: JSON.stringify({
          MICROSLEEP: 0,
          YAWNING_FATIGUE: 0,
          HIGH_CO2: 0,
          PHONE_DISTRACTION: 0,
          DEVICE_TAMPERING: 0,
        }),
        danhGiaChung:
          'Thể trạng ổn định, hoàn thành tốt các chuyến gần nhất không có vi phạm. Đang vận hành xe gắn thiết bị IOT-DN-01.',
        kyTinhToanTu: bioStart,
        kyTinhToanDen: bioEnd,
      },
      {
        driverId: driverNam.id,
        khungGioYeuSinhHoc: JSON.stringify(['13:00 - 15:00', '01:00 - 04:00']),
        thoiGianLaiToiDaKhuyenNghi: 180,
        thoiGianLaiTrungBinhTruocMetMoi: 145,
        tanSuatViPham30Ngay: JSON.stringify({
          MICROSLEEP: 1,
          YAWNING_FATIGUE: 1,
          HIGH_CO2: 2,
          PHONE_DISTRACTION: 2,
          DEVICE_TAMPERING: 0,
        }),
        danhGiaChung:
          'Điểm uy tín 62 (Cảnh cáo Vàng). Cần hạn chế ca đêm liên tục và ưu tiên dừng nghỉ tại trạm Tam Kỳ.',
        kyTinhToanTu: bioStart,
        kyTinhToanDen: bioEnd,
      },
      {
        driverId: driverHung.id,
        khungGioYeuSinhHoc: JSON.stringify(['01:00 - 04:00']),
        thoiGianLaiToiDaKhuyenNghi: 120,
        thoiGianLaiTrungBinhTruocMetMoi: 95,
        tanSuatViPham30Ngay: JSON.stringify({
          MICROSLEEP: 1,
          YAWNING_FATIGUE: 0,
          HIGH_CO2: 0,
          PHONE_DISTRACTION: 0,
          DEVICE_TAMPERING: 1,
        }),
        danhGiaChung:
          'Đang bị đình chỉ nhận ca (15/100đ) do ngủ gật ca đêm và sự cố che/mất tín hiệu camera RTSP.',
        kyTinhToanTu: bioStart,
        kyTinhToanDen: bioEnd,
      },
      {
        driverId: driverBao.id,
        khungGioYeuSinhHoc: JSON.stringify(['02:00 - 04:00']),
        thoiGianLaiToiDaKhuyenNghi: 240,
        thoiGianLaiTrungBinhTruocMetMoi: 205,
        tanSuatViPham30Ngay: JSON.stringify({
          MICROSLEEP: 0,
          YAWNING_FATIGUE: 0,
          HIGH_CO2: 0,
          PHONE_DISTRACTION: 0,
          DEVICE_TAMPERING: 0,
        }),
        danhGiaChung:
          'Điểm uy tín cao (90/100đ), đủ điều kiện nhận ca mới hoặc bàn giao tay lái phụ (Co-driving).',
        kyTinhToanTu: bioStart,
        kyTinhToanDen: bioEnd,
      },
    ],
  });

  // 12. Audit Logs gọn sạch
  console.log('📜 Creating AuditLogs...');
  await prisma.auditLog.createMany({
    data: [
      {
        userId: dispatcherUser.id,
        userName: 'Trần Điều Phối',
        actorType: 'USER',
        hanhDong: 'REVIEW_VIOLATION',
        doiTuongLoai: 'violation',
        doiTuongId: String(vNamDispute.id),
        giaTriTruoc: JSON.stringify({ trang_thai_xac_thuc: 'PENDING_MANUAL_REVIEW' }),
        giaTriSau: JSON.stringify({ trang_thai_xac_thuc: 'CONFIRMED', diem_bi_tru: 5 }),
        lyDo: 'Xác nhận thủ công hành vi mất tập trung trong ca chiều.',
        createdAt: hoursAgo(14),
      },
      {
        userId: adminUser.id,
        userName: 'Nguyễn Quản Trị',
        actorType: 'USER',
        hanhDong: 'UPDATE_SYSTEM_CONFIG',
        doiTuongLoai: 'system_configs',
        doiTuongId: 'GLOBAL',
        giaTriTruoc: JSON.stringify({ mq135_warmup_sec: 180, manual_review_min: 0.6 }),
        giaTriSau: JSON.stringify({ mq135_warmup_sec: 25, manual_review_min: 0.55 }),
        lyDo: 'Đồng bộ ngưỡng làm nóng MQ-135 và độ tin cậy hậu kiểm với phần cứng Pi 4.',
        createdAt: daysAgoAt(2, 9, 30),
      },
    ],
  });

  console.log('🎉 Demo seed completed cleanly!');
  console.log('   - Accounts (password: password123): admin, dieuphoi, tx_minhtuan (95đ, IOT-DN-01), tx_hoangnam (62đ), tx_quocbao (90đ), tx_vanhung (15đ, LOCKED)');
  console.log('   - Active trip for IOT-DN-01 (Lê Minh Tuấn / 43C-123.45) is CLEAN and ready for live Pi 4 recordings.');
}

main()
  .catch((e) => {
    console.error('❌ Error during demo seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
