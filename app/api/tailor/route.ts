import { NextResponse } from 'next/server';
import { anthropic, HAIKU_MODEL, firstText } from '../../../lib/anthropic';
import { readJsonObject, stringField, requireAiConfigured, errorResponse, HttpError } from '../../../lib/api';

const TAILOR_SCHEMA = {
  type: 'object',
  properties: {
    current_analysis: {
      type: 'object',
      properties: {
        match_score: { type: 'integer' },
        impact_score: { type: 'integer' },
        missing_keywords: { type: 'array', items: { type: 'string' } },
        fluff_factor: { type: 'string', enum: ['High', 'Medium', 'Low'] },
        executive_summary: { type: 'string' },
      },
      required: ['match_score', 'impact_score', 'missing_keywords', 'fluff_factor', 'executive_summary'],
      additionalProperties: false,
    },
    tailored_content: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        suggested_bullet_improvements: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              original: { type: 'string' },
              improved: { type: 'string' },
            },
            required: ['original', 'improved'],
            additionalProperties: false,
          },
        },
      },
      required: ['summary', 'suggested_bullet_improvements'],
      additionalProperties: false,
    },
    projected_analysis: {
      type: 'object',
      properties: {
        match_score: { type: 'integer' },
        impact_score: { type: 'integer' },
      },
      required: ['match_score', 'impact_score'],
      additionalProperties: false,
    },
  },
  required: ['current_analysis', 'tailored_content', 'projected_analysis'],
  additionalProperties: false,
};

export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req);
    // Long JDs are accepted and truncated below (existing UX); the hard cap
    // only stops abusive payloads.
    const jobDescription = stringField(body, 'jobDescription', { required: true, max: 100_000 });
    const resume = body.resume;
    if (!resume || typeof resume !== 'object' || Array.isArray(resume)) {
      throw new HttpError(400, 'resume is required.');
    }
    const resumeString = JSON.stringify(resume, null, 2);
    if (resumeString.length > 100_000) throw new HttpError(413, 'resume is too large.');
    requireAiConfigured();

    const TRUNCATE_LIMIT = 20000;

    const prompt = `
    You are an expert ATS (Applicant Tracking System) and Recruiter.
    Analyze the following resume against the job description.

    JOB DESCRIPTION:
    ${jobDescription.substring(0, TRUNCATE_LIMIT)}

    RESUME:
    ${resumeString.substring(0, TRUNCATE_LIMIT)}

    Perform three tasks:
    1. ANALYZE the current resume against the JD.
    2. TAILOR the resume (rewrite the summary and provide specific bullet point improvements) to maximize the Match Score and Impact Score.
    3. PREDICT the scores of the tailored resume.

    CRITICAL INSTRUCTIONS FOR "missing_keywords":
    - Identify ALL critical HARD SKILLS and TECHNOLOGIES from the JD that are completely absent from the Resume.
    - Be EXHAUSTIVE: If the JD mentions 10 required skills and the resume is missing 5, list ALL 5.
    - Do NOT list keywords that are already present in the Resume (check for case variations, e.g., "React" vs "react.js").
    - Do NOT list soft skills like "leadership" or "communication" as missing keywords. Focus on technical/hard skills.
    - If the resume already has the skill, do NOT suggest it.

    IMPORTANT:
    - "match_score" and "impact_score" must be integers between 0 and 100.
    - "fluff_factor" must be one of: "High", "Medium", "Low".
    `;

    const message = await anthropic.messages.create({
      model: HAIKU_MODEL,
      max_tokens: 4096,
      system: 'You are an expert ATS resume consultant. You MUST return valid JSON matching the requested structure.',
      messages: [{ role: 'user', content: prompt }],
      output_config: { format: { type: 'json_schema', schema: TAILOR_SCHEMA } },
    });

    // Model output contains résumé content: parse it, never log it.
    const parsedData = JSON.parse(firstText(message.content));

    return NextResponse.json(parsedData);
  } catch (error) {
    return errorResponse('tailor', error, 'Failed to tailor resume. Please try again.');
  }
}
