import { NextResponse } from 'next/server';

// Shared request validation for API routes.
// Goal: bad input is a 4xx with a clear message, never a 500, and no route
// ever logs résumé / job-description content (it is personal data).

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Parse a JSON object body; malformed or non-object bodies are a 400. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

type StringOpts = { required?: boolean; max: number };

/** Validate a string field: type, required-ness (non-blank), and max length. */
export function stringField(body: Record<string, unknown>, name: string, opts: StringOpts): string {
  const value = body[name];
  if (value === undefined || value === null || value === '') {
    if (opts.required) throw new HttpError(400, `${name} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${name} must be a string.`);
  if (opts.required && !value.trim()) throw new HttpError(400, `${name} is required.`);
  if (value.length > opts.max) {
    throw new HttpError(413, `${name} is too long (max ${opts.max.toLocaleString('en-US')} characters).`);
  }
  return value;
}

/** Fail fast (503) when the AI provider is not configured, instead of a vague 500. */
export function requireAiConfigured(): void {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new HttpError(503, 'AI features are not configured on this server.');
  }
}

type ProviderFailure = { status: number; code: string; error: string; hint: string };

/**
 * Known Anthropic failure modes → a safe, specific client message plus an
 * operator hint for the server log. These are exactly the failures behind the
 * v1.1.2 outage (unscoped key, empty credit balance), which looked identical to
 * a code bug while every route returned the same generic error.
 * Provider error text never contains request content, so matching on it is safe.
 */
export function classifyProviderError(err: unknown): ProviderFailure | null {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === 'number' ? e.status : undefined;
  const msg = typeof e?.message === 'string' ? e.message : '';
  if (status === undefined && !msg) return null;

  if (/credit balance|billing/i.test(msg)) {
    return { status: 503, code: 'ai_billing', error: 'AI features are temporarily unavailable. Please try again later.',
      hint: 'Anthropic credit balance too low: add credits for this workspace in the Anthropic console.' };
  }
  if (status === 401 || status === 403 || /scoped to a workspace|invalid x-api-key|api key/i.test(msg)) {
    return { status: 503, code: 'ai_auth', error: 'AI features are temporarily unavailable. Please try again later.',
      hint: 'Anthropic rejected ANTHROPIC_API_KEY: regenerate it with a workspace selected and update Vercel + .env.local.' };
  }
  if (status === 429) {
    return { status: 429, code: 'ai_rate_limited', error: 'The AI service is busy. Please wait a moment and try again.',
      hint: 'Anthropic rate limit hit.' };
  }
  if (status === 529 || /overloaded/i.test(msg)) {
    return { status: 503, code: 'ai_overloaded', error: 'The AI service is busy. Please wait a moment and try again.',
      hint: 'Anthropic overloaded (529).' };
  }
  return null;
}

/**
 * Convert any thrown value into a JSON response. HttpErrors keep their status
 * and message; known provider failures get a specific status + `code`; anything
 * else is logged by name/status only (no request content, no model output) and
 * returned as a generic 500.
 */
export function errorResponse(route: string, err: unknown, fallbackMessage: string) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const e = err as { name?: string; status?: number; message?: string };
  const provider = classifyProviderError(err);
  console.error(
    `[${route}] ${provider ? `${provider.code} — ${provider.hint} | ` : ''}` +
    `${e?.name ?? 'Error'}${e?.status ? ` (status ${e.status})` : ''}: ${e?.message ?? 'unknown'}`
  );
  if (provider) {
    return NextResponse.json({ error: provider.error, code: provider.code }, { status: provider.status });
  }
  return NextResponse.json({ error: fallbackMessage, code: 'internal' }, { status: 500 });
}
