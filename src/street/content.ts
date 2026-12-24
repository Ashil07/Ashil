/** Everything the street says. Change words, links and projects here. */

export type Shop = {
  id: string;
  name: string;
  /** The Japanese half of the sign, and the big character on the doorway curtain. */
  jp: string;
  mark: string;
  line: string;
  details: string;
  stack: string[];
  link?: { href: string; label: string };
  code?: string;
  image?: string;
  /** Where the shop stands on the street, in metres, and how wide its shutter is. */
  x: number;
  width: number;
  sign: { back: string; ink: string; sub: string };
};

export const shops: Shop[] = [
  {
    id: 'dulhan', name: 'Dulhan', jp: '花嫁衣装', mark: '花',
    line: 'Bridal rentals, run from one screen.',
    details: 'The shop floor sees stock, bookings, collections and returns in one place, with separate sign-ins for staff and the owner.',
    stack: ['Made at AfterByte'],
    link: { href: 'https://dulhan-demo.vercel.app/', label: 'Try the demo' },
    image: '/work/dulhan.webp', x: 0, width: 3.4,
    sign: { back: '#d8284a', ink: '#fff3e2', sub: 'Bridal rentals' },
  },
  {
    id: 'clothing', name: 'Cloth Store', jp: '洋服店', mark: '衣',
    line: 'One shop platform for any clothing store.',
    details: 'An online store, an admin and a billing counter in one, dressed in each shop’s own brand.',
    stack: ['Made at AfterByte'],
    link: { href: 'https://cloth-store-gold.vercel.app/platform', label: 'See the platform' },
    image: '/work/clothing.webp', x: 3.9, width: 3.4,
    sign: { back: '#0f9a94', ink: '#ffffff', sub: 'Online store and billing' },
  },
  {
    id: 'grocery', name: 'Indian Foods', jp: '食料品店', mark: '食',
    line: 'Fill a basket, send it on WhatsApp.',
    details: 'Customers search and fill a cart on their phone. The shop gets the whole order as one ready WhatsApp message.',
    stack: ['Next.js', 'TypeScript'],
    link: { href: 'https://indianfoods.vercel.app', label: 'Visit the shop' },
    code: 'https://github.com/Ashil07/indianfoods',
    image: '/work/grocery.webp', x: 7.8, width: 3.4,
    sign: { back: '#ffc02e', ink: '#b3201c', sub: 'Groceries on WhatsApp' },
  },
  {
    id: 'resumeforge', name: 'ResumeForge', jp: '履歴書工房', mark: '書',
    line: 'A resume where every line has a source.',
    details: 'AI agents tailor your resume to each job, and a fact checker rejects anything your own history can’t back up.',
    stack: ['Python', 'LangGraph', 'Supabase', 'TypeScript'],
    link: { href: 'https://resume-forge-red-nine.vercel.app', label: 'Open ResumeForge' },
    code: 'https://github.com/Ashil07/ResumeForge',
    image: '/work/resumeforge.webp', x: 11.7, width: 3.4,
    sign: { back: '#2c55d8', ink: '#ffffff', sub: 'Honest resumes' },
  },
  {
    id: 'moodmate', name: 'MoodMate', jp: '心の茶屋', mark: '心',
    line: 'A companion for the tough days.',
    details: 'Keep a mood journal, see your stress patterns, build better habits and talk to a chatbot that remembers your goals. It won 2nd place at MindScape 2025.',
    stack: ['React', 'FastAPI', 'IBM Granite', 'AWS'],
    link: { href: 'https://github.com/Ashil07/Moodmate', label: 'Read the code' },
    x: 16.7, width: 2.4,
    sign: { back: '#6a4fd0', ink: '#ffffff', sub: 'Mood and stress' },
  },
  {
    id: 'do4u', name: 'Do4U', jp: '便利屋', mark: '便',
    line: 'Post a chore, someone nearby does it.',
    details: 'A job marketplace with chat, transactions and AI-suggested prices.',
    stack: ['FastAPI', 'React', 'PostgreSQL', 'Supabase'],
    link: { href: 'https://do4u.vercel.app', label: 'Visit Do4U' },
    code: 'https://github.com/Ashil07/Do4U',
    image: '/work/do4u.webp', x: 19.5, width: 2.4,
    sign: { back: '#f0567a', ink: '#ffffff', sub: 'Chores, sorted' },
  },
  {
    id: 'timber', name: 'Timber', jp: '材木店', mark: '木',
    line: 'Measures wood and prints the bill.',
    details: 'A phone app for timber shops. It works out cubic feet for logs and cut sizes, adds GST, makes the PDF bill and keeps working offline.',
    stack: ['React', 'Firebase'],
    link: { href: 'https://wood-bill.vercel.app', label: 'Open Timber' },
    code: 'https://github.com/Ashil07/Wood-CFT-calculator',
    image: '/work/timber.webp', x: 22.3, width: 2.4,
    sign: { back: '#8a4a22', ink: '#ffe9c4', sub: 'Wood calculator' },
  },
];

/** One red gate on the hill for each of these. */
export const wins = [
  { place: '2nd place', event: 'MindScape 2025', note: 'With MoodMate, the tea house on the street.' },
  { place: '3rd place', event: 'Hackfest CTF 2026', note: 'A capture-the-flag security contest.' },
  { place: 'Finalist', event: 'Hackfest 2025', note: 'A 36-hour hackathon.' },
  { place: 'Finalist', event: 'HackXpo', note: 'Twice, in 2025 and 2026.' },
  { place: 'Finalist', event: 'Devhost 2026', note: '' },
];

/** Each paper added here hangs on the rack of wishes by the last gate. */
export const papers: { title: string; where: string; href?: string }[] = [];

/** Work that has no shop on the street but shows up under a skill. */
const other = {
  threadrent: { name: 'ThreadRent', href: 'https://threadrent.vercel.app' },
  spendx: { name: 'SpendX', href: 'https://github.com/Ashil07/Hackfest25-1' },
  afterbyte: { name: 'AfterByte', href: 'https://afterbyte-studio.vercel.app' },
};
export type Used = { name: string; href: string };
const used = (...ids: string[]): Used[] => ids.map((id) => {
  const s = shops.find((k) => k.id === id);
  return s ? { name: s.name, href: `#${id}` } : other[id as keyof typeof other];
});

/** The manga shelf. Each skill lists only projects whose code really uses it. */
export const series: { name: string; kanji: string; color: string; skills: { name: string; used: Used[]; note?: string }[] }[] = [
  {
    name: 'Frontend', kanji: '表', color: '#e2304a', skills: [
      { name: 'React', used: used('moodmate', 'do4u', 'timber', 'threadrent') },
      { name: 'Next.js', used: used('grocery', 'resumeforge', 'afterbyte', 'spendx') },
      { name: 'TypeScript', used: used('grocery', 'resumeforge', 'afterbyte') },
      { name: 'JavaScript', used: used('moodmate', 'timber', 'threadrent') },
      { name: 'Tailwind CSS', used: used('grocery', 'resumeforge', 'moodmate', 'timber') },
    ],
  },
  {
    name: 'Backend', kanji: '裏', color: '#2c55d8', skills: [
      { name: 'Python', used: used('resumeforge', 'moodmate', 'do4u') },
      { name: 'FastAPI', used: used('resumeforge', 'moodmate', 'do4u') },
      { name: 'Flask', used: used('moodmate') },
      { name: 'Express', used: used('threadrent') },
    ],
  },
  {
    name: 'Data', kanji: '蔵', color: '#0f9a94', skills: [
      { name: 'PostgreSQL', used: used('resumeforge', 'do4u', 'threadrent') },
      { name: 'MongoDB', used: used('spendx') },
      { name: 'Supabase', used: used('resumeforge', 'do4u') },
      { name: 'Firebase', used: used('timber', 'spendx') },
      { name: 'Prisma', used: used('threadrent') },
    ],
  },
  {
    name: 'AI', kanji: '脳', color: '#f08a1c', skills: [
      { name: 'LLMs', used: used('resumeforge', 'moodmate') },
      { name: 'RAG', used: used('moodmate') },
      { name: 'LangGraph', used: used('resumeforge') },
      { name: 'IBM Granite', used: used('moodmate') },
      { name: 'Claude', used: [], note: 'I use Claude in my everyday development work.' },
    ],
  },
];

/** The first thing anyone reads: the page on the laptop. */
export const me = { name: 'Mohammed Ashil', role: ['Full-stack and AI developer,', 'founder of AfterByte'] };

export const winId = (i: number) => `gate-${i + 1}`;
export const stops = ['intro', 'home', 'skills', 'street', ...shops.map((s) => s.id), 'rent', 'van', 'drive', 'gates', ...wins.map((_w, i) => winId(i)), ...(papers.length ? ['papers'] : []), 'contact'];
/** The empty shop, waiting for the next project. */
export const RENT_X = 26.6;
/** Where the van waits, in front of the painted wall. */
export const VAN_X = 32;
