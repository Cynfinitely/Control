import {
  createHash,
  createECDH,
  hkdfSync,
  createPrivateKey,
  sign,
} from "node:crypto";
import { appBaseUrl } from "@/lib/reminders/context";
export const fingerprint = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("hex");
export function validEndpoint(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      u.pathname.length > 1 &&
      [
        "web.push.apple.com",
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
      ].includes(u.hostname)
    );
  } catch {
    return false;
  }
}
// Domain-separated VAPID identity. Rotating NEXTAUTH_SECRET requires resubscription.
function identity() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw Error("Missing signing secret");
  const ec = createECDH("prime256v1");
  const d = Buffer.from(
    hkdfSync("sha256", secret, "control-mobile", "vapid-v1", 32)
  );
  ec.setPrivateKey(d);
  const point = ec.getPublicKey();
  return { point, d };
}
export const publicKey = () => identity().point.toString("base64url");
function encoded(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
// RFC 8292. Empty delivery wakes the worker; it retrieves the reminder over
// the signed-in, same-origin connection. No tracking data goes to push services.
export function authorization(endpoint: string) {
  const { point, d } = identity();
  const key = createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: point.subarray(1, 33).toString("base64url"),
      y: point.subarray(33).toString("base64url"),
      d: d.toString("base64url"),
    },
  });
  const claims = {
    aud: new URL(endpoint).origin,
    sub: new URL("/dashboard/settings", appBaseUrl()).href,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const token = encoded({ typ: "JWT", alg: "ES256" }) + "." + encoded(claims);
  const signature = sign("sha256", Buffer.from(token), {
    key,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return (
    "vapid t=" + token + "." + signature + ", k=" + point.toString("base64url")
  );
}
export async function ping(endpoint: string) {
  if (!validEndpoint(endpoint)) return 410;
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      TTL: "900",
      Authorization: authorization(endpoint),
      "Content-Length": "0",
    },
    signal: AbortSignal.timeout(5000),
  });
  return response.status;
}
