import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

/**
 * Encrypts small secrets (the Discord webhook URL) at rest with AES-256-GCM.
 * The key is derived from NEXTAUTH_SECRET with HKDF, so no new setting is
 * needed; without that secret the app refuses to encrypt or decrypt.
 * Format: "v1.<iv>.<tag>.<ciphertext>" (base64url parts).
 */

const VERSION = "v1";

function key(): Buffer {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("NEXTAUTH_SECRET is missing or too short");
  return Buffer.from(
    hkdfSync("sha256", secret, "control-reminders", "discord-webhook-v1", 32)
  );
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, data]
    .map(p => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".");
}

/** Returns the plaintext, or null when the value is malformed or tampered with. */
export function openSecret(sealed: string): string | null {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(),
      Buffer.from(iv, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(data, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
