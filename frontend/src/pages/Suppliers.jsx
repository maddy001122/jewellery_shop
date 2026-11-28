import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Truck, Edit2, Search, Eye, Trash2 } from 'lucide-react';
import { suppliersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { cleanPayload, getErrorMessage, inr, isValidPhone, normalizePhone, toArray } from '../utils/format.js';

function SupplierForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [form, setForm] = useState({
    name: initial?.name || '',
    contact_number: initial?.contact_number || '',
    address: initial?.address || '',
    gstin: initial?.gstin || '',
    opening_balance: initial?.opening_balance ?? 0,
    payment_terms: initial?.payment_terms || '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.contact_number && !isValidPhone(form.contact_number)) {
      toast('Contact number must be a valid 10-digit mobile number', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = cleanPayload({
        ...form,
        contact_number: form.contact_number ? normalizePhone(form.contact_number) : '',
      });
      if (isEdit) {
        await suppliersApi.update(initial.id, payload);
        toast('Supplier updated');
      } else {
        await suppliersApi.create(payload);
        toast('Supplier added');
      }
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save supplier'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isEdit ? `Edit ${initial.name}` : 'Add Supplier'} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2">
          <label className="form-label">Supplier Name *</label>
          <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Contact Number (10 digits)</label>
          <input
            type="tel"
            maxLength={15}
            placeholder="9842252283"
            value={form.contact_number}
            onChange={(e) => set('contact_number', e.target.value)}
            className="form-input font-mono"
          />
          {form.contact_number && !isValidPhone(form.contact_number) && (
            <p className="mt-1 text-[11px] font-medium text-danger">Enter 10 digits</p>
          )}
        </div>
        <div>
          <label className="form-label">GSTIN</label>
          <input value={form.gstin} onChange={(e) => set('gstin', e.target.value)} className="form-input font-mono uppercase" />
        </div>
        <div className="col-span-2">
          <label className="form-label">Address</label>
          <input value={form.address} onChange={(e) => set('address', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Opening Balance ₹</label>
          <input type="number" step="0.01" value={form.opening_balance} onChange={(e) => set('opening_balance', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Payment Terms</label>
          <input value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} placeholder="e.g. Net 15 days" className="form-input" />
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{isEdit ? 'Update' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Suppliers() {
  const [modalSupplier, setModalSupplier] = useState(null);
  const [viewSupplier, setViewSupplier] = useState(null);
  const [deleteSupplier, setDeleteSupplier] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const toast = useToast();
  const qc = useQueryClient();
  const suppliersQ = useQuery({
    queryKey: ['suppliers', page, search],
    queryFn: () => suppliersApi.list({ page, limit: 10, search: search || undefined }),
  });

  const suppliers = toArray(suppliersQ.data);

  const confirmDelete = async () => {
    if (!deleteSupplier) return;
    setDeleting(true);
    try {
      await suppliersApi.remove(deleteSupplier.id);
      toast(`Supplier "${deleteSupplier.name}" deleted`);
      setDeleteSupplier(null);
      qc.invalidateQueries({ queryKey: ['suppliers'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to delete supplier'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Truck}
        title="Suppliers & Bullion Vendors"
        subtitle="Manage wholesale jewellery suppliers, GSTIN records & credit terms"
        actions={<Button icon={<Plus size={16} />} onClick={() => setModalSupplier({})}>Add Supplier</Button>}
      />

      {suppliersQ.isError && <ErrorBanner error={suppliersQ.error} onRetry={suppliersQ.refetch} />}

      <Card>
        <div className="mb-4 max-w-sm relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search name, contact or GSTIN…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-9"
          />
        </div>

        {suppliersQ.isLoading ? (
          <LoadingBlock label="Loading suppliers…" />
        ) : suppliers.length === 0 ? (
          <EmptyState icon={Truck} title="No suppliers yet" description="Add your bullion or jewellery vendors to record purchases." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Contact</th>
                  <th>GSTIN</th>
                  <th>Terms</th>
                  <th className="text-right">Opening Bal</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium text-ink">{s.name}</td>
                    <td className="font-mono text-xs">{s.contact_number || '—'}</td>
                    <td className="font-mono text-xs text-ink-soft">{s.gstin || '—'}</td>
                    <td className="text-xs text-ink-soft">{s.payment_terms || '—'}</td>
                    <td className="text-right font-mono text-xs">{inr(s.opening_balance)}</td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button size="xs" variant="ghost" icon={<Eye size={13} />} onClick={() => setViewSupplier(s)} title="View Supplier" />
                        <Button size="xs" variant="ghost" icon={<Edit2 size={13} />} onClick={() => setModalSupplier(s)} title="Edit Supplier" />
                        <Button size="xs" variant="ghost" className="text-danger hover:bg-danger/10" icon={<Trash2 size={13} />} onClick={() => setDeleteSupplier(s)} title="Delete Supplier" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={suppliersQ.data?.total_pages || 1} total={suppliersQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {modalSupplier && (
        <SupplierForm
          initial={modalSupplier}
          onClose={() => setModalSupplier(null)}
          onSaved={() => {
            setModalSupplier(null);
            qc.invalidateQueries({ queryKey: ['suppliers'] });
          }}
        />
      )}

      {viewSupplier && (
        <Modal title={viewSupplier.name} subtitle={viewSupplier.gstin ? `GSTIN: ${viewSupplier.gstin}` : 'Supplier Details'} onClose={() => setViewSupplier(null)} maxWidth="max-w-md">
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-surface-alt p-3.5">
              <div><span className="text-ink-soft">Contact:</span> <strong className="font-mono">{viewSupplier.contact_number || '—'}</strong></div>
              <div><span className="text-ink-soft">GSTIN:</span> <strong className="font-mono">{viewSupplier.gstin || '—'}</strong></div>
              <div className="col-span-2"><span className="text-ink-soft">Address:</span> <strong>{viewSupplier.address || '—'}</strong></div>
              <div><span className="text-ink-soft">Payment Terms:</span> <strong>{viewSupplier.payment_terms || '—'}</strong></div>
              <div><span className="text-ink-soft">Opening Balance:</span> <strong className="font-mono">{inr(viewSupplier.opening_balance)}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => { setViewSupplier(null); setModalSupplier(viewSupplier); }}>Edit</Button>
              <Button size="sm" onClick={() => setViewSupplier(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}

      {deleteSupplier && (
        <Modal title="Delete Supplier" subtitle={deleteSupplier.name} onClose={() => setDeleteSupplier(null)} maxWidth="max-w-sm">
          <div className="space-y-4 text-xs">
            <p className="text-ink-soft">
              Are you sure you want to delete supplier <strong className="text-ink">{deleteSupplier.name}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDeleteSupplier(null)}>Cancel</Button>
              <Button size="sm" variant="danger" loading={deleting} onClick={confirmDelete}>Delete</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
