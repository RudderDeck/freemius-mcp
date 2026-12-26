const ACCOUNT_PROP = {
  type: "string",
  description:
    'Optional named account profile (matches macOS Keychain account under service "rudderdeck.freemius" or FREEMIUS_*_<ACCOUNT>). Defaults to "default".',
};

const PRODUCT_ID_PROP = {
  type: ["string", "integer"],
  description: "Numeric Freemius product ID (discover via list_products).",
};

const PAGINATION_PROPS = {
  count: { type: "integer", minimum: 1, maximum: 50, description: "Number of records to return (max 50)." },
  offset: { type: "integer", minimum: 0, description: "Pagination offset." },
};

const TOOLS = [
  {
    name: "list_accounts",
    description:
      "List configured Freemius developer profiles detected from environment variables or macOS Keychain (rudderdeck.freemius). Never exposes secret keys.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_products",
    description: "List WordPress plugins, themes, and SaaS products in your Freemius developer account.",
    inputSchema: {
      type: "object",
      properties: { ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      additionalProperties: false,
    },
  },
  {
    name: "get_product",
    description: "Retrieve detailed metadata for a single Freemius product by ID.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_plans",
    description: "Inspect pricing plans, billing cycles, and trial settings for a product.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_payments",
    description: "Retrieve gross revenue, gateway fees, refunds, and recent payments for a product.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_subscriptions",
    description: "List active, trialing, and cancelled subscriptions for a product.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_licenses",
    description: "Look up license activations, expirations, and quotas for a product.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_reviews",
    description: "Read customer ratings and reviews for a product.",
    inputSchema: {
      type: "object",
      properties: { product_id: PRODUCT_ID_PROP, ...PAGINATION_PROPS, account: ACCOUNT_PROP },
      required: ["product_id"],
      additionalProperties: false,
    },
  },
];

function requireProductId(args) {
  const val = args?.product_id;
  if (val === undefined || val === null || String(val).trim() === "") {
    throw new Error('Missing required argument "product_id".');
  }
  return encodeURIComponent(String(val).trim());
}

export function getToolList() {
  return TOOLS;
}

export async function callTool(name, args = {}, client) {
  const account = typeof args?.account === "string" ? args.account.trim() : undefined;
  const query = { count: args.count, offset: args.offset };

  switch (name) {
    case "list_accounts":
      return client.listAccounts();
    case "list_products":
      return client.requestDeveloper("/plugins.json", { query, account });
    case "get_product":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}.json`, { account });
    case "list_plans":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}/plans.json`, { query, account });
    case "list_payments":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}/payments.json`, { query, account });
    case "list_subscriptions":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}/subscriptions.json`, { query, account });
    case "list_licenses":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}/licenses.json`, { query, account });
    case "list_reviews":
      return client.requestDeveloper(`/plugins/${requireProductId(args)}/reviews.json`, { query, account });
    default: {
      const err = new Error(`Unknown tool: ${name}`);
      err.code = "UNKNOWN_TOOL";
      throw err;
    }
  }
}
