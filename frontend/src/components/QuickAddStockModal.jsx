import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { piecesApi, puritiesApi } from '../api/resources.js';
import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';
import { useToast } from './Toast.jsx';
import { cleanPayload, getErrorMessage, toArray } from '../utils/format.js';

export function QuickAddStockModal({ item, onClose, onAdded }) {
  const toast = useToast();
  const [form, setForm] = useState({
    item_id: item?.id || '',
    purity_id: item?.default_purity_id ? String(item.default_purity_id) : '',
    quantity: 1,
    barcode: '',
    huid: '',
    gross_weight: '',
    stone_weight: 0,
    purchase_rate: '',
    purchase_cost: '',
    selling_rate: '',
    selling_price: '',
    stone_charges: 0,
  });
  const [saving, setSaving] = useState(false);
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const filteredPurities = item?.metal_type_id
    ? toArray(purities).filter((p) => String(p.metal_type_id) === String(item.metal_type_id))
    : toArray(purities);

  const netPreview = Math.max(0, (Number(form.gross_weight) || 0) - (Number(form.stone_weight) || 0));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await piecesApi.create(cleanPayload({ ...form, source_type: 'purchased' }));
      toast(res.created_count > 1 ? `${res.created_count} pieces added to stock` : `Added ${res.barcode} to stock`);
      onAdded(res);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to add stock'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Add Stock — ${item?.name || 'Item'}`}
      subtitle={`${item?.item_code || ''} · Creates serialized piece(s) ready for billing`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div>
          <label className="form-label">Purity *</label>
          <select required value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="form-input">
            <option value="">Select purity</option>
            {filteredPurities.map((p) => (
              <option key={p.id} value={p.id}>{p.karat_label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label">Quantity *</label>
          <input required type="number" min="1" max="200" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Gross Weight (g) *</label>
          <input autoFocus required type="number" step="0.001" min="0.001" value={form.gross_weight} onChange={(e) => set('gross_weight', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Stone Weight (g)</label>
          <input type="number" step="0.001" min="0" value={form.stone_weight} onChange={(e) => set('stone_weight', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">{Number(form.quantity) > 1 ? 'Barcode Prefix' : 'Barcode'}</label>
          <input value={form.barcode} onChange={(e) => set('barcode', e.target.value)} placeholder="Auto if blank" className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">HUID</label>
          <input value={form.huid} onChange={(e) => set('huid', e.target.value)} disabled={Number(form.quantity) > 1} placeholder="Optional" className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Purchase Rate (₹/g)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.purchase_rate}
            onChange={(e) => {
              const pr = e.target.value;
              setForm((f) => ({
                ...f,
                purchase_rate: pr,
                purchase_cost: pr !== '' && netPreview > 0 ? (netPreview * Number(pr)).toFixed(2) : f.purchase_cost,
              }));
            }}
            className="form-input font-mono"
          />
        </div>
        <div>
          <label className="form-label">Selling Rate (₹/g)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="Live rate if blank"
            value={form.selling_rate}
            onChange={(e) => {
              const sr = e.target.value;
              setForm((f) => ({
                ...f,
                selling_rate: sr,
                selling_price: sr !== '' && netPreview > 0 ? (netPreview * Number(sr)).toFixed(2) : f.selling_price,
              }));
            }}
            className="form-input font-mono"
          />
        </div>
        <div className="col-span-2 flex items-center justify-between rounded-xl bg-surface-alt px-3 py-2 text-xs text-ink-soft">
          <span>Net Weight per piece: <strong className="font-mono text-ink">{netPreview.toFixed(3)} g</strong></span>
          {form.purchase_cost && <span>Cost/pc: <strong className="font-mono text-ink">₹{form.purchase_cost}</strong></span>}
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Add Stock</Button>
        </div>
      </form>
    </Modal>
  );
}
