// Accessible controls shared by inventory, laboratory, sales and production.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Search, X, RefreshCw } from 'lucide-react';
import { matches, useResource, type Customer } from './api';
export function Filter({
  value,
  set,
  placeholder,
}: {
  value: string;
  set: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative min-w-0 flex-1 basis-48">
      <Search className="absolute left-3 top-3 text-slate-500" size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        className="control pl-9"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Segments({
  items,
  active,
  set,
}: {
  items: string[];
  active: string;
  set: (v: string) => void;
}) {
  return (
    <div className="segments">
      {items.map((item) => (
        <button type="button" key={item} aria-pressed={active === item} onClick={() => set(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}
export function Feedback({
  query,
  empty,
}: {
  query: { isLoading: boolean; error: Error | null; refetch: () => unknown };
  empty?: string;
}) {
  if (query.error)
    return (
      <div role="alert" className="notice danger">
        {query.error.message}{' '}
        <button type="button" className="secondary" onClick={() => query.refetch()}>
          <RefreshCw size={15} />
          Retry
        </button>
      </div>
    );
  if (query.isLoading)
    return (
      <p role="status" className="notice">
        Loading records…
      </p>
    );
  return empty ? <p className="notice">{empty}</p> : null;
}
export function Dialog({
  title,
  close,
  children,
  busy,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="sheet"
    >
      <div className="flex items-center justify-between gap-3 border-b pb-3 mb-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <button disabled={busy} className="secondary" aria-label="Close" onClick={close}>
          <X size={16} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function CustomerPicker({
  buyer,
  set,
}: {
  buyer: Customer | null;
  set: (buyer: Customer | null) => void;
}) {
  const customers = useResource('customers');
  const [search, change] = useState('');
  const results = (customers.data ?? []).filter((c) => matches(search, c.code, c.name, c.area));
  function lookup(v: string) {
    change(v);
    const text = v.trim().toLowerCase();
    const exactCode = customers.data?.find((c) => c.code.toLowerCase() === text);
    const exact = (customers.data ?? []).filter((c) => c.name.toLowerCase() === text);
    set(exactCode ?? (exact.length === 1 ? exact[0] : null));
  }
  return (
    <div className="space-y-2">
      <label className="field">
        Customer code, name or area
        <input
          className="control"
          value={search}
          onChange={(e) => lookup(e.target.value)}
          placeholder="Find customer branch"
          required
          autoComplete="off"
        />
      </label>
      <Feedback
        query={customers}
        empty={!results.length ? 'No matching branch. Add a customer in Sales & customers.' : ''}
      />
      {buyer ? (
        <div className="notice">
          <b>
            {buyer.code} · {buyer.name}
          </b>{' '}
          · {buyer.area}
        </div>
      ) : (
        <div className="max-h-36 overflow-auto divide-y">
          {results.map((c) => (
            <button
              key={c.code}
              type="button"
              className="block w-full text-left px-2 py-2 hover:bg-teal-50 text-sm"
              onClick={() => {
                change(c.code);
                set(c);
              }}
            >
              <b>{c.code}</b> · {c.name} · {c.area}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
