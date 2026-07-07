import { ReactNode, useMemo, useState } from 'react';
import { ORDER_STATUS_TR, SHIPMENT_STATUS_TR } from '../lib/api';

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="header">
      <div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      <div className="row" style={{ gap: 10 }}>{actions}</div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const label =
    (ORDER_STATUS_TR as Record<string, string>)[status] ??
    (SHIPMENT_STATUS_TR as Record<string, string>)[status] ??
    status;
  return <span className={`badge ${status}`}>{label}</span>;
}

export function Loading() {
  return <div className="empty">Yükleniyor…</div>;
}

export function ErrorMsg({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = (error as { uiMessage?: string })?.uiMessage ?? 'Hata oluştu.';
  return <p className="error">{msg}</p>;
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className={`modal ${wide ? 'wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m-head">
          <h3>{title}</h3>
          <button className="ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="m-body">{children}</div>
        {footer && <div className="m-foot">{footer}</div>}
      </div>
    </div>
  );
}

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** İstemci tarafı sıralama için değer erişimcisi. */
  sortValue?: (row: T) => string | number;
  /** Sunucu tarafı (manual) sıralama için alan anahtarı. */
  sortKey?: string;
}

export interface ManualTable {
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty = 'Kayıt bulunamadı.',
  loading,
  pageSize,
  manual,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: string;
  loading?: boolean;
  /** Verilirse istemci tarafı sayfalama yapılır (manual verilmediğinde). */
  pageSize?: number;
  /** Verilirse sunucu taraflı sayfalama/sıralama kullanılır. */
  manual?: ManualTable;
}) {
  const [sortIdx, setSortIdx] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    if (manual) return rows; // sunucu sıralar
    if (!rows) return rows;
    if (sortIdx == null || !columns[sortIdx]?.sortValue) return rows;
    const acc = columns[sortIdx].sortValue!;
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = acc(a);
      const bv = acc(b);
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return copy;
  }, [rows, sortIdx, sortDir, columns, manual]);

  const total = manual ? manual.total : sorted?.length ?? 0;
  const effPageSize = manual ? manual.pageSize : pageSize;
  const totalPages = effPageSize ? Math.max(1, Math.ceil(total / effPageSize)) : 1;
  const curPage = manual ? manual.page : Math.min(page, totalPages);
  const pageRows =
    manual || !pageSize
      ? sorted
      : sorted?.slice((curPage - 1) * pageSize, curPage * pageSize);
  const goPage = (p: number) => (manual ? manual.onPage(p) : setPage(p));

  const headerClick = (c: Column<T>, i: number) => {
    if (manual) {
      if (c.sortKey && manual.onSort) manual.onSort(c.sortKey);
      return;
    }
    if (!c.sortValue) return;
    if (sortIdx === i) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortIdx(i);
      setSortDir('asc');
    }
    setPage(1);
  };

  const sortIndicator = (c: Column<T>, i: number) => {
    if (manual) {
      if (!c.sortKey) return null;
      const active = manual.sortKey === c.sortKey;
      return (
        <span style={{ opacity: active ? 1 : 0.3, marginLeft: 4 }}>
          {active ? (manual.sortDir === 'asc' ? '▲' : '▼') : '↕'}
        </span>
      );
    }
    if (!c.sortValue) return null;
    return (
      <span style={{ opacity: sortIdx === i ? 1 : 0.3, marginLeft: 4 }}>
        {sortIdx === i ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
      </span>
    );
  };

  const sortable = (c: Column<T>) => (manual ? !!c.sortKey : !!c.sortValue);

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={i}
                onClick={() => headerClick(c, i)}
                style={{
                  textAlign: c.align === 'right' ? 'right' : undefined,
                  cursor: sortable(c) ? 'pointer' : undefined,
                  userSelect: 'none',
                }}
              >
                {c.header}
                {sortIndicator(c, i)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={columns.length} className="empty">
                Yükleniyor…
              </td>
            </tr>
          )}
          {!loading && (pageRows?.length ?? 0) === 0 && (
            <tr>
              <td colSpan={columns.length} className="empty">
                {empty}
              </td>
            </tr>
          )}
          {pageRows?.map((row) => (
            <tr
              key={rowKey(row)}
              className={onRowClick ? 'clickable' : ''}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((c, i) => (
                <td key={i} className={c.align === 'right' ? 'actions' : ''}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {effPageSize && total > effPageSize && (
        <div className="pagination">
          <button
            className="secondary sm"
            disabled={curPage <= 1}
            onClick={() => goPage(curPage - 1)}
          >
            ‹ Önceki
          </button>
          <span className="muted">
            Sayfa {curPage} / {totalPages} · {total} kayıt
          </span>
          <button
            className="secondary sm"
            disabled={curPage >= totalPages}
            onClick={() => goPage(curPage + 1)}
          >
            Sonraki ›
          </button>
        </div>
      )}
    </div>
  );
}

/** İsimle aranabilir seçim kutusu (autocomplete). */
export function SearchSelect({
  options,
  value,
  onChange,
  placeholder = 'Ara ve seç…',
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);
  const filtered = query
    ? options.filter((o) =>
        o.label.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')),
      )
    : options;

  return (
    <div style={{ position: 'relative' }}>
      <input
        value={open ? query : selected?.label ?? ''}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 60,
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 8,
            marginTop: 4,
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          }}
        >
          {filtered.length === 0 && (
            <div className="muted" style={{ padding: 10 }}>
              Sonuç yok.
            </div>
          )}
          {filtered.slice(0, 50).map((o) => (
            <div
              key={o.value}
              onMouseDown={() => {
                onChange(o.value);
                setOpen(false);
              }}
              style={{
                padding: '9px 12px',
                cursor: 'pointer',
                background: o.value === value ? 'var(--bg)' : undefined,
              }}
            >
              {o.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function money(n: number) {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
  }).format(n);
}

export function dateTr(d: string | Date) {
  return new Intl.DateTimeFormat('tr-TR').format(new Date(d));
}
