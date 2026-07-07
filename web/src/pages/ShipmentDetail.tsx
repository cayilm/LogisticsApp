import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { Courier, Shipment } from '../lib/types';
import {
  ErrorMsg,
  Modal,
  PageHeader,
  StatusBadge,
  dateTr,
  money,
} from '../components/ui';
import { shipmentTitle } from './Shipments';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api/v1';

export default function ShipmentDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['shipment', id] });
  const [deliverMode, setDeliverMode] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const shipment = useQuery({
    queryKey: ['shipment', id],
    queryFn: async () => (await api.get<Shipment>(`/shipments/${id}`)).data,
  });

  const post = (path: string) =>
    useMutation({
      mutationFn: () => api.post(`/shipments/${id}/${path}`),
      onSuccess: invalidate,
    });
  const route = post('route');
  const report = post('report');
  const unreport = post('unreport');
  const start = post('start');
  const del = useMutation({
    mutationFn: () => api.delete(`/shipments/${id}`),
    onSuccess: () => nav('/shipments'),
  });

  const s = shipment.data;
  const completed = s?.status === 'COMPLETED';

  return (
    <>
      <PageHeader
        title={s ? shipmentTitle(s) : 'Sevkiyat Detayı'}
        sub={s ? `${dateTr(s.dateRangeStart)} – ${dateTr(s.dateRangeEnd)} arası siparişler` : undefined}
        actions={
          <>
            {s?.status === 'DRAFT' && (
              <button className="secondary" onClick={() => setEditMode(true)}>
                Siparişleri / Rotayı Düzenle
              </button>
            )}
            <button className="secondary" onClick={() => nav(-1)}>
              ← Geri
            </button>
          </>
        }
      />
      <div className="content">
        <ErrorMsg error={shipment.error} />
        {s && (
          <div className="field-row" style={{ gridTemplateColumns: '1.5fr 1fr', alignItems: 'start' }}>
            <div className="card">
              <div className="row">
                <h3>Duraklar & Rota Sırası</h3>
                <StatusBadge status={s.status} />
              </div>
              <div className="muted" style={{ marginTop: 4 }}>
                Toplam Sipariş: <strong>{s.orders.length}</strong> · Toplam Adet:{' '}
                <strong>
                  {s.orders.reduce(
                    (sum, so) =>
                      sum + so.order.items.reduce((a, it) => a + it.quantity, 0),
                    0,
                  )}
                </strong>{' '}
                · Toplam Ücret:{' '}
                <strong>
                  {money(
                    s.orders.reduce((sum, so) => {
                      const sub = so.order.items.reduce(
                        (a, it) => a + it.quantity * Number(it.unitPrice),
                        0,
                      );
                      return sum + sub * (1 + Number(so.order.vatRate) / 100);
                    }, 0),
                  )}
                </strong>
              </div>
              {s.note && (
                <div style={{ marginTop: 8 }} className="totals">
                  <strong>Not:</strong> {s.note}
                </div>
              )}
              <div className="pill-list" style={{ marginTop: 10 }}>
                {s.orders.map((so) => (
                  <div
                    key={so.id}
                    className="selectable"
                    onClick={() => nav(`/orders/${so.orderId}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="seq-badge">{so.sequence}</span>
                      <span>
                        <strong>{so.order.customer.name}</strong>
                        <span className="muted"> · {so.order.items.length} kalem</span>
                      </span>
                    </span>
                    {(so.order.customer.mapsUrl ||
                      (so.order.customer.latitude && so.order.customer.longitude)) && (
                      <a
                        href={
                          so.order.customer.mapsUrl ||
                          `https://www.google.com/maps/search/?api=1&query=${so.order.customer.latitude},${so.order.customer.longitude}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        📍 Konum
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="card">
                <h3>Rota & Belgeler</h3>
                <button
                  className="secondary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => route.mutate()}
                  disabled={route.isPending}
                >
                  🗺️ Rota Linki Oluştur
                </button>
                {s.routeUrl && (
                  <p style={{ marginTop: 8 }}>
                    <a href={s.routeUrl} target="_blank" rel="noreferrer">
                      Google Maps Rotasını Aç / Paylaş
                    </a>
                  </p>
                )}
                <a
                  href={`${API_BASE}/shipments/${id}/export.pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <button
                    className="secondary"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
                  >
                    📄 Sevkiyat Listesi PDF
                  </button>
                </a>
                <ErrorMsg error={route.error} />
              </div>

              <div className="card">
                <h3>Durum İşlemleri</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {s.status === 'DRAFT' && (
                    <>
                      <button onClick={() => report.mutate()} disabled={report.isPending}>
                        Sevkiyat Raporu Oluştur
                      </button>
                      <button
                        className="danger"
                        onClick={() => confirm('Sevkiyat silinsin mi?') && del.mutate()}
                      >
                        Sevkiyatı Sil
                      </button>
                    </>
                  )}
                  {s.status === 'REPORT_CREATED' && (
                    <>
                      <button onClick={() => start.mutate()} disabled={start.isPending}>
                        Sevkiyatı Başlat (kilitler)
                      </button>
                      <button className="secondary" onClick={() => setDeliverMode(true)}>
                        Teslim Edildi Olarak İşaretle
                      </button>
                      <button className="ghost" onClick={() => unreport.mutate()}>
                        Raporu Geri Al (siparişler Beklemede'ye döner)
                      </button>
                    </>
                  )}
                  {s.status === 'STARTED' && (
                    <>
                      <p className="muted">Sevkiyat başladı; düzenlenemez.</p>
                      <button className="secondary" onClick={() => setDeliverMode(true)}>
                        Teslim Edildi Olarak İşaretle
                      </button>
                    </>
                  )}
                  {completed && (
                    <p className="muted">
                      ✅ Sevkiyat teslim edildi ve kapatıldı. Tüm siparişler "Teslim
                      Edildi" olarak işaretlendi.
                    </p>
                  )}
                </div>
                <ErrorMsg error={report.error || start.error || unreport.error || del.error} />
              </div>
            </div>
          </div>
        )}
      </div>

      {deliverMode && s && (
        <DeliverModal
          shipment={s}
          onClose={() => setDeliverMode(false)}
          onDone={() => {
            setDeliverMode(false);
            invalidate();
          }}
        />
      )}
      {editMode && s && (
        <EditShipmentModal
          shipment={s}
          onClose={() => setEditMode(false)}
          onSaved={() => {
            setEditMode(false);
            invalidate();
          }}
        />
      )}
    </>
  );
}

function DeliverModal({
  shipment,
  onClose,
  onDone,
}: {
  shipment: Shipment;
  onClose: () => void;
  onDone: () => void;
}) {
  const allItems = shipment.orders.flatMap((so) =>
    so.order.items.map((it) => ({
      customerName: so.order.customer.name,
      productName: it.product.name,
      quantity: it.quantity,
      itemId: it.id,
    })),
  );
  const [rows, setRows] = useState(
    allItems.map((it) => ({ itemId: it.itemId, returnedQuantity: 0, feedbackNote: '' })),
  );
  const deliver = useMutation({
    mutationFn: () => api.post(`/shipments/${shipment.id}/deliver`, { feedback: rows }),
    onSuccess: onDone,
  });

  return (
    <Modal
      wide
      title="Teslimat Geri Bildirimi"
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button disabled={deliver.isPending} onClick={() => deliver.mutate()}>
            Onayla ve Teslim Et
          </button>
        </>
      }
    >
      <p className="muted">
        İade/eksik adet ve notları girin. Onaylayınca tüm siparişler "Teslim Edildi" olur.
      </p>
      {allItems.map((it, i) => (
        <div key={it.itemId} style={{ marginBottom: 12 }}>
          <div className="muted" style={{ marginBottom: 4 }}>
            <strong>{it.customerName}</strong> · {it.productName} · gönderilen: {it.quantity}
          </div>
          <div className="field-row">
            <input
              type="number"
              min={0}
              placeholder="İade/eksik adet"
              value={rows[i].returnedQuantity}
              onChange={(e) => {
                const c = [...rows];
                c[i] = { ...c[i], returnedQuantity: Number(e.target.value) };
                setRows(c);
              }}
            />
            <input
              placeholder="Not (örn. 2 tanesi döküldü)"
              value={rows[i].feedbackNote}
              onChange={(e) => {
                const c = [...rows];
                c[i] = { ...c[i], feedbackNote: e.target.value };
                setRows(c);
              }}
            />
          </div>
        </div>
      ))}
      <ErrorMsg error={deliver.error} />
    </Modal>
  );
}

function EditShipmentModal({
  shipment,
  onClose,
  onSaved,
}: {
  shipment: Shipment;
  onClose: () => void;
  onSaved: () => void;
}) {
  const couriers = useQuery({
    queryKey: ['couriers'],
    queryFn: async () =>
      (await api.get<Paginated<Courier>>('/couriers?limit=200')).data,
  });
  const [courierId, setCourierId] = useState(shipment.courierId);
  const [shipmentDate, setShipmentDate] = useState(shipment.shipmentDate.slice(0, 10));
  const [start, setStart] = useState(shipment.dateRangeStart.slice(0, 10));
  const [end, setEnd] = useState(shipment.dateRangeEnd.slice(0, 10));
  const [note, setNote] = useState(shipment.note ?? '');
  // Durak sırası düzenlenebilir (ekle / çıkar / yukarı-aşağı)
  const [stops, setStops] = useState(
    [...shipment.orders]
      .sort((a, b) => a.sequence - b.sequence)
      .map((so) => ({ orderId: so.orderId, name: so.order.customer.name })),
  );

  // Eklenebilecek bekleyen siparişler (tarih aralığına göre).
  const available = useQuery({
    queryKey: ['available-orders', start, end],
    enabled: !!start && !!end,
    queryFn: async () =>
      (
        await api.get<
          { id: string; customer: { name: string }; items: unknown[]; orderDate: string }[]
        >(`/shipments/available-orders?start=${start}&end=${end}`)
      ).data,
  });
  const addable = available.data?.filter(
    (o) => !stops.some((s) => s.orderId === o.id),
  );

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= stops.length) return;
    const c = [...stops];
    [c[i], c[j]] = [c[j], c[i]];
    setStops(c);
  };

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/shipments/${shipment.id}`, {
        courierId,
        shipmentDate,
        dateRangeStart: start,
        dateRangeEnd: end,
        note: note || undefined,
        orders: stops.map((s, i) => ({ orderId: s.orderId, sequence: i + 1 })),
      }),
    onSuccess: onSaved,
  });

  return (
    <Modal
      title="Sevkiyatı Düzenle"
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button
            disabled={!courierId || stops.length === 0 || save.isPending}
            onClick={() => save.mutate()}
          >
            Kaydet
          </button>
        </>
      }
    >
      <label>Kurye *</label>
      <select value={courierId} onChange={(e) => setCourierId(e.target.value)}>
        {couriers.data?.data.map((c) => (
          <option key={c.id} value={c.id}>
            {c.fullName}
          </option>
        ))}
      </select>
      <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <div>
          <label>Sevkiyat Günü *</label>
          <input type="date" value={shipmentDate} onChange={(e) => setShipmentDate(e.target.value)} />
        </div>
        <div>
          <label>Aralık (Baş.)</label>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div>
          <label>Aralık (Bit.)</label>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>

      <label>Not (opsiyonel)</label>
      <textarea
        placeholder="Sevkiyata dair not…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <label>Durak Sırası ({stops.length} sipariş)</label>
      <div className="pill-list">
        {stops.map((st, i) => (
          <div className="selectable" key={st.orderId}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="seq-badge">{i + 1}</span>
              {st.name}
            </span>
            <span style={{ display: 'flex', gap: 4 }}>
              <button className="ghost sm" onClick={() => move(i, -1)}>↑</button>
              <button className="ghost sm" onClick={() => move(i, 1)}>↓</button>
              <button
                className="danger sm"
                onClick={() => setStops(stops.filter((_, x) => x !== i))}
              >
                Çıkar
              </button>
            </span>
          </div>
        ))}
        {stops.length === 0 && <p className="muted">Durak yok. Aşağıdan sipariş ekleyin.</p>}
      </div>

      <label>Sipariş Ekle (aralıktaki bekleyen siparişler)</label>
      {available.isLoading && <p className="muted">Yükleniyor…</p>}
      {addable && addable.length === 0 && (
        <p className="muted">Eklenebilecek bekleyen sipariş yok.</p>
      )}
      <div className="pill-list">
        {addable?.map((o) => (
          <div
            className="selectable"
            key={o.id}
            style={{ cursor: 'pointer' }}
            onClick={() => setStops([...stops, { orderId: o.id, name: o.customer.name }])}
          >
            <span>
              <strong>{o.customer.name}</strong>
              <span className="muted"> · {o.items.length} kalem</span>
            </span>
            <span className="badge PENDING">+ Ekle</span>
          </div>
        ))}
      </div>
      <ErrorMsg error={save.error} />
    </Modal>
  );
}
