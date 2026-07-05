import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import {
  DataTable,
  ErrorMsg,
  PageHeader,
  money,
} from '../components/ui';

interface Summary {
  totalOrders: number;
  pending: number;
  inShipment: number;
  delivered: number;
  activeShipments: number;
  totalCustomers: number;
  totalCouriers: number;
  revenue: number;
}
interface Quality {
  totalQuantity: number;
  returnedQuantity: number;
  returnRate: number;
}
interface TopCustomer {
  customerId: string;
  customerName: string;
  orderCount: number;
}
interface CourierPerf {
  courierId: string;
  courierName: string;
  deliveredOrders: number;
  shipments: number;
}

export default function Dashboard() {
  const summary = useQuery({
    queryKey: ['stats', 'summary'],
    queryFn: async () => (await api.get<Summary>('/stats/summary')).data,
  });
  const quality = useQuery({
    queryKey: ['stats', 'quality'],
    queryFn: async () => (await api.get<Quality>('/stats/quality')).data,
  });
  const topCustomers = useQuery({
    queryKey: ['stats', 'top-customers'],
    queryFn: async () =>
      (await api.get<TopCustomer[]>('/stats/top-customers?limit=5')).data,
  });
  const couriers = useQuery({
    queryKey: ['stats', 'courier-performance'],
    queryFn: async () =>
      (await api.get<CourierPerf[]>('/stats/courier-performance')).data,
  });

  const s = summary.data;

  return (
    <>
      <PageHeader title="Genel Özet" sub="Operasyon panosu" />
      <div className="content">
        <ErrorMsg error={summary.error} />
        <div className="stat-grid">
          <Stat ico="📦" val={s?.totalOrders ?? '—'} lbl="Toplam Sipariş" />
          <Stat ico="💰" val={s ? money(s.revenue) : '—'} lbl="Ciro (Teslim Edilen)" />
          <Stat ico="🚚" val={s?.activeShipments ?? '—'} lbl="Aktif Sevkiyat" />
          <Stat
            ico="↩️"
            val={quality.data ? `%${(quality.data.returnRate * 100).toFixed(1)}` : '—'}
            lbl="İade/Eksik Oranı"
          />
          <Stat ico="⏳" val={s?.pending ?? '—'} lbl="Beklemede" />
          <Stat ico="🛣️" val={s?.inShipment ?? '—'} lbl="Sevkiyatta" />
          <Stat ico="✅" val={s?.delivered ?? '—'} lbl="Teslim Edildi" />
          <Stat ico="🏥" val={s?.totalCustomers ?? '—'} lbl="Müşteri Sayısı" />
        </div>

        <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'start' }}>
          <div>
            <h3 style={{ marginBottom: 12 }}>En Çok Sipariş Veren Müşteriler</h3>
            <DataTable
              rows={topCustomers.data}
              rowKey={(r) => r.customerId}
              empty="Veri yok."
              columns={[
                { header: 'Müşteri', cell: (r) => r.customerName },
                { header: 'Sipariş', align: 'right', cell: (r) => `${r.orderCount}` },
              ]}
            />
          </div>
          <div>
            <h3 style={{ marginBottom: 12 }}>Kurye Performansı</h3>
            <DataTable
              rows={couriers.data}
              rowKey={(r) => r.courierId}
              empty="Veri yok."
              columns={[
                { header: 'Kurye', cell: (r) => r.courierName },
                { header: 'Sevkiyat', align: 'right', cell: (r) => `${r.shipments}` },
                { header: 'Sipariş', align: 'right', cell: (r) => `${r.deliveredOrders}` },
              ]}
            />
          </div>
        </div>
      </div>
    </>
  );
}

function Stat({ ico, val, lbl }: { ico: string; val: string | number; lbl: string }) {
  return (
    <div className="stat">
      <span className="ico">{ico}</span>
      <div className="val">{val}</div>
      <div className="lbl">{lbl}</div>
    </div>
  );
}
