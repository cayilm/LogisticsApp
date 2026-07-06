import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { Shipment } from '../lib/types';
import { useStickyState } from '../lib/useStickyState';
import {
  DataTable,
  ErrorMsg,
  PageHeader,
  StatusBadge,
  dateTr,
} from '../components/ui';

export function shipmentTitle(s: {
  shipmentDate: string;
  courier: { fullName: string };
}) {
  return `${dateTr(s.shipmentDate)} — ${s.courier.fullName}`;
}

export default function Shipments() {
  const nav = useNavigate();
  const [status, setStatus] = useStickyState('shipments.status', '');
  const [start, setStart] = useStickyState('shipments.start', '');
  const [end, setEnd] = useStickyState('shipments.end', '');

  const list = useQuery({
    queryKey: ['shipments'],
    queryFn: async () =>
      (await api.get<Paginated<Shipment>>('/shipments?limit=500')).data,
  });

  const filtered = list.data?.data.filter((s) => {
    if (status && s.status !== status) return false;
    const d = s.shipmentDate.slice(0, 10);
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });
  const hasFilter = status || start || end;

  return (
    <>
      <PageHeader
        title="Sevkiyatlar"
        sub="Teslimat planlama ve takip"
        actions={<button onClick={() => nav('/shipments/new')}>+ Yeni Sevkiyat</button>}
      />
      <div className="content">
        <ErrorMsg error={list.error} />
        <div className="toolbar">
          <select style={{ maxWidth: 200 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tüm Durumlar</option>
            <option value="DRAFT">Taslak</option>
            <option value="REPORT_CREATED">Rapor Oluşturuldu</option>
            <option value="STARTED">Sevkiyat Başladı</option>
            <option value="COMPLETED">Teslim Edildi</option>
          </select>
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            title="Sevkiyat günü (baş.)"
          />
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            title="Sevkiyat günü (bit.)"
          />
          {hasFilter && (
            <button
              className="ghost sm"
              onClick={() => {
                setStatus('');
                setStart('');
                setEnd('');
              }}
            >
              Filtreleri Temizle
            </button>
          )}
        </div>
        <DataTable
          rows={filtered}
          loading={list.isLoading}
          rowKey={(s) => s.id}
          empty="Henüz sevkiyat yok."
          pageSize={30}
          onRowClick={(s) => nav(`/shipments/${s.id}`)}
          columns={[
            {
              header: 'Sevkiyat',
              cell: (s) => <strong>{shipmentTitle(s)}</strong>,
              sortValue: (s) => s.shipmentDate,
            },
            {
              header: 'Sipariş Aralığı',
              cell: (s) => (
                <span className="muted">
                  {dateTr(s.dateRangeStart)} – {dateTr(s.dateRangeEnd)}
                </span>
              ),
              sortValue: (s) => s.dateRangeStart,
            },
            {
              header: 'Durak',
              cell: (s) => `${s._count?.orders ?? s.orders?.length ?? 0}`,
              sortValue: (s) => s._count?.orders ?? s.orders?.length ?? 0,
            },
            {
              header: 'Durum',
              cell: (s) => <StatusBadge status={s.status} />,
              sortValue: (s) => s.status,
            },
          ]}
        />
      </div>
    </>
  );
}
