export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text?: string;
  kind: 'invoice' | 'password-reset' | 'payment-receipt' | 'sales-return' | 'test';
}

/** Deliberately never includes response bodies, API keys, recipient addresses or reset links. */
export class BrevoDeliveryError extends Error {}

export const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export function isMailAddress(value: string): boolean {
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);
}

export function parseSender(from: string, defaultName = 'New Auto Palace') {
  const match = from.trim().match(/^(.*?)\s*<([^<>]+)>$/);
  return {
    email: (match ? match[2] : from).trim(),
    name: match?.[1].trim().replace(/^"|"$/g, '') || defaultName,
  };
}

function explainStatus(status: number) {
  if (status === 401 || status === 403) return 'check the API key, transactional email permission, IP restrictions and account activation';
  if (status === 400 || status === 422) return 'check the verified sender and recipient email address';
  if (status === 402 || status === 429) return 'check email credits, account limits and rate limits';
  if (status >= 500) return 'Brevo service unavailable';
  return 'unexpected Brevo response';
}

/** A single HTTPS request, bounded even if response body stalls. No automatic retry:
 * an ambiguous network failure may occur after Brevo accepted the email. */
export async function sendBrevoEmail(config: BrevoConfig, mail: OutgoingMail, request: typeof fetch = fetch): Promise<string> {
  if (!config.apiKey.trim() || !isMailAddress(config.senderEmail)) {
    throw new BrevoDeliveryError('Brevo API configuration incomplete: set BREVO_API_KEY and a verified sender address');
  }
  if (!isMailAddress(mail.to)) throw new BrevoDeliveryError('Invalid recipient email address');
  try {
    const response = await request(BREVO_ENDPOINT, {
      method: 'POST',
      headers: { 'api-key': config.apiKey.trim(), accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { email: config.senderEmail, name: config.senderName },
        to: [{ email: mail.to }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        tags: ['new-auto-palace', mail.kind],
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      // Cancel unexpected/error bodies; never print their contents.
      void response.body?.cancel().catch(() => undefined);
      throw new BrevoDeliveryError(`Brevo HTTP ${response.status}: ${explainStatus(response.status)}`);
    }
    const result: unknown = await response.json();
    const id = (result as { messageId?: unknown } | null)?.messageId;
    if (typeof id !== 'string' || !id.trim()) {
      throw new BrevoDeliveryError('Brevo returned no message ID; acceptance could not be confirmed');
    }
    return id;
  } catch (error) {
    if (error instanceof BrevoDeliveryError) throw error;
    if (error && typeof error === 'object' && 'name' in error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new BrevoDeliveryError('Brevo request timed out; check transactional logs before retrying');
    }
    throw new BrevoDeliveryError('Brevo network or response error; check backend HTTPS access and transactional logs');
  }
}
