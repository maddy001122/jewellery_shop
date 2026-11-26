const inr = (n) => `Rs.${Number(n || 0).toFixed(2)}`;

export function ThermalTemplate({ invoice }) {
  return (
    <div className="thermal-invoice mx-auto w-[280px] bg-white p-2 text-[11px] leading-tight text-black">
      <div className="text-center font-semibold">JEWELLERY POS</div>
      <div className="text-center text-[10px]">Invoice: {invoice.invoice_number}</div>
      <div className="text-center text-[10px]">{invoice.invoice_date}</div>
      <hr className="my-1 border-dashed border-black" />
      {invoice.items?.map((it) => (
        <div key={it.id} className="mb-1">
          <div>{it.description}</div>
          <div className="flex justify-between text-[10px]">
            <span>{Number(it.net_weight).toFixed(3)}g @ {Number(it.rate_per_gram_used).toFixed(2)}</span>
            <span>{inr(it.line_total)}</span>
          </div>
        </div>
      ))}
      <hr className="my-1 border-dashed border-black" />
      <div className="flex justify-between"><span>Metal Value</span><span>{inr(invoice.subtotal_metal_value)}</span></div>
      <div className="flex justify-between"><span>Wastage</span><span>{inr(invoice.subtotal_wastage_value)}</span></div>
      <div className="flex justify-between"><span>Making</span><span>{inr(invoice.subtotal_making_charges)}</span></div>
      <div className="flex justify-between"><span>CGST</span><span>{inr(invoice.cgst_amount)}</span></div>
      <div className="flex justify-between"><span>SGST</span><span>{inr(invoice.sgst_amount)}</span></div>
      <div className="flex justify-between"><span>IGST</span><span>{inr(invoice.igst_amount)}</span></div>
      <hr className="my-1 border-dashed border-black" />
      <div className="flex justify-between font-semibold text-sm"><span>TOTAL</span><span>{inr(invoice.grand_total)}</span></div>
      {invoice.payments?.map((p) => (
        <div key={p.id} className="flex justify-between text-[10px]"><span>{p.payment_method}</span><span>{inr(p.amount)}</span></div>
      ))}
      <div className="mt-2 text-center text-[10px]">Thank you — visit again!</div>
    </div>
  );
}
