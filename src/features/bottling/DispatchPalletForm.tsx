import { CustomerPicker } from '@/features/operations/Controls';
import type { Customer } from '@/features/operations/api';
// Collects pallet scans and confirms dispatch as a single operation.
import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormField } from '@/components/FormField';
import { dispatchPallets, type Pallet } from './api';

export function DispatchPalletForm({ pallets }: { pallets: Pallet[] }): ReactElement {
  const [buyer, setBuyer] = useState<Customer | null>(null);
  const [price, setPrice] = useState('');
  const [truckPlates, setTruckPlates] = useState('');
  const [scan, setScan] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [scanError, setScanError] = useState('');
  const lastRequest = useRef({ key: '', id: '' });
  const cache = useQueryClient();
  const dispatch = useMutation({
    mutationFn: dispatchPallets,
    onSuccess: async () => {
      setCodes([]);
      await Promise.all(
        ['operations', 'pallets', 'packable-batches', 'batches', 'recall', 'reports'].map((key) =>
          cache.invalidateQueries({ queryKey: [key] })
        )
      );
    },
  });

  const selected = codes.map((code) => pallets.find((p) => p.code === code));
  const blocked = selected.some((p) => p && p.state !== 'In_Stock');
  const totals = new Map<string, number>();
  for (const p of selected)
    if (p) totals.set(p.unit ?? 'units', (totals.get(p.unit ?? 'units') ?? 0) + p.quantity);
  function addCode(): void {
    const code = scan.trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,50}$/.test(code) || codes.includes(code) || codes.length === 100) {
      setScanError('Enter a unique pallet barcode. Maximum 100 pallets per dispatch.');
      return;
    }
    const match = pallets.find((p) => p.code === code);
    if (match && match.state !== 'In_Stock') {
      setScanError('Pallet unavailable · ' + match.state + '. Check quality and expiry.');
      return;
    }
    setScanError('');
    setCodes([...codes, code]);
    setScan('');
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (blocked || !codes.length || scan.trim() || !buyer || !truckPlates.trim()) return;
    const payload = {
      customerCode: buyer.code,
      clientName: buyer.name,
      unitPrice: Number(price),
      truckPlates: truckPlates.trim(),
      palletCodes: codes,
    };
    const key = JSON.stringify(payload);
    if (key !== lastRequest.current.key) lastRequest.current = { key, id: crypto.randomUUID() };
    dispatch.mutate({ ...payload, requestId: lastRequest.current.id });
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-4">
      <h2 className="font-semibold">Confirm dispatch</h2>
      <p className="text-sm text-slate-600">One unit price applies to all selected pallets.</p>
      <fieldset disabled={dispatch.isPending} className="space-y-3">
        <CustomerPicker buyer={buyer} set={setBuyer} />
        <FormField
          label="Unit price (EGP)"
          type="number"
          min="0.01"
          step="0.01"
          value={price}
          required
          onChange={(e) => setPrice(e.target.value)}
        />
        <FormField
          label="Truck plate"
          value={truckPlates}
          maxLength={50}
          required
          onChange={(event) => setTruckPlates(event.target.value)}
        />
        <div className="flex flex-wrap items-end gap-2">
          <FormField
            list="pallet-queue"
            label="Scan pallet"
            value={scan}
            maxLength={50}
            onChange={(event) => setScan(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCode();
              }
            }}
          />
          <datalist id="pallet-queue">
            {pallets
              .filter((p) => p.state === 'In_Stock' && !codes.includes(p.code))
              .map((p) => (
                <option key={p.id} value={p.code}>
                  {p.batchNumber} · {p.quantity}
                </option>
              ))}
          </datalist>
          <button type="button" onClick={addCode} className="min-h-11 rounded-md border px-3">
            Add pallet
          </button>
        </div>
        {scanError && (
          <p role="alert" className="text-red-700">
            {scanError}
          </p>
        )}
        {codes.length > 0 && (
          <div className="notice" role="status">
            {blocked && (
              <b className="block text-red-800">
                A selected pallet is now blocked. Remove it to continue.
              </b>
            )}
            {[...totals.entries()].map(([unit, qty]) => (
              <p key={unit}>
                {Number(qty.toFixed(2))} {unit} · {(qty * Number(price)).toFixed(2)} EGP
              </p>
            ))}
            {totals.size > 1 && (
              <p className="text-amber-900">
                Mixed units. Check that all pallets use the same price.
              </p>
            )}
            {selected.some((p) => !p) && (
              <p>Unknown codes are excluded from this estimate and checked at dispatch.</p>
            )}
          </div>
        )}
        <ul className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <li key={code}>
              <button
                type="button"
                aria-label={`Remove pallet ${code}`}
                className="min-h-11 rounded border px-2 font-mono"
                onClick={() => setCodes(codes.filter((item) => item !== code))}
              >
                {code} ×
              </button>
            </li>
          ))}
        </ul>
        <button
          className="min-h-11 rounded-md bg-brand-600 px-4 text-white disabled:opacity-60"
          disabled={
            blocked || !buyer || !codes.length || Boolean(scan.trim()) || dispatch.isPending
          }
        >
          {dispatch.isPending ? 'Confirming…' : `Dispatch ${codes.length} pallet(s)`}
        </button>
      </fieldset>
      {dispatch.data && <p role="status">{dispatch.data.length} pallet(s) dispatched.</p>}
      {dispatch.error && (
        <p role="alert" className="text-red-700">
          {dispatch.error.message}
        </p>
      )}
    </form>
  );
}
