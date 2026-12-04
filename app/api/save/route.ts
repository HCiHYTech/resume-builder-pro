import { NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import { readJsonObject, stringField, errorResponse, HttpError } from "../../../lib/api";

const MAX_CONTENT_BYTES = 200_000;

export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req);
    const title = stringField(body, "title", { required: true, max: 200 });
    const content = body.content;
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      throw new HttpError(400, "content is required.");
    }
    if (JSON.stringify(content).length > MAX_CONTENT_BYTES) {
      throw new HttpError(413, "content is too large.");
    }

    const resume = await prisma.resume.create({
      data: { title, content: content as object },
    });

    return NextResponse.json({ id: resume.id });
  } catch (err) {
    return errorResponse("save", err, "Failed to save to database");
  }
}
