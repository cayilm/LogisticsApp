import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { DataTable, ErrorMsg, PageHeader, money } from '../components/ui';

interface Summary {
  totalOrders: number;
  pending: number;
  inShipment: number;
  delivered: number;
  totalShipments: number;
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
interface ProductSale {
  productId: string;
  productName: string;
  soldQuantity: number;
  revenue: number;
}

export default function Dashboard() {
  const [revealCiro, setRevealCiro] = useState(false);
  const [productSearch, setProductSearch] = useState('');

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
  const productSales = useQuery({
    queryKey: ['stats', 'product-sales'],
    queryFn: async () =>
      (await api.get<ProductSale[]>('/stats/product-sales')).data,
  });

  const s = summary.data;
  const filteredProducts = productSales.data?.filter((p) =>
    p.productName.toLocaleLowerCase('tr').includes(productSearch.toLocaleLowerCase('tr')),
  );

  return (
    <>
      <PageHeader title="Genel Özet" sub="Operasyon panosu" />
      <div className="content">
        <ErrorMsg error={summary.error} />
        <div className="stat-grid">
          <Stat ico="📦" val={s?.totalOrders ?? '—'} lbl="Toplam Sipariş" />
          <div className="stat">
            <span className="ico">💰</span>
            <div className="val" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {s ? (revealCiro ? money(s.revenue) : '••••••') : '—'}
              <button
                className="ghost sm"
                title={revealCiro ? 'Gizle' : 'Göster'}
                onClick={() => setRevealCiro((v) => !v)}
                style={{ fontSize: 16, padding: 2 }}
              >
                {revealCiro ? '🙈' : '👁️'}
              </button>
            </div>
            <div className="lbl">Ciro (Teslim Edilen)</div>
          </div>
          <Stat ico="🚚" val={s?.totalShipments ?? '—'} lbl="Toplam Sevkiyat" />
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

        <div className="field-row" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
          <div>
            <div className="row" style={{ marginBottom: 12 }}>
              <h3>Ürün Satış İstatistiği</h3>
            </div>
            <div className="toolbar" style={{ marginBottom: 12 }}>
              <input
                className="search"
                placeholder="Ürün adına göre ara…"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>
            <DataTable
              rows={filteredProducts}
              loading={productSales.isLoading}
              rowKey={(r) => r.productId}
              empty="Satış verisi yok."
              pageSize={10}
              columns={[
                {
                  header: 'Ürün',
                  cell: (r) => r.productName,
                  sortValue: (r) => r.productName.toLocaleLowerCase('tr'),
                },
                {
                  header: 'Satılan Adet',
                  align: 'right',
                  cell: (r) => `${r.soldQuantity}`,
                  sortValue: (r) => r.soldQuantity,
                },
                {
                  header: 'Ciro',
                  align: 'right',
                  cell: (r) => money(r.revenue),
                  sortValue: (r) => r.revenue,
                },
              ]}
            />
          </div>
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
