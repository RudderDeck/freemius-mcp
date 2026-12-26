# Freemius MCP Plugin Guidelines

- Call `list_accounts` first when multiple Freemius developer profiles exist, then pass `account` explicitly.
- Call `list_products` first when the numeric `product_id` is unknown.
- All tools in this server are read-only against the Freemius Developer REST API.
- Never print, log, or echo `FREEMIUS_SECRET_KEY`, `FREEMIUS_PUBLIC_KEY`, or generated HMAC signatures.
