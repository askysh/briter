import { NextResponse } from "next/server";

import { isRateLimited } from "@/lib/auth/rate-limit";
import { requireAdminMutation } from "@/lib/auth/require-admin";
import { setSessionCookie } from "@/lib/auth/session";
import { provisionTotp } from "@/lib/auth/totp";
import { disableTwoFactor, enableTwoFactor, type TwoFactorChange } from "@/lib/auth/two-factor";
import { loadRuntimeConfig } from "@/lib/config/runtime-config";

type TwoFactorPayload = TwoFactorChange & { action?: "provision" | "enable" | "disable" };

export async function POST(request: Request) {
  const blocked = await requireAdminMutation(request);
  if (blocked) return blocked;

  const payload = (await request.json()) as TwoFactorPayload;

  // Nothing is saved here. "enable" saves the secret after a code verifies against it.
  if (payload.action === "provision") {
    const { siteName } = await loadRuntimeConfig();
    return NextResponse.json({ ok: true, ...provisionTotp(siteName) });
  }

  if (payload.action !== "enable" && payload.action !== "disable") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (isRateLimited(`two-factor:${ip}`)) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  const enable = payload.action === "enable";
  const result = await (enable ? enableTwoFactor(payload) : disableTwoFactor(payload));
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const response = NextResponse.json({ ok: true, enabled: enable });
  if (enable) await setSessionCookie(response); // Keeps this browser signed in.
  return response;
}
