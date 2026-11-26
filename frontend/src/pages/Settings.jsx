import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { settingsApi, categoriesApi, taxCodesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Settings() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, refetch } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });
  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: () => categoriesApi.list({ limit: 100 }) });
  const { data: taxCodes } = useQuery({ queryKey: ['tax-codes'], queryFn: () => taxCodesApi.list() });
  const [company, setCompany] = useState({});
  const [settings, setSettings] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) { setCompany(data.company || {}); setSettings(data.settings || {}); }
  }, [data]);

  const save = async () => {
    setSaving(true);
    try {
      await settingsApi.update({ company, settings });
      toast('Settings saved');
      refetch();
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to save', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Shop Details">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-sm font-medium">Shop Name</label>
            <input value={company.name || ''} onChange={(e) => setCompany({ ...company, name: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
          <div><label className="text-sm font-medium">GSTIN</label>
            <input value={company.gstin || ''} onChange={(e) => setCompany({ ...company, gstin: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
          <div><label className="text-sm font-medium">State Code</label>
            <input value={company.state_code || ''} onChange={(e) => setCompany({ ...company, state_code: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
          <div><label className="text-sm font-medium">Address</label>
            <input value={company.address || ''} onChange={(e) => setCompany({ ...company, address: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
        </div>
      </Card>

      <Card title="Billing Defaults">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div><label className="text-sm font-medium">Weight Display Unit</label>
            <select value={settings.weight_display_unit || 'g'} onChange={(e) => setSettings({ ...settings, weight_display_unit: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')}>
              <option value="g">Gram</option><option value="kg">Kilogram</option><option value="ct">Carat</option><option value="pavan">Pavan</option>
            </select></div>
          <div><label className="text-sm font-medium">GST Mode Default</label>
            <select value={settings.gst_mode_default || 'exclusive'} onChange={(e) => setSettings({ ...settings, gst_mode_default: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')}>
              <option value="exclusive">Exclusive</option><option value="inclusive">Inclusive</option>
            </select></div>
          <div><label className="text-sm font-medium">Allow Negative Stock</label>
            <select value={settings.allow_negative_stock || '0'} onChange={(e) => setSettings({ ...settings, allow_negative_stock: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')}>
              <option value="0">No</option><option value="1">Yes</option>
            </select></div>
          <div><label className="text-sm font-medium">Old Gold Melting Deduction % (default)</label>
            <input type="number" step="0.01" value={settings.old_gold_melting_deduction_default_percent || ''} onChange={(e) => setSettings({ ...settings, old_gold_melting_deduction_default_percent: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
          <div><label className="text-sm font-medium">Metal Rate Cache (minutes)</label>
            <input type="number" value={settings.metal_rate_cache_minutes || ''} onChange={(e) => setSettings({ ...settings, metal_rate_cache_minutes: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
          <div><label className="text-sm font-medium">Discount % Limit (no approval)</label>
            <input type="number" step="0.01" value={settings.discount_percent_limit_without_approval || ''} onChange={(e) => setSettings({ ...settings, discount_percent_limit_without_approval: e.target.value })} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" disabled={!can('settings.manage')} /></div>
        </div>
        {can('settings.manage') && <Button className="mt-4" onClick={save} loading={saving}>Save Settings</Button>}
      </Card>

      <Card title="Categories">
        <div className="flex flex-wrap gap-2">
          {categories?.data?.map((c) => <span key={c.id} className="rounded-full bg-surface-alt px-3 py-1 text-xs">{c.name}</span>)}
        </div>
      </Card>

      <Card title="Tax Codes">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Name</th><th className="pb-2">HSN</th><th className="pb-2 text-right">CGST</th><th className="pb-2 text-right">SGST</th><th className="pb-2 text-right">IGST</th></tr></thead>
          <tbody>
            {taxCodes?.map((tc) => (
              <tr key={tc.id} className="border-t border-border"><td className="py-2">{tc.name}</td><td className="py-2">{tc.hsn_code}</td>
                <td className="py-2 text-right">{tc.cgst_rate}%</td><td className="py-2 text-right">{tc.sgst_rate}%</td><td className="py-2 text-right">{tc.igst_rate}%</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
