import * as OTPAuth from "otpauth";

/** The label is what the user sees in their authenticator app. */
function buildTotp(secret: string, label?: string) {
  return new OTPAuth.TOTP({
    issuer: "Briter",
    label: label?.trim() || "Briter Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

/** Makes a new secret. The caller must save it only after a code verifies against it. */
export function provisionTotp(label?: string) {
  const totpSecret = new OTPAuth.Secret().base32;
  return { totpSecret, totpUri: buildTotp(totpSecret, label).toString() };
}

export function isTotpCodeValid(secret: string, code: string | undefined): boolean {
  try {
    return buildTotp(secret).validate({ token: code ?? "", window: 1 }) !== null;
  } catch {
    return false; // The secret is not valid base32.
  }
}
