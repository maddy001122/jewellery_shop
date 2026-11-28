import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Settings as SettingsIcon, Building2, Sliders, Tags, Percent } from 'lucide-react';
import { settingsApi, categoriesApi, taxCodesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, isValidEmail, isValidPhone, normalizePhone, toArray } from '../utils/format.js';

export default function Settings() {
  const { can } = useAuth();
  const toast = useToast();
  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });
  const categoriesQ = useQuery({ queryKey: ['categories'], queryFn: () => categoriesApi.list({ limit: 100 }) });
  const taxCodesQ = useQuery({ queryKey: ['tax-codes'], queryFn: () => taxCodesApi.list() });

  const [company, setCompany] = useState({});
  const [settings, setSettings] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settingsQ.data) {
      setCompany(settingsQ.data.company || {});
      setSettings(settingsQ.data.settings || {});
    }
  }, [settingsQ.data]);

  const save = async () => {
    if (company.phone && !isValidPhone(company.phone)) {
      toast('Please enter a valid 10-digit Shop Phone No', 'error');
      return;
    }
    if (company.email && !isValidEmail(company.email)) {
      toast('Please enter a valid Shop Email address', 'error');
      return;
    }
    setSaving(true);
    try {
      const cleanedCompany = {
        ...company,
        phone: company.phone ? normalizePhone(company.phone) : null,
        email: company.email ? company.email.trim() : null,
      };
      await settingsApi.update({ company: cleanedCompany, settings });
      toast('Settings saved');
      settingsQ.refetch();
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to save settings'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const canManage = can('settings.manage');
  const categories = toArray(categoriesQ.data);
  const taxCodes = toArray(taxCodesQ.data);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={SettingsIcon}
        title="Shop Settings & Masters"
        subtitle="Configure showroom identity, GSTIN, billing defaults & tax slabs"
        actions={
          canManage && (
            <Button onClick={save} loading={saving}>Save Changes</Button>
          )
        }
      />

      {settingsQ.isError && <ErrorBanner error={settingsQ.error} onRetry={settingsQ.refetch} />}
      {taxCodesQ.isError && <ErrorBanner error={taxCodesQ.error} onRetry={taxCodesQ.refetch} />}

      {settingsQ.isLoading ? (
        <LoadingBlock label="Loading shop settings…" />
      ) : (
        <>
          <Card title="Shop Details & Profile" icon={Building2}>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="form-label">Shop Name</label>
                <input value={company.name || ''} onChange={(e) => setCompany({ ...company, name: e.target.value })} className="form-input" disabled={!canManage} />
              </div>
              <div>
                <label className="form-label">Phone No (10 digits)</label>
                <input
                  type="tel"
                  maxLength={15}
                  placeholder="e.g. 9842252283"
                  value={company.phone || ''}
                  onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                  className="form-input font-mono"
                  disabled={!canManage}
                />
                {company.phone && !isValidPhone(company.phone) && (
                  <p className="mt-1 text-[11px] font-medium text-danger">Enter a valid 10-digit mobile/phone number</p>
                )}
              </div>
              <div>
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  placeholder="showroom@domain.com"
                  value={company.email || ''}
                  onChange={(e) => setCompany({ ...company, email: e.target.value })}
                  className="form-input"
                  disabled={!canManage}
                />
                {company.email && !isValidEmail(company.email) && (
                  <p className="mt-1 text-[11px] font-medium text-danger">Enter a valid email address</p>
                )}
              </div>
              <div>
                <label className="form-label">GSTIN</label>
                <input value={company.gstin || ''} onChange={(e) => setCompany({ ...company, gstin: e.target.value })} className="form-input font-mono uppercase" disabled={!canManage} />
              </div>
              <div>
                <label className="form-label">City</label>
                <input value={company.city || ''} onChange={(e) => setCompany({ ...company, city: e.target.value })} className="form-input" disabled={!canManage} />
              </div>
              <div>
                <label className="form-label">State Code</label>
                <input value={company.state_code || ''} onChange={(e) => setCompany({ ...company, state_code: e.target.value })} className="form-input font-mono" disabled={!canManage} />
              </div>
              <div className="sm:col-span-2">
                <label className="form-label">Address</label>
                <input value={company.address || ''} onChange={(e) => setCompany({ ...company, address: e.target.value })} className="form-input" disabled={!canManage} />
              </div>
            </div>
          </Card>

          <Card title="Billing & Valuation Defaults" icon={Sliders}>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3">
              <div>
                <label className="form-label">Weight Display Unit</label>
                <select value={settings.weight_display_unit || 'g'} onChange={(e) => setSettings({ ...settings, weight_display_unit: e.target.value })} className="form-input" disabled={!canManage}>
                  <option value="g">Gram (g)</option>
                  <option value="kg">Kilogram (kg)</option>
                  <option value="ct">Carat (ct)</option>
                  <option value="pavan">Pavan (8g)</option>
                </select>
              </div>
              <div>
                <label className="form-label">GST Mode Default</label>
                <select value={settings.gst_mode_default || 'exclusive'} onChange={(e) => setSettings({ ...settings, gst_mode_default: e.target.value })} className="form-input" disabled={!canManage}>
                  <option value="exclusive">Exclusive</option>
                  <option value="inclusive">Inclusive</option>
                </select>
              </div>
              <div>
                <label className="form-label">Allow Negative Stock</label>
                <select value={settings.allow_negative_stock || '0'} onChange={(e) => setSettings({ ...settings, allow_negative_stock: e.target.value })} className="form-input" disabled={!canManage}>
                  <option value="0">No</option>
                  <option value="1">Yes</option>
                </select>
              </div>
              <div>
                <label className="form-label">Old Gold Melting Deduction %</label>
                <input type="number" step="0.01" value={settings.old_gold_melting_deduction_default_percent || ''} onChange={(e) => setSettings({ ...settings, old_gold_melting_deduction_default_percent: e.target.value })} className="form-input font-mono" disabled={!canManage} />
              </div>
              <div>
                <label className="form-label">Metal Rate Cache (minutes)</label>
                <input type="number" value={settings.metal_rate_cache_minutes || ''} onChange={(e) => setSettings({ ...settings, metal_rate_cache_minutes: e.target.value })} className="form-input font-mono" disabled={!canManage} />
              </div>
              <div>
                <label className="form-label">Discount % Limit (No Approval)</label>
                <input type="number" step="0.01" value={settings.discount_percent_limit_without_approval || ''} onChange={(e) => setSettings({ ...settings, discount_percent_limit_without_approval: e.target.value })} className="form-input font-mono" disabled={!canManage} />
              </div>
            </div>
            {canManage && <Button className="mt-4" onClick={save} loading={saving}>Save Settings</Button>}
          </Card>

          <Card title="Jewellery Categories" icon={Tags} subtitle={`${categories.length} configured categories`}>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <Badge key={c.id} variant="gold">{c.name}</Badge>
              ))}
            </div>
          </Card>

          <Card title="Tax Codes (GST)" icon={Percent}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>HSN</th>
                    <th className="text-right">CGST</th>
                    <th className="text-right">SGST</th>
                    <th className="text-right">IGST</th>
                  </tr>
                </thead>
                <tbody>
                  {taxCodes.map((tc) => (
                    <tr key={tc.id}>
                      <td className="font-medium">
                        {tc.name} {Number(tc.is_default) === 1 && <Badge variant="info" className="ml-1.5">Default</Badge>}
                      </td>
                      <td className="font-mono text-xs">{tc.hsn_code || '—'}</td>
                      <td className="text-right font-mono">{tc.cgst_rate}%</td>
                      <td className="text-right font-mono">{tc.sgst_rate}%</td>
                      <td className="text-right font-mono">{tc.igst_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
