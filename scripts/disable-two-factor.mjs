#!/usr/bin/env node
// Turns off two-factor when the authenticator is lost. Run it on the server, from the app folder.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const secretsPath = join(process.cwd(), "storage", "secrets.json");
const { totpSecret, ...secrets } = JSON.parse(await readFile(secretsPath, "utf8"));

if (totpSecret) {
  await writeFile(secretsPath, JSON.stringify(secrets, null, 2), "utf8");
  console.log("Two-factor is off. Sign in with your password, then turn it on again in Settings.");
} else {
  console.log("Two-factor is already off. Nothing changed.");
}
