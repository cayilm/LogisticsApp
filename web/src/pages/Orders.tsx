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
  // Sipariş anındaki birim fiyatı (unitPrice) kullan — ürün fiyatı sonradan değişse de sabit.
  const sub = o.items.reduce(
    (s, it) => s + it.quantity * Number(it.unitPrice),
    0,
  );
  return sub * (1 + Number(o.vatRate) / 100);
}

const PAGE_SIZE = 30;

export default function Orders() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [editing, setEditing] = useState<Order | null | undefined>(undefined);
  const [status, setStatus] = useStickyState('orders.status', '');
  const [customerId, setCustomerId] = useStickyState('orders.customerId', '');
  const [start, setStart] = useStickyState('orders.start', '');
  const [end, setEnd] = useStickyState('orders.end', '');
  const [search, setSearch] = useStickyState('orders.search', '');
  const [page, setPage] = useStickyState('orders.page', 1);
  const [sortBy, setSortBy] = useStickyState('orders.sortBy', 'created');
  const [sortDir, setSortDir] = useStickyState<'asc' | 'desc'>('orders.sortDir', 'desc');

  const customers = useQuery({
    queryKey: ['customers'],
    queryFn: async () =>
      (await api.get<Paginated<Customer>>('/customers?limit=500')).data,
  });

  // Sunucu taraflı: filtre/sıralama/sayfa parametreleri sorguya girer → yeni sipariş her zaman görünür.
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    sortBy,
    sortDir,
  });
  if (status) params.set('status', status);
  if (customerId) params.set('customerId', customerId);
  if (search) params.set('q', search);
  if (start) params.set('start', start);
  if (end) params.set('end', end);

  const list = useQuery({
    queryKey: ['orders', params.toString()],
    queryFn: async () =>
      (await api.get<Paginated<Order>>(`/orders?${params.toString()}`)).data,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/orders/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  });

  const onSort = (key: string) => {
    if (sortBy === key) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortBy(key);
      setSortDir('asc');
    }
    setPage(1);
  };
  const resetFilters = () => {
    setStatus('');
    setCustomerId('');
    setStart('');
    setEnd('');
    setSearch('');
    setPage(1);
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            style={{ maxWidth: 180 }}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tüm Durumlar</option>
            <option value="PENDING">Beklemede</option>
            <option value="IN_SHIPMENT">Sevkiyatta</option>
            <option value="DELIVERED">Teslim Edildi</option>
          </select>
          <select
            style={{ maxWidth: 220 }}
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setPage(1);
            }}
          >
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
            onChange={(e) => {
              setStart(e.target.value);
              setPage(1);
            }}
            title="Başlangıç tarihi"
          />
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setPage(1);
            }}
            title="Bitiş tarihi"
          />
          {hasFilter && (
            <button className="ghost sm" onClick={resetFilters}>
              Filtreleri Temizle
            </button>
          )}
        </div>
        <DataTable
          rows={list.data?.data}
          loading={list.isLoading}
          rowKey={(o) => o.id}
          empty="Sipariş yok."
          manual={{
            total: list.data?.meta.total ?? 0,
            page,
            pageSize: PAGE_SIZE,
            onPage: setPage,
            sortKey: sortBy,
            sortDir,
            onSort,
          }}
          onRowClick={(o) => nav(`/orders/${o.id}`)}
          columns={[
            {
              header: 'Müşteri',
              cell: (o) => <strong>{o.customer.name}</strong>,
              sortKey: 'customer',
            },
            {
              header: 'Tarih',
              cell: (o) => dateTr(o.orderDate),
              sortKey: 'orderDate',
            },
            {
              header: 'Kalem',
              cell: (o) => `${o.items.length}`,
            },
            {
              header: 'Tutar',
              cell: (o) => money(orderTotal(o)),
            },
            {
              header: 'Durum',
              cell: (o) => <StatusBadge status={o.status} />,
              sortKey: 'status',
            },
            {
              header: '',
              align: 'right',
              cell: (o) => (
                <>
                  <button
                    className="secondary sm"
                    disabled={o.status !== 'PENDING'}
                    title={
                      o.status === 'IN_SHIPMENT'
                        ? 'Sevkiyattaki sipariş düzenlenemez'
                        : o.status === 'DELIVERED'
                        ? 'Teslim edilen sipariş düzenlenemez (fire için detay ekranını kullanın)'
                        : ''
                    }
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
                    title={o.status === 'IN_SHIPMENT' ? 'Sevkiyattaki sipariş silinemez' : ''}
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
          onSaved={(created) => {
            setEditing(undefined);
            // Yeni sipariş: en son eklenen üstte olduğundan 1. sayfaya dön.
            if (created) {
              setSortBy('created');
              setSortDir('desc');
              setPage(1);
            }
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
  onSaved: (created: boolean) => void;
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
    onSuccess: () => onSaved(!order),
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
