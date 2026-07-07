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
  money,
} from '../components/ui';

export function shipmentTitle(s: {
  shipmentDate: string;
  courier: { fullName: string };
}) {
  return `${dateTr(s.shipmentDate)} — ${s.courier.fullName}`;
}

const PAGE_SIZE = 30;

export default function Shipments() {
  const nav = useNavigate();
  const [status, setStatus] = useStickyState('shipments.status', '');
  const [start, setStart] = useStickyState('shipments.start', '');
  const [end, setEnd] = useStickyState('shipments.end', '');
  const [search, setSearch] = useStickyState('shipments.search', '');
  const [page, setPage] = useStickyState('shipments.page', 1);
  const [sortBy, setSortBy] = useStickyState('shipments.sortBy', 'shipmentDate');
  const [sortDir, setSortDir] = useStickyState<'asc' | 'desc'>('shipments.sortDir', 'desc');

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    sortBy,
    sortDir,
  });
  if (status) params.set('status', status);
  if (search) params.set('q', search);
  if (start) params.set('start', start);
  if (end) params.set('end', end);

  const list = useQuery({
    queryKey: ['shipments', params.toString()],
    queryFn: async () =>
      (await api.get<Paginated<Shipment>>(`/shipments?${params.toString()}`)).data,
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
    setStart('');
    setEnd('');
    setSearch('');
    setPage(1);
  };
  const hasFilter = status || start || end || search;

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
          <input
            className="search"
            placeholder="Kurye adına göre ara…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            style={{ maxWidth: 200 }}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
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
            onChange={(e) => {
              setStart(e.target.value);
              setPage(1);
            }}
            title="Sevkiyat günü (baş.)"
          />
          <input
            type="date"
            style={{ maxWidth: 160 }}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setPage(1);
            }}
            title="Sevkiyat günü (bit.)"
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
          rowKey={(s) => s.id}
          empty="Henüz sevkiyat yok."
          manual={{
            total: list.data?.meta.total ?? 0,
            page,
            pageSize: PAGE_SIZE,
            onPage: setPage,
            sortKey: sortBy,
            sortDir,
            onSort,
          }}
          onRowClick={(s) => nav(`/shipments/${s.id}`)}
          columns={[
            {
              header: 'Sevkiyat',
              cell: (s) => <strong>{shipmentTitle(s)}</strong>,
              sortKey: 'shipmentDate',
            },
            {
              header: 'Sipariş Aralığı',
              cell: (s) => (
                <span className="muted">
                  {dateTr(s.dateRangeStart)} – {dateTr(s.dateRangeEnd)}
                </span>
              ),
            },
            {
              header: 'Durak',
              cell: (s) => `${s._count?.orders ?? s.orders?.length ?? 0}`,
            },
            {
              header: 'Toplam Ücret',
              align: 'right',
              cell: (s) => money(s.totalAmount ?? 0),
            },
            {
              header: 'Not',
              cell: (s) =>
                s.note ? (
                  <span title={s.note}>
                    {s.note.length > 30 ? s.note.slice(0, 30) + '…' : s.note}
                  </span>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            {
              header: 'Durum',
              cell: (s) => <StatusBadge status={s.status} />,
              sortKey: 'status',
            },
          ]}
        />
      </div>
    </>
  );
}
