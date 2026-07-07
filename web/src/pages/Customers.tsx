import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { Category, Customer } from '../lib/types';
import { parseLatLngFromMapsUrl } from '../lib/maps';
import { useStickyState } from '../lib/useStickyState';
import { DataTable, ErrorMsg, Modal, PageHeader } from '../components/ui';

const PAGE_SIZE = 30;

export default function Customers() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [editing, setEditing] = useState<Customer | null | undefined>(undefined);
  const [showCats, setShowCats] = useState(false);
  const [search, setSearch] = useStickyState('customers.search', '');
  const [categoryId, setCategoryId] = useStickyState('customers.categoryId', '');
  const [page, setPage] = useStickyState('customers.page', 1);
  const [sortBy, setSortBy] = useStickyState('customers.sortBy', 'name');
  const [sortDir, setSortDir] = useStickyState<'asc' | 'desc'>('customers.sortDir', 'asc');

  const cats = useQuery({
    queryKey: ['customer-categories'],
    queryFn: async () => (await api.get<Category[]>('/customer-categories')).data,
  });

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    sortBy,
    sortDir,
  });
  if (search) params.set('q', search);
  if (categoryId) params.set('categoryId', categoryId);

  const list = useQuery({
    queryKey: ['customers', params.toString()],
    queryFn: async () =>
      (await api.get<Paginated<Customer>>(`/customers?${params.toString()}`)).data,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/customers/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });

  const onSort = (key: string) => {
    if (sortBy === key) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortBy(key);
      setSortDir('asc');
    }
    setPage(1);
  };
  const hasFilter = search || categoryId;

  return (
    <>
      <PageHeader
        title="Müşteriler"
        sub="Müşteri kayıtları ve konumları"
        actions={
          <>
            <button className="secondary" onClick={() => setShowCats(true)}>
              Kategoriler
            </button>
            <button onClick={() => setEditing(null)}>+ Yeni Müşteri</button>
          </>
        }
      />
      <div className="content">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Müşteri ara…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            style={{ maxWidth: 220 }}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tüm Kategoriler</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {hasFilter && (
            <button
              className="ghost sm"
              onClick={() => {
                setSearch('');
                setCategoryId('');
                setPage(1);
              }}
            >
              Filtreleri Temizle
            </button>
          )}
        </div>
        <DataTable
          rows={list.data?.data}
          loading={list.isLoading}
          rowKey={(c) => c.id}
          empty="Henüz müşteri yok."
          manual={{
            total: list.data?.meta.total ?? 0,
            page,
            pageSize: PAGE_SIZE,
            onPage: setPage,
            sortKey: sortBy,
            sortDir,
            onSort,
          }}
          onRowClick={(c) => nav(`/customers/${c.id}`)}
          columns={[
            {
              header: 'Müşteri',
              cell: (c) => <strong>{c.name}</strong>,
              sortKey: 'name',
            },
            {
              header: 'Kategori',
              cell: (c) => <span className="muted">{c.category?.name ?? 'Kategorisiz'}</span>,
              sortKey: 'category',
            },
            {
              header: 'Konum',
              cell: (c) =>
                c.mapsUrl || (c.latitude && c.longitude) ? (
                  <span className="badge DELIVERED">Tanımlı</span>
                ) : (
                  <span className="badge PENDING">Eksik</span>
                ),
            },
            {
              header: '',
              align: 'right',
              cell: (c) => (
                <>
                  <button
                    className="secondary sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(c);
                    }}
                  >
                    Düzenle
                  </button>{' '}
                  <button
                    className="danger sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      confirm(`"${c.name}" silinsin mi?`) && del.mutate(c.id);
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
        <CustomerModal
          customer={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            qc.invalidateQueries({ queryKey: ['customers'] });
          }}
        />
      )}
      {showCats && <CategoriesModal onClose={() => setShowCats(false)} />}
    </>
  );
}

function CustomerModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const cats = useQuery({
    queryKey: ['customer-categories'],
    queryFn: async () => (await api.get<Category[]>('/customer-categories')).data,
  });
  const [name, setName] = useState(customer?.name ?? '');
  const [categoryId, setCategoryId] = useState(customer?.categoryId ?? '');
  const [addr, setAddr] = useState(customer?.addressText ?? '');
  const [mapsUrl, setMapsUrl] = useState(customer?.mapsUrl ?? '');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    customer?.latitude && customer?.longitude
      ? { latitude: Number(customer.latitude), longitude: Number(customer.longitude) }
      : null,
  );

  // Kısa linkleri (maps.app.goo.gl) backend üzerinden çözer.
  const resolve = useMutation({
    mutationFn: async (url: string) =>
      (
        await api.get<{ latitude: number | null; longitude: number | null }>(
          `/maps/resolve?url=${encodeURIComponent(url)}`,
        )
      ).data,
    onSuccess: (data) => {
      if (data.latitude != null && data.longitude != null) {
        setCoords({ latitude: data.latitude, longitude: data.longitude });
      }
    },
  });

  const onUrlChange = (url: string) => {
    setMapsUrl(url);
    const local = parseLatLngFromMapsUrl(url);
    setCoords(local);
  };
  const onUrlBlur = () => {
    if (mapsUrl && !coords) resolve.mutate(mapsUrl);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name,
        categoryId: categoryId || undefined,
        addressText: addr || undefined,
        mapsUrl: mapsUrl || undefined,
        latitude: coords?.latitude ?? undefined,
        longitude: coords?.longitude ?? undefined,
      };
      return customer
        ? api.patch(`/customers/${customer.id}`, payload)
        : api.post('/customers', payload);
    },
    onSuccess: onSaved,
  });

  return (
    <Modal
      title={customer ? 'Müşteriyi Düzenle' : 'Yeni Müşteri'}
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button disabled={!name || save.isPending} onClick={() => save.mutate()}>
            Kaydet
          </button>
        </>
      }
    >
      <label>Müşteri Adı *</label>
      <input value={name} onChange={(e) => setName(e.target.value)} />

      <label>Kategori</label>
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
        <option value="">— Seçiniz —</option>
        {cats.data?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <label>Adres (opsiyonel)</label>
      <input value={addr} onChange={(e) => setAddr(e.target.value)} />

      <label>Google Maps Linki</label>
      <div className="row" style={{ gap: 8 }}>
        <input
          placeholder="https://maps.google.com/... veya https://maps.app.goo.gl/..."
          value={mapsUrl}
          onChange={(e) => onUrlChange(e.target.value)}
          onBlur={onUrlBlur}
        />
        <button
          className="secondary"
          disabled={!mapsUrl || resolve.isPending}
          onClick={() => resolve.mutate(mapsUrl)}
        >
          {resolve.isPending ? 'Çözülüyor…' : 'Konumu Çöz'}
        </button>
      </div>
      <p className="hint">
        Google Maps'te konumu açıp "Paylaş" linkini buraya yapıştırın. Kısa linkler
        (maps.app.goo.gl) sunucu üzerinden çözülür.
      </p>
      {mapsUrl && (
        <p className="hint">
          {coords
            ? `✓ Koordinat: ${coords.latitude}, ${coords.longitude}`
            : resolve.isError
            ? '⚠ Koordinat çözülemedi; link yine de saklanır.'
            : 'Koordinat için alandan çıkın veya "Konumu Çöz"e basın.'}
        </p>
      )}
      <ErrorMsg error={save.error} />
    </Modal>
  );
}

function CategoriesModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [newName, setNewName] = useState('');
  const list = useQuery({
    queryKey: ['customer-categories'],
    queryFn: async () => (await api.get<Category[]>('/customer-categories')).data,
  });
  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ['customer-categories'] });
  const create = useMutation({
    mutationFn: () => api.post('/customer-categories', { name: newName }),
    onSuccess: () => {
      setNewName('');
      invalidate();
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/customer-categories/${id}`),
    onSuccess: invalidate,
  });

  return (
    <Modal
      title="Müşteri Kategorileri"
      onClose={onClose}
      footer={
        <button className="secondary" onClick={onClose}>
          Kapat
        </button>
      }
    >
      <label>Yeni Kategori</label>
      <div className="row" style={{ gap: 8 }}>
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Örn. Hastane"
        />
        <button disabled={!newName} onClick={() => create.mutate()}>
          Ekle
        </button>
      </div>
      <ErrorMsg error={create.error} />
      <div className="pill-list" style={{ marginTop: 14 }}>
        {list.data?.map((c) => (
          <div className="selectable" key={c.id}>
            <span>{c.name}</span>
            <button
              className="danger sm"
              onClick={() => confirm('Silinsin mi?') && del.mutate(c.id)}
            >
              Sil
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
