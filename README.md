# Freemius MCP Server

Zero-dependency **Model Context Protocol (MCP)** server and Antigravity plugin for the **Freemius Developer REST API**. Inspect WordPress plugins, themes, SaaS products, pricing plans, payments, subscriptions, licenses, and customer reviews from Claude, Cursor, Claude Code, or Antigravity with automatic HMAC-SHA256 request signing.

**Documentation:** [rudderdeck.com/mcp/freemius](https://rudderdeck.com/mcp/freemius?ref=github-freemius)

## Features

- **Zero runtime dependencies** — pure Node.js >= 18 ESM (`node:crypto`, `fetch`, `node:readline`, `node:test`).
- **Automatic HMAC-SHA256 signing** — signs every Freemius `FS` authorization header locally with GMT `Date` headers.
- **Multi-account macOS Keychain support** — keep multiple Freemius developer profiles isolated locally.
- **Read-only by default** — all 8 tools perform safe read queries against `https://api.freemius.com/v1`.

## Prerequisites

- **Node.js >= 18.0.0**
- A Freemius **Developer ID**, **Public Key** (`pk_...`), and **Secret Key** (`sk_...`) from **Developer Dashboard → Settings**.

## Quick Install

### Antigravity

```bash
git clone https://github.com/RudderDeck/freemius-mcp.git
agy plugin install ./freemius-mcp
```

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "freemius": {
      "command": "node",
      "args": ["/path/to/freemius-mcp/server/index.mjs"],
      "env": {
        "FREEMIUS_DEVELOPER_ID": "12345",
        "FREEMIUS_PUBLIC_KEY": "pk_your_public_key",
        "FREEMIUS_SECRET_KEY": "sk_your_secret_key"
      }
    }
  }
}
```

### Cursor

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "freemius": {
      "command": "node",
      "args": ["/path/to/freemius-mcp/server/index.mjs"],
      "env": {
        "FREEMIUS_DEVELOPER_ID": "12345",
        "FREEMIUS_PUBLIC_KEY": "pk_your_public_key",
        "FREEMIUS_SECRET_KEY": "sk_your_secret_key"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add freemius \
  -e FREEMIUS_DEVELOPER_ID=12345 \
  -e FREEMIUS_PUBLIC_KEY=pk_your_public_key \
  -e FREEMIUS_SECRET_KEY=sk_your_secret_key \
  -- node /path/to/freemius-mcp/server/index.mjs
```

## Multi-Account macOS Keychain Setup

Store profile JSON locally under service `rudderdeck.freemius`:

```bash
security add-generic-password -U -s rudderdeck.freemius -a default \
  -w '{"developerId":"12345","publicKey":"pk_...","secretKey":"sk_..."}'
```

Pass `account: "<profile>"` to any tool call to switch accounts, or set `FREEMIUS_DEVELOPER_ID_<ACCOUNT>`, `FREEMIUS_PUBLIC_KEY_<ACCOUNT>`, and `FREEMIUS_SECRET_KEY_<ACCOUNT>`.

## Tools (8)

| Tool | Description | Access |
| --- | --- | --- |
| `list_accounts` | List configured Freemius developer profiles (never exposes secrets) | Read |
| `list_products` | List WordPress plugins, themes, and SaaS products | Read |
| `get_product` | Retrieve metadata for a single product by ID | Read |
| `list_plans` | Inspect pricing plans, billing cycles, and trial settings | Read |
| `list_payments` | Retrieve gross revenue, fees, refunds, and recent payments | Read |
| `list_subscriptions` | List active, trialing, and cancelled subscriptions | Read |
| `list_licenses` | Look up license activations, expirations, and quotas | Read |
| `list_reviews` | Read customer ratings and reviews across products | Read |

## Environment Variables

| Variable | Description |
| --- | --- |
| `FREEMIUS_DEVELOPER_ID` | Numeric Freemius Developer ID. |
| `FREEMIUS_PUBLIC_KEY` | Freemius Developer public key (`pk_...`). |
| `FREEMIUS_SECRET_KEY` | Freemius Developer secret key (`sk_...`). |
| `FREEMIUS_DEFAULT_ACCOUNT` | Default account profile name (default: `default`). |
| `FREEMIUS_API_BASE_URL` | Optional API base URL override (default: `https://api.freemius.com/v1`). |

## Local Development & Testing

```bash
npm test
```

## License

[MIT](./LICENSE)

<p><sub>Independent open-source project by <a href="https://rudderdeck.com/mcp/freemius?ref=github-freemius">RudderDeck</a>. Not affiliated with, endorsed by, or sponsored by Freemius, Inc. Freemius is a trademark of Freemius, Inc.</sub></p>
