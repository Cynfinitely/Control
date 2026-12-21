import { afterEach, describe, expect, it, vi } from "vitest";
import { parseDiscordWebhook, redact, sendDiscordMessage } from "./discord";
import { openSecret, sealSecret } from "./secret-box";

// Built at runtime from obviously fake parts; no real credential in source.
const FAKE_ID = "1".repeat(18);
const FAKE_TOKEN = ["fake", "token", "x".repeat(40)].join("-");
const fakeUrl = (host = "discord.com") =>
  `https://${host}/api/webhooks/${FAKE_ID}/${FAKE_TOKEN}`;

function mockFetch(response: Response | Error) {
  return vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("parseDiscordWebhook", () => {
  it("accepts Discord webhook URLs and normalizes the host", () => {
    expect(parseDiscordWebhook(fakeUrl())).toEqual({
      url: fakeUrl(),
      hint: "…1111",
    });
    expect(parseDiscordWebhook(fakeUrl("canary.discord.com"))?.url).toBe(
      fakeUrl()
    );
    expect(parseDiscordWebhook(`  ${fakeUrl("discordapp.com")}/  `)?.url).toBe(
      fakeUrl()
    );
  });

  it("rejects anything else", () => {
    for (const bad of [
      fakeUrl().replace("https", "http"),
      fakeUrl("discord.com.evil.test"),
      fakeUrl("evil.test"),
      `${fakeUrl()}?wait=true`,
      `https://user:pw@discord.com/api/webhooks/${FAKE_ID}/${FAKE_TOKEN}`,
      `https://discord.com:8443/api/webhooks/${FAKE_ID}/${FAKE_TOKEN}`,
      "https://discord.com/api/webhooks/abc/def",
      "not a url",
    ]) {
      expect(parseDiscordWebhook(bad), bad).toBeNull();
    }
  });
});

describe("redact", () => {
  it("removes webhook URLs and long tokens", () => {
    const text = redact(`failed for ${fakeUrl()} and ${FAKE_TOKEN}`);
    expect(text).not.toContain(FAKE_TOKEN);
    expect(text).not.toContain(FAKE_ID);
  });
});

describe("secret box", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips and detects tampering", () => {
    vi.stubEnv("NEXTAUTH_SECRET", "s".repeat(40));
    const sealed = sealSecret(fakeUrl());
    expect(sealed).not.toContain(FAKE_TOKEN);
    expect(openSecret(sealed)).toBe(fakeUrl());
    const parts = sealed.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
    expect(openSecret(parts.join("."))).toBeNull();
    expect(openSecret("garbage")).toBeNull();
  });

  it("refuses to work without NEXTAUTH_SECRET", () => {
    vi.stubEnv("NEXTAUTH_SECRET", "");
    expect(() => sealSecret("x")).toThrow(/NEXTAUTH_SECRET/);
  });
});

describe("sendDiscordMessage", () => {
  it("posts with mentions disabled and redirects refused", async () => {
    const fetchImpl = mockFetch(new Response("{}", { status: 200 }));
    expect(
      await sendDiscordMessage(fakeUrl(), "@everyone hi", { fetchImpl })
    ).toEqual({
      kind: "sent",
    });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${fakeUrl()}?wait=true`);
    expect(init.redirect).toBe("manual");
    expect(JSON.parse(String(init.body))).toEqual({
      content: "@everyone hi",
      allowed_mentions: { parse: [] },
    });
  });

  it("classifies 429, redirects, 4xx, 5xx and timeouts", async () => {
    const send = (r: Response | Error) =>
      sendDiscordMessage(fakeUrl(), "x", { fetchImpl: mockFetch(r) });
    expect(
      await send(
        new Response(JSON.stringify({ retry_after: 1.5 }), { status: 429 })
      )
    ).toEqual({ kind: "rate-limited", retryAfterMs: 1500 });
    expect(
      await send(
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.test" },
        })
      )
    ).toEqual({ kind: "permanent", code: "redirect refused" });
    expect(await send(new Response("{}", { status: 404 }))).toEqual({
      kind: "permanent",
      code: "HTTP 404",
    });
    expect(await send(new Response("{}", { status: 503 }))).toEqual({
      kind: "transient",
      code: "HTTP 503",
    });
    const timeout = Object.assign(new Error("timed out"), {
      name: "TimeoutError",
    });
    expect(await send(timeout)).toEqual({ kind: "ambiguous", code: "timeout" });
    const refused = Object.assign(new TypeError("fetch failed"), {
      cause: { code: "ECONNREFUSED" },
    });
    expect(await send(refused)).toEqual({
      kind: "transient",
      code: "ECONNREFUSED",
    });
  });

  it("truncates messages to Discord's limit", async () => {
    const fetchImpl = mockFetch(new Response("{}", { status: 200 }));
    await sendDiscordMessage(fakeUrl(), "a".repeat(2500), { fetchImpl });
    const body = JSON.parse(
      String((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body)
    );
    expect(body.content).toHaveLength(2000);
  });
});
