# TimeWay 3D — Tìm đường Tránh Kẹt xe Việt Nam

Ứng dụng web tìm đường nhanh nhất và tránh kẹt xe giờ cao điểm tại Việt Nam, kết hợp bản đồ 3D sắc nét, dữ liệu giao thông thời gian thực và dẫn đường trực tiếp theo GPS.

## Tính năng chính

- **Bản đồ 3D rõ nét & Lớp kẹt xe thời gian thực:**
  - Sử dụng **MapLibre GL 3D** + **OpenFreeMap Liberty** (tòa nhà 3D, tên đường Việt Nam rõ ràng) kết hợp lớp phủ **TomTom Live Traffic Flow** (hoặc **Google Maps Vector 3D** khi cấu hình Google API Key).
  - Tuyến đường hiển thị nổi bật với viền trắng, mũi tên chỉ hướng và phân màu giao thông trực tiếp (**Xanh dương**: thông thoáng, **Vàng cam**: đông xe, **Đỏ**: kẹt nặng, **Tím nét đứt**: hầm chui).
- **Tối ưu đặc thù giao thông Việt Nam:**
  - Hỗ trợ riêng chế độ **Xe máy (`TWO_WHEELER`)** và **Ô tô (`DRIVE`)**.
  - Tự động nhận diện **khung giờ cao điểm Việt Nam** (theo múi giờ `Asia/Ho_Chi_Minh`) để ưu tiên tuyến tránh kẹt xe và so sánh nhiều tuyến thay thế.
  - **3 mức tùy chọn đi hẻm:** `Đường lớn` (tránh hẻm nhỏ/đường đất), `Cân bằng`, và `Luồn hẻm` (dành cho Xe máy để cắt qua đường nhánh né trục kẹt lớn), kèm tự động phân loại mật độ hẻm (`Đường lớn` / `Hẻm vừa` / `Nhiều hẻm`).
  - **Chỉ dẫn phân tầng & phân làn rõ ràng:** Tách bạch nhãn trên bản đồ và HUD lái xe cho **`↗ Lên cầu`**, **`↘ Xuống cầu`**, **`⇣ Hầm chui`**, **`↖ Đi làn trái`**, **`↗ Đi làn phải`**.
- **Dẫn đường GPS Thực tế & Mô phỏng lái xe 3D:**
  - **Bắt đầu di chuyển (GPS Live):** Bắt tọa độ tức thì, tự xoay hướng bản đồ theo chiều di chuyển (góc nhìn 3D đẩy xe xuống 1/3 dưới màn hình), tự tính lại tuyến khi đi lệch đường, đọc chỉ dẫn bằng **giọng nói tiếng Việt (Web Speech API)** và giữ sáng màn hình bằng **Screen Wake Lock API**.
  - **Mô phỏng 3D:** Chạy thử trực tiếp trên máy tính với tốc độ `1x / 2x / 5x`, tạm dừng và nút giả lập đi lệch tuyến để kiểm thử tự tìm lại đường.
- **Lưu Địa điểm Yêu thích & Lịch sử (`localStorage`):**
  - Lưu nhanh **Nhà**, **Công ty**, **Yêu thích** và tối đa 20 tuyến đường gần đây ngay trên trình duyệt, kiểm tra dữ liệu an toàn bằng **Zod (`safeParse`)**.

## Công nghệ sử dụng

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (Strict), Tailwind CSS, CVA, Framer Motion, TanStack Query, Zustand, React Hook Form + Zod.
- **Backend:** Node.js trong Next.js Route Handlers (`/api/routes`, `/api/places/autocomplete`, `/api/places/details`, `/api/geocode`).
- **Bản đồ & Định tuyến:** MapLibre GL JS + OpenFreeMap + TomTom Routing/Search/Traffic API (hỗ trợ sẵn chuyển đổi sang Google Maps Platform & chế độ Demo Three.js).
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
│   ├── map-3d/                   # MapLibre 3D, Google Vector 3D, Demo Three.js, Polyline
│   ├── navigation/               # GPS Engine, Snap-to-Route, Voice Guidance, Navigation HUD
│   ├── routing/                  # TomTom & Google Repositories, VN Peak-Hour Engine, RouteCard
│   ├── saved-places/             # SavedPlacesPanel & Zod localStorage schema
│   └── search/                   # PlaceAutocompleteInput & Places service
├── stores/                       # Zustand stores (map, navigation, saved-places, theme)
├── lib/                          # api-client, env (Zod), query-keys, rate-limit, logger, AppError
└── constants/                    # Tọa độ mặc định, khung giờ cao điểm VN, bảng màu traffic
```

## Cài đặt & Chạy Local

1. Cài đặt thư viện (script `postinstall` sẽ tự động đồng bộ `maplibre-gl-worker.mjs` vào `public/`):
   ```bash
   npm install
   ```
2. Tạo file biến môi trường từ mẫu:
   ```bash
   cp .env.example .env.local
   ```
3. Điền API Key vào `.env.local`:
   - **Phương án 1 — TomTom Live Traffic + MapLibre 3D (không cần thẻ tín dụng):**
     ```env
     TOMTOM_API_KEY="your_tomtom_api_key"
     NEXT_PUBLIC_TOMTOM_API_KEY="your_tomtom_api_key"
     ```
   - **Phương án 2 — Google Maps Platform (tùy chọn, tự ưu tiên nếu được điền):**
     ```env
     NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY="your_client_key"
     NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID="your_vector_map_id"
     GOOGLE_MAPS_SERVER_API_KEY="your_server_key"
     ```
   - Nếu để trống tất cả, ứng dụng tự động chạy ở **Chế độ Demo 3D** (Three.js + dữ liệu mẫu Việt Nam).
4. Khởi chạy server phát triển:
   ```bash
   npm run dev
   ```
   Mở `http://localhost:3000`.

## Deploy lên Vercel

1. Import repository lên https://vercel.com (Framework Preset tự nhận **Next.js**).
2. Vào **Settings → Environment Variables** và thêm `TOMTOM_API_KEY` + `NEXT_PUBLIC_TOMTOM_API_KEY` (hoặc 3 biến Google Maps nếu dùng Google).
3. Bấm **Deploy**. Link `https://*.vercel.app` hỗ trợ sẵn **HTTPS** để bật **Dẫn đường GPS thực tế** trên điện thoại ngoài đường.

## Lệnh kiểm thử & Build

```bash
npm test       # Chạy unit tests (Vitest)
npm run lint   # Kiểm tra ESLint
npm run build  # Build production & kiểm tra TypeScript
```
