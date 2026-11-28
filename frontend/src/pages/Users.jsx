import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck, Edit2, Search, Eye, Trash2 } from 'lucide-react';
import { usersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { cleanPayload, getErrorMessage, isValidEmail, isValidPhone, normalizePhone, toArray } from '../utils/format.js';

function UserForm({ initial, roles, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [form, setForm] = useState({
    name: initial?.name || '',
    email: initial?.email || '',
    phone: initial?.phone || '',
    password: '',
    role_id: initial?.role_id || '',
    is_active: initial?.is_active ?? 1,
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(form.email, true)) {
      toast('Please enter a valid email address', 'error');
      return;
    }
    if (form.phone && !isValidPhone(form.phone)) {
      toast('Phone number must be a valid 10-digit mobile number', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = cleanPayload({
        ...form,
        email: form.email.trim(),
        phone: form.phone ? normalizePhone(form.phone) : '',
      });
      if (isEdit) {
        if (!payload.password) delete payload.password;
        await usersApi.update(initial.id, payload);
        toast('User updated');
      } else {
        await usersApi.create(payload);
        toast('User created');
      }
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save user'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isEdit ? `Edit ${initial.name}` : 'Add Staff User'} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2">
          <label className="form-label">Full Name *</label>
          <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Email *</label>
          <input required type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className="form-input" />
          {form.email && !isValidEmail(form.email) && (
            <p className="mt-1 text-[11px] font-medium text-danger">Invalid email format</p>
          )}
        </div>
        <div>
          <label className="form-label">Phone (10 digits)</label>
          <input type="tel" maxLength={15} placeholder="9842252283" value={form.phone} onChange={(e) => set('phone', e.target.value)} className="form-input font-mono" />
          {form.phone && !isValidPhone(form.phone) && (
            <p className="mt-1 text-[11px] font-medium text-danger">Enter 10 digits</p>
          )}
        </div>
        <div>
          <label className="form-label">{isEdit ? 'New Password (optional)' : 'Password *'}</label>
          <input required={!isEdit} type="password" value={form.password} onChange={(e) => set('password', e.target.value)} className="form-input" />
        </div>
        <div>
          <label className="form-label">Role *</label>
          <select required value={form.role_id} onChange={(e) => set('role_id', e.target.value)} className="form-input">
            <option value="">Select role</option>
            {toArray(roles).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        {isEdit && (
          <div className="col-span-2">
            <label className="form-label">Account Status</label>
            <select value={form.is_active} onChange={(e) => set('is_active', Number(e.target.value))} className="form-input">
              <option value={1}>Active</option>
              <option value={0}>Inactive</option>
            </select>
          </div>
        )}
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{isEdit ? 'Update User' : 'Create User'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RolePermissionsEditor({ roles, permissions }) {
  const toast = useToast();
  const [roleId, setRoleId] = useState('');
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!roleId && roles.length > 0) {
      setRoleId(String(roles[0].id));
    }
  }, [roles, roleId]);

  const grantedQ = useQuery({
    queryKey: ['role-permissions', roleId],
    queryFn: () => usersApi.rolePermissions(roleId),
    enabled: !!roleId,
  });

  const current = toArray(grantedQ.data);
  const activeList = selected ?? current;
  const activeSet = new Set(activeList);

  const toggle = (permId) => {
    const next = activeSet.has(permId)
      ? activeList.filter((p) => p !== permId)
      : [...activeList, permId];
    setSelected(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      await usersApi.setRolePermissions(roleId, activeList);
      toast('Permissions updated');
      setSelected(null);
      grantedQ.refetch();
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to update permissions'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const grouped = toArray(permissions).reduce((acc, p) => {
    (acc[p.module] ||= []).push(p);
    return acc;
  }, {});

  return (
    <Card
      title="Role Permissions Matrix"
      subtitle="Fine-tune module permissions per role"
      actions={
        <div className="flex items-center gap-2">
          <select
            value={roleId}
            onChange={(e) => {
              setRoleId(e.target.value);
              setSelected(null);
            }}
            className="form-input w-44"
          >
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <Button size="sm" onClick={save} loading={saving} disabled={!roleId}>Save Permissions</Button>
        </div>
      }
    >
      {grantedQ.isLoading ? (
        <LoadingBlock label="Loading permissions…" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(grouped).map(([module, perms]) => (
            <div key={module} className="rounded-xl border border-border/80 bg-surface-alt/40 p-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gold-dark">{module}</div>
              <div className="space-y-1">
                {perms.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-ink">
                    <input type="checkbox" checked={activeSet.has(p.id)} onChange={() => toggle(p.id)} />
                    <span className="font-mono">{p.code}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function Users() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [modalUser, setModalUser] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const qc = useQueryClient();
  const usersQ = useQuery({
    queryKey: ['users', page, search],
    queryFn: () => usersApi.list({ page, limit: 10, search: search || undefined }),
  });

  const confirmDelete = async () => {
    if (!deleteUser) return;
    setDeleting(true);
    try {
      await usersApi.remove(deleteUser.id);
      toast(`User "${deleteUser.name}" deleted`);
      setDeleteUser(null);
      qc.invalidateQueries({ queryKey: ['users'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to delete user'), 'error');
    } finally {
      setDeleting(false);
    }
  };
  const rolesQ = useQuery({ queryKey: ['roles'], queryFn: usersApi.roles });
  const permissionsQ = useQuery({ queryKey: ['permissions'], queryFn: usersApi.permissions });

  const users = toArray(usersQ.data);
  const roles = toArray(rolesQ.data);
  const permissions = toArray(permissionsQ.data);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={ShieldCheck}
        title="Staff Users & Role Permissions"
        subtitle="Manage showroom user accounts & role-based access control"
        actions={<Button icon={<Plus size={16} />} onClick={() => setModalUser({})}>Add User</Button>}
      />

      {usersQ.isError && <ErrorBanner error={usersQ.error} onRetry={usersQ.refetch} />}

      <Card title="Showroom Users">
        <div className="mb-4 max-w-sm relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search name, email, phone or role…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-9"
          />
        </div>
        {usersQ.isLoading ? (
          <LoadingBlock label="Loading users…" />
        ) : users.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No users found" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="font-medium text-ink">{u.name}</td>
                    <td className="text-xs text-ink-soft">{u.email}</td>
                    <td className="font-mono text-xs">{u.phone || '—'}</td>
                    <td><Badge variant="gold">{u.role_name}</Badge></td>
                    <td><Badge variant={u.is_active ? 'success' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge></td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button size="xs" variant="ghost" icon={<Eye size={13} />} onClick={() => setViewUser(u)} title="View User" />
                        <Button size="xs" variant="ghost" icon={<Edit2 size={13} />} onClick={() => setModalUser(u)} title="Edit User" />
                        {Number(u.id) !== Number(currentUser?.id) && Number(u.id) !== 1 && (
                          <Button size="xs" variant="ghost" className="text-danger hover:bg-danger/10" icon={<Trash2 size={13} />} onClick={() => setDeleteUser(u)} title="Delete User" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={usersQ.data?.total_pages || 1} total={usersQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {!usersQ.isError && <RolePermissionsEditor roles={roles} permissions={permissions} />}

      {modalUser && (
        <UserForm
          initial={modalUser}
          roles={roles}
          onClose={() => setModalUser(null)}
          onSaved={() => {
            setModalUser(null);
            qc.invalidateQueries({ queryKey: ['users'] });
          }}
        />
      )}

      {viewUser && (
        <Modal title={viewUser.name} subtitle={viewUser.email} onClose={() => setViewUser(null)} maxWidth="max-w-md">
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-surface-alt p-3.5">
              <div><span className="text-ink-soft">Role:</span> <Badge variant="gold">{viewUser.role_name}</Badge></div>
              <div><span className="text-ink-soft">Status:</span> <Badge variant={viewUser.is_active ? 'success' : 'neutral'}>{viewUser.is_active ? 'Active' : 'Inactive'}</Badge></div>
              <div><span className="text-ink-soft">Email:</span> <strong className="break-all">{viewUser.email}</strong></div>
              <div><span className="text-ink-soft">Phone:</span> <strong className="font-mono">{viewUser.phone || '—'}</strong></div>
              <div><span className="text-ink-soft">Language:</span> <strong>{viewUser.preferred_language || 'en'}</strong></div>
              <div><span className="text-ink-soft">Theme:</span> <strong>{viewUser.preferred_theme || 'light'}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => { setViewUser(null); setModalUser(viewUser); }}>Edit</Button>
              <Button size="sm" onClick={() => setViewUser(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}

      {deleteUser && (
        <Modal title="Delete User" subtitle={deleteUser.name} onClose={() => setDeleteUser(null)} maxWidth="max-w-sm">
          <div className="space-y-4 text-xs">
            <p className="text-ink-soft">
              Are you sure you want to delete staff user <strong className="text-ink">{deleteUser.name}</strong> ({deleteUser.email})?
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDeleteUser(null)}>Cancel</Button>
              <Button size="sm" variant="danger" loading={deleting} onClick={confirmDelete}>Delete</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
