"use client";

import { FormEvent, useState } from "react";
import QRCode from "qrcode";

type Provisioned = { totpSecret: string; qr: string };
type ApiResult = {
  ok?: boolean;
  error?: string;
  enabled?: boolean;
  totpSecret?: string;
  totpUri?: string;
};

async function callApi(body: object): Promise<ApiResult> {
  try {
    const response = await fetch("/api/settings/two-factor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as ApiResult;
    return response.ok ? data : { error: data.error ?? "Something went wrong." };
  } catch {
    return { error: "Couldn't reach the server. Try again." };
  }
}

export function TwoFactorSettings({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [isOpen, setIsOpen] = useState(false);
  const [provisioned, setProvisioned] = useState<Provisioned | null>(null);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function close() {
    setIsOpen(false);
    setProvisioned(null);
    setPassword("");
    setTotpCode("");
    setError(null);
  }

  async function open() {
    setMessage("");
    setError(null);
    if (enabled) {
      setIsOpen(true);
      return;
    }
    setBusy(true);
    const data = await callApi({ action: "provision" });
    if (data.totpSecret && data.totpUri) {
      setProvisioned({ totpSecret: data.totpSecret, qr: await QRCode.toDataURL(data.totpUri) });
      setIsOpen(true);
    } else {
      setError(data.error ?? "Couldn't start two-factor setup.");
    }
    setBusy(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const data = await callApi({
      action: enabled ? "disable" : "enable",
      totpSecret: provisioned?.totpSecret,
      password,
      totpCode,
    });
    setBusy(false);
    if (!data.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }
    setEnabled(!enabled);
    setMessage(
      enabled
        ? "Two-factor is off."
        : "Two-factor is on. Other devices are signed out.",
    );
    close();
  }

  return (
    <section className="settings-section" aria-labelledby="two-factor-title">
      <div className="settings-section-head">
        <h2 id="two-factor-title">Sign-in</h2>
        <span className="settings-section-hint" role="status">
          {message || "Changes here apply at once"}
        </span>
      </div>

      <div className="settings-row">
        <span className="settings-row-label">Two-factor login</span>
        <div className="settings-actions">
          <span className="settings-message">
            {enabled
              ? "On. Briter asks for an authenticator code after your password."
              : "Off. Only your password protects this site."}
          </span>
          {isOpen ? null : (
            <button
              className={`button ${enabled ? "button-ghost" : "button-primary"}`}
              type="button"
              onClick={() => void open()}
              disabled={busy}
            >
              {enabled ? "Turn off" : "Turn on"}
            </button>
          )}
        </div>
      </div>

      {isOpen ? (
        <form className="wizard-totp" onSubmit={(event) => void submit(event)}>
          {provisioned ? (
            <>
              <ol className="wizard-totp-steps">
                <li>Open your authenticator app (1Password, Authy, Google Authenticator…).</li>
                <li>Scan the QR code, or enter the secret by hand.</li>
                <li>Enter the 6-digit code and your Briter password below.</li>
              </ol>
              <div className="wizard-totp-grid">
                {/* QR is a runtime data URI; next/image needs a known src */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="wizard-qr" src={provisioned.qr} alt="Two-factor QR code" width={170} height={170} />
                <div className="wizard-totp-manual">
                  <span className="tiny">Manual entry secret</span>
                  <code className="wizard-secret">{provisioned.totpSecret}</code>
                </div>
              </div>
            </>
          ) : null}

          <div className="field">
            <label htmlFor="two-factor-code">Authenticator code</label>
            <input
              id="two-factor-code"
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              title="Enter the 6-digit code"
              autoFocus
              required
            />
          </div>
          <div className="field">
            <label htmlFor="two-factor-password">Password</label>
            <input
              id="two-factor-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          {error ? <p className="wizard-error" role="alert">{error}</p> : null}

          <div className="settings-actions">
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? "Checking…" : enabled ? "Turn off two-factor" : "Turn on two-factor"}
            </button>
            <button className="button button-ghost" type="button" onClick={close} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      ) : error ? (
        <p className="wizard-error" role="alert">{error}</p>
      ) : null}
    </section>
  );
}
