import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as OTPAuth from "otpauth";

import { hashPassword } from "@/lib/auth/password";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session";
import { isTotpCodeValid, provisionTotp } from "@/lib/auth/totp";
import { disableTwoFactor, enableTwoFactor } from "@/lib/auth/two-factor";
import { loadSecrets, saveSecrets } from "@/lib/config/secrets";

const PASSWORD = "correct-horse-battery";
const PASSWORD_HASH = await hashPassword(PASSWORD);
const WRONG_CODE = "not-a-code";
const originalCwd = process.cwd();
let appRoot: string;

const codeFor = (secret: string) =>
  new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate();

async function turnOn() {
  const { totpSecret } = provisionTotp("My Blog");
  const totpCode = codeFor(totpSecret);
  return { totpSecret, result: await enableTwoFactor({ password: PASSWORD, totpSecret, totpCode }) };
}

beforeEach(async () => {
  appRoot = join(tmpdir(), `briter-2fa-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  await mkdir(join(appRoot, "storage"), { recursive: true });
  process.chdir(appRoot); // Secrets resolve from the working directory.
  await saveSecrets({ adminPasswordHash: PASSWORD_HASH });
});

afterEach(async () => {
  process.chdir(originalCwd);
  await rm(appRoot, { recursive: true, force: true });
});

describe("two-factor", () => {
  test("turns on with the right password and code, and keeps the password", async () => {
    const { totpSecret, result } = await turnOn();
    expect(result).toEqual({ ok: true });
    const secrets = await loadSecrets();
    expect(secrets.totpSecret).toBe(totpSecret);
    expect(secrets.adminPasswordHash).toBe(PASSWORD_HASH);
  });

  test("turning on signs out existing sessions", async () => {
    const before = await createSessionToken();
    expect(await verifySessionToken(before)).toBe(true);
    await turnOn();
    expect(await verifySessionToken(before)).toBe(false);
    expect(await verifySessionToken(await createSessionToken())).toBe(true);
  });

  test("does not turn on with a wrong password, code or secret", async () => {
    const { totpSecret } = provisionTotp();
    const totpCode = codeFor(totpSecret);
    const attempts = [
      { password: "wrong", totpSecret, totpCode },
      { totpSecret, totpCode },
      { password: PASSWORD, totpSecret, totpCode: WRONG_CODE },
      { password: PASSWORD, totpSecret },
      { password: PASSWORD, totpCode },
      { password: PASSWORD, totpSecret: "AAAA", totpCode: codeFor("AAAA") },
      { password: PASSWORD, totpSecret: "!".repeat(32), totpCode },
    ];
    for (const attempt of attempts) expect((await enableTwoFactor(attempt)).ok).toBe(false);
    expect((await loadSecrets()).totpSecret).toBeUndefined();
  });

  test("does not replace a secret that is already on", async () => {
    const { totpSecret } = await turnOn();
    expect((await turnOn()).result).toMatchObject({ ok: false, status: 409 });
    expect((await loadSecrets()).totpSecret).toBe(totpSecret);
  });

  test("turns off only with the password and a current code", async () => {
    const { totpSecret } = await turnOn();
    const totpCode = codeFor(totpSecret);
    expect((await disableTwoFactor({ password: "wrong", totpCode })).ok).toBe(false);
    expect((await disableTwoFactor({ password: PASSWORD, totpCode: WRONG_CODE })).ok).toBe(false);
    expect((await loadSecrets()).totpSecret).toBe(totpSecret);

    expect(await disableTwoFactor({ password: PASSWORD, totpCode })).toEqual({ ok: true });
    const secrets = await loadSecrets();
    expect(secrets.totpSecret).toBeUndefined();
    expect(secrets.adminPasswordHash).toBe(PASSWORD_HASH);
  });

  test("a secret that is not base32 never validates", () => {
    expect(isTotpCodeValid("!!!", "123456")).toBe(false);
  });
});
