# TimeWay 3D

Ứng dụng web tìm đường nhanh nhất, tránh kẹt xe giờ cao điểm tại Việt Nam với bản đồ 3D và hiệu ứng di chuyển mượt mà theo GPS.

## Công nghệ sử dụng
- **Frontend:** Next.js (App Router), React 19, TypeScript (Strict), Tailwind CSS, CVA, Framer Motion, TanStack Query, Zustand, React Hook Form + Zod.
- **Backend:** Node.js trong Next.js Route Handlers (`/api/routes`, `/api/places/*`, `/api/geocode`).
- **3D & Bản đồ:** Google Maps Vector 3D (`@vis.gl/react-google-maps`) + Three.js (chế độ Demo 3D khi chưa gắn key).

## Chạy nhanh (Chế độ Demo 3D không cần API Key)
```bash
npm install
npm run dev
```
Mở `http://localhost:3000`. Khi chưa cấu hình `.env.local`, TimeWay tự động chạy chế độ **Demo 3D** với các địa điểm Việt Nam mẫu, phân màu kẹt xe theo tuyến và mô phỏng di chuyển 3D 60fps.

## Kích hoạt Google Maps Live 3D
1. Copy `.env.example` thành `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Điền đủ 3 biến sau từ Google Cloud Console:
   - `NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY` (Client Key — chỉ bật Maps JavaScript API, khóa HTTP Referrer)
   - `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` (Vector Map ID — bật Tilt & Rotation)
   - `GOOGLE_MAPS_SERVER_API_KEY` (Server Key — bật Routes API, Places API New, Geocoding API)
3. Khởi động lại `npm run dev` — ứng dụng tự động chuyển sang **Google Maps 3D Live**.

## Kiểm thử
```bash
npm test
npm run lint
npm run build
```
