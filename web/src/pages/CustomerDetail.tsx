import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Customer, Order } from '../lib/types';
import { mapsLinkForCoords } from '../lib/maps';
import {
  DataTable,
  ErrorMsg,
  PageHeader,
  StatusBadge,
  dateTr,
} from '../components/ui';

export default function CustomerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const customer = useQuery({
    queryKey: ['customer', id],
    queryFn: async () => (await api.get<Customer>(`/customers/${id}`)).data,
  });
  const orders = useQuery({
    queryKey: ['customer', id, 'orders'],
    queryFn: async () => (await api.get<Order[]>(`/customers/${id}/orders`)).data,
  });

  const c = customer.data;
  const mapLink =
    c?.mapsUrl ||
    (c?.latitude && c?.longitude
      ? mapsLinkForCoords(c.latitude, c.longitude)
      : null);

  return (
    <>
      <PageHeader
        title={c?.name ?? 'Müşteri Detayı'}
        sub={c?.category?.name ?? 'Kategorisiz'}
        actions={
          <button className="secondary" onClick={() => nav('/customers')}>
            ← Listeye Dön
          </button>
        }
      />
      <div className="content">
        <ErrorMsg error={customer.error} />
        {c && (
          <div className="card">
            <h3>Bilgiler</h3>
            {c.addressText && <p style={{ margin: '4px 0' }}>{c.addressText}</p>}
            {mapLink ? (
              <a href={mapLink} target="_blank" rel="noreferrer">
                📍 Google Maps'te Aç
              </a>
            ) : (
              <span className="muted">Konum tanımlı değil.</span>
            )}
          </div>
        )}

        <h3 style={{ margin: '18px 0 12px' }}>Geçmiş Siparişler</h3>
        <DataTable
          rows={orders.data}
          loading={orders.isLoading}
          rowKey={(o) => o.id}
          empty="Bu müşteriye ait sipariş yok."
          onRowClick={(o) => nav(`/orders/${o.id}`)}
          columns={[
            { header: 'Tarih', cell: (o) => dateTr(o.orderDate) },
            { header: 'Kalem', cell: (o) => `${o.items.length}` },
            { header: 'Durum', cell: (o) => <StatusBadge status={o.status} /> },
          ]}
        />
      </div>
    </>
  );
}
