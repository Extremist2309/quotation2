import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { User, Lock, Info, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import toast from 'react-hot-toast';

export default function Settings() {
  const { user } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleChangePassword() {
    if (!newPassword || newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error(error.message);
    else {
      toast.success('Password updated');
      setNewPassword('');
      setConfirmPassword('');
    }
    setSaving(false);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="page-title">Settings</h1>

      {/* Account Info */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-4 h-4 text-surface-500" />
          <h2 className="text-sm font-semibold text-surface-800">Account</h2>
        </div>
        <div className="space-y-3">
          <div>
            <label className="form-label">Email</label>
            <input value={user?.email || ''} className="form-input bg-surface-50" disabled />
          </div>
          <div>
            <label className="form-label">User ID</label>
            <input value={user?.id || ''} className="form-input bg-surface-50 font-mono text-xs" disabled />
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-4 h-4 text-surface-500" />
          <h2 className="text-sm font-semibold text-surface-800">Change Password</h2>
        </div>
        <div className="space-y-3">
          <div>
            <label className="form-label">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="form-input"
              placeholder="Minimum 6 characters"
            />
          </div>
          <div>
            <label className="form-label">Confirm Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              className="form-input"
              placeholder="Repeat new password"
            />
          </div>
          <button onClick={handleChangePassword} disabled={saving} className="btn btn-primary btn-sm">
            {saving ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Update Password'}
          </button>
        </div>
      </div>

      {/* Email (Resend) */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Mail className="w-4 h-4 text-surface-500" />
          <h2 className="text-sm font-semibold text-surface-800">Email (Resend API)</h2>
        </div>
        <p className="text-sm text-surface-600 leading-relaxed">
          Quotation and reminder emails are sent via the Supabase Edge Function <code className="text-xs bg-surface-100 px-1 rounded">send-email</code>.
          Deploy the function and set these secrets in your Supabase project:
        </p>
        <ul className="mt-3 text-xs text-surface-600 space-y-1 font-mono bg-surface-50 rounded-lg p-3 border border-surface-100">
          <li>RESEND_API_KEY — from resend.com</li>
          <li>FROM_EMAIL — verified sender (e.g. quotes@yourdomain.com)</li>
        </ul>
        <p className="text-xs text-surface-500 mt-3">
          Deploy: <code className="bg-surface-100 px-1 rounded">supabase functions deploy send-email</code>
        </p>
      </div>

      <div className="card p-6">
        <h2 className="text-sm font-semibold text-surface-800 mb-2">Product catalog</h2>
        <p className="text-sm text-surface-500 mb-3">Manage products used in quotations and price master.</p>
        <Link to="/products" className="btn btn-secondary btn-sm">Open Products</Link>
      </div>

      {/* App Info */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Info className="w-4 h-4 text-surface-500" />
          <h2 className="text-sm font-semibold text-surface-800">About Life Chem Quotation System</h2>
        </div>
        <div className="space-y-2 text-sm text-surface-600">
          <p><span className="font-medium text-surface-700">Version:</span> 1.0.0</p>
          <p><span className="font-medium text-surface-700">Stack:</span> React + Supabase + PostgreSQL</p>
          <p className="text-surface-500 mt-3 text-xs leading-relaxed">
            ChemQuote is a production-ready chemical/pharma quotation management system.
            It replaces spreadsheet-based workflows with a fast, scalable CRM + quotation engine.
          </p>
        </div>
      </div>

      {/* Data Management */}
      <div className="card p-6 border-red-100">
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-sm font-semibold text-red-700">Data Management</h2>
        </div>
        <p className="text-sm text-surface-500 mb-4">
          Export all your data as Excel for backup or migration.
        </p>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              const [{ data: companies }, { data: products }] = await Promise.all([
                supabase.from('companies').select('*, company_emails(*)'),
                supabase.from('products').select('*'),
              ]);

              const { utils, writeFile } = await import('xlsx');
              const wb = utils.book_new();

              if (companies) {
                const rows = companies.flatMap((c: { company_name: string; phone: string; address: string; company_emails?: { email: string }[] }) => [{
                  'Company': c.company_name,
                  'Phone': c.phone,
                  'Address': c.address,
                  'Email1': c.company_emails?.[0]?.email || '',
                  'Email2': c.company_emails?.[1]?.email || '',
                }]);
                utils.book_append_sheet(wb, utils.json_to_sheet(rows), 'Companies');
              }

              if (products) {
                utils.book_append_sheet(wb, utils.json_to_sheet(
                  products.map((p: { product_name: string; cas_number: string; category: string }) => ({
                    'Product': p.product_name,
                    'CAS': p.cas_number,
                    'Category': p.category,
                  }))
                ), 'Products');
              }

              writeFile(wb, 'chemquote_backup.xlsx');
              toast.success('Backup downloaded');
            }}
            className="btn btn-secondary btn-sm"
          >
            Export Full Backup
          </button>
        </div>
      </div>
    </div>
  );
}
