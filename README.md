# 🚚 PBL4 FLEET — Hệ Thống Quản Lý Vận Tải, Giám Sát IoT & Cảnh Báo Sớm Buồn Ngủ (Edge AI + Dual-ESP32)

<p align="center">
  <b>Đồ án PBL4: Hệ Thống Thông Tin & Truyền Thông (PBL4_HTTM)</b><br />
  <i>Khoa CNTT — Trường Đại học Bách Khoa, Đại học Đà Nẵng (DUT)</i>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react" />
  <img src="https://img.shields.io/badge/Expo-React_Native-000020?style=for-the-badge&logo=expo" />
  <img src="https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js" />
  <img src="https://img.shields.io/badge/Prisma-PostgreSQL-2D3748?style=for-the-badge&logo=prisma" />
  <img src="https://img.shields.io/badge/FastAPI-Server_AI-009688?style=for-the-badge&logo=fastapi" />
  <img src="https://img.shields.io/badge/Raspberry_Pi_4-Edge_AI-C51A4A?style=for-the-badge&logo=raspberrypi" />
  <img src="https://img.shields.io/badge/Dual--ESP32-115200_UART-E7352F?style=for-the-badge&logo=espressif" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker" />
</p>

---

## 🌟 Tổng Quan Kiến Trúc (4 Phân Hệ Thống Nhất)

**PBL4 FLEET** kết hợp hệ thống phần cứng nhúng **Edge AI 2 tầng (`PI_AI`)** trên xe cùng nền tảng **Web Điều phối & Mobile App Tài xế** thời gian thực:

```mermaid
flowchart LR
    CAM["Camera IP RTSP\n192.168.1.210:554"] -->|"Ethernet eth0\n800x448 @ 20fps"| PI["Raspberry Pi 4\nYOLO + BlazeFace\nMediaPipe 10s Calib\nSQLite Spool 512MB"]
    PI <-->|"USB /dev/esp_audio\n115200 baud"| ESP1["ESP32 #1: AUDIO_MQ135_NODE\nLoa I2S MAX98357A (<5ms)\nMQ-135 CO2 (GPIO34)"]
    PI <-->|"USB /dev/esp_ble\n115200 baud"| ESP2["ESP32 #2: COMMS_BLE_GPS_HUB\nGPS NEO (UART2 GPIO16/17)\nWi-Fi Survival Bridge\n(BLE NUS: hướng phát triển)"]
    PI -->|"HTTP Keep-Alive\nTelemetry + JPEG Burst"| SAI["Server AI (FastAPI :5000)\nHậu kiểm đa khung hình\nGhép video MP4 + pbl4_bridge"]
    ESP2 -.->|"Chỉ bật khi Pi ngắt >=3.5s"| SAI
    SAI <-->|"REST + Idempotency-Key\n& Cabin Control Proxy"| BE["Backend API (Node.js :3000)\nPrisma 15 bảng + Socket.io\nRBAC + AuditLog + OSRM/OSM"]
    BE <--> WEB["Web Dashboard (React 19 :80)\nCaddy Reverse Proxy"]
    BE <--> APP["Mobile App (Expo Go)\nfleetguard-driver-app\niOS / Android"]
```

### 1. `edge-ai-system/` — Phần Cứng Nhúng & Server AI (`PI_AI`)
- **Raspberry Pi 4 (`pi_edge/`)**: Nhận luồng RTSP `800×448 @ 20 FPS` qua `eth0`, chạy AI Tầng 1 (**YOLO + BlazeFace** + cân chỉnh cá nhân 10s bằng MediaPipe TFLite), đệm chống mất dữ liệu qua **SQLite Spool 512MB** và gửi burst ảnh JPEG 10s lên `server_ai`.
- **ESP32 #1 (`AUDIO_MQ135_NODE`, `/dev/esp_audio`, `115200 baud`)**: Tắt hoàn toàn radio Wi-Fi/BT để chống sụt áp; điều khiển **Loa I2S MAX98357A** phản xạ `< 5ms` (cấp nguồn 5V cô lập) và đọc cảm biến khí **MQ-135** (`GPIO34` qua cầu phân áp `10k/20k + 100nF`).
- **ESP32 #2 (`COMMS_BLE_GPS_HUB`, `/dev/esp_ble`, `115200 baud`)**: Đọc **GPS NEO** (`UART2 GPIO16/17`), chạy **On-Demand Wi-Fi Survival Bridge** (tự cứu sinh khi Pi 4 mất kết nối `≥ 3.5s`), mở sẵn giao thức **BLE NUS** (*định hướng phát triển App Native*).
- **Server AI (`server_ai/`, cổng `:5000`)**: Hậu kiểm đa khung hình (`TIER2_VERIFIER_MODE=auto` dùng `TemporalBaselineVerifier`), ghép chuỗi JPEG thành clip `.mp4`, và đồng bộ bất đồng bộ sang Backend qua `pbl4_bridge.py`.

### 2. `backend/` — API Nghiệp Vụ, Socket.io & CSDL PostgreSQL (`:3000`)
- **15 bảng Prisma ORM** (`schema.prisma`), xác thực JWT + RBAC (`ADMIN`, `MANAGER`, `DISPATCHER`, `DRIVER`) + `device_token` cho thiết bị IoT.
- **Smart Scheduling**: Ràng buộc lịch trùng, giờ nghỉ tối thiểu, trạng thái xe bảo dưỡng / tài xế đình chỉ (`HARD_BLOCK`), và cảnh báo khung giờ yếu sinh học (bắt buộc `ly_do_override` + `AuditLog`).
- **Sổ cái điểm uy tín & Trần trừ điểm**: Áp trần theo chuyến (`penaltyCapPerTrip`) và theo ngày (`penaltyCapPerDay`), thưởng an toàn khi hoàn thành chuyến sạch lỗi.
- **Khiếu nại 48h & Nguyên tắc Four-Eyes Check**: Người duyệt vi phạm ban đầu không được tự giải quyết đơn khiếu nại; `ADMIN` duyệt chấp nhận tự hoàn điểm và ghi `DriverScoreLog`.
- **Điều khiển buồng lái IoT 2 chiều (Least Privilege Proxy)**:
  - `GET /api/v1/iot/cabin-status` & `POST /api/v1/iot/cabin-action` chuyển tiếp lệnh từ Backend sang `server_ai` → Pi 4 → ESP32 kèm `AuditLog` và Socket.io.
  - **`DRIVER`**: chỉ được gửi `SOS`, `MUTE_ALERT`, `DISMISS_DROWSY_ALARM`, `ACK_AWAKE`, `REST_BREAK_*`, và `CALIBRATE_LOCK` lúc mới đầu chuyến (≤ 5 phút) hoặc khi `RESTING`; bị **chặn HTTP 403** nếu tự đổi chế độ AI.
  - **`ADMIN` / `MANAGER` / `DISPATCHER`**: có quyền ghi đè chế độ giám sát AI (`MODE_AUTO`, `MODE_PAUSE_30M`, `MODE_REST_OFF`) và cưỡng chế kết thúc chuyến hộ (`FORCE_COMPLETE_TRIP` + `AuditLog`).
- **Điều hướng trạm nghỉ**: Tự tìm trạm dừng gần nhất qua OpenStreetMap Overpass API và tính đường bằng OSRM (`geoNavigation.service.js`).
- **Phục vụ video cục bộ qua HTTP**: Clip `.mp4` từ `server_ai` được lưu trong volume `./backend/uploads/videos` và phục vụ trực tiếp qua endpoint `/uploads/videos/...` (qua Caddy reverse proxy cổng `80`), không bắt buộc phụ thuộc cloud storage khi chạy LAN/Hotspot.

### 3. `frontend/` — Web Dashboard Quản Trị & Điều Phối (`:80`)
- Đủ **8 trang hoàn chỉnh** (React 19, Vite, Tailwind CSS v4, Leaflet, Zustand, Socket.io-client):
  - **Tổng quan (Dashboard)**: KPI thật, đường cong rủi ro nhịp sinh học 24h, Watchlist tài xế, xuất CSV.
  - **Bản đồ GPS Trực tuyến**: Theo dõi live, gợi ý trạm dừng OSM/OSRM, chấm điểm trên bản đồ, phát lệnh điều hướng sang Google Maps Mobile, **bảng điều khiển buồng lái IoT cho Điều phối/Admin**, gọi khẩn cấp SĐT thật (`tel:`).
  - **Quản trị Đội xe & Sức khỏe IoT Edge**: Trạng thái sống từ `/api/v1/iot/cabin-status` cho Pi 4, Camera IP RTSP và Dual-ESP32 (`AUDIO_MQ135_NODE` & `COMMS_BLE_GPS_HUB`).
  - **Thẩm định Vi phạm & Khiếu nại**: Xem video `.mp4` bằng chứng thật, mô tả AI thật, phân nhánh tự động / duyệt tay / bác bỏ, duyệt khiếu nại Four-Eyes.
  - **Quản trị Tài xế & Điểm Uy tín**: Hồ sơ sinh học 30 ngày, sổ cái điểm uy tín (phân biệt rõ trừ điểm, cộng điểm, `0đ` áp trần), khóa/mở khóa nhận ca.
  - **Ca chạy & Chuyến đi Thực tế**: Lập/sửa/hủy ca thông minh, hiển thị telemetry, **cảnh báo quá giờ dự kiến** và nút **`Kết thúc chuyến`** (Force Complete có ghi `AuditLog`).
  - **Cấu hình Ngưỡng AI (`ADMIN`)** & **Nhật ký Kiểm toán (`ADMIN`)**: Theo dõi `AuditLog` dạng JSON diff.

### 4. `fleetguard-driver-app/` — Mobile App Tài Xế (Expo Go — iOS / Android)
- Chạy trực tiếp qua **Expo Go** trên iPhone/Android (không cần native module BLE, định hướng BLE trực tiếp để trong chương Hướng phát triển).
- **5 màn hình đầy đủ**: Đăng nhập (cấu hình IP server động, mặc định `http://172.20.10.10`), Chuyến đi (nhận/từ chối ca, hiệu chuẩn, nghỉ giải lao, đổi tài phụ Co-driving, mở Google Maps điều hướng, **thẻ buồng lái an toàn**: `Tắt loa tạm (3p)`, `Tắt còi buồn ngủ`, `KHẨN CẤP (SOS)` + **hiển thị chỉ đọc chế độ AI**), Điểm uy tín & sinh học, Vi phạm (xem video bằng chứng `expo-video` + gửi khiếu nại 48h), Hồ sơ cá nhân.

---

## 🗄️ Kiến Trúc Cơ Sở Dữ Liệu (15 Bảng Prisma ORM — PostgreSQL)

```mermaid
erDiagram
    users {
        int id PK
        varchar username UK
        varchar password_hash
        varchar ho_ten
        varchar sdt
        varchar role
        varchar trang_thai
    }
    drivers {
        int user_id PK, FK
        varchar bang_lai UK
        varchar hang_bang_lai
        int uy_tin
        varchar cap_canh_bao
        varchar trang_thai_tai_xe
    }
    vehicles {
        int id PK
        varchar bien_so UK
        varchar loai_xe
        float tai_trong_tan
        varchar trang_thai
    }
    iot_devices {
        int id PK
        varchar mac_address UK
        varchar ma_thiet_bi
        varchar ai_model_version
        float cpu_temp_c
        int free_storage_mb
        varchar trang_thai_ket_noi
        int vehicle_id FK
    }
    routes {
        int id PK
        varchar ten_tuyen
        float khoang_cach_km
        text danh_sach_tram_dung_chan
    }
    shifts {
        int id PK
        int driver_id FK
        int vehicle_id FK
        int route_id FK
        datetime thoi_gian_bat_dau_du_kien
        datetime thoi_gian_ket_thuc_du_kien
        varchar trang_thai
        text ly_do_override
        int created_by FK
    }
    trips {
        int id PK
        int shift_id FK, UK
        int driver_id FK
        int vehicle_id FK
        int route_id FK
        datetime thoi_gian_bat_dau
        datetime thoi_gian_ket_thuc
        varchar trang_thai
    }
    iot_data_logs {
        int id PK
        int trip_id FK
        int device_id FK
        float kinh_do
        float vi_do
        float toc_do
        float co2_level
        datetime thoi_gian_ghi_nhan
    }
    violations {
        int id PK
        varchar client_event_id UK
        int driver_id FK
        int trip_id FK
        varchar loai_vi_pham
        int diem_tru
        varchar video_url
        varchar trang_thai
        varchar trang_thai_diem
        float ai_confidence_score
        int reviewed_by FK
    }
    disputes {
        int id PK
        int violation_id FK
        int driver_id FK
        varchar ma_ly_do
        text noi_dung_giai_trinh
        varchar trang_thai
        int resolved_by FK
    }
    driver_score_logs {
        int id PK
        int driver_id FK
        varchar loai_thay_doi
        int so_diem_thay_doi
        int diem_truoc
        int diem_sau
        int violation_id FK
        int trip_id FK
    }
    driver_biometric_profiles {
        int id PK
        int driver_id FK
        text khung_gio_yeu_sinh_hoc
        int thoi_gian_lai_toi_da_khuyen_nghi
        int thoi_gian_lai_trung_binh_truoc_met_moi
        text tan_suat_vi_pham_30_ngay
    }
    driver_calibration_data {
        int id PK
        int driver_id FK
        int trip_id FK
        int shift_id FK
        text vector_dac_trung
        varchar ket_qua
    }
    system_configs {
        int id PK
        varchar fleet_scope
        float microsleep_eye_closed_sec
        float co2_warning_threshold_ppm
        float auto_confirm_min
        float manual_review_min
        int penalty_cap_per_trip
        int penalty_cap_per_day
        float min_rest_hours
    }
    audit_logs {
        int id PK
        int user_id FK
        varchar actor_type
        varchar hanh_dong
        varchar doi_tuong_loai
        varchar doi_tuong_id
        text gia_tri_truoc
        text gia_tri_sau
        text ly_do
    }

    users ||--o| drivers : "is"
    users ||--o{ shifts : "creates"
    users ||--o{ violations : "reviews"
    users ||--o{ disputes : "resolves"
    users ||--o{ audit_logs : "logs"
    vehicles ||--o| iot_devices : "has"
    vehicles ||--o{ shifts : "assigned"
    vehicles ||--o{ trips : "runs"
    routes ||--o{ shifts : "planned"
    routes ||--o{ trips : "executes"
    drivers ||--o{ shifts : "assigned"
    drivers ||--o{ trips : "drives"
    drivers ||--o{ violations : "commits"
    drivers ||--o{ disputes : "submits"
    drivers ||--o{ driver_score_logs : "tracks"
    drivers ||--o{ driver_biometric_profiles : "owns"
    drivers ||--o{ driver_calibration_data : "calibrates"
    shifts ||--o| trips : "starts"
    shifts ||--o{ driver_calibration_data : "has"
    trips ||--o{ iot_data_logs : "generates"
    trips ||--o{ violations : "records"
    trips ||--o{ driver_score_logs : "affects"
    trips ||--o{ driver_calibration_data : "requires"
    iot_devices ||--o{ iot_data_logs : "logs"
    violations ||--o{ disputes : "disputed_by"
    violations ||--o{ driver_score_logs : "deducts"
```

---

## 🔑 Tài Khoản Mẫu (`password123`)

| Username | Vai trò | Ghi chú |
|---|---|---|
| `admin` | `ADMIN` | Toàn quyền hệ thống, duyệt khiếu nại Four-Eyes, cấu hình AI, xem Audit Log |
| `dieuphoi` | `DISPATCHER` | Xếp ca, duyệt vi phạm, điều hướng trạm nghỉ, điều khiển buồng lái & kết thúc chuyến hộ |
| `tx_minhtuan` | `DRIVER` | Tài xế mặc định trên Mobile App (95đ, đang lái xe `43C-123.45` gắn thiết bị `IOT-DN-01`) |
| `tx_hoangnam` | `DRIVER` | Mức cảnh cáo vàng (62đ trong `seed-demo.js`, đang lái xe `43H-567.89`) |
| `tx_quocbao` | `DRIVER` | Sẵn sàng nhận ca mới / đổi tài phụ (90đ trong `seed-demo.js`) |
| `tx_vanhung` | `DRIVER` | Bị đình chỉ (`LOCKED`, 15đ — demo `HARD_BLOCK` chặn xếp ca) |

---

## 🚀 Hướng Dẫn Khởi Chạy Nhanh (Docker Compose + Expo Go)

### 1. Chạy toàn bộ Server Stack (`postgres`, `backend`, `server-ai`, `web`)
Mặc định `docker-compose.yml` dùng **PostgreSQL nội bộ trong Docker** (nếu muốn trỏ sang Supabase, cấu hình `DOCKER_DATABASE_URL` & `DOCKER_DIRECT_URL` trong `.env` theo mẫu `.env.docker.example`).

```powershell
# Khởi chạy 4 dịch vụ
docker compose up -d --build

# Kiểm tra trạng thái container
docker compose ps

# Nạp bộ dữ liệu demo sạch (không dùng video mẫu giả, thời gian động theo ngày hiện tại)
docker compose exec backend node seed-demo.js
```

- **Web Dashboard**: `http://localhost` (hoặc `http://172.20.10.10` qua Hotspot iPhone)
- **Backend API / Swagger**: `http://localhost:3000` (`/api-docs`)
- **Server AI**: `http://localhost:5000/api/v1/health`

### 2. Chạy Mobile App (`fleetguard-driver-app`) trên iPhone / Android
```powershell
cd fleetguard-driver-app
npm install
npx expo start
```
Quét mã QR bằng **Expo Go** (đảm bảo điện thoại cùng Wi-Fi/Hotspot với máy tính). URL mặc định đã đặt sẵn `http://172.20.10.10` và tài khoản mặc định `tx_minhtuan`.

### 3. Kết nối mạch thật (`Raspberry Pi 4 + Camera RTSP + Dual-ESP32`) với Hotspot iPhone
1. Phát **Personal Hotspot** trên iPhone #1 (bật *Tối đa hóa khả năng tương thích*).
2. Đặt IP tĩnh card Wi-Fi Laptop: `172.20.10.10` / `255.255.255.240` / Gateway `172.20.10.1` / DNS `8.8.8.8`.
3. Mở Firewall cổng `80, 3000, 5000, 8081` trên Windows.
4. Trên Pi 4 (`~/pi_ai_edge/pi_edge/deploy/pi.env`), trỏ `REMOTE_SERVER_URL=http://172.20.10.10:5000` rồi chạy `sudo systemctl restart driver-monitor.service`.
5. *(Tùy chọn)* Xem luồng Camera + khung AI trực tiếp từ Pi 4 tại `http://<IP_PI>:8080/` (nhập `WEB_VIEWER_TOKEN` trong `pi.env`).

---

## 🧪 Kiểm Thử & Kiểm Tra Chất Lượng Mã Nguồn

```powershell
# Unit test phân quyền & proxy buồng lái IoT (Backend)
cd backend
node --test tests/cabin-control.test.mjs

# Kiểm thử E2E nghiệp vụ SRS (chạy với stack Docker đang mở + DB seed.js)
npm run test:e2e

# ESLint & Production Build (Frontend)
cd ../frontend
npm run lint
npm run build
```

---

## 📄 Đồ Án
Đồ án được xây dựng phục vụ học phần **PBL4: Hệ Thống Thông Tin & Truyền Thông** tại Khoa Công nghệ Thông tin — Trường Đại học Bách Khoa, Đại học Đà Nẵng (DUT).
