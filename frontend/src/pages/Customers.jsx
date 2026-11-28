import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Users as UsersIcon, Search, Edit2, Eye, Trash2 } from 'lucide-react';
import { customersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { cleanPayload, getErrorMessage, inr, isValidPhone, normalizePhone, toArray } from '../utils/format.js';

function CustomerForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [form, setForm] = useState({
    name: initial?.name || '',
    mobile: initial?.mobile || '',
    address: initial?.address || '',
    city: initial?.city || '',
    dob: initial?.dob || '',
    anniversary_date: initial?.anniversary_date || '',
    notes: initial?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidPhone(form.mobile, true)) {
      toast('Please enter a valid 10-digit mobile number', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = cleanPayload({ ...form, mobile: normalizePhone(form.mobile) });
      if (isEdit) {
        await customersApi.update(initial.id, payload);
        toast('Customer updated');
      } else {
        await customersApi.create(payload);
        toast('Customer added');
      }
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save customer'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isEdit ? `Edit ${initial.name}` : 'Add Customer'} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2">
          <label className="form-label">Name *</label>
          <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Mobile *</label>
          <input required value={form.mobile} onChange={(e) => set('mobile', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">City</label>
          <input value={form.city} onChange={(e) => set('city', e.target.value)} className="form-input" />
        </div>
        <div className="col-span-2">
          <label className="form-label">Address</label>
          <input value={form.address} onChange={(e) => set('address', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Date of Birth</label>
          <input type="date" value={form.dob} onChange={(e) => set('dob', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Anniversary</label>
          <input type="date" value={form.anniversary_date} onChange={(e) => set('anniversary_date', e.target.value)} className="form-input" />
        </div>
        <div className="col-span-2">
          <label className="form-label">Notes</label>
          <input value={form.notes} onChange={(e) => set('notes', e.target.value)} className="form-input" />
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{isEdit ? 'Update' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Customers() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modalCustomer, setModalCustomer] = useState(null);
  const [viewCustomer, setViewCustomer] = useState(null);
  const [deleteCustomer, setDeleteCustomer] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const qc = useQueryClient();
  const customersQ = useQuery({
    queryKey: ['customers', page, search],
    queryFn: () => customersApi.list({ page, limit: 10, search: search || undefined }),
  });

  const customers = toArray(customersQ.data);

  const confirmDelete = async () => {
    if (!deleteCustomer) return;
    setDeleting(true);
    try {
      await customersApi.remove(deleteCustomer.id);
      toast(`Customer "${deleteCustomer.name}" deleted`);
      setDeleteCustomer(null);
      qc.invalidateQueries({ queryKey: ['customers'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to delete customer'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={UsersIcon}
        title="Customers"
        subtitle="Manage customer profiles, contact details & outstanding credit balances"
        actions={<Button icon={<Plus size={16} />} onClick={() => setModalCustomer({})}>Add Customer</Button>}
      />

      {customersQ.isError && <ErrorBanner error={customersQ.error} onRetry={customersQ.refetch} />}

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div className="relative w-full max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search by name or mobile…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9"
            />
          </div>
        </div>

        {customersQ.isLoading ? (
          <LoadingBlock label="Loading customers…" />
        ) : customers.length === 0 ? (
          <EmptyState icon={UsersIcon} title="No customers found" description="Add a customer profile to link bills, repairs & old gold exchanges." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>City</th>
                  <th className="text-right">Outstanding</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium text-ink">{c.name}</td>
                    <td className="font-mono text-xs">{c.mobile}</td>
                    <td className="text-xs text-ink-soft">{c.city || '—'}</td>
                    <td className="text-right">
                      {Number(c.outstanding) > 0 ? (
                        <Badge variant="warning">{inr(c.outstanding)}</Badge>
                      ) : (
                        <Badge variant="success">Clear</Badge>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button size="xs" variant="ghost" icon={<Eye size={13} />} onClick={() => setViewCustomer(c)} title="View Customer" />
                        <Button size="xs" variant="ghost" icon={<Edit2 size={13} />} onClick={() => setModalCustomer(c)} title="Edit Customer" />
                        <Button size="xs" variant="ghost" className="text-danger hover:bg-danger/10" icon={<Trash2 size={13} />} onClick={() => setDeleteCustomer(c)} title="Delete Customer" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={page} totalPages={customersQ.data?.total_pages || 1} total={customersQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {modalCustomer && (
        <CustomerForm
          initial={modalCustomer}
          onClose={() => setModalCustomer(null)}
          onSaved={() => {
            setModalCustomer(null);
            qc.invalidateQueries({ queryKey: ['customers'] });
          }}
        />
      )}

      {viewCustomer && (
        <Modal title={viewCustomer.name} subtitle={`Mobile: ${viewCustomer.mobile}`} onClose={() => setViewCustomer(null)} maxWidth="max-w-md">
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-surface-alt p-3.5">
              <div><span className="text-ink-soft">Mobile:</span> <strong className="font-mono">{viewCustomer.mobile}</strong></div>
              <div><span className="text-ink-soft">City:</span> <strong>{viewCustomer.city || '—'}</strong></div>
              <div className="col-span-2"><span className="text-ink-soft">Address:</span> <strong>{viewCustomer.address || '—'}</strong></div>
              <div><span className="text-ink-soft">DOB:</span> <strong className="font-mono">{viewCustomer.dob || '—'}</strong></div>
              <div><span className="text-ink-soft">Anniversary:</span> <strong className="font-mono">{viewCustomer.anniversary_date || '—'}</strong></div>
              <div><span className="text-ink-soft">Outstanding:</span> <strong className="font-mono">{inr(viewCustomer.outstanding)}</strong></div>
              <div><span className="text-ink-soft">GSTIN:</span> <strong className="font-mono">{viewCustomer.gstin || '—'}</strong></div>
              {viewCustomer.notes && <div className="col-span-2"><span className="text-ink-soft">Notes:</span> <span>{viewCustomer.notes}</span></div>}
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => { setViewCustomer(null); setModalCustomer(viewCustomer); }}>Edit</Button>
              <Button size="sm" onClick={() => setViewCustomer(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}

      {deleteCustomer && (
        <Modal title="Delete Customer" subtitle={deleteCustomer.name} onClose={() => setDeleteCustomer(null)} maxWidth="max-w-sm">
          <div className="space-y-4 text-xs">
            <p className="text-ink-soft">
              Are you sure you want to delete customer <strong className="text-ink">{deleteCustomer.name}</strong> ({deleteCustomer.mobile})?
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDeleteCustomer(null)}>Cancel</Button>
              <Button size="sm" variant="danger" loading={deleting} onClick={confirmDelete}>Delete</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
