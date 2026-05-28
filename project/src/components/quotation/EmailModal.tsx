import { useState } from 'react';
import { X, Mail, Send } from 'lucide-react';
import { Quotation } from '../../lib/types';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { sendEmail } from '../../lib/emailService';
import { buildQuotationEmailHtml } from '../../lib/emailTemplates';
import toast from 'react-hot-toast';

interface EmailModalProps {
  quotation: Quotation;
  htmlContent: string;
  onClose: () => void;
  onSent: () => void;
}

export default function EmailModal({ quotation, htmlContent, onClose, onSent }: EmailModalProps) {
  const { user } = useAuth();
  const company = quotation.company as { company_name: string; company_emails?: { email: string; is_primary: boolean }[] } | undefined;
  const allEmails = company?.company_emails?.map(e => e.email) || [];
  const primaryEmails = company?.company_emails?.filter(e => e.is_primary).map(e => e.email) || [];

  const [selectedEmails, setSelectedEmails] = useState<string[]>(primaryEmails.length ? primaryEmails : allEmails.slice(0, 1));
  const [customEmail, setCustomEmail] = useState('');
  const [subject, setSubject] = useState(`Quotation ${quotation.quotation_number} - ${company?.company_name}`);
  const [body, setBody] = useState(
    `Dear Sir/Madam,\n\nPlease find below our best quotation for your reference.\n\nFor any queries, please feel free to reach out.\n\nBest Regards,\nLife Chem Pharma`
  );
  const [sending, setSending] = useState(false);

  function toggleEmail(email: string) {
    setSelectedEmails(e => e.includes(email) ? e.filter(x => x !== email) : [...e, email]);
  }

  function addCustomEmail() {
    const email = customEmail.trim();
    if (!email || !/\S+@\S+\.\S+/.test(email)) { toast.error('Invalid email'); return; }
    if (!selectedEmails.includes(email)) setSelectedEmails(e => [...e, email]);
    setCustomEmail('');
  }

  async function handleSend() {
    if (selectedEmails.length === 0) { toast.error('Select at least one recipient'); return; }
    setSending(true);

    try {
      const html = buildQuotationEmailHtml(body, htmlContent);
      const result = await sendEmail({
        to: selectedEmails,
        subject,
        html,
        text: body,
      });

      if (!result.success) {
        toast.error(result.error || 'Failed to send email');
        return;
      }

      await supabase.from('email_logs').insert({
        quotation_id: quotation.id,
        sent_to: selectedEmails,
        subject,
        body: html,
        status: 'sent',
        created_by: user?.id,
      });

      toast.success('Email sent successfully');
      onSent();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to send email';
      toast.error(msg);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl flex flex-col max-h-[90vh] animate-slide-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-100">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary-600" />
            <h2 className="text-base font-semibold text-surface-900">Send Quotation</h2>
          </div>
          <button onClick={onClose} className="p-1 text-surface-400 hover:text-surface-600 hover:bg-surface-100 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label className="form-label">To</label>
            <div className="border border-surface-200 rounded-lg p-3 space-y-1.5">
              {allEmails.map(email => (
                <label key={email} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedEmails.includes(email)}
                    onChange={() => toggleEmail(email)}
                    className="rounded border-surface-300 text-primary-600"
                  />
                  <span className="text-sm text-surface-700">{email}</span>
                </label>
              ))}
              <div className="flex gap-2 mt-2 pt-2 border-t border-surface-100">
                <input
                  value={customEmail}
                  onChange={e => setCustomEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addCustomEmail()}
                  placeholder="Add custom email..."
                  className="form-input flex-1 text-sm"
                  type="email"
                />
                <button onClick={addCustomEmail} className="btn btn-ghost btn-sm">Add</button>
              </div>
              {selectedEmails.filter(e => !allEmails.includes(e)).map(email => (
                <label key={email} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked onChange={() => toggleEmail(email)} className="rounded border-surface-300 text-primary-600" />
                  <span className="text-sm text-surface-700">{email}</span>
                  <span className="text-2xs text-surface-400">(custom)</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="form-label">Subject</label>
            <input value={subject} onChange={e => setSubject(e.target.value)} className="form-input" />
          </div>

          <div>
            <label className="form-label">Email Body</label>
            <textarea value={body} onChange={e => setBody(e.target.value)} className="form-input resize-none" rows={5} />
          </div>

          <div className="bg-surface-50 border border-surface-200 rounded-lg p-3">
            <p className="text-xs text-surface-500">
              The formatted quotation table will be included below your message in the email.
            </p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-surface-100 flex items-center justify-end gap-2">
          <button onClick={onClose} className="btn btn-secondary btn-sm">Cancel</button>
          <button onClick={handleSend} disabled={sending || selectedEmails.length === 0} className="btn btn-primary btn-sm">
            {sending
              ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <Send className="w-3.5 h-3.5" />
            }
            Send Quotation
          </button>
        </div>
      </div>
    </div>
  );
}
