// Presents a single validated warehouse or QC action and retains failed submissions for retry.
import { useState, type FormEvent } from 'react';
import { CustomerPicker, Dialog } from './Controls';
import { day, useCommand, type Customer, type Lot, type Order } from './api';
export interface Action {
  title:
    | 'Receive Material'
    | 'Order supplies'
    | 'Issue'
    | 'Request material'
    | 'Sell material'
    | 'Record scrap'
    | 'Close order'
    | 'Extend expiry'
    | 'Add customer'
    | 'Add product';
  lot?: Lot;
  order?: Order;
  suggestion?: { name: string; unit: string; quantity: number; reason: string };
}
export function Command({
  action,
  close,
  done,
  lots = [],
}: {
  action: Action;
  close: () => void;
  done: () => void;
  lots?: Lot[];
}) {
  const { title, lot, order } = action;
  const receive = title === 'Receive Material',
    purchase = title === 'Order supplies',
    sale = title === 'Sell material',
    extend = title === 'Extend expiry',
    scrap = title === 'Record scrap';
  const [buyer, setBuyer] = useState<Customer | null>(null);
  const [quantity, setQuantity] = useState(
    order ? String(order.quantity) : String(action.suggestion?.quantity ?? '')
  );
  const [price, setPrice] = useState('');
  const [unit, changeUnit] = useState(lot?.unit ?? order?.unit ?? action.suggestion?.unit ?? 'kg');
  const known = lots.find((m) => m.materialName === order?.materialName && m.unit === unit);
  const [category, categoryChange] = useState(
    known?.category ?? (unit === 'pcs' ? 'Packaging' : 'Ingredient')
  );
  const [physical, setPhysical] = useState<string>(
    known?.physicalState ?? (unit === 'L' ? 'Liquid' : unit === 'pcs' ? 'Solid' : 'Powder')
  );
  const [description, setDescription] = useState(lot?.description ?? known?.description ?? '');
  const [name, setName] = useState(order?.materialName ?? action.suggestion?.name ?? '');
  const command = useCommand(done);
  function material(value: string) {
    setName(value);
    const match = lots.find((m) => m.materialName.toLowerCase() === value.trim().toLowerCase());
    if (match) {
      changeUnit(match.unit);
      setPhysical(match.physicalState);
      categoryChange(match.category);
      setDescription(match.description ?? '');
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const get = (key: string) => String(fields.get(key) ?? '').trim();
    const reason = get('reason'),
      rawMaterialId = lot?.id,
      qty = Number(quantity);
    const stock = { materialName: name.trim(), supplierName: get('supplier'), quantity: qty, unit };
    const post = (path: string, body: object) => command.mutate({ path, body });
    switch (title) {
      case 'Receive Material':
        return post('/store/add-material', {
          ...stock,
          orderId: order?.id,
          physicalState: physical,
          category,
          description,
          supplierLot: get('supplierLot'),
          expiryDate: get('expiry'),
        });
      case 'Order supplies':
        return post('/operations/purchases', { ...stock, reason });
      case 'Request material':
        return post('/operations/requests', { rawMaterialId, quantity: qty, reason });
      case 'Issue':
        return post('/store/issue-material', {
          rawMaterialId,
          quantityToIssue: qty,
          reason,
          orderId: order?.id,
        });
      case 'Record scrap':
        return post('/store/record-waste', { rawMaterialId, wastedQuantity: qty, reason });
      case 'Sell material':
        return post('/operations/sales', {
          rawMaterialId,
          quantity: qty,
          customerCode: buyer?.code,
          unitPrice: Number(price),
          description,
        });
      case 'Close order':
        return post('/operations/orders/' + order?.id + '/close', { reason });
      case 'Extend expiry':
        return post('/operations/lots/' + lot?.id + '/extend', {
          newExpiry: get('expiry'),
          reason,
          correctiveAction: get('action'),
        });
      case 'Add customer':
        return post('/operations/customers', {
          name: get('name'),
          code: get('code'),
          area: get('area'),
        });
      case 'Add product':
        return post('/operations/products', { productName: get('name'), sku: get('sku') });
    }
  }
  const previewTotal = (Math.round(Number(price) * 100) * Math.round(Number(quantity) * 100)) / 100;
  const confirm =
    order && title === 'Close order'
      ? order.kind === 'Purchase'
        ? 'Cancel purchase'
        : 'Reject request'
      : title;
  return (
    <Dialog title={title} close={close} busy={command.isPending}>
      <form onSubmit={submit}>
        <fieldset disabled={command.isPending} className="space-y-4 min-w-0">
          {lot && (
            <div className="notice break-words">
              <b>
                {lot.materialName} · {lot.currentQuantity} {unit}
              </b>
              <p>
                {lot.lotCode} · {lot.expiryDate.slice(0, 10)}
              </p>
              {lot.fifo && <span className="flag">FIFO · Oldest available</span>}
            </div>
          )}
          {order && (
            <p className="notice">
              #{order.id} · {order.materialName} · {order.quantity} {unit} · {order.requester} ·{' '}
              {order.reason}
            </p>
          )}
          {title === 'Add customer' ? (
            <>
              <label className="field">
                Branch code
                <input
                  name="code"
                  required
                  maxLength={30}
                  pattern="[A-Za-z0-9\-]+"
                  placeholder="C-001"
                />
              </label>
              <label className="field">
                Customer name
                <input name="name" required maxLength={100} />
              </label>
              <label className="field">
                Area / branch
                <input name="area" required maxLength={100} />
              </label>
            </>
          ) : title === 'Add product' ? (
            <>
              <label className="field">
                Product name
                <input name="name" required maxLength={100} />
              </label>
              <label className="field">
                SKU
                <input name="sku" required maxLength={50} />
              </label>
            </>
          ) : (
            <>
              {(receive || purchase) && (
                <>
                  <label className="field">
                    Material name
                    <input
                      value={name}
                      onChange={(e) => material(e.target.value)}
                      list="names"
                      required
                      maxLength={100}
                      readOnly={!!order}
                    />
                  </label>
                  <datalist id="names">
                    {[...new Set(lots.map((m) => m.materialName))].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </datalist>
                  <label className="field">
                    Supplier
                    <input
                      name="supplier"
                      defaultValue={order?.supplierName ?? ''}
                      readOnly={!!order}
                      required
                      maxLength={100}
                    />
                  </label>
                  {receive && (
                    <>
                      <label className="field">
                        Supplier lot
                        <input name="supplierLot" maxLength={100} />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="field">
                          Category
                          <select
                            value={category}
                            onChange={(e) => {
                              categoryChange(e.target.value);
                              if (!order && e.target.value === 'Packaging') {
                                changeUnit('pcs');
                                setPhysical('Solid');
                              }
                            }}
                          >
                            <option>Ingredient</option>
                            <option>Packaging</option>
                            <option>Other</option>
                          </select>
                        </label>
                        <label className="field">
                          Physical state
                          <select
                            value={physical}
                            onChange={(e) => {
                              setPhysical(e.target.value);
                              if (!order && category !== 'Packaging')
                                changeUnit(e.target.value === 'Liquid' ? 'L' : 'kg');
                            }}
                          >
                            <option>Powder</option>
                            <option>Liquid</option>
                            <option>Solid</option>
                            <option>Frozen</option>
                          </select>
                        </label>
                      </div>
                    </>
                  )}
                  <label className="field">
                    Stock unit
                    <select
                      disabled={!!order}
                      value={unit}
                      onChange={(e) => changeUnit(e.target.value)}
                    >
                      <option>kg</option>
                      <option>L</option>
                      <option>pcs</option>
                    </select>
                  </label>
                </>
              )}
              {!extend && title !== 'Close order' && (
                <label className="field">
                  Quantity ({unit})
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    readOnly={!!order}
                    step={unit === 'pcs' ? 1 : 0.01}
                    min={unit === 'pcs' ? 1 : 0.01}
                    max={lot?.currentQuantity ?? 999999999}
                    required
                  />
                </label>
              )}
              {(receive || sale) && (
                <label className="field">
                  Material description
                  <input
                    maxLength={300}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required={sale}
                  />
                </label>
              )}
              {sale && (
                <>
                  <CustomerPicker buyer={buyer} set={setBuyer} />
                  <label className="field">
                    Price per {unit} (EGP)
                    <input
                      required
                      type="number"
                      min=".01"
                      step=".01"
                      max={999999999}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                    />
                  </label>
                  <p className="notice">
                    Total · EGP {(Math.round(previewTotal) / 100).toFixed(2)}
                  </p>
                </>
              )}
              {!receive && !sale && (
                <label className="field">
                  {extend ? 'Cause of expiry / deviation' : 'Reason'}
                  <textarea
                    name="reason"
                    rows={2}
                    required
                    maxLength={500}
                    defaultValue={
                      title === 'Issue' ? order?.reason : (action.suggestion?.reason ?? '')
                    }
                  />
                </label>
              )}
              {extend && (
                <label className="field">
                  Corrective action and QC evidence
                  <textarea required name="action" maxLength={500} />
                </label>
              )}
              {(extend || receive) && (
                <label className="field">
                  {extend ? 'New expiry date' : 'Expiry date'}
                  <input type="date" min={day(1)} required name="expiry" />
                </label>
              )}
              {scrap && (
                <p className="notice waiting">
                  Stock will be deducted and sent to Quarantine &amp; Scrap for a quality decision.
                </p>
              )}
            </>
          )}
          {command.error && (
            <p role="alert" className="notice danger">
              {command.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={sale && !buyer}>
              {command.isPending ? 'Saving…' : confirm}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
