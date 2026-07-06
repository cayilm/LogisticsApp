import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { Customer, Order, Product } from '../lib/types';
import { useStickyState } from '../lib/useStickyState';
import {
  DataTable,
  ErrorMsg,
  Modal,
  PageHeader,
  SearchSelect,
  StatusBadge,
  dateTr,
  money,
} from '../components/ui';

function orderTotal(o: Order): number {
  const sub = o.items.reduce(
    (s, it) => s + it.quantity * Number(it.product.price),
    0,
  );
  return sub * (1 + Number(o.vatRate) / 100);
}

export default function Orders() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [editing, setEditing] = useState<Order | null | undefined>(undefined);
  const [status, setStatus] = useStickyState('orders.status', '');
  const [customerId, setCustomerId] = useStickyState('orders.customerId', '');
  const [start, setStart] = useStickyState('orders.start', '');
  const [end, setEnd] = useStickyState('orders.end', '');
  const [search, setSearch] = useStickyState('orders.search', '');

  const customers = useQuery({
    queryKey: ['customers'],
    queryFn: async () =>
      (await api.get<Paginated<Customer>>('/customers?limit=500')).data,
  });

  const list = useQuery({
    queryKey: ['orders'],
    queryFn: async () =>
      (await api.get<Paginated<Order>>('/orders?limit=500')).data,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/orders/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  });

  const filtered = list.data?.data.filter((o) => {
    if (status && o.status !== status) return false;
    if (customerId && o.customerId !== customerId) return false;
    if (
      search &&
      !o.customer.name.toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr'))
    )
      return false;
    const d = o.orderDate.slice(0, 10);
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });

  const resetFilters = () => {
    setStatus('');
    setCustomerId('');
    setStart('');
    setEnd('');
    setSearch('');
  };
  const hasFilter = status || customerId || start || end || search;

  return (
    <>
      <PageHeader
        title="Siparişler"
        sub="Sipariş yönetimi"
        actions={<button onClick={() => setEditing(null)}>+ Yeni Sipariş</button>}
      />
      <div className="content">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Müşteri adına göre ara…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select style={{ maxWidth: 180 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tüm Durumlar</option>
            <option value="PENDING">Beklemede</option>
            <option value="IN_SHIPMENT">Sevkiyatta</option>
            <option value="DELIVERED">Teslim Edildi</option>
          </select>
          <select style={{ maxWidth: 220 }} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Tüm Müşteriler</option>
            {customers.data?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            title="Başlangıç tarihi"
          />
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            title="Bitiş tarihi"
          />
          {hasFilter && (
            <button className="ghost sm" onClick={resetFilters}>
              Filtreleri Temizle
            </button>
          )}
        </div>
        <DataTable
          rows={filtered}
          loading={list.isLoading}
          rowKey={(o) => o.id}
          empty="Sipariş yok."
          pageSize={30}
          onRowClick={(o) => nav(`/orders/${o.id}`)}
          columns={[
            {
              header: 'Müşteri',
              cell: (o) => <strong>{o.customer.name}</strong>,
              sortValue: (o) => o.customer.name.toLocaleLowerCase('tr'),
            },
            {
              header: 'Tarih',
              cell: (o) => dateTr(o.orderDate),
              sortValue: (o) => o.orderDate,
            },
            {
              header: 'Kalem',
              cell: (o) => `${o.items.length}`,
              sortValue: (o) => o.items.length,
            },
            {
              header: 'Tutar',
              cell: (o) => money(orderTotal(o)),
              sortValue: (o) => orderTotal(o),
            },
            {
              header: 'Durum',
              cell: (o) => <StatusBadge status={o.status} />,
              sortValue: (o) => o.status,
            },
            {
              header: '',
              align: 'right',
              cell: (o) => (
                <>
                  <button
                    className="secondary sm"
                    disabled={o.status === 'IN_SHIPMENT'}
                    title={o.status === 'IN_SHIPMENT' ? 'Sevkiyattaki sipariş düzenlenemez' : ''}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(o);
                    }}
                  >
                    Düzenle
                  </button>{' '}
                  <button
                    className="danger sm"
                    disabled={o.status === 'IN_SHIPMENT'}
                    onClick={(e) => {
                      e.stopPropagation();
                      confirm('Sipariş silinsin mi?') && del.mutate(o.id);
                    }}
                  >
                    Sil
                  </button>
                </>
              ),
            },
          ]}
        />
      </div>

      {editing !== undefined && (
        <OrderModal
          order={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            qc.invalidateQueries({ queryKey: ['orders'] });
          }}
        />
      )}
    </>
  );
}

interface ItemRow {
  productId: string;
  quantity: number;
}

function OrderModal({
  order,
  onClose,
  onSaved,
}: {
  order: Order | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const customers = useQuery({
    queryKey: ['customers'],
    queryFn: async () =>
      (await api.get<Paginated<Customer>>('/customers?limit=200')).data,
  });
  const products = useQuery({
    queryKey: ['products'],
    queryFn: async () =>
      (await api.get<Paginated<Product>>('/products?limit=200')).data,
  });

  const [customerId, setCustomerId] = useState(order?.customerId ?? '');
  const [orderDate, setOrderDate] = useState(
    order?.orderDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
  );
  const [vatRate, setVatRate] = useState(order?.vatRate ?? '20');
  const [items, setItems] = useState<ItemRow[]>(
    order?.items.map((it) => ({ productId: it.productId, quantity: it.quantity })) ?? [
      { productId: '', quantity: 1 },
    ],
  );

  const prodPrice = (id: string) =>
    Number(products.data?.data.find((p) => p.id === id)?.price ?? 0);
  const subtotal = items.reduce((s, it) => s + it.quantity * prodPrice(it.productId), 0);
  const total = subtotal * (1 + Number(vatRate) / 100);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        customerId,
        orderDate,
        vatRate: Number(vatRate),
        items: items.filter((i) => i.productId),
      };
      return order
        ? api.patch(`/orders/${order.id}`, payload)
        : api.post('/orders', payload);
    },
    onSuccess: onSaved,
  });

  const valid = customerId && items.some((i) => i.productId && i.quantity > 0);

  return (
    <Modal
      wide
      title={order ? 'Siparişi Düzenle' : 'Yeni Sipariş'}
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            Kaydet
          </button>
        </>
      }
    >
      <div className="field-row" style={{ gridTemplateColumns: '2fr 1fr 1fr' }}>
        <div>
          <label>Müşteri *</label>
          <SearchSelect
            placeholder="Müşteri ara…"
            value={customerId}
            onChange={setCustomerId}
            options={
              customers.data?.data.map((c) => ({ value: c.id, label: c.name })) ?? []
            }
          />
        </div>
        <div>
          <label>Sipariş Tarihi *</label>
          <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
        </div>
        <div>
          <label>KDV (%)</label>
          <input
            type="number"
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
          />
        </div>
      </div>

      <label>Kalemler</label>
      {items.map((it, i) => (
        <div className="item-row" key={i}>
          <select
            value={it.productId}
            onChange={(e) => {
              const c = [...items];
              c[i] = { ...c[i], productId: e.target.value };
              setItems(c);
            }}
          >
            <option value="">Ürün seçin</option>
            {products.data?.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {money(Number(p.price))}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={it.quantity === 0 ? '' : it.quantity}
            onChange={(e) => {
              const raw = e.target.value;
              const c = [...items];
              c[i] = { ...c[i], quantity: raw === '' ? 0 : Number(raw) };
              setItems(c);
            }}
          />
          <button className="ghost" onClick={() => setItems(items.filter((_, x) => x !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button
        className="secondary sm"
        onClick={() => setItems([...items, { productId: '', quantity: 1 }])}
      >
        + Kalem Ekle
      </button>

      <div className="totals">
        <div className="row">
          <span className="muted">Ara Toplam</span>
          <span>{money(subtotal)}</span>
        </div>
        <div className="row">
          <span className="muted">KDV (%{vatRate})</span>
          <span>{money(subtotal * (Number(vatRate) / 100))}</span>
        </div>
        <div className="row">
          <strong>Genel Toplam</strong>
          <strong>{money(total)}</strong>
        </div>
      </div>
      <ErrorMsg error={save.error} />
    </Modal>
  );
}
