import { buildReminderEmailBody, ReminderEmailData } from './reminderEmail';

function extractBodyContent(html: string): string {
  const match = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return match ? match[1].trim() : html;
}

export function buildQuotationEmailHtml(introText: string, quotationHtmlContent: string): string {
  const intro = introText.replace(/\n/g, '<br/>');
  const body = extractBodyContent(quotationHtmlContent);

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/></head>
<body style="font-family: Arial, sans-serif; font-size: 14px; color: #1a1a1a; line-height: 1.5; margin: 0; padding: 16px;">
  <p style="margin-bottom: 16px;">${intro}</p>
  <div>${body}</div>
</body>
</html>`;
}

export function buildReminderEmailHtml(data: ReminderEmailData): string {
  const text = buildReminderEmailBody(data);
  const htmlBody = text.split('\n\n').map(p => `<p style="margin: 0 0 12px;">${p.replace(/\n/g, '<br/>')}</p>`).join('');

  return `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/></head>
<body style="font-family: Arial, sans-serif; font-size: 14px; color: #1a1a1a; line-height: 1.6; margin: 0; padding: 16px;">
  ${htmlBody}
</body>
</html>`;
}
