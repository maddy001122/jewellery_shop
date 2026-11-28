import { SLJLogo } from '../components/SLJLogo.jsx';
import { inr, fmtDate } from '../utils/format.js';

export function ThermalTemplate({ invoice }) {
  const co = invoice.company || {};
  const items = invoice.items || [];
  const payments = invoice.payments || [];
  const og = invoice.old_gold_exchange || null;

  const shopName = co.name || 'SRI SUBBULAKSHMI JEWELLERY';
  const shopGstin = co.gstin || '33CXUPS2161P2ZL';
  const shopPhone = co.phone || '98422 52283';
  const shopAddress =
    co.address || '14-7-46/க.எண்-10, அதிபன் காம்ப்ளக்ஸ், IOB பேங்க் எதிரில், சாந்தி ரைஸ் மில் அருகில்';
  const shopCity = co.city || 'சுரண்டை - 627 859';

  const grandTotal = Number(invoice.grand_total || 0);
  const oldGoldAdjustment = Number(invoice.old_gold_adjustment_amount || 0);
  const netPayable = Math.max(0, grandTotal - oldGoldAdjustment);
  const cgst = Number(invoice.cgst_amount || 0);
  const sgst = Number(invoice.sgst_amount || 0);
  const igst = Number(invoice.igst_amount || 0);

  return (
    <div className="mx-auto w-[78mm] bg-white p-3 font-mono text-[11px] leading-tight text-black shadow-sm print:shadow-none">
      <div className="border-b border-dashed border-black pb-2 text-center">
        <SLJLogo variant="header" className="mx-auto mb-0.5 h-10 w-16" />
        <div className="text-sm font-bold uppercase tracking-wide">{shopName}</div>
        <div className="text-[9.5px]">{shopAddress}</div>
        <div className="text-[9.5px] font-semibold">{shopCity}</div>
        <div className="text-[10px]">Cell: {shopPhone}</div>
        <div className="text-[10px] font-semibold">GSTIN: {shopGstin}</div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-wider">TAX / SALES INVOICE</div>
      </div>

      <div className="border-b border-dashed border-black py-1.5 text-[10px]">
        <div className="flex justify-between">
          <span>Bill: <strong>{invoice.invoice_number}</strong></span>
          <span>{fmtDate(invoice.invoice_date)}</span>
        </div>
        <div>Cust: {invoice.customer_name || 'Walk-in Customer'} {invoice.customer_mobile ? `(${invoice.customer_mobile})` : ''}</div>
      </div>

      {/* 1. NEW JEWELLERY */}
      <div className="border-b border-dashed border-black py-1.5">
        <div className="mb-1 text-[10px] font-bold uppercase">1. New Jewellery Purchase</div>
        <div className="mb-1 flex justify-between text-[10px] font-bold">
          <span>ITEM / WT</span>
          <span>AMT</span>
        </div>
        {items.map((it, idx) => (
          <div key={it.id || idx} className="mb-1.5">
            <div className="flex justify-between font-semibold">
              <span className="max-w-[48mm] truncate">{idx + 1}. {it.description}</span>
              <span>{inr(it.line_total)}</span>
            </div>
            <div className="text-[9.5px] text-neutral-700">
              {it.karat_label ? `${it.karat_label} · ` : ''}
              Net {Number(it.net_weight).toFixed(3)}g @ {inr(it.rate_per_gram_used)}/g
              {Number(it.wastage_value) > 0 ? ` + Wst ${inr(it.wastage_value)}` : ''}
              {Number(it.making_charge_amount) > 0 ? ` + MC ${inr(it.making_charge_amount)}` : ''}
              {Number(it.stone_charges) > 0 ? ` + St ${inr(it.stone_charges)}` : ''}
            </div>
          </div>
        ))}
      </div>

      {/* GST & NEW TOTAL */}
      <div className="space-y-0.5 border-b border-dashed border-black py-1.5 text-[10px]">
        <div className="flex justify-between"><span>Taxable Value</span><span>{inr(invoice.taxable_amount)}</span></div>
        {cgst > 0 && <div className="flex justify-between"><span>CGST (1.5%)</span><span>{inr(cgst)}</span></div>}
        {sgst > 0 && <div className="flex justify-between"><span>SGST (1.5%)</span><span>{inr(sgst)}</span></div>}
        {igst > 0 && <div className="flex justify-between"><span>IGST (3%)</span><span>{inr(igst)}</span></div>}
        {Number(invoice.bill_discount_amount) > 0 && (
          <div className="flex justify-between"><span>Discount</span><span>-{inr(invoice.bill_discount_amount)}</span></div>
        )}
        <div className="flex justify-between pt-0.5 font-bold">
          <span>New Jewellery Total</span>
          <span>{inr(grandTotal)}</span>
        </div>
      </div>

      {/* 2. OLD GOLD EXCHANGE */}
      {(oldGoldAdjustment > 0 || og) && (
        <div className="space-y-0.5 border-b border-dashed border-black py-1.5 text-[10px]">
          <div className="font-bold uppercase">2. Old Gold Exchange</div>
          <div className="flex justify-between font-semibold">
            <span className="max-w-[48mm] truncate">{og?.item_description || 'Old Gold Exchange'}</span>
            <span>-{inr(oldGoldAdjustment)}</span>
          </div>
          {og && (
            <div className="text-[9.5px] text-neutral-700">
              {og.exchange_no} · Fine {Number(og.fine_weight).toFixed(3)}g ({Number(og.touch_percent).toFixed(1)}%) @ {inr(og.rate_per_gram_used)}/g
            </div>
          )}
        </div>
      )}

      {/* NET PAYABLE */}
      <div className="border-b border-dashed border-black py-1.5">
        <div className="flex justify-between text-sm font-bold">
          <span>{oldGoldAdjustment > 0 ? 'NET PAYABLE' : 'TOTAL'}</span>
          <span>{inr(netPayable)}</span>
        </div>
      </div>

      {payments.length > 0 && (
        <div className="border-b border-dashed border-black py-1 text-[10px]">
          <div className="font-bold">PAYMENTS</div>
          {payments.map((p, idx) => (
            <div key={p.id || idx} className="flex justify-between">
              <span className="uppercase">{p.payment_method?.replace('_', ' ')}</span>
              <span>{inr(p.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-2 text-center text-[10px]">
        <div className="font-bold">Thank You! Visit Again...</div>
        <div className="mt-0.5 text-[9px] text-neutral-600">SLJ · Pure Gold... Lasting Happiness...</div>
      </div>
    </div>
  );
}
