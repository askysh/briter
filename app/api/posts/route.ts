import { NextResponse } from "next/server";

import { createAppServices } from "@/lib/app/services";
import { requireAdmin } from "@/lib/auth/require-admin";

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { repository } = await createAppServices();
  const posts = await repository.listPosts();

  return NextResponse.json(
    posts.map((post) => ({
      slug: post.slug,
      title: post.frontmatter.title,
      summary: post.frontmatter.summary,
      status: post.status,
      publishedAt: post.frontmatter.publishedAt,
      tags: post.frontmatter.tags,
      wordCount: post.wordCount,
    })),
  );
}
