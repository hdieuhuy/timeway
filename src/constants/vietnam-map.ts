import type { LatLng, PlaceSummary } from "@/types/geo";

export const DEFAULT_VN_CENTER: LatLng = {
  lat: 10.7769,
  lng: 106.7009,
};

export const DEFAULT_MAP_CAMERA = {
  zoom: 16.5,
  tilt3D: 60,
  tilt2D: 0,
  heading: 0,
} as const;

export const VN_PEAK_HOUR_WINDOWS = {
  weekdayMorning: { startMinutes: 6 * 60 + 45, endMinutes: 9 * 60 },
  weekdayEvening: { startMinutes: 16 * 60 + 30, endMinutes: 19 * 60 + 30 },
  saturdayMorning: { startMinutes: 7 * 60 + 30, endMinutes: 9 * 60 + 30 },
  saturdayEvening: { startMinutes: 17 * 60, endMinutes: 19 * 60 + 30 },
} as const;

export const TRAFFIC_COLORS = {
  NORMAL: "#0284c7",
  SLOW: "#f59e0b",
  TRAFFIC_JAM: "#ef4444",
} as const;

export const DEMO_VN_PLACES: PlaceSummary[] = [
  {
    placeId: "vn-hcm-ben-thanh",
    name: "Chợ Bến Thành",
    address: "Lê Lợi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh",
    location: { lat: 10.7725, lng: 106.698 },
  },
  {
    placeId: "vn-hcm-tan-son-nhat",
    name: "Sân bay Quốc tế Tân Sơn Nhất",
    address: "Trường Sơn, Phường 2, Quận Tân Bình, TP. Hồ Chí Minh",
    location: { lat: 10.8185, lng: 106.6588 },
  },
  {
    placeId: "vn-hcm-landmark-81",
    name: "Landmark 81 - Vinhomes Central Park",
    address: "720A Điện Biên Phủ, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh",
    location: { lat: 10.795, lng: 106.7218 },
  },
  {
    placeId: "vn-hcm-nguyen-hue",
    name: "Phố đi bộ Nguyễn Huệ",
    address: "Nguyễn Huệ, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
    location: { lat: 10.7744, lng: 106.7035 },
  },
  {
    placeId: "vn-hcm-thao-dien",
    name: "Thảo Điền, TP. Thủ Đức",
    address: "Xuân Thủy, Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh",
    location: { lat: 10.8038, lng: 106.7336 },
  },
  {
    placeId: "vn-hcm-phu-my-hung",
    name: "Crescent Mall - Phú Mỹ Hưng",
    address: "101 Tôn Dật Tiên, Tân Phú, Quận 7, TP. Hồ Chí Minh",
    location: { lat: 10.7289, lng: 106.7186 },
  },
  {
    placeId: "vn-hn-hoan-kiem",
    name: "Hồ Hoàn Kiếm",
    address: "Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội",
    location: { lat: 21.0285, lng: 105.8542 },
  },
  {
    placeId: "vn-hn-keangnam",
    name: "Keangnam Hanoi Landmark Tower",
    address: "Phạm Hùng, Mễ Trì, Nam Từ Liêm, Hà Nội",
    location: { lat: 21.0169, lng: 105.7839 },
  },
  {
    placeId: "vn-hn-noi-bai",
    name: "Sân bay Quốc tế Nội Bài",
    address: "Phú Minh, Sóc Sơn, Hà Nội",
    location: { lat: 21.2187, lng: 105.8042 },
  },
  {
    placeId: "vn-hn-cau-giay",
    name: "Công viên Cầu Giấy",
    address: "Thành Thái, Dịch Vọng, Cầu Giấy, Hà Nội",
    location: { lat: 21.0289, lng: 105.7905 },
  },
];
