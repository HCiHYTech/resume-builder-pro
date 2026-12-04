import { arrayMove } from '@dnd-kit/sortable';
import { normalizeSectionOrder, type SectionId } from './sections';

// Pure résumé logic, kept out of the component so it can be unit-tested.
// Every function returns a NEW object and never mutates its input.

export type Link = { id: number; label: string; url: string };
export type Experience = { id: number; company: string; title: string; location: string; startDate: string; endDate: string; bullets: string[] };
export type Education = { id: number; degree: string; institution: string; startDate: string; endDate: string };
export type CustomSection = { id: number; title: string; items: string[] };
export type Resume = {
  header: { name: string; title: string; location: string; phone: string; email: string; linkedin: string };
  additionalLinks: Link[];
  sectionOrder: SectionId[];
  summary: string;
  customSections: CustomSection[];
  skills: string[];
  experience: Experience[];
  education: Education[];
  certifications: string[];
};

// ── Additional Links helpers ─────────────────────────────────
export const stripProtocol = (url?: string) => (url || '').replace(/^https?:\/\//i, '');
export const toHref = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
export const getValidLinks = (links?: Partial<Link>[]) =>
  (links || []).filter(l => l.label?.trim() && l.url?.trim()) as Link[];

const arr = <T,>(v: unknown, fallback: T[] = []): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * Turn anything read from localStorage (legacy versions, the /resume-builder
 * wizard's partial shape, hand-edited data) into a complete Resume.
 */
export function hydrateResume(raw: unknown, defaults: Resume): Resume {
  if (!raw || typeof raw !== 'object') return structuredClone(defaults);
  const r = raw as Record<string, unknown>;
  const h = (r.header && typeof r.header === 'object' ? r.header : {}) as Record<string, unknown>;
  return {
    header: {
      name: str(h.name), title: str(h.title), location: str(h.location),
      phone: str(h.phone), email: str(h.email), linkedin: str(h.linkedin),
    },
    additionalLinks: arr<Link>(r.additionalLinks),
    sectionOrder: normalizeSectionOrder(arr<string>(r.sectionOrder)),
    summary: str(r.summary),
    customSections: arr<CustomSection>(r.customSections),
    skills: arr<string>(r.skills),
    experience: arr<Experience>(r.experience),
    education: arr<Education>(r.education),
    certifications: arr<string>(r.certifications),
  };
}

/** Section drag-and-drop. Returns null when the drop is a no-op. Identity stays pinned. */
export function reorderSections(order: SectionId[], activeId: string, overId: string | null | undefined): SectionId[] | null {
  if (!overId || activeId === overId) return null;
  const sortable: SectionId[] = order.filter(id => id !== 'identity');
  const from = sortable.indexOf(activeId as SectionId);
  const to = sortable.indexOf(overId as SectionId);
  if (from === -1 || to === -1) return null;
  return normalizeSectionOrder(['identity', ...arrayMove(sortable, from, to)]);
}

type ImportResult = {
  title?: string; summary?: string; skills?: string[];
  experience?: Partial<Experience>[];
  education?: Partial<Education>[];
};

/** Merge /api/import output into the résumé. Empty fields keep the current value. */
export function applyImport(resume: Resume, parsed: ImportResult, now = Date.now()): Resume {
  const next = structuredClone(resume);
  if (parsed.title) next.header.title = parsed.title;
  if (parsed.summary) next.summary = parsed.summary;
  if (parsed.skills?.length) next.skills = [...parsed.skills];
  if (parsed.experience?.length) {
    next.experience = parsed.experience.map((exp, idx) => ({
      id: now + idx,
      company: exp.company || 'Company', title: exp.title || 'Title', location: exp.location || '',
      startDate: exp.startDate || '', endDate: exp.endDate || '', bullets: exp.bullets ? [...exp.bullets] : [],
    }));
  }
  // Previously dropped: the import schema extracts education, but it was never applied.
  if (parsed.education?.length) {
    next.education = parsed.education.map((edu, idx) => ({
      id: now + 1000 + idx,
      degree: edu.degree || 'Degree', institution: edu.institution || 'Institution',
      startDate: edu.startDate || '', endDate: edu.endDate || '',
    }));
  }
  return next;
}

type TailorResult = {
  tailored_content?: { summary?: string };
  current_analysis?: { missing_keywords?: string[] };
};

/** Apply AI Tailor output: replace summary, append missing keywords (case-insensitive de-dupe). */
export function applyTailoring(resume: Resume, tailored: TailorResult): Resume {
  const next = structuredClone(resume);
  if (tailored.tailored_content?.summary) next.summary = tailored.tailored_content.summary;
  const seen = new Set(next.skills.map(s => s.trim().toLowerCase()));
  for (const kw of tailored.current_analysis?.missing_keywords ?? []) {
    const key = kw.trim().toLowerCase();
    if (key && !seen.has(key)) { seen.add(key); next.skills.push(kw.trim()); }
  }
  return next;
}

/** Word-export filename from the candidate's name; never empty. */
export const exportFileName = (name: string) =>
  `${(name || '').trim().replace(/\s+/g, '_').replace(/[^\w.-]/g, '') || 'My'}_Resume.doc`;
