import { NextResponse } from 'next/server';
import { anthropic, HAIKU_MODEL, firstText } from '../../../lib/anthropic';
import { readJsonObject, stringField, requireAiConfigured, errorResponse } from '../../../lib/api';

export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req);
    const jobTitle = stringField(body, 'jobTitle', { required: true, max: 200 });
    const company = stringField(body, 'company', { required: true, max: 200 });
    const hiringManager = stringField(body, 'hiringManager', { max: 200 });
    const resumeSummary = stringField(body, 'resumeSummary', { max: 5_000 });
    const experience = stringField(body, 'experience', { max: 10_000 });
    const skills = stringField(body, 'skills', { max: 5_000 });
    requireAiConfigured();

    const prompt = `Based on this resume information, generate a professional cover letter for the position of ${jobTitle} at ${company}${hiringManager ? ', addressed to ' + hiringManager : ''}.

Resume Summary: ${resumeSummary}

Recent Experience:
${experience}

Key Skills: ${skills}

Write a compelling cover letter that:
1. Opens with enthusiasm for the specific role
2. Highlights 2-3 relevant achievements from the resume
3. Connects my experience to the role requirements
4. Shows knowledge of the company (be generic if company is unknown)
5. Closes with a strong call to action
6. Keep it to 3-4 paragraphs, professional but conversational tone
7. Format it properly with date, addresses, greeting, and signature block

Return ONLY the cover letter text, no preamble or explanation.
`;

    const message = await anthropic.messages.create({
      model: HAIKU_MODEL,
      max_tokens: 1024,
      system: 'You are a professional cover letter writer.',
      messages: [{ role: 'user', content: prompt }],
    });

    return NextResponse.json({ content: firstText(message.content) });
  } catch (error) {
    return errorResponse('cover-letter', error, 'Failed to generate cover letter');
  }
}
