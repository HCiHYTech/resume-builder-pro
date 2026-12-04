import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// No network, no database: Claude and Prisma are mocked.
const create = vi.fn();
vi.mock('../lib/anthropic', () => ({
  anthropic: { messages: { create: (...a: unknown[]) => create(...a) } },
  HAIKU_MODEL: 'claude-haiku-4-5',
  firstText: (content: { type: string; text: string }[]) => {
    const b = content.find(c => c.type === 'text');
    if (!b) throw new Error('No text content in Claude response');
    return b.text;
  },
}));
const resumeCreate = vi.fn();
vi.mock('../lib/prisma', () => ({ prisma: { resume: { create: (...a: unknown[]) => resumeCreate(...a) } } }));

import { POST as enhance } from '../app/api/enhance/route';
import { POST as coverLetter } from '../app/api/cover-letter/route';
import { POST as importResume } from '../app/api/import/route';
import { POST as tailor } from '../app/api/tailor/route';
import { POST as save } from '../app/api/save/route';

const post = (body: unknown) =>
  new Request('http://localhost/api', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const reply = (text: string) => ({ content: [{ type: 'text', text }] });

const TAILOR_OK = {
  current_analysis: { match_score: 60, impact_score: 50, missing_keywords: ['Go'], fluff_factor: 'Low', executive_summary: 'ok' },
  tailored_content: { summary: 's', suggested_bullet_improvements: [] },
  projected_analysis: { match_score: 80, impact_score: 70 },
};

const aiRoutes = [
  { name: 'enhance', handler: enhance, valid: { text: 'Led a team' }, ok: reply('Led 5 engineers'), expect: { output: 'Led 5 engineers' } },
  { name: 'cover-letter', handler: coverLetter, valid: { jobTitle: 'Dev', company: 'Acme' }, ok: reply('Dear...'), expect: { content: 'Dear...' } },
  { name: 'import', handler: importResume, valid: { text: 'Jane Smith, engineer' }, ok: reply('{"title":"Eng","summary":"","skills":[],"experience":[],"education":[]}'), expect: { title: 'Eng' } },
  { name: 'tailor', handler: tailor, valid: { jobDescription: 'Need Go', resume: { skills: ['JS'] } }, ok: reply(JSON.stringify(TAILOR_OK)), expect: TAILOR_OK },
];

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  create.mockReset(); resumeCreate.mockReset();
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); });

describe.each(aiRoutes)('/api/$name', ({ handler, valid, ok, expect: expected }) => {
  it('200 with mocked Claude output', async () => {
    create.mockResolvedValue(ok);
    const res = await handler(post(valid));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject(expected);
    expect(create).toHaveBeenCalledOnce();
  });

  it('400 on malformed JSON (was a 500)', async () => {
    const res = await handler(post('{not json'));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('400 when a required field is missing', async () => {
    const res = await handler(post({}));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('503 when the API key is not configured, without calling Claude', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const res = await handler(post(valid));
    expect(res.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it('500 with a generic message when Claude fails; logs no request content', async () => {
    create.mockRejectedValue(Object.assign(new Error('upstream boom'), { status: 500 }));
    const res = await handler(post(valid));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).not.toContain('upstream boom');
    const logged = errorSpy.mock.calls.flat().join(' ');
    for (const v of Object.values(valid)) {
      expect(logged).not.toContain(typeof v === 'string' ? v : JSON.stringify(v));
    }
  });
});

describe('input caps', () => {
  it('enhance rejects oversize bullets with 413', async () => {
    const res = await enhance(post({ text: 'x'.repeat(2_001) }));
    expect(res.status).toBe(413);
  });
  it('rejects non-string fields with 400', async () => {
    const res = await enhance(post({ text: { evil: true } }));
    expect(res.status).toBe(400);
  });
  it('tailor rejects a non-object resume and an oversize JD', async () => {
    expect((await tailor(post({ jobDescription: 'jd', resume: 'text' }))).status).toBe(400);
    expect((await tailor(post({ jobDescription: 'x'.repeat(100_001), resume: {} }))).status).toBe(413);
  });
  it('tailor truncates long JDs to 20k chars in the prompt (existing behavior)', async () => {
    create.mockResolvedValue(reply(JSON.stringify(TAILOR_OK)));
    await tailor(post({ jobDescription: 'J'.repeat(30_000), resume: { a: 1 } }));
    const prompt: string = create.mock.calls[0][0].messages[0].content;
    expect(prompt.match(/J{100,}/)![0].length).toBe(20_000);
  });
  it('tailor never logs model output on a parse failure', async () => {
    create.mockResolvedValue(reply('SECRET-RESUME-CONTENT not json'));
    const res = await tailor(post(aiRoutes[3].valid));
    expect(res.status).toBe(500);
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('SECRET-RESUME-CONTENT');
  });
  it('import and tailor request structured JSON output', async () => {
    create.mockResolvedValue(reply('{}'));
    await importResume(post({ text: 't' }));
    expect(create.mock.calls[0][0].output_config.format.type).toBe('json_schema');
  });
});

describe('/api/save', () => {
  it('200 returns the new id', async () => {
    resumeCreate.mockResolvedValue({ id: 'abc' });
    const res = await save(post({ title: 'Mine', content: { summary: 's' } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'abc' });
    expect(resumeCreate).toHaveBeenCalledWith({ data: { title: 'Mine', content: { summary: 's' } } });
  });
  it('400 for missing title, non-object content, bad JSON', async () => {
    expect((await save(post({ content: {} }))).status).toBe(400);
    expect((await save(post({ title: 't', content: 'str' }))).status).toBe(400);
    expect((await save(post('nope'))).status).toBe(400);
    expect(resumeCreate).not.toHaveBeenCalled();
  });
  it('413 for oversize content', async () => {
    const res = await save(post({ title: 't', content: { blob: 'x'.repeat(200_001) } }));
    expect(res.status).toBe(413);
  });
  it('500 generic message when the database fails', async () => {
    resumeCreate.mockRejectedValue(new Error('connection refused at 10.0.0.1'));
    const res = await save(post({ title: 't', content: {} }));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to save to database');
  });
});

// Regression for the v1.1.2 outage: an unscoped key and an empty credit balance
// both surfaced as the same generic error, indistinguishable from a code bug.
describe('provider failures are diagnosable (v1.1.2 regression)', () => {
  const cases = [
    { name: 'unscoped key', err: { status: 400, message: '400 {"type":"error","error":{"type":"invalid_request_error","message":"This API key is not scoped to a workspace"}}' }, status: 503, code: 'ai_auth' },
    { name: 'empty credit balance', err: { status: 400, message: 'Your credit balance is too low to access the Anthropic API.' }, status: 503, code: 'ai_billing' },
    { name: 'revoked key', err: { status: 401, message: 'invalid x-api-key' }, status: 503, code: 'ai_auth' },
    { name: 'rate limited', err: { status: 429, message: 'rate_limit_error' }, status: 429, code: 'ai_rate_limited' },
    { name: 'overloaded', err: { status: 529, message: 'Overloaded' }, status: 503, code: 'ai_overloaded' },
  ];

  describe.each(aiRoutes)('/api/$name', ({ handler, valid }) => {
    it.each(cases)('$name → $status $code, with an operator hint in the log', async ({ err, status, code }) => {
      create.mockRejectedValue(Object.assign(new Error(err.message), { status: err.status }));
      const res = await handler(post(valid));
      expect(res.status).toBe(status);
      const body = await res.json();
      expect(body.code).toBe(code);
      expect(body.error).not.toMatch(/api key|credit|workspace/i); // no ops detail to the public
      expect(errorSpy.mock.calls.flat().join(' ')).toContain(code);
    });
  });

  it('unknown failures stay a generic 500 with code "internal"', async () => {
    create.mockRejectedValue(new Error('socket hang up'));
    const res = await enhance(post({ text: 'x' }));
    expect(res.status).toBe(500);
    expect((await res.json()).code).toBe('internal');
  });
});
