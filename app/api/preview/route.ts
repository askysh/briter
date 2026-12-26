import { NextResponse } from "next/server";

import { requireAdminMutation } from "@/lib/auth/require-admin";
import { renderMarkdownPreview } from "@/lib/preview/markdown-preview";

export async function POST(request: Request) {
  const blocked = await requireAdminMutation(request);
  if (blocked) return blocked;

  const { body } = (await request.json()) as { body?: string };
  const preview = await renderMarkdownPreview(body ?? "");

  return NextResponse.json(preview);
}
