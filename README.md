# TimeWay 3D — Tìm đường Tránh Kẹt xe Việt Nam

Ứng dụng web tìm đường nhanh nhất và tránh kẹt xe giờ cao điểm tại Việt Nam, sử dụng bản đồ 3D sắc nét (**MapLibre GL + OpenFreeMap**) kết hợp dữ liệu giao thông thời gian thực (**TomTom Live Traffic API**) và dẫn đường trực tiếp theo GPS.

## Tính năng chính

- **Bản đồ 3D rõ nét & Lớp kẹt xe thời gian thực:**
  - Hiển thị tòa nhà 3D, tên đường Việt Nam rõ ràng trên **MapLibre GL 3D** + **OpenFreeMap Liberty** cùng lớp phủ tình trạng giao thông trực tiếp từ **TomTom Traffic Flow Tiles**.
  - Tuyến đường nổi bật với viền trắng, mũi tên chevron chỉ hướng và phân màu kẹt xe trực tiếp (**Xanh dương**: thông thoáng, **Vàng cam**: đông xe, **Đỏ**: kẹt nặng, **Tím nét đứt**: hầm chui).
  - Click trực tiếp lên các tuyến thay thế trên bản đồ để chuyển tuyến nhanh.
- **Tối ưu đặc thù giao thông Việt Nam:**
  - Hỗ trợ riêng chế độ **Xe máy (`TWO_WHEELER`)** và **Ô tô (`DRIVE`)**.
  - Tự động nhận diện **khung giờ cao điểm Việt Nam** (theo múi giờ `Asia/Ho_Chi_Minh`) để ưu tiên tuyến ít kẹt và so sánh thời gian trễ thực tế.
  - **3 mức tùy chọn đi hẻm:** `Đường lớn` (tránh hẻm nhỏ/đường đất), `Cân bằng`, và `Luồn hẻm` (dành cho Xe máy để cắt qua đường nhánh né trục kẹt lớn), kèm nhãn phân loại mật độ hẻm (`Đường lớn` / `Hẻm vừa` / `Nhiều hẻm`).
  - **Nhãn cầu & hầm rõ ràng:** Hiển thị trực tiếp trên bản đồ 3D và HUD lái xe cho **`↗ Lên cầu`**, **`↘ Xuống cầu`** và **`⇣ Hầm chui`**.
- **Dẫn đường GPS Thực tế mượt 60fps & Mô phỏng 3D:**
  - **Bắt đầu di chuyển (GPS Live):** Khóa GPS ổn định, nội suy chuyển động 60fps không giật trên di động, tự xoay bản đồ theo hướng di chuyển, tự bám lại camera sau 7 giây khi kéo xem trước, tùy chọn nhanh độ cao góc nhìn (**`Cao` / `Vừa` / `Gần`** hoặc **2D/3D**).
  - Tự động tính lại tuyến mới khi đi lệch đường, đọc chỉ dẫn bằng **giọng nói tiếng Việt (Web Speech API)** và giữ sáng màn hình bằng **Screen Wake Lock API**.
  - **Mô phỏng 3D:** Chạy thử ngay trên máy tính với tốc độ `1x / 2x / 5x`, tạm dừng và nút giả lập đi lệch tuyến.
- **Lưu Địa điểm Yêu thích & Lịch sử (`localStorage`):**
  - Lưu nhanh **Nhà**, **Công ty**, **Yêu thích** và tối đa 20 tuyến đường gần đây ngay trên trình duyệt, kiểm tra dữ liệu an toàn bằng **Zod (`safeParse`)**.

## Công nghệ sử dụng

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (Strict), Tailwind CSS, CVA, Framer Motion, TanStack Query, Zustand, React Hook Form + Zod.
- **Backend:** Node.js trong Next.js Route Handlers (`/api/routes`, `/api/places/autocomplete`, `/api/places/details`, `/api/geocode`).
- **Bản đồ & Dữ liệu giao thông:** MapLibre GL JS, OpenFreeMap Liberty 3D, TomTom Routing / Fuzzy Search / Reverse Geocode / Traffic Flow API.
- **Kiểm thử:** Vitest.

## Cấu trúc thư mục

```text
src/
├── app/
│   ├── page.tsx                  # Trang chính TimeWay 3D
│   └── api/                      # Node.js Route Handlers (routes, places, geocode)
├── components/
│   ├── ui/                       # Design System (Button, Input, Card, Badge, ErrorBoundary)
│   └── organisms/                # TimeWayWorkspace
├── features/
│   ├── map-3d/                   # MapLibre 3D, Demo Three.js, Polyline
│   ├── navigation/               # GPS Engine, 60fps Telemetry Bus, Snap-to-Route, Voice HUD
│   ├── routing/                  # TomTom Repository, VN Peak-Hour Engine, RouteCard
│   ├── saved-places/             # SavedPlacesPanel & Zod localStorage schema
│   └── search/                   # PlaceAutocompleteInput & Places service
├── stores/                       # Zustand stores (map, navigation, saved-places, theme)
├── lib/                          # api-client, env (Zod), query-keys, rate-limit, logger, AppError
└── constants/                    # Tọa độ mặc định VN, khung giờ cao điểm, bảng màu traffic
```

## Cài đặt & Chạy Local

1. Cài đặt thư viện (script `postinstall` tự động đồng bộ `maplibre-gl-worker.mjs` vào `public/`):
   ```bash
   npm install
   ```
2. Tạo file `.env.local` từ `.env.example` và điền TomTom API Key (đăng ký miễn phí tại https://developer.tomtom.com):
   ```env
   TOMTOM_API_KEY="your_tomtom_api_key"
   NEXT_PUBLIC_TOMTOM_API_KEY="your_tomtom_api_key"
   ```
   *(Nếu để trống, ứng dụng tự động chạy ở chế độ Demo 3D với dữ liệu mẫu Việt Nam.)*
3. Khởi chạy server phát triển:
   ```bash
   npm run dev
   ```
   Mở `http://localhost:3000`.

## Deploy lên Vercel

1. Import repository lên https://vercel.com (Framework Preset tự nhận **Next.js**).
2. Vào **Settings → Environment Variables** và thêm `TOMTOM_API_KEY` cùng `NEXT_PUBLIC_TOMTOM_API_KEY`.
3. Bấm **Deploy**. Link `https://*.vercel.app` hỗ trợ sẵn **HTTPS** để bật **Bắt đầu di chuyển (GPS Live)** trên điện thoại ngoài đường.

## Lệnh kiểm thử & Build

```bash
npm test       # Chạy unit tests (Vitest)
npm run lint   # Kiểm tra ESLint
npm run build  # Build production & kiểm tra TypeScript
```
