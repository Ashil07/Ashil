/**
 * Emails the project form to Ashil through the same Gmail account. Runs on the server, so the app password never reaches the browser.
 * Settings: GMAIL_USER (the Gmail address) and GMAIL_APP_PASSWORD (the 16 letters Google gives for one app).
 */
import { createTransport } from 'nodemailer';
import { check, type Message } from '../src/street/message.js';

declare const process: { env: Record<string, string | undefined> };
const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** Five messages in ten minutes from one address is plenty. Each server copy counts for itself, so this only slows spam down. */
const seen = new Map<string, number[]>();
function tooMany(who: string) {
  const now = Date.now();
  const recent = (seen.get(who) ?? []).filter((t) => now - t < 600_000);
  recent.push(now);
  if (seen.size > 500) seen.clear();
  seen.set(who, recent);
  return recent.length > 5;
}

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text().catch(() => '');
  if (raw.length > 20_000) return answer(413, { ok: false, error: 'invalid' });
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { return answer(400, { ok: false, error: 'invalid' }); }
  if (!data || typeof data !== 'object') return answer(400, { ok: false, error: 'invalid' });
  /* People never see this box, so only a robot fills it in. */
  if (data.website) return answer(200, { ok: true });
  const text = (k: string) => (typeof data[k] === 'string' ? (data[k] as string) : '');
  const m: Message = { name: text('name'), email: text('email').trim(), project: text('project') };
  const problems = check(m);
  if (Object.keys(problems).length) return answer(400, { ok: false, error: 'invalid', problems });
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) return answer(429, { ok: false, error: 'busy' });

  const user = process.env.GMAIL_USER?.trim();
  /* Google shows the password in four groups; the gaps are not part of it. */
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !pass) return answer(503, { ok: false, error: 'not_connected' });
  const name = m.name.replace(/\s+/g, ' ').trim();
  const mail = createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10_000 });
  try {
    await mail.sendMail({
      from: { name: 'Portfolio', address: user }, to: user, replyTo: { name, address: m.email },
      subject: `New project from ${name}`, text: `${name}\n${m.email}\n\n${m.project.trim()}\n`,
    });
    return answer(200, { ok: true });
  } catch (e) {
    /* Only the kind of failure is logged: EAUTH means the app password is wrong or was removed. */
    console.error('Contact form:', (e as { code?: string }).code ?? 'failed');
    return answer(502, { ok: false, error: 'failed' });
  } finally {
    mail.close();
  }
}
