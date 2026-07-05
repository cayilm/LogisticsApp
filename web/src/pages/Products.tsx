import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Paginated } from '../lib/api';
import {
  DataTable,
  ErrorMsg,
  Modal,
  PageHeader,
  money,
} from '../components/ui';

interface InfoItem {
  label: string;
  value: string;
}
interface Product {
  id: string;
  name: string;
  ingredients?: string;
  price: string;
  info?: InfoItem[];
}

export default function Products() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const [search, setSearch] = useState('');

  const list = useQuery({
    queryKey: ['products'],
    queryFn: async () =>
      (await api.get<Paginated<Product>>('/products?limit=200')).data,
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });

  const rows = useMemo(
    () =>
      list.data?.data.filter((p) =>
        p.name.toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr')),
      ),
    [list.data, search],
  );

  return (
    <>
      <PageHeader
        title="Ürünler"
        sub="Ürün kataloğu ve fiyatlandırma"
        actions={<button onClick={() => setEditing(null)}>+ Yeni Ürün</button>}
      />
      <div className="content">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Ürün ara…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <DataTable
          rows={rows}
          loading={list.isLoading}
          rowKey={(p) => p.id}
          empty="Henüz ürün yok."
          columns={[
            { header: 'Ürün Adı', cell: (p) => <strong>{p.name}</strong> },
            {
              header: 'İçindekiler',
              cell: (p) => <span className="muted">{p.ingredients || '—'}</span>,
            },
            {
              header: 'Ek Bilgi',
              cell: (p) => (
                <span className="muted">{p.info?.length ?? 0} etiket</span>
              ),
            },
            { header: 'Fiyat', cell: (p) => money(Number(p.price)) },
            {
              header: '',
              align: 'right',
              cell: (p) => (
                <>
                  <button className="secondary sm" onClick={() => setEditing(p)}>
                    Düzenle
                  </button>{' '}
                  <button
                    className="danger sm"
                    onClick={() =>
                      confirm(`"${p.name}" silinsin mi?`) && del.mutate(p.id)
                    }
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
        <ProductModal
          product={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            qc.invalidateQueries({ queryKey: ['products'] });
          }}
        />
      )}
    </>
  );
}

function ProductModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(product?.name ?? '');
  const [ingredients, setIngredients] = useState(product?.ingredients ?? '');
  const [price, setPrice] = useState(product?.price ?? '');
  const [info, setInfo] = useState<InfoItem[]>(product?.info ?? []);

  const dupLabel = (() => {
    const labels = info
      .map((i) => i.label.trim().toLocaleLowerCase('tr'))
      .filter(Boolean);
    return new Set(labels).size !== labels.length;
  })();

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name,
        ingredients: ingredients || undefined,
        price: Number(price),
        info: info.filter((i) => i.label.trim()),
      };
      return product
        ? api.patch(`/products/${product.id}`, payload)
        : api.post('/products', payload);
    },
    onSuccess: onSaved,
  });

  return (
    <Modal
      title={product ? 'Ürünü Düzenle' : 'Yeni Ürün'}
      onClose={onClose}
      footer={
        <>
          <button className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button
            disabled={!name || !price || dupLabel || save.isPending}
            onClick={() => save.mutate()}
          >
            Kaydet
          </button>
        </>
      }
    >
      <label>Ürün Adı *</label>
      <input value={name} onChange={(e) => setName(e.target.value)} />

      <div className="field-row">
        <div>
          <label>Fiyat (KDV hariç) *</label>
          <input
            type="number"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div>
          <label>İçindekiler</label>
          <input
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
          />
        </div>
      </div>

      <label>Ürün Bilgisi (etiketler benzersiz, sıra korunur)</label>
      {info.map((it, i) => (
        <div className="item-row" key={i} style={{ gridTemplateColumns: '1fr 1fr 40px' }}>
          <input
            placeholder="Etiket (örn. Raf Ömrü)"
            value={it.label}
            onChange={(e) => {
              const c = [...info];
              c[i] = { ...c[i], label: e.target.value };
              setInfo(c);
            }}
          />
          <input
            placeholder="Değer (örn. 12 ay)"
            value={it.value}
            onChange={(e) => {
              const c = [...info];
              c[i] = { ...c[i], value: e.target.value };
              setInfo(c);
            }}
          />
          <button className="ghost" onClick={() => setInfo(info.filter((_, x) => x !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button
        className="secondary sm"
        onClick={() => setInfo([...info, { label: '', value: '' }])}
      >
        + Etiket Ekle
      </button>
      {dupLabel && <p className="error">Aynı etiket birden fazla kez girilemez.</p>}
      <ErrorMsg error={save.error} />
    </Modal>
  );
}
