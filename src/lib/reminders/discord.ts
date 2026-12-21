/**
 * Discord webhook delivery (#19). Only real Discord webhook URLs are
 * accepted, redirects are refused, mentions are disabled, and nothing here
 * ever logs the URL (it contains the token) or the message body.
 */

const HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "ptb.discord.com",
  "canary.discord.com",
]);
const PATH_RE = /^\/api\/webhooks\/(\d{15,25})\/([A-Za-z0-9_-]{30,120})\/?$/;

export type ParsedWebhook = { url: string; hint: string };

/**
 * Validates and normalizes a pasted webhook URL to
 * https://discord.com/api/webhooks/<id>/<token>. Null when it isn't one.
 */
export function parseDiscordWebhook(raw: string): ParsedWebhook | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port)
    return null;
  if (!HOSTS.has(u.hostname.toLowerCase())) return null;
  if (u.search || u.hash) return null;
  const m = PATH_RE.exec(u.pathname);
  if (!m) return null;
  return {
    url: `https://discord.com/api/webhooks/${m[1]}/${m[2]}`,
    hint: `…${m[1].slice(-4)}`,
  };
}

/** Replaces anything that looks like a webhook URL or token. For error text only. */
export function redact(text: string): string {
  return text
    .replace(/https?:\/\/\S*webhooks\/\S+/gi, "[webhook]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]");
}

export type SendResult =
  | { kind: "sent" }
  | { kind: "rate-limited"; retryAfterMs: number }
  /** Rejected for good (bad webhook, 4xx, redirect). Don't retry. */
  | { kind: "permanent"; code: string }
  /** Known not delivered (5xx, connection refused): safe to retry. */
  | { kind: "transient"; code: string }
  /** Might have been delivered (timeout, dropped connection): never auto-retry. */
  | { kind: "ambiguous"; code: string };

const MAX_CONTENT = 2000;
const NOT_SENT_CODES = new Set(["ENOTFOUND", "ECONNREFUSED", "EAI_AGAIN"]);

export async function sendDiscordMessage(
  webhookUrl: string,
  content: string,
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<SendResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const body = JSON.stringify({
    content:
      content.length > MAX_CONTENT
        ? `${content.slice(0, MAX_CONTENT - 1)}…`
        : content,
    allowed_mentions: { parse: [] },
  });

  let res: Response;
  try {
    res = await fetchImpl(`${webhookUrl}?wait=true`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
    });
  } catch (err) {
    const code =
      (err as { cause?: { code?: string } })?.cause?.code ??
      (err as { name?: string })?.name ??
      "network";
    if (NOT_SENT_CODES.has(code)) return { kind: "transient", code };
    return {
      kind: "ambiguous",
      code: code === "TimeoutError" || code === "AbortError" ? "timeout" : code,
    };
  }

  if (res.ok) return { kind: "sent" };
  if (res.status === 429) {
    let retryAfterMs = 5_000;
    try {
      const data = (await res.json()) as { retry_after?: number };
      if (typeof data.retry_after === "number")
        retryAfterMs = Math.ceil(data.retry_after * 1000);
    } catch {
      const header = Number(res.headers.get("retry-after"));
      if (Number.isFinite(header) && header > 0) retryAfterMs = header * 1000;
    }
    return { kind: "rate-limited", retryAfterMs };
  }
  if ((res.status >= 300 && res.status < 400) || res.type === "opaqueredirect")
    return { kind: "permanent", code: "redirect refused" };
  if (res.status >= 500)
    return { kind: "transient", code: `HTTP ${res.status}` };
  return { kind: "permanent", code: `HTTP ${res.status}` };
}
