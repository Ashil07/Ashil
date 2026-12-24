/** What the project form asks for. The page and the server both check it with this. */
export type Message = { name: string; email: string; project: string };
export type Problems = Partial<Record<keyof Message, string>>;
export const LIMITS = { name: 80, email: 160, project: 3000 };

export function check(m: Message): Problems {
  const p: Problems = {};
  if (!m.name.trim()) p.name = 'Add your name so I know who’s asking.';
  else if (m.name.length > LIMITS.name) p.name = 'That name is too long for this box.';
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(m.email.trim())) p.email = 'Add an email I can reply to, like you@example.com.';
  else if (m.email.length > LIMITS.email) p.email = 'That email is too long for this box.';
  if (m.project.trim().length < 10) p.project = 'Tell me a little more, a sentence is enough.';
  else if (m.project.length > LIMITS.project) p.project = 'That’s a lot of detail. Keep it under 3,000 characters.';
  return p;
}
