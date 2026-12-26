export const dynamic = "force-dynamic";

import { PostEditor } from "@/components/post-editor";
import { requireAdminPage } from "@/lib/auth/require-admin";

const emptyPost = {
  slug: "",
  title: "",
  summary: "",
  body: "",
  tags: [],
  draft: true,
};

export default async function NewPostPage() {
  await requireAdminPage();

  return <PostEditor initialPost={emptyPost} />;
}
