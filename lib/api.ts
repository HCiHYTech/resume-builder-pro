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

/**
 * Convert any thrown value into a JSON response. HttpErrors keep their status
 * and message; anything else is logged by name/status only (no request content,
 * no model output) and returned as a generic 500.
 */
export function errorResponse(route: string, err: unknown, fallbackMessage: string) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const e = err as { name?: string; status?: number; message?: string };
  console.error(`[${route}] ${e?.name ?? 'Error'}${e?.status ? ` (status ${e.status})` : ''}: ${e?.message ?? 'unknown'}`);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
