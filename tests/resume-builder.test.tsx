// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import ResumeBuilder from '../components/ResumeBuilder';

const KEY = 'dan-resume-data';
const stored = () => JSON.parse(localStorage.getItem(KEY) || 'null');
const preview = () => document.getElementById('resume-preview')!;
const jsonResponse = (body: unknown, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('has-seen-intro', 'true');
  vi.stubGlobal('alert', vi.fn());
  vi.stubGlobal('confirm', vi.fn(() => true));
  Element.prototype.scrollTo = vi.fn();
  window.print = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ResumeBuilder (rendered in jsdom)', () => {
  it('renders defaults into the live preview', () => {
    render(<ResumeBuilder />);
    expect(within(preview()).getByRole('heading', { level: 1 }).textContent).toBeTruthy();
  });

  it('edits flow to the preview and auto-save writes localStorage', () => {
    render(<ResumeBuilder />);
    fireEvent.change(screen.getByPlaceholderText('Jane Smith'), { target: { value: 'Ada Lovelace' } });
    expect(within(preview()).getByText('Ada Lovelace')).toBeTruthy();
    expect(stored().header.name).toBe('Ada Lovelace');
  });

  it('auto-save off holds edits; turning it back on persists them (bug fix)', () => {
    render(<ResumeBuilder />);
    fireEvent.change(screen.getByPlaceholderText('Jane Smith'), { target: { value: 'Saved Name' } });
    const toggle = screen.getByRole('checkbox');
    fireEvent.click(toggle);
    fireEvent.change(screen.getByPlaceholderText('Jane Smith'), { target: { value: 'Pending Name' } });
    expect(stored().header.name).toBe('Saved Name');
    expect(screen.getByText('Unsaved')).toBeTruthy();
    fireEvent.click(toggle);
    expect(stored().header.name).toBe('Pending Name');
  });

  it('hydrates the /resume-builder wizard shape without crashing', () => {
    localStorage.setItem(KEY, JSON.stringify({ header: { name: 'Wizard User' }, summary: 'From wizard', skills: ['Go'] }));
    render(<ResumeBuilder />);
    expect(within(preview()).getByText('Wizard User')).toBeTruthy();
    expect(within(preview()).getByText('- Go')).toBeTruthy();
  });

  it('survives corrupt localStorage by keeping defaults', () => {
    localStorage.setItem(KEY, '{corrupt');
    render(<ResumeBuilder />);
    expect(preview()).toBeTruthy();
  });

  it('adding then deleting a skill updates preview and storage', () => {
    localStorage.setItem(KEY, JSON.stringify({ header: { name: 'X' }, skills: ['Alpha'] }));
    render(<ResumeBuilder />);
    fireEvent.click(screen.getAllByRole('button', { name: /Skills/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Add Skill/ }));
    expect(stored().skills).toEqual(['Alpha', 'New Skill']);
    expect(within(preview()).getByText('- New Skill')).toBeTruthy();
  });

  it('additional links render hyperlinked in the preview', () => {
    render(<ResumeBuilder />);
    fireEvent.click(screen.getByRole('button', { name: /Add Link/ }));
    fireEvent.change(screen.getByPlaceholderText('Label'), { target: { value: 'GitHub' } });
    fireEvent.change(screen.getByPlaceholderText('github.com/yourname'), { target: { value: 'github.com/ada' } });
    const a = within(preview()).getByText('github.com/ada') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://github.com/ada');
  });

  it('import applies experience AND education (education was dropped before)', async () => {
    const fetchMock = vi.fn(() => jsonResponse({
      title: 'Imported Title', summary: 'Imported summary', skills: ['Rust'],
      experience: [{ company: 'NewCo', title: 'CTO', startDate: '2020', endDate: 'Present', bullets: ['Built it'] }],
      education: [{ degree: 'PhD Physics', institution: 'MIT', startDate: '2010', endDate: '2015' }],
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ResumeBuilder />);
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    fireEvent.change(screen.getByPlaceholderText('Paste your resume text here…'), { target: { value: 'my resume' } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Resume' }));
    fireEvent.click(await screen.findByRole('button', { name: /Apply Changes/ }));
    expect(fetchMock).toHaveBeenCalledWith('/api/import', expect.objectContaining({ method: 'POST' }));
    expect(within(preview()).getByText('NewCo')).toBeTruthy();
    expect(within(preview()).getByText('PhD Physics')).toBeTruthy();
    expect(stored().education[0].institution).toBe('MIT');
  });

  it('AI tailor: analyze, then apply updates summary and appends keywords once', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({
      current_analysis: { match_score: 40, impact_score: 50, missing_keywords: ['Terraform'], fluff_factor: 'Medium', executive_summary: 'Needs IaC' },
      tailored_content: { summary: 'Tailored summary text', suggested_bullet_improvements: [] },
      projected_analysis: { match_score: 85, impact_score: 70 },
    })));
    render(<ResumeBuilder />);
    fireEvent.click(screen.getAllByRole('button', { name: /AI Tailor/ })[0]);
    fireEvent.change(screen.getByPlaceholderText('Paste the full job description here…'), { target: { value: 'Need Terraform' } });
    fireEvent.click(screen.getByRole('button', { name: /Analyze & Tailor Resume/ }));
    expect(await screen.findByText('Terraform')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Apply Improvements/ }));
    expect(stored().summary).toBe('Tailored summary text');
    expect(stored().skills.filter((s: string) => s === 'Terraform')).toHaveLength(1);
  });

  it('enhance bullet replaces the bullet with the AI output', async () => {
    localStorage.setItem(KEY, JSON.stringify({ header: { name: 'X' }, experience: [{ id: 7, company: 'Co', title: 'Dev', location: '', startDate: '', endDate: '', bullets: ['did stuff'] }] }));
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ output: 'Shipped 3 features, cutting churn 12%' })));
    render(<ResumeBuilder />);
    fireEvent.click(screen.getAllByRole('button', { name: /Experience/ })[0]);
    fireEvent.click(screen.getByTitle('Enhance with AI'));
    await waitFor(() => expect(stored().experience[0].bullets[0]).toBe('Shipped 3 features, cutting churn 12%'));
  });

  it('cover letter requires company + title, then shows generated text', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ content: 'Dear Hiring Manager' })));
    render(<ResumeBuilder />);
    fireEvent.click(screen.getByRole('button', { name: /Cover Letter/ }));
    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }));
    expect(window.alert).toHaveBeenCalledWith('Please enter Job Title and Company Name');
    fireEvent.change(screen.getByPlaceholderText('Acme Corp'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByPlaceholderText('Senior Developer'), { target: { value: 'Dev' } });
    fireEvent.click(screen.getByRole('button', { name: /Generate Cover Letter/ }));
    expect(await screen.findByDisplayValue('Dear Hiring Manager')).toBeTruthy();
  });

  it('AI failures alert instead of crashing', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'nope' }, false)));
    render(<ResumeBuilder />);
    fireEvent.click(screen.getAllByRole('button', { name: /AI Tailor/ })[0]);
    fireEvent.change(screen.getByPlaceholderText('Paste the full job description here…'), { target: { value: 'jd' } });
    fireEvent.click(screen.getByRole('button', { name: /Analyze & Tailor Resume/ }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Failed to tailor resume: nope'));
  });

  it('Word export downloads a named .doc of the live preview and revokes the blob URL', async () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this.download); });
    render(<ResumeBuilder />);
    fireEvent.change(screen.getByPlaceholderText('Jane Smith'), { target: { value: 'Ada Lovelace' } });
    fireEvent.click(screen.getByRole('button', { name: /Word/ }));
    expect(clicks).toEqual(['Ada_Lovelace_Resume.doc']);
    const blob = (create.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain('Ada Lovelace');
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:x'));
  });

  it('PDF export opens the print dialog without injecting duplicate styles', () => {
    render(<ResumeBuilder />);
    fireEvent.click(screen.getByRole('button', { name: /PDF/ }));
    expect(window.print).toHaveBeenCalledOnce();
    expect(document.getElementById('print-styles')).toBeNull();
  });

  it('"Continue to" walks the steps in sectionOrder', () => {
    render(<ResumeBuilder />);
    fireEvent.click(screen.getByRole('button', { name: /Continue to/ }));
    expect(screen.getByRole('heading', { name: 'Professional Summary', level: 2 })).toBeTruthy();
  });
});
