// Identify the team responsible for each run and explain why work cannot proceed.
import { day, type Output } from '../operations/api';
export function nextStep(b: Output) {
  if (b.currentState === 'Shipped') return ['Shipping', 'Delivery recorded'];
  if (b.currentState === 'Destroyed') return ['Quality', 'Destruction recorded'];
  if (b.isHeld)
    return [
      'Quality',
      b.recallCount
        ? 'Source recall · ' + (b.recallLots ?? []).join(', ')
        : 'Quality hold · review before release',
    ];
  if (b.linePaused) return ['Production', 'Line stopped · document the resolution'];
  if (b.currentState === 'Waiting_QC') return ['Lab', 'Record finished product results'];
  if (b.currentState === 'QC_Failed') return ['Quality', 'Failed inspection · review rejection'];
  if (b.currentState === 'QC_Passed') return ['Quality', 'Review lab evidence for release'];
  if (b.currentState === 'Quarantine') return ['Quality', 'Rework or destruction decision'];
  if (b.currentState === 'Ready_For_Shipping') {
    if (b.expiryDate && b.expiryDate.slice(0, 10) <= day())
      return ['Quality', 'Expired · shipment blocked'];
    return [
      'Warehouse',
      b.packed < b.producedQty ? 'Pack remaining output' : 'Dispatch available pallets',
    ];
  }
  return [
    'Production',
    b.currentState === 'Rework_In_Progress' ? 'Finish rework' : 'Report output and expiry',
  ];
}
