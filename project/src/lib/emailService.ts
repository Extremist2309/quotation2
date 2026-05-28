import { supabase } from '../integrations/supabase/client';

export interface SendEmailParams {
  to: string[];
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

export async function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  try {
    const sessionRes = await supabase.auth.getSession();
    const accessToken = sessionRes.data.session?.access_token;

    const { data, error } = await supabase.functions.invoke('send-email', {
      body: {
        to: params.to,
        subject: params.subject,
        html: params.html,
        // Optional; the Edge Function accepts it.
        text: params.text,
      },
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    if (error) return { success: false, error: error.message };
    if (data?.error) return { success: false, error: data.error };
    return { success: true, id: data?.id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed to send email request';
    return { success: false, error: msg };
  }
}
