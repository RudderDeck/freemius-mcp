import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { FreemiusClient, signFreemiusRequest } from "../server/client.mjs";
import { createMcpServer } from "../server/mcp.mjs";
import { callTool, getToolList } from "../server/tools.mjs";

describe("freemius-mcp", () => {
  it("computes exact Freemius HMAC-SHA256 FS authorization headers", () => {
    const date = "Sat, 26 Dec 2026 00:00:00 GMT";
    const { authorization } = signFreemiusRequest({
      developerId: "9999",
      publicKey: "pk_testpublic",
      secretKey: "sk_testsecret",
      method: "GET",
      canonizedPath: "/v1/developers/9999/plugins.json",
      date,
    });

    const expectedHex = crypto
      .createHmac("sha256", "sk_testsecret")
      .update(`GET\n\n\n${date}\n/v1/developers/9999/plugins.json`, "utf8")
      .digest("hex");
    const expectedSig = Buffer.from(expectedHex, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");

    assert.equal(authorization, `FS 9999:pk_testpublic:${expectedSig}`);
  });

  it("exposes 8 tools and routes developer endpoints with pagination", async () => {
    const tools = getToolList();
    assert.equal(tools.length, 8);
    const server = createMcpServer({
      name: "freemius-mcp",
      version: "1.0.0",
      tools,
      onCallTool: () => Promise.resolve({}),
    });
    const list = await server.handleMessage(
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    );
    assert.equal(list.result.tools.length, 8);

    const calls = [];
    const client = new FreemiusClient({
      env: {
        FREEMIUS_DEVELOPER_ID: "42",
        FREEMIUS_PUBLIC_KEY: "pk_demo_key_123456",
        FREEMIUS_SECRET_KEY: "sk_demo_secret_123456",
      },
      keychainLookup: () => "",
      listKeychainAccounts: () => [],
      now: () => new Date("2026-12-26T00:00:00Z"),
      fetchImpl: async (url, init) => {
        calls.push({ url, headers: init.headers });
        return new Response(JSON.stringify({ plugins: [] }), { status: 200 });
      },
    });

    await callTool("list_products", { count: 25, offset: 0 }, client);
    await callTool("list_payments", { product_id: 777, count: 10 }, client);
    await callTool("list_reviews", { product_id: 777 }, client);

    assert.equal(calls[0].url, "https://api.freemius.com/v1/developers/42/plugins.json?count=25&offset=0");
    assert.ok(calls[0].headers.Authorization.startsWith("FS 42:pk_demo_key_123456:"));
    assert.equal(calls[0].headers.Date, "Sat, 26 Dec 2026 00:00:00 GMT");
    assert.equal(calls[1].url, "https://api.freemius.com/v1/developers/42/plugins/777/payments.json?count=10");
    assert.equal(calls[2].url, "https://api.freemius.com/v1/developers/42/plugins/777/reviews.json");
  });

  it("redacts secrets on HTTP error responses", async () => {
    const secret = "sk_freemius_secret_leak_999";
    const pub = "pk_freemius_public_leak_888";
    const client = new FreemiusClient({
      env: {
        FREEMIUS_DEVELOPER_ID: "42",
        FREEMIUS_PUBLIC_KEY: pub,
        FREEMIUS_SECRET_KEY: secret,
      },
      keychainLookup: () => "",
      listKeychainAccounts: () => [],
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: { message: `Bad ${secret} and ${pub}` } }), { status: 403 }),
    });

    await assert.rejects(
      () => callTool("list_products", {}, client),
      (err) => {
        assert.ok(err.message.includes("HTTP 403"));
        assert.ok(!err.message.includes(secret));
        assert.ok(!err.message.includes(pub));
        return true;
      }
    );
  });
});
