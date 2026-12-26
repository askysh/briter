import { randomBytes } from "node:crypto";

import { verifyPassword } from "@/lib/auth/password";
import { isTotpCodeValid } from "@/lib/auth/totp";
import { loadSecrets, saveSecrets } from "@/lib/config/secrets";

const MIN_SECRET_LENGTH = 32; // 160 bits in base32, as provisionTotp() makes.

export type TwoFactorChange = {
  password?: string;
  totpSecret?: string;
  totpCode?: string;
};

export type TwoFactorResult = { ok: true } | { ok: false; status: number; error: string };

const refuse = (status: number, error: string): TwoFactorResult => ({ ok: false, status, error });
const WRONG_PASSWORD = refuse(403, "That password isn't correct.");
const WRONG_CODE = refuse(400, "That code didn't match. Check your authenticator and try again.");

/**
 * Turns on two-factor. It asks for the password again, so a stolen session cannot lock the
 * owner out. It also replaces the session secret, which signs out every other session.
 */
export async function enableTwoFactor(change: TwoFactorChange): Promise<TwoFactorResult> {
  const secrets = await loadSecrets();
  if (secrets.totpSecret) return refuse(409, "Two-factor is already on.");
  if (!(await isAdminPassword(change.password, secrets.adminPasswordHash))) return WRONG_PASSWORD;

  const { totpSecret, totpCode } = change;
  if (!totpSecret || totpSecret.length < MIN_SECRET_LENGTH) {
    return refuse(400, "Start two-factor setup again.");
  }
  if (!isTotpCodeValid(totpSecret, totpCode)) return WRONG_CODE;

  await saveSecrets({ totpSecret, sessionSecret: randomBytes(32).toString("hex") });
  return { ok: true };
}

/** Turns off two-factor. It asks for the password and a current code. */
export async function disableTwoFactor(change: TwoFactorChange): Promise<TwoFactorResult> {
  const secrets = await loadSecrets();
  if (!secrets.totpSecret) return refuse(409, "Two-factor is already off.");
  if (!(await isAdminPassword(change.password, secrets.adminPasswordHash))) return WRONG_PASSWORD;
  if (!isTotpCodeValid(secrets.totpSecret, change.totpCode)) return WRONG_CODE;

  await saveSecrets({ totpSecret: undefined });
  return { ok: true };
}

async function isAdminPassword(password: string | undefined, hash: string | undefined) {
  return Boolean(password && hash) && verifyPassword(password!, hash!);
}
