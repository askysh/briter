import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

// Other tests change the working directory, so resolve files from this one.
const ROOT = join(import.meta.dir, "..", "..");

// The middleware only checks that a session cookie exists, not that it is genuine.
// Every route handler and admin page must therefore run its own guard.
const PUBLIC_ROUTES = new Set([
  "app/api/health/route.ts",
  "app/api/login/route.ts",
  "app/api/logout/route.ts",
  "app/api/setup/route.ts", // Refuses to run again once the instance is configured.
]);

const ADMIN_PAGES = [
  "app/admin/page.tsx",
  "app/sections/page.tsx",
  "app/settings/page.tsx",
  "app/write/[slug]/page.tsx",
  "app/write/new/page.tsx",
];

const HANDLER = /export async function (?:GET|POST|PUT|PATCH|DELETE)\b[\s\S]*?\n}/g;

describe("auth guards", () => {
  const routes = [...new Glob("app/api/**/route.ts").scanSync(ROOT)].filter(
    (file) => !PUBLIC_ROUTES.has(file),
  );

  test("finds the private routes", () => {
    expect(routes.length).toBeGreaterThan(5);
  });

  test.each(routes)("every handler in %s checks the session", (file) => {
    const handlers = readFileSync(join(ROOT, file), "utf8").match(HANDLER) ?? [];
    expect(handlers.length).toBeGreaterThan(0);
    for (const handler of handlers) {
      expect(handler).toMatch(/await requireAdmin(?:Mutation)?\(/);
    }
  });

  test.each(ADMIN_PAGES)("%s checks the session before it loads data", (file) => {
    const source = readFileSync(join(ROOT, file), "utf8");
    const guard = source.indexOf("await requireAdminPage()");
    const load = source.search(/await (?:createAppServices|Promise\.all)\(/);
    expect(guard).toBeGreaterThan(-1);
    if (load !== -1) expect(guard).toBeLessThan(load);
  });
});
