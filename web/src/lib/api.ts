import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/api/v1',
});

// Türkçe hata mesajlarını backend'den olduğu gibi yüzeye çıkar.
api.interceptors.response.use(
  (r) => r,
  (error) => {
    const msg =
      error?.response?.data?.message ??
      'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
    error.uiMessage = Array.isArray(msg) ? msg.join(', ') : msg;
    return Promise.reject(error);
  },
);

// ---- Ortak tipler ----
export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export type OrderStatus = 'PENDING' | 'IN_SHIPMENT' | 'DELIVERED';
export type ShipmentStatus =
  | 'DRAFT'
  | 'REPORT_CREATED'
  | 'STARTED'
  | 'COMPLETED';

export const ORDER_STATUS_TR: Record<OrderStatus, string> = {
  PENDING: 'Beklemede',
  IN_SHIPMENT: 'Sevkiyatta',
  DELIVERED: 'Teslim Edildi',
};

export const SHIPMENT_STATUS_TR: Record<ShipmentStatus, string> = {
  DRAFT: 'Taslak',
  REPORT_CREATED: 'Rapor Oluşturuldu',
  STARTED: 'Sevkiyat Başladı',
  COMPLETED: 'Teslim Edildi',
};
