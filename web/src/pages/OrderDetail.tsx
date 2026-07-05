import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Order } from '../lib/types';
import {
  ErrorMsg,
  PageHeader,
  StatusBadge,
  dateTr,
  money,
} from '../components/ui';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api/v1';

export default function OrderDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['order', id] });

  const order = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });

  // Seçilen ama henüz yüklenmemiş dosyalar (kullanıcı "Kaydet"e basınca yüklenir).
  const [pendingNotes, setPendingNotes] = useState<File[]>([]);
  const [pendingInvoice, setPendingInvoice] = useState<File | null>(null);

  const uploadNotes = useMutation({
    mutationFn: (files: File[]) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      return api.post(`/orders/${id}/delivery-notes`, fd);
    },
    onSuccess: () => {
      setPendingNotes([]);
      invalidate();
    },
  });
  const uploadInvoice = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post(`/orders/${id}/invoice`, fd);
    },
    onSuccess: () => {
      setPendingInvoice(null);
      invalidate();
    },
  });
  const downloadInvoice = useMutation({
    mutationFn: async () => {
      const { data } = await api.get<{ url: string }>(`/orders/${id}/invoice`);
      window.open(data.url, '_blank');
    },
  });

  const o = order.data;
  const editable = o?.status !== 'IN_SHIPMENT';
  const subtotal =
    o?.items.reduce((s, it) => s + it.quantity * Number(it.product.price), 0) ?? 0;

  return (
    <>
      <PageHeader
        title={o ? `Sipariş — ${o.customer.name}` : 'Sipariş Detayı'}
        sub={o ? dateTr(o.orderDate) : undefined}
        actions={
          <button className="secondary" onClick={() => nav('/orders')}>
            ← Listeye Dön
          </button>
        }
      />
      <div className="content">
        <ErrorMsg error={order.error} />
        {o && (
          <div className="field-row" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
            <div>
              <div className="card">
                <div className="row">
                  <h3>Kalemler</h3>
                  <StatusBadge status={o.status} />
                </div>
                <table style={{ marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th>Ürün</th>
                      <th>Adet</th>
                      <th style={{ textAlign: 'right' }}>Tutar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.items.map((it) => (
                      <tr key={it.id}>
                        <td>
                          {it.product.name}
                          {it.returnedQuantity ? (
                            <span className="error"> (iade: {it.returnedQuantity})</span>
                          ) : null}
                        </td>
                        <td>{it.quantity}</td>
                        <td style={{ textAlign: 'right' }}>
                          {money(it.quantity * Number(it.product.price))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="totals">
                  <div className="row">
                    <span className="muted">Ara Toplam</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div className="row">
                    <span className="muted">KDV (%{o.vatRate})</span>
                    <span>{money(subtotal * (Number(o.vatRate) / 100))}</span>
                  </div>
                  <div className="row">
                    <strong>Genel Toplam</strong>
                    <strong>{money(subtotal * (1 + Number(o.vatRate) / 100))}</strong>
                  </div>
                </div>
              </div>

              {editable ? (
                <Feedback order={o} onSaved={invalidate} />
              ) : (
                <div className="card">
                  <p className="muted">Sevkiyata çıkmış sipariş düzenlenemez.</p>
                </div>
              )}
            </div>

            <div className="card">
              <h3>Belgeler</h3>
              <a href={`${API_BASE}/orders/${id}/document.pdf`} target="_blank" rel="noreferrer">
                <button className="secondary" style={{ width: '100%', justifyContent: 'center' }}>
                  📄 Sipariş Dökümü PDF Üret
                </button>
              </a>

              <label>Fatura PDF</label>
              {o.invoiceFileId ? (
                <button
                  className="secondary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => downloadInvoice.mutate()}
                >
                  ⬇ Fatura PDF İndir
                </button>
              ) : (
                <p className="muted">Fatura yüklenmemiş.</p>
              )}
              <input
                type="file"
                accept="application/pdf"
                style={{ marginTop: 8 }}
                onChange={(e) => setPendingInvoice(e.target.files?.[0] ?? null)}
              />
              {pendingInvoice && (
                <button
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
                  disabled={uploadInvoice.isPending}
                  onClick={() => uploadInvoice.mutate(pendingInvoice)}
                >
                  {uploadInvoice.isPending ? 'Yükleniyor…' : `Faturayı Kaydet (${pendingInvoice.name})`}
                </button>
              )}
              <ErrorMsg error={uploadInvoice.error} />

              <label>İrsaliye Fotoğrafları</label>
              {o.deliveryNotes?.length ? (
                o.deliveryNotes.map((n) => (
                  <div key={n.id} className="muted">
                    • {n.file.originalName ?? n.fileId}
                  </div>
                ))
              ) : (
                <p className="muted">Fotoğraf yok.</p>
              )}
              <input
                type="file"
                accept="image/*"
                multiple
                style={{ marginTop: 8 }}
                onChange={(e) => setPendingNotes(Array.from(e.target.files ?? []))}
              />
              {pendingNotes.length > 0 && (
                <button
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
                  disabled={uploadNotes.isPending}
                  onClick={() => uploadNotes.mutate(pendingNotes)}
                >
                  {uploadNotes.isPending
                    ? 'Yükleniyor…'
                    : `${pendingNotes.length} Fotoğrafı Yükle`}
                </button>
              )}
              <ErrorMsg error={uploadNotes.error} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Feedback({ order, onSaved }: { order: Order; onSaved: () => void }) {
  const [rows, setRows] = useState(
    order.items.map((it) => ({
      itemId: it.id,
      returnedQuantity: it.returnedQuantity ?? 0,
      feedbackNote: it.feedbackNote ?? '',
    })),
  );
  const save = useMutation({
    mutationFn: () => api.patch(`/orders/${order.id}/items-feedback`, { items: rows }),
    onSuccess: onSaved,
  });

  return (
    <div className="card">
      <h3>Teslimat Geri Bildirimi (iade / eksik)</h3>
      {order.items.map((it, i) => (
        <div key={it.id} style={{ marginBottom: 12 }}>
          <div className="muted" style={{ marginBottom: 4 }}>
            {it.product.name} · sipariş: {it.quantity}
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
      <ErrorMsg error={save.error} />
      <button disabled={save.isPending} onClick={() => save.mutate()}>
        Geri Bildirimi Kaydet
      </button>
    </div>
  );
}
