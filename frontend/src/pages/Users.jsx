import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { usersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';

function UserForm({ roles, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role_id: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await usersApi.create(form);
      toast('User created');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">Add User</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="text-sm font-medium">Name</label>
            <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Email</label>
            <input required type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Phone</label>
            <input value={form.phone} onChange={(e) => set('phone', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Password</label>
            <input required type="password" value={form.password} onChange={(e) => set('password', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Role</label>
            <select required value={form.role_id} onChange={(e) => set('role_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{roles?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </div>
  );
}

function RolePermissionsEditor({ roles, permissions }) {
  const toast = useToast();
  const [roleId, setRoleId] = useState(roles?.[0]?.id || '');
  const { data: granted, refetch } = useQuery({ queryKey: ['role-permissions', roleId], queryFn: () => usersApi.rolePermissions(roleId), enabled: !!roleId });
  const [selected, setSelected] = useState([]);

  useState(() => {}, []);
  const current = granted || [];

  const toggle = (permId) => {
    const set = selected.length ? selected : current;
    const next = set.includes(permId) ? set.filter((p) => p !== permId) : [...set, permId];
    setSelected(next);
  };

  const save = async () => {
    try {
      await usersApi.setRolePermissions(roleId, selected.length ? selected : current);
      toast('Permissions updated');
      refetch();
    } catch (e) {
      toast(e.response?.data?.error || 'Failed', 'error');
    }
  };

  const activeSet = new Set(selected.length ? selected : current);
  const grouped = (permissions || []).reduce((acc, p) => { (acc[p.module] ||= []).push(p); return acc; }, {});

  return (
    <Card title="Role Permissions">
      <select value={roleId} onChange={(e) => { setRoleId(e.target.value); setSelected([]); }} className="mb-3 rounded-lg border border-border px-3 py-2 text-sm">
        {roles?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(grouped).map(([module, perms]) => (
          <div key={module} className="rounded-lg border border-border p-2">
            <div className="mb-1 text-xs font-semibold uppercase text-ink-soft">{module}</div>
            {perms.map((p) => (
              <label key={p.id} className="flex items-center gap-2 py-0.5 text-sm">
                <input type="checkbox" checked={activeSet.has(p.id)} onChange={() => toggle(p.id)} />
                {p.code}
              </label>
            ))}
          </div>
        ))}
      </div>
      <Button className="mt-3" onClick={save}>Save Permissions</Button>
    </Card>
  );
}

export default function Users() {
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();
  const { data: users } = useQuery({ queryKey: ['users'], queryFn: usersApi.list });
  const { data: roles } = useQuery({ queryKey: ['roles'], queryFn: usersApi.roles });
  const { data: permissions } = useQuery({ queryKey: ['permissions'], queryFn: usersApi.permissions });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add User</Button></div>
      <Card title="Users">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Name</th><th className="pb-2">Email</th><th className="pb-2">Role</th><th className="pb-2">Status</th></tr></thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.id} className="border-t border-border"><td className="py-2">{u.name}</td><td className="py-2">{u.email}</td><td className="py-2">{u.role_name}</td>
                <td className="py-2"><Badge variant={u.is_active ? 'success' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge></td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      <RolePermissionsEditor roles={roles} permissions={permissions} />
      {showForm && <UserForm roles={roles} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['users'] }); }} />}
    </div>
  );
}
