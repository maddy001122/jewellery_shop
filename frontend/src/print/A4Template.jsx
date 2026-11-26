const inr = (n) => `Rs.${Number(n || 0).toFixed(2)}`;

export function A4Template({ invoice }) {
  return (
    <div className="a4-invoice mx-auto w-[210mm] bg-white p-10 text-sm text-black">
      <div className="mb-6 flex items-start justify-between border-b-2 border-black pb-4">
        <div>
          <div className="text-2xl font-bold">Jewellery POS</div>
          <div className="text-xs">GST Invoice</div>
        </div>
        <div className="text-right text-xs">
          <div><strong>Invoice:</strong> {invoice.invoice_number}</div>
          <div><strong>Date:</strong> {invoice.invoice_date}</div>
        </div>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-2">Description</th>
            <th className="py-2 text-right">Purity</th>
            <th className="py-2 text-right">Net Wt (g)</th>
            <th className="py-2 text-right">Rate/g</th>
            <th className="py-2 text-right">Making</th>
            <th className="py-2 text-right">Tax</th>
            <th className="py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items?.map((it) => (
            <tr key={it.id} className="border-b border-gray-300">
              <td className="py-2">{it.description}</td>
              <td className="py-2 text-right">{it.purity_id}</td>
              <td className="py-2 text-right">{Number(it.net_weight).toFixed(3)}</td>
              <td className="py-2 text-right">{Number(it.rate_per_gram_used).toFixed(2)}</td>
              <td className="py-2 text-right">{inr(it.making_charge_amount)}</td>
              <td className="py-2 text-right">{inr(Number(it.cgst_amount) + Number(it.sgst_amount) + Number(it.igst_amount))}</td>
              <td className="py-2 text-right">{inr(it.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6 flex justify-end">
        <table className="w-72 text-xs">
          <tbody>
            <tr><td className="py-1">Metal Value</td><td className="py-1 text-right">{inr(invoice.subtotal_metal_value)}</td></tr>
            <tr><td className="py-1">Wastage Value</td><td className="py-1 text-right">{inr(invoice.subtotal_wastage_value)}</td></tr>
            <tr><td className="py-1">Making Charges</td><td className="py-1 text-right">{inr(invoice.subtotal_making_charges)}</td></tr>
            <tr><td className="py-1">Stone Charges</td><td className="py-1 text-right">{inr(invoice.subtotal_stone_charges)}</td></tr>
            <tr><td className="py-1">Bill Discount</td><td className="py-1 text-right">- {inr(invoice.bill_discount_amount)}</td></tr>
            <tr><td className="py-1">CGST</td><td className="py-1 text-right">{inr(invoice.cgst_amount)}</td></tr>
            <tr><td className="py-1">SGST</td><td className="py-1 text-right">{inr(invoice.sgst_amount)}</td></tr>
            <tr><td className="py-1">IGST</td><td className="py-1 text-right">{inr(invoice.igst_amount)}</td></tr>
            <tr><td className="py-1">Round Off</td><td className="py-1 text-right">{inr(invoice.round_off)}</td></tr>
            <tr className="border-t-2 border-black font-bold text-sm"><td className="py-2">Grand Total</td><td className="py-2 text-right">{inr(invoice.grand_total)}</td></tr>
          </tbody>
        </table>
      </div>

      <div className="mt-8 text-xs">
        {invoice.payments?.map((p) => (
          <div key={p.id} className="flex justify-between"><span>{p.payment_method}</span><span>{inr(p.amount)}</span></div>
        ))}
      </div>
    </div>
  );
}
