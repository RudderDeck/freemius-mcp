import { execFileSync } from "node:child_process";
import crypto from "node:crypto";

const DEFAULT_BASE_URL = "https://api.freemius.com/v1";
const KEYCHAIN_SERVICE = "rudderdeck.freemius";

function normalizeEnvValue(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || /^\$\{[A-Z0-9_]+\}$/.test(trimmed)) return "";
  return trimmed;
}

function accountToEnvSuffix(account) {
  return account.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function base64UrlNoPad(value) {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function signFreemiusRequest({
  developerId,
  publicKey,
  secretKey,
  method = "GET",
  canonizedPath,
  contentMd5 = "",
  contentType = "",
  date = new Date().toUTCString(),
}) {
  const stringToSign = [
    method.toUpperCase(),
    contentMd5,
    contentType,
    date,
    canonizedPath,
  ].join("\n");

  const hmacHex = crypto
    .createHmac("sha256", secretKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  const signature = base64UrlNoPad(hmacHex);
  return {
    authorization: `FS ${developerId}:${publicKey}:${signature}`,
    date,
  };
}

export function redactSecrets(message, creds) {
  let text = String(message ?? "");
  for (const val of [creds?.secretKey, creds?.publicKey]) {
    if (val && val.length >= 6) {
      text = text.split(val).join("[REDACTED]");
    }
  }
  text = text.replace(/\b(sk|pk)_[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]");
  return text;
}

function defaultKeychainLookup(service, account) {
  if (process.platform !== "darwin") return "";
  try {
    return execFileSync(
      "security",
      ["find-generic-password", "-s", service, "-a", account, "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
  } catch {
    return "";
  }
}

function defaultListKeychainAccounts(service) {
  if (process.platform !== "darwin") return [];
  try {
    const out = execFileSync("security", ["dump-keychain"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const accounts = new Set();
    for (const block of out.split("keychain:")) {
      if (!block.includes(`"svce"<blob>="${service}"`)) continue;
      const match = block.match(/"acct"<blob>="([^"]+)"/);
      if (match && match[1]) accounts.add(match[1]);
    }
    return [...accounts].sort();
  } catch {
    return [];
  }
}

function parseProfileJson(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const developerId = normalizeEnvValue(String(parsed?.developerId ?? parsed?.developer_id ?? ""));
    const publicKey = normalizeEnvValue(parsed?.publicKey ?? parsed?.public_key ?? "");
    const secretKey = normalizeEnvValue(parsed?.secretKey ?? parsed?.secret_key ?? "");
    if (developerId && publicKey && secretKey) {
      return { developerId, publicKey, secretKey };
    }
  } catch {
    return null;
  }
  return null;
}

export class FreemiusClient {
  constructor(options = {}) {
    this.env = options.env ?? process.env;
    this.baseUrl = (normalizeEnvValue(options.baseUrl ?? this.env.FREEMIUS_API_BASE_URL) || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.defaultAccount = normalizeEnvValue(options.defaultAccount ?? this.env.FREEMIUS_DEFAULT_ACCOUNT) || "default";
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.keychainService = options.keychainService ?? KEYCHAIN_SERVICE;
    this.keychainLookup = options.keychainLookup ?? defaultKeychainLookup;
    this.listKeychainAccounts = options.listKeychainAccounts ?? defaultListKeychainAccounts;
    this.now = options.now ?? (() => new Date());
  }

  resolveCredentials(account) {
    const target = (account || this.defaultAccount).trim();
    const suffix = accountToEnvSuffix(target);

    if (suffix && suffix !== "DEFAULT") {
      const devId = normalizeEnvValue(this.env[`FREEMIUS_DEVELOPER_ID_${suffix}`]);
      const pub = normalizeEnvValue(this.env[`FREEMIUS_PUBLIC_KEY_${suffix}`]);
      const sec = normalizeEnvValue(this.env[`FREEMIUS_SECRET_KEY_${suffix}`]);
      if (devId && pub && sec) {
        return { developerId: devId, publicKey: pub, secretKey: sec, source: `env:FREEMIUS_*_${suffix}`, account: target };
      }
    }

    const kcParsed = parseProfileJson(this.keychainLookup(this.keychainService, target));
    if (kcParsed) {
      return { ...kcParsed, source: `keychain:${this.keychainService}:${target}`, account: target };
    }

    if (target === this.defaultAccount || target === "default") {
      const developerId = normalizeEnvValue(this.env.FREEMIUS_DEVELOPER_ID);
      const publicKey = normalizeEnvValue(this.env.FREEMIUS_PUBLIC_KEY);
      const secretKey = normalizeEnvValue(this.env.FREEMIUS_SECRET_KEY);
      if (developerId && publicKey && secretKey) {
        return { developerId, publicKey, secretKey, source: "env:FREEMIUS_*", account: target };
      }
    }

    throw new Error(
      `No Freemius credentials found for account "${target}". ` +
        `Set FREEMIUS_DEVELOPER_ID, FREEMIUS_PUBLIC_KEY, and FREEMIUS_SECRET_KEY, or store JSON ` +
        `{"developerId":"...","publicKey":"pk_...","secretKey":"sk_..."} in macOS Keychain under ` +
        `service "${this.keychainService}" account "${target}".`
    );
  }

  listAccounts() {
    const found = new Map();
    if (
      normalizeEnvValue(this.env.FREEMIUS_DEVELOPER_ID) &&
      normalizeEnvValue(this.env.FREEMIUS_PUBLIC_KEY) &&
      normalizeEnvValue(this.env.FREEMIUS_SECRET_KEY)
    ) {
      found.set("default", { account: "default", source: "env:FREEMIUS_*" });
    }
    for (const key of Object.keys(this.env)) {
      if (!key.startsWith("FREEMIUS_SECRET_KEY_")) continue;
      const suffix = key.slice("FREEMIUS_SECRET_KEY_".length);
      if (
        normalizeEnvValue(this.env[`FREEMIUS_DEVELOPER_ID_${suffix}`]) &&
        normalizeEnvValue(this.env[`FREEMIUS_PUBLIC_KEY_${suffix}`]) &&
        normalizeEnvValue(this.env[key])
      ) {
        const name = suffix.toLowerCase();
        found.set(name, { account: name, source: `env:FREEMIUS_*_${suffix}` });
      }
    }
    for (const acct of this.listKeychainAccounts(this.keychainService)) {
      found.set(acct, { account: acct, source: `keychain:${this.keychainService}:${acct}` });
    }
    return {
      keychainService: this.keychainService,
      defaultAccount: this.defaultAccount,
      accounts: [...found.values()],
    };
  }

  async requestDeveloper(subPath, { query, account } = {}) {
    const creds = this.resolveCredentials(account);
    const normalizedSub = subPath.startsWith("/") ? subPath : `/${subPath}`;
    const canonizedPath = `/v1/developers/${encodeURIComponent(creds.developerId)}${normalizedSub}`;
    const url = new URL(`${this.baseUrl}/developers/${encodeURIComponent(creds.developerId)}${normalizedSub}`);

    if (query && typeof query === "object") {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const { authorization, date } = signFreemiusRequest({
      developerId: creds.developerId,
      publicKey: creds.publicKey,
      secretKey: creds.secretKey,
      method: "GET",
      canonizedPath,
      date: this.now().toUTCString(),
    });

    let response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: "GET",
        headers: {
          Authorization: authorization,
          Date: date,
          Accept: "application/json",
        },
      });
    } catch (err) {
      throw new Error(
        `Freemius request failed for account "${creds.account}": ${redactSecrets(
          err instanceof Error ? err.message : String(err),
          creds
        )}`
      );
    }

    const rawText = await response.text();
    let parsed;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = rawText;
    }

    if (!response.ok) {
      const apiMsg =
        parsed && typeof parsed === "object" && parsed.error?.message
          ? parsed.error.message
          : typeof parsed === "string" && parsed.trim()
            ? parsed.trim().slice(0, 300)
            : response.statusText;
      throw new Error(
        `Freemius API HTTP ${response.status} (account "${creds.account}"): ${redactSecrets(apiMsg, creds)}`
      );
    }

    return parsed;
  }
}
