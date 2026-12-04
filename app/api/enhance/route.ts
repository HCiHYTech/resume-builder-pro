import { NextResponse } from 'next/server';
import { anthropic, HAIKU_MODEL, firstText } from '../../../lib/anthropic';
import { readJsonObject, stringField, requireAiConfigured, errorResponse } from '../../../lib/api';

export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req);
    const text = stringField(body, 'text', { required: true, max: 2_000 });
    const role = stringField(body, 'role', { max: 200 });
    const company = stringField(body, 'company', { max: 200 });
    requireAiConfigured();

    const prompt = `Enhance this resume bullet point using the STAR method (Situation, Task, Action, Result).
Make it impactful, quantitative if possible, and professional.
Keep it under 200 characters.

Bullet: "${text}"
Role: ${role || 'N/A'}
Company: ${company || 'N/A'}

Return ONLY the enhanced bullet text string. No quotes, no explanation.`;

    const message = await anthropic.messages.create({
      model: HAIKU_MODEL,
      max_tokens: 256,
      system: 'You are an expert resume writer.',
      messages: [{ role: 'user', content: prompt }],
    });

    return NextResponse.json({ output: firstText(message.content).trim() });
  } catch (error) {
    return errorResponse('enhance', error, 'Failed to enhance text');
  }
}
