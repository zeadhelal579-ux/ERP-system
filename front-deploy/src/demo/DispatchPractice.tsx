import { useState } from 'react';

const lots = ['B-104', 'B-105'];
const statuses = ['حجز جودة · المخزن', 'معتمدة للشحن', 'تم الشحن · العميل التجريبي'];

export function DispatchPractice() {
  const [lot, setLot] = useState(0);
  const [stages, setStages] = useState<number[]>(() =>
    JSON.parse(sessionStorage.getItem('practice-stages') ?? '[0,1]'));
  const [notice, setNotice] = useState('');
  const stage = stages[lot];
  function save(values: number[], message = '') {
    sessionStorage.setItem('practice-stages', JSON.stringify(values));
    setStages(values);
    setNotice(message);
  }
  function update(value: number) {
    save(stages.map((s, i) => i === lot ? value : s));
  }
  return (
    <section lang="ar" dir="rtl" className="space-y-3 rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">تدريب الشحن وحجز الجودة</h2>
      <label>الدفعة التجريبية
        <select className="mx-2 rounded border p-2" value={lot}
          onChange={event => { setLot(Number(event.target.value)); setNotice(''); }}>
          {lots.map((code, i) => <option key={code} value={i}>{code}</option>)}
        </select>
      </label>
      <p>{lots[lot]} ← RUN-{38+lot} ← PAL-{82+lot}</p>
      <p>{statuses[stage]}</p>
      <div className="flex flex-wrap gap-3">
        {stage !== 2 && <>
          <button id="apply" className="rounded bg-brand-600 p-2 text-white"
            onClick={() => stage ? update(2) : setNotice('الشحن موقوف حتى رفع حجز الجودة')}>تأكيد الشحن</button>
          <button id="hold" className="rounded border p-2" onClick={() => update(1-stage)}>
            {stage ? 'فرض حجز' : 'رفع الحجز'}
          </button>
        </>}
        <button id="reset" className="p-2 underline"
          onClick={() => { setLot(0); save([0,1], 'تمت إعادة الضبط'); }}>إعادة ضبط</button>
      </div>
      <p role="status">{notice}</p>
    </section>
  );
}
