import { NextResponse } from "next/server";

import { enforceSameOrigin } from "@/lib/auth/csrf";
import { isRateLimited } from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { isTotpCodeValid } from "@/lib/auth/totp";
import { loadSecrets } from "@/lib/config/secrets";

type LoginPayload = {
  password: string;
  totpCode?: string;
};

export async function POST(request: Request) {
  const forged = enforceSameOrigin(request);
  if (forged) return forged;

  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  const payload = (await request.json()) as LoginPayload;
  const secrets = await loadSecrets();
  if (!secrets.adminPasswordHash) {
    return NextResponse.json({ error: "Setup is incomplete." }, { status: 409 });
  }

  const ok = await verifyPassword(payload.password, secrets.adminPasswordHash);
  if (!ok) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (secrets.totpSecret && !isTotpCodeValid(secrets.totpSecret, payload.totpCode)) {
    return NextResponse.json({ error: "Invalid TOTP code." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  await setSessionCookie(response);

  return response;
}
