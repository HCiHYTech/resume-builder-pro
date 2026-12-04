import { describe, it, expect } from 'vitest';
import { DEFAULT_SECTION_ORDER, normalizeSectionOrder } from '../lib/sections';
import {
  type Resume, stripProtocol, toHref, getValidLinks, hydrateResume,
  reorderSections, applyImport, applyTailoring, exportFileName,
} from '../lib/resume-model';

const base = (): Resume => ({
  header: { name: 'Jane Smith', title: 'Engineer', location: 'LA', phone: '1', email: 'j@x.io', linkedin: 'in/jane' },
  additionalLinks: [],
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  summary: 'Old summary',
  customSections: [],
  skills: ['React', 'SQL'],
  experience: [{ id: 1, company: 'A', title: 'Dev', location: '', startDate: '2020', endDate: '2021', bullets: ['did x'] }],
  education: [{ id: 1, degree: 'BS', institution: 'U', startDate: '2016', endDate: '2020' }],
  certifications: [],
});

describe('normalizeSectionOrder', () => {
  it('returns the default order for missing input', () => {
    expect(normalizeSectionOrder()).toEqual(DEFAULT_SECTION_ORDER);
  });
  it('pins identity first, drops unknown ids and duplicates, appends missing ids', () => {
    const out = normalizeSectionOrder(['skills', 'bogus', 'identity', 'skills', 'summary']);
    expect(out[0]).toBe('identity');
    expect(out.slice(1, 3)).toEqual(['skills', 'summary']);
    expect(new Set(out).size).toBe(DEFAULT_SECTION_ORDER.length);
    expect(out).not.toContain('bogus');
  });
});

describe('link helpers', () => {
  it('strips protocol for display', () => {
    expect(stripProtocol('https://github.com/x')).toBe('github.com/x');
    expect(stripProtocol('HTTP://a.b')).toBe('a.b');
    expect(stripProtocol(undefined)).toBe('');
  });
  it('prefixes https only when missing, and neutralizes javascript: URLs', () => {
    expect(toHref('github.com/x')).toBe('https://github.com/x');
    expect(toHref('http://a.b')).toBe('http://a.b');
    expect(toHref('javascript:alert(1)')).toBe('https://javascript:alert(1)');
  });
  it('keeps only rows with both a label and a URL', () => {
    const links = [{ id: 1, label: 'GH', url: 'g' }, { id: 2, label: ' ', url: 'u' }, { id: 3, label: 'L', url: '' }];
    expect(getValidLinks(links).map(l => l.id)).toEqual([1]);
    expect(getValidLinks(undefined)).toEqual([]);
  });
});

describe('hydrateResume', () => {
  it('returns a clone of defaults for garbage input', () => {
    const d = base();
    const out = hydrateResume('nope', d);
    expect(out).toEqual(d);
    expect(out).not.toBe(d);
  });
  it('fills every missing field from the /resume-builder wizard shape', () => {
    const wizard = { header: { name: 'W' }, summary: 'S', skills: ['a'] };
    const out = hydrateResume(wizard, base());
    expect(out.header).toEqual({ name: 'W', title: '', location: '', phone: '', email: '', linkedin: '' });
    expect(out.additionalLinks).toEqual([]);
    expect(out.customSections).toEqual([]);
    expect(out.experience).toEqual([]);
    expect(out.sectionOrder).toEqual(DEFAULT_SECTION_ORDER);
  });
  it('rejects wrong types instead of crashing later', () => {
    const out = hydrateResume({ skills: 'not-an-array', header: null, summary: 42 }, base());
    expect(out.skills).toEqual([]);
    expect(out.summary).toBe('');
    expect(out.header.name).toBe('');
  });
});

describe('reorderSections', () => {
  const order = [...DEFAULT_SECTION_ORDER];
  it('moves a section and keeps identity pinned', () => {
    const out = reorderSections(order, 'experience', 'summary')!;
    expect(out.slice(0, 3)).toEqual(['identity', 'experience', 'summary']);
  });
  it('is a no-op for null target, same id, or identity', () => {
    expect(reorderSections(order, 'skills', null)).toBeNull();
    expect(reorderSections(order, 'skills', 'skills')).toBeNull();
    expect(reorderSections(order, 'identity', 'skills')).toBeNull();
  });
});

describe('applyImport', () => {
  it('applies education (previously dropped) and does not mutate input', () => {
    const r = base();
    const snapshot = structuredClone(r);
    const out = applyImport(r, {
      title: 'Lead', education: [{ degree: 'MBA', institution: 'State', startDate: '2022', endDate: '2024' }],
    }, 1000);
    expect(out.header.title).toBe('Lead');
    expect(out.education).toEqual([{ id: 2000, degree: 'MBA', institution: 'State', startDate: '2022', endDate: '2024' }]);
    expect(r).toEqual(snapshot);
  });
  it('keeps current values when the parse returns empty fields', () => {
    const out = applyImport(base(), { title: '', summary: '', skills: [], experience: [], education: [] });
    expect(out).toEqual(base());
  });
  it('defaults missing experience fields', () => {
    const out = applyImport(base(), { experience: [{}] }, 5);
    expect(out.experience[0]).toEqual({ id: 5, company: 'Company', title: 'Title', location: '', startDate: '', endDate: '', bullets: [] });
  });
});

describe('applyTailoring', () => {
  it('replaces summary and appends keywords with case-insensitive de-dupe', () => {
    const r = base();
    const out = applyTailoring(r, {
      tailored_content: { summary: 'New' },
      current_analysis: { missing_keywords: ['react', 'Kubernetes', 'kubernetes ', ' '] },
    });
    expect(out.summary).toBe('New');
    expect(out.skills).toEqual(['React', 'SQL', 'Kubernetes']);
    expect(r.skills).toEqual(['React', 'SQL']); // input untouched
  });
  it('tolerates an empty result', () => {
    expect(applyTailoring(base(), {})).toEqual(base());
  });
});

describe('exportFileName', () => {
  it('builds a safe filename and never returns an empty stem', () => {
    expect(exportFileName('Jane  Smith')).toBe('Jane_Smith_Resume.doc');
    expect(exportFileName('a/b\\c:d')).toBe('abcd_Resume.doc');
    expect(exportFileName('')).toBe('My_Resume.doc');
  });
});
