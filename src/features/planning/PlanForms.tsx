// Build standard recipes and preview the scaled picks before booking a shift.
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { getProducts } from '../bottling/api';
import { Dialog, Feedback } from '../operations/Controls';
import { day, useCommand, type Lot } from '../operations/api';
import { key, money, requirements, shifts, type Recipe, type Work } from './model';
type Props = { lots: Lot[]; close: () => void; done: () => void };
const step = (unit?: string) => (unit === 'pcs' ? 1 : 0.01);
const blank = () => ({ lotId: 0, quantity: '', unitCost: '' });
export function RecipeForm({ lots, close, done, base }: Props & { base?: Recipe }) {
  const products = useQuery({ queryKey: ['products'], queryFn: getProducts });
  const choices = lots.filter((l, i) => lots.findIndex((x) => key(x) === key(l)) === i);
  const [rows, set] = useState(
    base?.items.map((i) => ({
      lotId: choices.find((l) => key(l) === key(i))?.id ?? 0,
      quantity: String(i.quantity),
      unitCost: String(i.unitCost),
    })) ?? [blank()]
  );
  const [unit, change] = useState(base?.unit ?? 'pcs');
  const cmd = useCommand(done);
  const update = (index: number, data: Partial<ReturnType<typeof blank>>) =>
    set(rows.map((r, i) => (i === index ? { ...r, ...data } : r)));
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    cmd.mutate({
      path: '/planning/recipes',
      body: {
        name: f.get('name'),
        productId: Number(f.get('product')),
        unit,
        output: Number(f.get('output')),
        items: rows.map((r) => ({
          lotId: r.lotId,
          quantity: Number(r.quantity),
          unitCost: Number(r.unitCost),
        })),
      },
    });
  }
  return (
    <Dialog title={base ? 'New revision' : 'New recipe'} close={close} busy={cmd.isPending}>
      <form onSubmit={submit} className="space-y-4">
        <Feedback
          query={products}
          empty={!products.data?.length ? 'Add a product in Production first.' : ''}
        />
        {products.data && (
          <label className="field">
            Product
            <select name="product" required defaultValue={base?.productId ?? ''}>
              <option value="">Choose a product</option>
              {products.data.map((p) => (
                <option key={p.id} value={p.id} disabled={!!base && p.id !== base.productId}>
                  {p.productName} · {p.sku}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          Recipe name
          <input name="name" required maxLength={80} defaultValue={base?.name} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            Standard output
            <input
              name="output"
              required
              type="number"
              min={step(unit)}
              step={step(unit)}
              defaultValue={base?.output ?? 100}
            />
          </label>
          <label className="field">
            Output unit
            <select value={unit} onChange={(e) => change(e.target.value)}>
              {['pcs', 'L', 'kg'].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm text-slate-600">
          Set inputs for one standard run. Publishing creates a permanent revision.
        </p>
        {!choices.length && (
          <p className="notice">Receive and approve materials in Inventory and Lab first.</p>
        )}
        {rows.map((row, i) => {
          const selected = choices.find((l) => l.id === row.lotId);
          return (
            <fieldset key={i} className="bg-slate-50 rounded-xl p-3 space-y-2 min-w-0">
              <div className="flex gap-2 items-end">
                <label className="field flex-1">
                  Material {i + 1}
                  <select
                    value={selected?.id ?? ''}
                    required
                    onChange={(e) => update(i, { lotId: Number(e.target.value) })}
                  >
                    <option value="">Select material</option>
                    {choices.map((l) => (
                      <option
                        key={l.id}
                        value={l.id}
                        disabled={rows.some((r, n) => n !== i && r.lotId === l.id)}
                      >
                        {l.materialName} · {l.unit} · {l.category} · {l.physicalState}
                      </option>
                    ))}
                  </select>
                </label>
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="secondary"
                    aria-label={'Remove material ' + (i + 1)}
                    onClick={() => set(rows.filter((_, n) => n !== i))}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="field">
                  Quantity {selected?.unit}
                  <input
                    aria-label={'Input quantity ' + (i + 1)}
                    required
                    type="number"
                    min={step(selected?.unit)}
                    step={step(selected?.unit)}
                    value={row.quantity}
                    onChange={(e) => update(i, { quantity: e.target.value })}
                  />
                </label>
                <label className="field">
                  EGP per {selected?.unit ?? 'unit'}
                  <input
                    aria-label={'Input cost ' + (i + 1)}
                    required
                    type="number"
                    min="0"
                    step=".01"
                    value={row.unitCost}
                    onChange={(e) => update(i, { unitCost: e.target.value })}
                  />
                </label>
              </div>
            </fieldset>
          );
        })}
        <button
          type="button"
          className="text-link"
          disabled={rows.length >= Math.min(40, choices.length)}
          onClick={() => set([...rows, blank()])}
        >
          <Plus size={16} />
          Add material
        </button>
        {cmd.error && (
          <p role="alert" className="notice danger">
            {cmd.error.message}
          </p>
        )}
        <div className="actions justify-between">
          <b className="text-sm">
            {money(rows.reduce((s, r) => s + Number(r.quantity) * Number(r.unitCost), 0))}
          </b>
          <button className="primary" disabled={cmd.isPending || !products.data?.length}>
            Publish recipe
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function Preview({
  recipe,
  target,
  date,
  lots,
  overhead,
  stock = true,
}: {
  recipe: Recipe;
  target: number;
  date: string;
  lots: Lot[];
  overhead: number;
  stock?: boolean;
}) {
  const needs = requirements(recipe, target, date, lots);
  const total = needs.reduce((s, r) => s + r.cost, 0) + overhead;
  return (
    <div className="text-sm space-y-2">
      {needs.map((n) => (
        <div key={key(n.item)} className="flex justify-between flex-wrap gap-1 border-b pb-2">
          <div>
            <b>{n.item.materialName}</b> · {n.required} {n.item.unit}
            {stock && (
              <small className="block">
                {n.available} {n.item.unit} eligible{' '}
                {n.missing > 0 && (
                  <span className="flag danger">
                    Short {n.missing} {n.item.unit}
                  </span>
                )}
              </small>
            )}
            {stock &&
              n.picks.map((p) => (
                <small className="block" key={p.lot.id}>
                  {p.lot.lotCode} · {p.quantity} {n.item.unit}
                </small>
              ))}
          </div>
          <span>{money(n.cost)}</span>
        </div>
      ))}
      <div>Overhead · {money(overhead)}</div>
      <div className="actions justify-between">
        <b>Estimate · {money(total)}</b>
        {target > 0 && (
          <span>
            {money(total / target)} / {recipe.unit}
          </span>
        )}
      </div>
    </div>
  );
}

export function ScheduleForm({
  lots,
  close,
  done,
  recipes,
  orders,
  base,
}: Props & { recipes: Recipe[]; orders: Work[]; base?: Recipe }) {
  const [recipeId, select] = useState((base ?? recipes[0]).id);
  const recipe = recipes.find((r) => r.id === recipeId)!;
  const [target, setTarget] = useState(String(recipe.output));
  const [date, setDate] = useState(day());
  const [line, setLine] = useState('');
  const [shift, setShift] = useState(shifts[0]);
  const [overhead, setCost] = useState('0');
  const cmd = useCommand(done);
  const busy = orders.some(
    (w) =>
      w.status !== 'Cancelled' &&
      w.date === date &&
      w.shift === shift &&
      w.line === line.trim().replace(/\s+/g, ' ').toUpperCase()
  );
  return (
    <Dialog title="Schedule work order" close={close} busy={cmd.isPending}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          cmd.mutate({
            path: '/planning/orders',
            body: {
              recipeId,
              line,
              shift,
              date,
              target: Number(target),
              overhead: Number(overhead),
            },
          });
        }}
      >
        <label className="field">
          Recipe
          <select
            value={recipeId}
            onChange={(e) => {
              select(+e.target.value);
              setTarget(String(recipes.find((r) => r.id === +e.target.value)!.output));
            }}
          >
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.productName} · {r.name} v{r.revision}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Production line
          <input
            required
            maxLength={40}
            list="plant-lines"
            placeholder="Line 1"
            value={line}
            onChange={(e) => setLine(e.target.value)}
          />
        </label>
        <datalist id="plant-lines">
          {[...new Set(orders.map((w) => w.line))].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </datalist>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            Run date (UTC)
            <input
              type="date"
              min={day()}
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="field">
            Shift
            <select value={shift} onChange={(e) => setShift(e.target.value)}>
              {shifts.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Target ({recipe.unit})
            <input
              type="number"
              required
              min={step(recipe.unit)}
              step={step(recipe.unit)}
              max="999999999"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <label className="field">
            Overhead (EGP)
            <input
              type="number"
              required
              min="0"
              step=".01"
              value={overhead}
              onChange={(e) => setCost(e.target.value)}
            />
          </label>
        </div>
        <Preview {...{ recipe, lots, date }} target={Number(target)} overhead={Number(overhead)} />
        <p className="notice">
          Only approved lots valid through the run date count. Stock is deducted at staging.
        </p>
        {busy && (
          <p className="notice danger">
            This shift is already booked. Choose another line or shift.
          </p>
        )}
        {cmd.error && (
          <p role="alert" className="notice danger">
            {cmd.error.message}
          </p>
        )}
        <button className="primary w-full" disabled={cmd.isPending || busy || !line.trim()}>
          Schedule order
        </button>
      </form>
    </Dialog>
  );
}
