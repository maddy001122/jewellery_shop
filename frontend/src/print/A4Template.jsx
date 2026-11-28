import { QRCodeSVG } from 'qrcode.react';
import { SLJLogo } from '../components/SLJLogo.jsx';
import { inr, fmtDate } from '../utils/format.js';

function formatTime(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function A4Template({ invoice }) {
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

  const subtotalMetal = Number(invoice.subtotal_metal_value || 0);
  const subtotalWastage = Number(invoice.subtotal_wastage_value || 0);
  const subtotalMaking = Number(invoice.subtotal_making_charges || 0);
  const subtotalStone = Number(invoice.subtotal_stone_charges || 0);
  const billDiscount = Number(invoice.bill_discount_amount || 0);
  const taxableAmount = Number(invoice.taxable_amount || 0);
  const cgst = Number(invoice.cgst_amount || 0);
  const sgst = Number(invoice.sgst_amount || 0);
  const igst = Number(invoice.igst_amount || 0);
  const totalGst = cgst + sgst + igst;
  const roundOff = Number(invoice.round_off || 0);
  const grandTotal = Number(invoice.grand_total || 0);
  const oldGoldAdjustment = Number(invoice.old_gold_adjustment_amount || 0);
  const netPayable = Math.max(0, grandTotal - oldGoldAdjustment);

  const paymentMethodsList = payments.map((p) => p.payment_method?.toUpperCase().replace('_', ' ')).filter(Boolean);
  const baseMode = paymentMethodsList.length ? [...new Set(paymentMethodsList)].join(' + ') : 'Cash';
  const paymentModeDisplay = oldGoldAdjustment > 0 ? `${baseMode} / Exchange` : baseMode;

  const totalMakingWastage = subtotalMaking + subtotalWastage;
  const totalMetalGoldValue = subtotalMetal;

  const qrValue = JSON.stringify({
    inv: invoice.invoice_number,
    date: invoice.invoice_date,
    gstin: shopGstin,
    total: netPayable.toFixed(2),
  });

  const customerLocation = [invoice.customer_address, invoice.customer_city, invoice.customer_state]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="relative mx-auto w-full max-w-[780px] overflow-hidden border-2 border-[#162E54] bg-white text-[11px] leading-snug text-[#141A26] shadow-sm print:max-w-none print:border-[#162E54] print:shadow-none">
      {/* Light-Shaded Peacock Feather (மயில் இறகு) Watermark behind Invoice Content */}
      <img
        src="/peacock-feather.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[54%] z-0 h-[500px] w-[500px] max-w-[90%] -translate-x-1/2 -translate-y-1/2 select-none object-contain opacity-[0.14] mix-blend-multiply print:opacity-[0.16]"
      />

      <div className="relative z-10">
        {/* Top Visiting-Card Style Navy Header Strip: GSTIN + Cell */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#243B67] via-[#162E54] to-[#243B67] px-5 py-1.5 text-[10.5px] font-semibold tracking-wide text-white">
          <span className="font-mono">GSTIN : {shopGstin}</span>
          <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-sky-200 sm:inline">
            916 BIS Hallmarked Showroom
          </span>
          <span className="font-mono">Cell : {shopPhone}</span>
        </div>

        <div className="p-4 sm:p-5">
          {/* 1. Showroom Header: Amman Portrait + SLJ Monogram Logo + Shop Name & Surandai Tamil Address */}
          <div className="relative grid grid-cols-12 items-center gap-3 border-b-2 border-[#162E54] pb-3">
          {invoice.status === 'cancelled' && (
            <div className="absolute right-2 top-0 z-20 rounded border-2 border-red-700 bg-white/90 px-2.5 py-0.5 font-bold uppercase tracking-widest text-red-700">
              CANCELLED
            </div>
          )}

          {/* Left: Framed Amman (Sri Subbulakshmi Amman) Image from backend uploads */}
          <div className="col-span-2 flex justify-start">
            <div className="h-[90px] w-[90px] overflow-hidden rounded-lg border-2 border-[#C6923A] bg-white p-0.5 shadow-sm">
              <img
                src="/uploads/amman.jpg"
                alt="ஸ்ரீ சுபலக்ஷ்மி அம்மன்"
                className="h-full w-full rounded object-cover object-center"
              />
            </div>
          </div>

          {/* Center: SLJ Logo + SRI SUBBULAKSHMI JEWELLERY + Exact Business Card Address */}
          <div className="col-span-8 text-center">
            <SLJLogo variant="header" className="mx-auto -mb-1 h-[62px] w-[112px]" />
            <h1 className="font-serif text-[22px] font-extrabold uppercase leading-tight tracking-[0.05em] text-[#162E54]">
              {shopName}
            </h1>
            <div className="mx-auto my-0.5 flex max-w-[300px] items-center gap-2">
              <span className="h-[1px] flex-1 bg-[#162E54]/40" />
              <span className="text-[9.5px] font-bold tracking-[0.35em] text-[#162E54]">JEWELLERY</span>
              <span className="h-[1px] flex-1 bg-[#162E54]/40" />
            </div>
            <p className="mt-1 text-[10.5px] font-medium leading-snug text-[#1E3356]">{shopAddress}</p>
            <p className="text-[10.5px] font-bold text-[#162E54]">
              {shopCity}
              {co.state_name ? `, ${co.state_name}` : ''}
            </p>
          </div>

          {/* Right: 916 Hallmark & SLJ Trust Crest */}
          <div className="col-span-2 flex flex-col items-end justify-center text-right">
            <div className="rounded-lg border border-[#162E54]/30 bg-[#EDF2FA]/90 px-2 py-2 text-center shadow-sm">
              <div className="font-serif text-[13px] font-extrabold tracking-wider text-[#162E54]">916</div>
              <div className="text-[8.5px] font-bold uppercase tracking-wider text-[#183666]">BIS Hallmark</div>
              <div className="my-1 h-[1px] bg-[#C6923A]/50" />
              <div className="text-[8.5px] font-semibold text-neutral-700">100% Pure Gold</div>
            </div>
          </div>
        </div>

        {/* 2. Pill Title */}
        <div className="my-2.5 flex justify-center">
          <span className="rounded-full bg-[#162E54] px-7 py-1 font-serif text-[12.5px] font-bold uppercase tracking-[0.16em] text-white shadow-sm">
            TAX / SALES INVOICE
          </span>
        </div>

        {/* 3. Customer & Invoice Metadata */}
        <div className="mb-3 grid grid-cols-2 gap-4 rounded-lg border border-[#162E54]/30 bg-[#F4F7FC]/75 px-3.5 py-2.5 text-[11px]">
          <div className="space-y-0.5">
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Customer Name</span>
              <span className="font-bold text-neutral-900">: {invoice.customer_name || 'Walk-in / Valued Customer'}</span>
            </div>
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Contact No</span>
              <span className="font-mono text-neutral-900">: {invoice.customer_mobile || '—'}</span>
            </div>
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Address</span>
              <span className="text-neutral-800">: {customerLocation || shopCity}</span>
            </div>
            {invoice.customer_gstin && (
              <div>
                <span className="inline-block w-28 font-semibold text-neutral-600">Customer GSTIN</span>
                <span className="font-mono font-semibold text-neutral-900">: {invoice.customer_gstin}</span>
              </div>
            )}
          </div>

          <div className="space-y-0.5 text-left sm:pl-6">
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Invoice / Bill No</span>
              <span className="font-mono font-bold text-[#162E54]">: {invoice.invoice_number}</span>
            </div>
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Date &amp; Time</span>
              <span className="font-mono text-neutral-900">
                : {fmtDate(invoice.invoice_date)}
                {formatTime(invoice.created_at) ? ` · ${formatTime(invoice.created_at)}` : ''}
              </span>
            </div>
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Payment Mode</span>
              <span className="font-semibold text-neutral-900">: {paymentModeDisplay}</span>
            </div>
            <div>
              <span className="inline-block w-28 font-semibold text-neutral-600">Tax Regime</span>
              <span className="text-neutral-800">
                : {invoice.is_interstate ? 'Interstate (IGST)' : 'Local (CGST + SGST)'}
                {invoice.tax_mode === 'inclusive' ? ' · Incl.' : ''}
              </span>
            </div>
          </div>
        </div>

        {/* 4. Section 1: NEW JEWELLERY PURCHASE */}
        <div className="mb-1.5 flex items-center justify-between">
          <h2 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#162E54]">
            1. NEW JEWELLERY PURCHASE <span className="font-semibold normal-case text-neutral-700">(புதிய நகை விவரம்)</span>
          </h2>
          <span className="text-[10px] font-medium text-neutral-500">{items.length} item(s)</span>
        </div>

        <table className="w-full border-collapse border border-[#162E54]/35 text-[10.5px]">
          <thead>
            <tr className="bg-[#162E54] text-white">
              <th className="border border-[#162E54] px-2 py-1.5 text-center font-bold">S.No</th>
              <th className="border border-[#162E54] px-2 py-1.5 text-left font-bold">Item Description</th>
              <th className="border border-[#162E54] px-1.5 py-1.5 text-center font-bold">Purity</th>
              <th className="border border-[#162E54] px-1.5 py-1.5 text-right font-bold">Gross Wt (g)</th>
              <th className="border border-[#162E54] px-1.5 py-1.5 text-right font-bold">Net Wt (g)</th>
              <th className="border border-[#162E54] px-2 py-1.5 text-right font-bold">Rate / g (₹)</th>
              <th className="border border-[#162E54] px-2 py-1.5 text-right font-bold">Making &amp; Wastage</th>
              <th className="border border-[#162E54] px-2 py-1.5 text-right font-bold">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, idx) => {
              const mw = Number(it.making_charge_amount || 0) + Number(it.wastage_value || 0);
              const st = Number(it.stone_charges || 0);
              const linePreTax = Number(it.line_total || 0) - Number(it.cgst_amount || 0) - Number(it.sgst_amount || 0) - Number(it.igst_amount || 0);
              return (
                <tr key={it.id || idx} className={idx % 2 === 1 ? 'bg-[#EDF2FA]/55' : 'bg-white/45'}>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 font-semibold text-neutral-900">
                    <div>{it.description}</div>
                    {st > 0 && <div className="text-[9.5px] font-normal text-neutral-600">Stone / Other: {inr(st)}</div>}
                  </td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-center font-medium">{it.karat_label || '—'}</td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-right font-mono">{Number(it.gross_weight || 0).toFixed(3)}</td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-right font-mono font-semibold">{Number(it.net_weight || 0).toFixed(3)}</td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-right font-mono">{inr(it.rate_per_gram_used)}</td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-right font-mono">{inr(mw)}</td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-right font-mono font-bold text-neutral-900">{inr(linePreTax)}</td>
                </tr>
              );
            })}
            {totalMakingWastage > 0 && (
              <tr className="bg-[#EDF2FA]/70 text-neutral-700">
                <td className="border border-[#162E54]/20 px-2 py-1 text-center font-mono">—</td>
                <td colSpan={5} className="border border-[#162E54]/20 px-2 py-1 font-medium">
                  Making Charges &amp; Wastage Summary (சேதாரம் &amp; செய்கூலி)
                </td>
                <td className="border border-[#162E54]/20 px-2 py-1 text-right font-mono">{inr(totalMakingWastage)}</td>
                <td className="border border-[#162E54]/20 px-2 py-1 text-right font-mono text-neutral-500">Included</td>
              </tr>
            )}
          </tbody>
        </table>

        {/* 5. Section 2: OLD GOLD EXCHANGE (shown whenever Old Gold is adjusted) */}
        {(oldGoldAdjustment > 0 || og) && (
          <div className="mt-3">
            <h2 className="mb-1.5 text-[11.5px] font-extrabold uppercase tracking-wide text-[#162E54]">
              2. OLD GOLD EXCHANGE <span className="font-semibold normal-case text-neutral-700">(பழைய தங்கம் கழிவு)</span>
            </h2>
            <table className="w-full border-collapse border border-[#162E54]/35 text-[10.5px]">
              <thead>
                <tr className="bg-[#162E54] text-white">
                  <th className="border border-[#162E54] px-2 py-1.5 text-center font-bold">S.No</th>
                  <th className="border border-[#162E54] px-2 py-1.5 text-left font-bold">Exchange Item Description</th>
                  <th className="border border-[#162E54] px-1.5 py-1.5 text-center font-bold">Gross Wt</th>
                  <th className="border border-[#162E54] px-1.5 py-1.5 text-center font-bold">Touch %</th>
                  <th className="border border-[#162E54] px-1.5 py-1.5 text-right font-bold">Fine Wt (g)</th>
                  <th className="border border-[#162E54] px-2 py-1.5 text-right font-bold">Rate / g (₹)</th>
                  <th className="border border-[#162E54] px-2 py-1.5 text-right font-bold">Deduction Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-[#EDF2FA]/60">
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-center font-mono">1</td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 font-semibold text-neutral-900">
                    {og?.item_description || 'Old Gold Jewels Received for Exchange'}
                    {og?.exchange_no && <span className="ml-1.5 font-mono text-[9.5px] font-normal text-neutral-600">({og.exchange_no})</span>}
                  </td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-center font-mono">
                    {og ? `${Number(og.gross_weight).toFixed(3)}g` : '—'}
                  </td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-center font-mono">
                    {og ? `${Number(og.touch_percent).toFixed(1)}%` : '—'}
                  </td>
                  <td className="border border-[#162E54]/20 px-1.5 py-1.5 text-right font-mono font-semibold">
                    {og ? Number(og.fine_weight).toFixed(3) : '—'}
                  </td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-right font-mono">
                    {og ? inr(og.rate_per_gram_used) : '—'}
                  </td>
                  <td className="border border-[#162E54]/20 px-2 py-1.5 text-right font-mono font-bold text-[#162E54]">
                    {inr(oldGoldAdjustment)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* 6. Navy & Cool-Slate Shaded Summary Breakdown Box */}
        <div className="mt-3 flex justify-end">
          <div className="w-full max-w-[330px] overflow-hidden border border-[#162E54]/45">
            <div className="flex justify-between border-b border-[#162E54]/20 bg-[#F4F7FC]/85 px-3 py-1 text-[11px]">
              <span className="font-semibold text-neutral-800">Gold / Metal Value</span>
              <span className="font-mono font-semibold text-neutral-900">{inr(totalMetalGoldValue)}</span>
            </div>
            <div className="flex justify-between border-b border-[#162E54]/20 bg-[#E7EEF9]/85 px-3 py-1 text-[11px]">
              <span className="font-semibold text-neutral-800">Making, Wastage &amp; Stone</span>
              <span className="font-mono font-semibold text-neutral-900">{inr(totalMakingWastage + subtotalStone)}</span>
            </div>
            {billDiscount > 0 && (
              <div className="flex justify-between border-b border-[#162E54]/20 bg-[#F4F7FC]/85 px-3 py-1 text-[11px]">
                <span className="font-semibold text-neutral-800">Bill Discount</span>
                <span className="font-mono font-semibold text-emerald-800">- {inr(billDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between border-b border-[#162E54]/20 bg-[#F4F7FC]/85 px-3 py-1 text-[11px]">
              <span className="font-bold text-neutral-900">Taxable Subtotal</span>
              <span className="font-mono font-bold text-neutral-900">{inr(taxableAmount)}</span>
            </div>
            <div className="flex justify-between border-b border-[#162E54]/20 bg-[#E7EEF9]/85 px-3 py-1 text-[11px]">
              <span className="font-semibold text-neutral-800">
                {igst > 0 ? 'IGST @ 3%' : 'CGST (1.5%) + SGST (1.5%)'}
              </span>
              <span className="font-mono font-semibold text-neutral-900">{inr(totalGst)}</span>
            </div>
            {roundOff !== 0 && (
              <div className="flex justify-between border-b border-[#162E54]/20 bg-[#F4F7FC]/85 px-3 py-1 text-[10.5px]">
                <span className="text-neutral-700">Round Off</span>
                <span className="font-mono">{roundOff > 0 ? '+' : ''}{roundOff.toFixed(2)}</span>
              </div>
            )}
            {oldGoldAdjustment > 0 && (
              <>
                <div className="flex justify-between border-b border-[#162E54]/20 bg-[#F4F7FC]/85 px-3 py-1 text-[11px]">
                  <span className="font-bold text-neutral-900">New Jewellery Gross Total</span>
                  <span className="font-mono font-bold text-neutral-900">{inr(grandTotal)}</span>
                </div>
                <div className="flex justify-between border-b border-[#162E54]/20 bg-[#E7EEF9]/85 px-3 py-1 text-[11px]">
                  <span className="font-bold text-[#162E54]">Less: Old Gold Exchange</span>
                  <span className="font-mono font-bold text-[#162E54]">- {inr(oldGoldAdjustment)}</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between bg-[#162E54] px-3 py-1.5 text-[14px] font-extrabold text-white">
              <span className="tracking-wide">{oldGoldAdjustment > 0 ? 'NET PAYABLE' : 'TOTAL'}</span>
              <span className="font-mono">{inr(netPayable)}</span>
            </div>
          </div>
        </div>

        {/* 7. Payment Details, Thank You & QR Code */}
        <div className="mt-4 grid grid-cols-12 items-center gap-3 border-b border-dashed border-[#162E54]/35 pb-3">
          <div className="col-span-6">
            <div className="inline-block rounded-full bg-[#162E54] px-4 py-0.5 text-[11px] font-bold text-white">
              Payment Details
            </div>
            <div className="mt-1.5 space-y-0.5 text-[10.5px]">
              {payments.length ? (
                payments.map((p, idx) => (
                  <div key={p.id || idx}>
                    <span className="inline-block w-24 font-semibold text-neutral-600">
                      {p.payment_method?.toUpperCase().replace('_', ' ')}
                    </span>
                    <span className="font-mono font-bold text-neutral-900">: {inr(p.amount)}</span>
                    {p.reference_no && <span className="ml-1.5 font-mono text-[10px] text-neutral-600">(Ref: {p.reference_no})</span>}
                  </div>
                ))
              ) : (
                <div>
                  <span className="inline-block w-24 font-semibold text-neutral-600">Status</span>
                  <span className="font-semibold text-neutral-900">: Adjusted / Settled</span>
                </div>
              )}
              <div>
                <span className="inline-block w-24 font-semibold text-neutral-600">Payment Date</span>
                <span className="font-mono text-neutral-800">: {fmtDate(invoice.invoice_date)}</span>
              </div>
            </div>
          </div>

          <div className="col-span-4 border-l border-[#162E54]/25 pl-3 text-center">
            <div className="font-serif text-[20px] font-bold italic leading-tight text-[#162E54]">
              Thank You !
            </div>
            <div className="font-serif text-[14px] italic text-[#183666]">Visit Again...</div>
          </div>

          <div className="col-span-2 flex justify-end">
            <div className="rounded border border-[#162E54]/30 bg-white p-1">
              <QRCodeSVG value={qrValue} size={62} level="M" />
            </div>
          </div>
        </div>

        {/* 8. Tamil Gold Prosperity Quote */}
        <div className="my-2.5 rounded border border-dashed border-[#162E54]/35 bg-[#F4F7FC]/75 px-3 py-1.5 text-center">
          <p className="text-[11px] font-bold text-[#162E54]">
            &ldquo;பொட்டு தங்கம் வாங்கினாலும் சட்டு சட்டுனு சேரும்&rdquo;
          </p>
          <p className="text-[9.5px] font-medium text-neutral-600">
            தங்கத்தில் முதலீடு செய்யுங்கள்! பிரகாசமான எதிர்காலத்தைப் பெறுங்கள்!
          </p>
        </div>

        {/* 9. Terms & Conditions + Authorized Signatory */}
        <div className="mt-2 grid grid-cols-12 items-end gap-3 text-[10px]">
          <div className="col-span-8">
            <span className="inline-block rounded-full bg-[#162E54] px-3.5 py-0.5 text-[10.5px] font-bold text-white">
              Terms &amp; Conditions:
            </span>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-neutral-700">
              <li>Goods once sold can be exchanged within 7 days with original bill.</li>
              <li>Old gold rate &amp; deduction determined post purity check &amp; melting.</li>
              <li>Please preserve this bill for future reference &amp; Surandai Jurisdiction.</li>
            </ol>
          </div>
          <div className="col-span-4 text-right">
            <div className="h-9" />
            <div className="border-t border-neutral-400 pt-1 text-[10.5px] font-bold uppercase text-[#162E54]">
              For {shopName}
            </div>
            <div className="text-[9.5px] text-neutral-500">Authorized Signatory</div>
          </div>
        </div>

        {/* 10. Luxury Bottom Dark Navy & Gold Strip */}
        </div>
        <div className="bg-[#162E54] px-4 py-2 text-center text-white">
          <div className="mx-auto mb-1 flex items-center justify-center gap-2">
            <span className="h-[1px] flex-1 bg-[#C6923A]" />
            <span className="text-[10px] text-[#C6923A]">◆</span>
            <span className="h-[1px] flex-1 bg-[#C6923A]" />
          </div>
          <p className="font-serif text-[12px] italic tracking-wider text-white/95">
            SLJ · Pure Gold... Lasting Happiness...
          </p>
        </div>
      </div>
    </div>
  );
}
