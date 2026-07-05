import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import { DataTable, ErrorMsg, Modal, PageHeader } from '../components/ui';

interface Courier {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  vehiclePlate?: string;
}

export default function Couriers() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Courier | null | undefined>(undefined);
  const [search, setSearch] = useState('');

  const list = useQuery({
    queryKey: ['couriers'],
    queryFn: async () =>
      (await api.get<Paginated<Courier>>('/couriers?limit=200')).data,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/couriers/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['couriers'] }),
  });

  const rows = useMemo(
    () =>
      list.data?.data.filter((c) =>
        `${c.fullName} ${c.phone} ${c.vehiclePlate ?? ''}`
          .toLocaleLowerCase('tr')
          .includes(search.toLocaleLowerCase('tr')),
      ),
    [list.data, search],
  );

  return (
    <>
      <PageHeader
        title="Kuryeler"
        sub="Kurye/şoför kayıtları"
        actions={<button onClick={() => setEditing(null)}>+ Yeni Kurye</button>}
      />
      <div className="content">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Kurye ara…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <DataTable
          rows={rows}
          loading={list.isLoading}
          rowKey={(c) => c.id}
          empty="Henüz kurye yok."
          columns={[
            { header: 'Ad Soyad', cell: (c) => <strong>{c.fullName}</strong> },
            { header: 'Telefon', cell: (c) => c.phone },
            { header: 'Email', cell: (c) => <span className="muted">{c.email || '—'}</span> },
            { header: 'Plaka', cell: (c) => c.vehiclePlate || '—' },
            {
              header: '',
              align: 'right',
              cell: (c) => (
                <>
                  <button className="secondary sm" onClick={() => setEditing(c)}>
                    Düzenle
                  </button>{' '}
                  <button
                    className="danger sm"
                    onClick={() => confirm('Silinsin mi?') && del.mutate(c.id)}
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
        <CourierModal
          courier={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            qc.invalidateQueries({ queryKey: ['couriers'] });
          }}
        />
      )}
    </>
  );
}

function CourierModal({
  courier,
  onClose,
  onSaved,
}: {
  courier: Courier | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    fullName: courier?.fullName ?? '',
    phone: courier?.phone ?? '',
    email: courier?.email ?? '',
    vehiclePlate: courier?.vehiclePlate ?? '',
  });
  const save = useMutation({
    mutationFn: () => {
      const payload = {
        fullName: f.fullName,
        phone: f.phone,
        email: f.email || undefined,
        vehiclePlate: f.vehiclePlate || undefined,
      };
      return courier
        ? api.patch(`/couriers/${courier.id}`, payload)
        : api.post('/couriers', payload);
    },
    onSuccess: onSaved,
  });

  return (
    <Modal
      title={courier ? 'Kuryeyi Düzenle' : 'Yeni Kurye'}
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button
            disabled={!f.fullName || !f.phone || save.isPending}
            onClick={() => save.mutate()}
          >
            Kaydet
          </button>
        </>
      }
    >
      <label>Ad Soyad *</label>
      <input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
      <div className="field-row">
        <div>
          <label>Telefon *</label>
          <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        <div>
          <label>Araç Plakası</label>
          <input
            value={f.vehiclePlate}
            onChange={(e) => setF({ ...f, vehiclePlate: e.target.value })}
          />
        </div>
      </div>
      <label>Email</label>
      <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <ErrorMsg error={save.error} />
    </Modal>
  );
}
