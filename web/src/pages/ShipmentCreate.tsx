import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { Courier, Order } from '../lib/types';
import { ErrorMsg, PageHeader, dateTr } from '../components/ui';

export default function ShipmentCreate() {
  const nav = useNavigate();
  const [courierId, setCourierId] = useState('');
  const [shipmentDate, setShipmentDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [available, setAvailable] = useState<Order[]>([]);
  const [selected, setSelected] = useState<string[]>([]);

  const couriers = useQuery({
    queryKey: ['couriers'],
    queryFn: async () =>
      (await api.get<Paginated<Courier>>('/couriers?limit=200')).data,
  });

  const fetchOrders = useMutation({
    mutationFn: async () =>
      (await api.get<Order[]>(`/shipments/available-orders?start=${start}&end=${end}`))
        .data,
    onSuccess: (data) => {
      setAvailable(data);
      setSelected([]);
    },
  });

  const toggle = (orderId: string) =>
    setSelected((prev) =>
      prev.includes(orderId) ? prev.filter((x) => x !== orderId) : [...prev, orderId],
    );

  const create = useMutation({
    mutationFn: () =>
      api.post('/shipments', {
        courierId,
        shipmentDate,
        dateRangeStart: start,
        dateRangeEnd: end,
        note: note || undefined,
        orders: selected.map((orderId, i) => ({ orderId, sequence: i + 1 })),
      }),
    onSuccess: (res) => nav(`/shipments/${res.data.id}`),
  });

  return (
    <>
      <PageHeader
        title="Yeni Sevkiyat"
        sub="Kurye ata, siparişleri getir ve rotayı sırala"
        actions={
          <button className="secondary" onClick={() => nav('/shipments')}>
            ← Vazgeç
          </button>
        }
      />
      <div className="content">
        <div className="card">
          <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
            <div>
              <label>Kurye *</label>
              <select value={courierId} onChange={(e) => setCourierId(e.target.value)}>
                <option value="">— Seçiniz —</option>
                {couriers.data?.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Sevkiyat Günü *</label>
              <input
                type="date"
                value={shipmentDate}
                onChange={(e) => setShipmentDate(e.target.value)}
              />
            </div>
            <div>
              <label>Sipariş Aralığı (Baş.) *</label>
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <label>Sipariş Aralığı (Bit.) *</label>
              <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <label>Not (opsiyonel)</label>
          <textarea
            placeholder="Sevkiyata dair not…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            className="secondary"
            style={{ marginTop: 12 }}
            disabled={!start || !end || fetchOrders.isPending}
            onClick={() => fetchOrders.mutate()}
          >
            Bekleyen Siparişleri Getir
          </button>
          <ErrorMsg error={fetchOrders.error} />
        </div>

        {available.length > 0 && (
          <div className="card">
            <h3>Durak Seçimi & Rota Sırası</h3>
            <p className="muted" style={{ marginBottom: 12 }}>
              Müşterileri sırayla tıklayarak rota sırasını (1-2-3…) oluşturun.
            </p>
            <div className="pill-list">
              {available.map((o) => {
                const idx = selected.indexOf(o.id);
                const hasLoc = o.customer.mapsUrl || o.customer.latitude;
                return (
                  <div
                    key={o.id}
                    className={`selectable ${idx >= 0 ? 'on' : ''}`}
                    onClick={() => toggle(o.id)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {idx >= 0 && <span className="seq-badge">{idx + 1}</span>}
                      <span>
                        <strong>{o.customer.name}</strong>
                        <span className="muted">
                          {' '}
                          · {dateTr(o.orderDate)} · {o.items.length} kalem
                          {!hasLoc && ' · ⚠ konum yok'}
                        </span>
                      </span>
                    </span>
                    <input type="checkbox" readOnly checked={idx >= 0} style={{ width: 18 }} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {available.length === 0 && fetchOrders.isSuccess && (
          <p className="muted">Bu aralıkta bekleyen sipariş bulunamadı.</p>
        )}

        <ErrorMsg error={create.error} />
        <button
          disabled={!courierId || selected.length === 0 || create.isPending}
          onClick={() => create.mutate()}
        >
          Sevkiyatı Oluştur ({selected.length} durak)
        </button>
      </div>
    </>
  );
}
