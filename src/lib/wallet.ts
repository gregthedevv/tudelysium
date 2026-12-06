/**
 * Wallet-only sign-in.
 *
 * - Nothing connects on page load: we never call eth_accounts or restore a session.
 * - Connecting takes two confirmations in the wallet:
 *     1. wallet_requestPermissions → the wallet always shows its "Connect" prompt,
 *        even for a site it approved before (falls back to eth_requestAccounts).
 *     2. personal_sign of a one-time message → proves the user controls the address.
 */

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, cb: (...args: any[]) => void) => void;
  removeListener?: (event: string, cb: (...args: any[]) => void) => void;
  [key: string]: unknown;
}

interface Eip6963Detail {
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: Eip1193Provider;
}

export interface WalletOption {
  id: string;
  name: string;
  /** Brand colour for the monogram fallback. */
  color: string;
  /** Bundled logo in public/wallets */
  logo?: string;
  rdns: string[];
  /** Finds the injected provider when the wallet doesn't support EIP-6963. */
  legacy?: (w: any) => Eip1193Provider | undefined;
  install: string;
  /** Opens this site inside the wallet's in-app browser on phones. */
  deeplink?: (url: string) => string;
}

const eth = (w: any) => w.ethereum as (Eip1193Provider & { providers?: Eip1193Provider[] }) | undefined;
const pick = (w: any, flag: string) => {
  const e = eth(w);
  if (!e) return undefined;
  if (Array.isArray(e.providers)) return e.providers.find((p) => p[flag]);
  return e[flag] ? e : undefined;
};
const logo = (id: string) => `${import.meta.env.BASE_URL}wallets/${id}.svg`;
const strip = (url: string) => url.replace(/^https?:\/\//, "");

export const WALLETS: WalletOption[] = [
  {
    id: "metamask",
    logo: logo("metamask"),
    name: "MetaMask",
    color: "#F6851B",
    rdns: ["io.metamask", "io.metamask.flask"],
    legacy: (w) => {
      const p = pick(w, "isMetaMask");
      // Several wallets pretend to be MetaMask; skip the obvious ones
      return p && !p.isRabby && !p.isBraveWallet && !p.isOkxWallet && !p.isTrust && !p.isPhantom ? p : undefined;
    },
    install: "https://metamask.io/download/",
    deeplink: (u) => `https://metamask.app.link/dapp/${strip(u)}`,
  },
  {
    id: "rabby",
    logo: logo("rabby"),
    name: "Rabby",
    color: "#7084FF",
    rdns: ["io.rabby"],
    legacy: (w) => pick(w, "isRabby"),
    install: "https://rabby.io/",
  },
  {
    id: "coinbase",
    logo: logo("coinbase"),
    name: "Coinbase Wallet",
    color: "#0052FF",
    rdns: ["com.coinbase.wallet"],
    legacy: (w) => w.coinbaseWalletExtension ?? pick(w, "isCoinbaseWallet"),
    install: "https://www.coinbase.com/wallet/downloads",
    deeplink: (u) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}`,
  },
  {
    id: "okx",
    logo: logo("okx"),
    name: "OKX Wallet",
    color: "#111111",
    rdns: ["com.okex.wallet"],
    legacy: (w) => w.okxwallet,
    install: "https://www.okx.com/web3",
    deeplink: (u) => `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(u)}`,
  },
  {
    id: "trust",
    logo: logo("trust"),
    name: "Trust Wallet",
    color: "#3375BB",
    rdns: ["com.trustwallet.app"],
    legacy: (w) => w.trustwallet ?? pick(w, "isTrust"),
    install: "https://trustwallet.com/download",
    deeplink: (u) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(u)}`,
  },
  {
    id: "phantom",
    logo: logo("phantom"),
    name: "Phantom",
    color: "#AB9FF2",
    rdns: ["app.phantom"],
    legacy: (w) => w.phantom?.ethereum,
    install: "https://phantom.com/download",
    deeplink: (u) => `https://phantom.app/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(u)}`,
  },
  {
    id: "bitget",
    logo: logo("bitget"),
    name: "Bitget Wallet",
    color: "#00F0FF",
    rdns: ["com.bitget.web3"],
    legacy: (w) => w.bitkeep?.ethereum,
    install: "https://web3.bitget.com/en/wallet-download",
  },
  {
    id: "brave",
    logo: logo("brave"),
    name: "Brave Wallet",
    color: "#FB542B",
    rdns: ["com.brave.wallet"],
    legacy: (w) => pick(w, "isBraveWallet"),
    install: "https://brave.com/wallet/",
  },
];

/** Wallets announced through EIP-6963 (multi-wallet discovery). */
const announced = new Map<string, Eip6963Detail>();
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e: Event) => {
    const d = (e as CustomEvent<Eip6963Detail>).detail;
    if (d?.info?.rdns) announced.set(d.info.rdns, d);
  });
}

/** Asks installed wallets to announce themselves. Read-only: does not connect anything. */
export function discoverWallets() {
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

export function findWallet(opt: WalletOption): { provider?: Eip1193Provider; icon?: string } {
  for (const r of opt.rdns) {
    const d = announced.get(r);
    if (d) return { provider: d.provider, icon: d.info.icon };
  }
  return { provider: opt.legacy?.(window) };
}

/** Other EIP-6963 wallets not in the list above. */
export function otherWallets(): WalletOption[] {
  const known = new Set(WALLETS.flatMap((w) => w.rdns));
  return [...announced.values()]
    .filter((d) => !known.has(d.info.rdns))
    .map((d) => ({ id: d.info.rdns, name: d.info.name, color: "#50D2C1", rdns: [d.info.rdns], install: "" }));
}

export const isMobile = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export type Step = "approve" | "sign";

export class WalletError extends Error {}

const friendly = (e: any): WalletError => {
  if (e instanceof WalletError) return e;
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? "")) return new WalletError("Request cancelled in your wallet.");
  if (e?.code === -32002) return new WalletError("A request is already open in your wallet. Check the extension.");
  return new WalletError(e?.message || "Wallet request failed.");
};

/**
 * Runs the two-step verification. `onStep` lets the UI show which confirmation is pending.
 */
export async function connectAndVerify(provider: Eip1193Provider, onStep: (s: Step) => void): Promise<string> {
  try {
    // Step 1 — connection approval (always prompts)
    onStep("approve");
    let accounts: string[] = [];
    try {
      await provider.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
      accounts = (await provider.request({ method: "eth_accounts" })) as string[];
    } catch (e: any) {
      if (e?.code === 4001) throw e;
      accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
    }
    const address = accounts?.[0];
    if (!address) throw new WalletError("No account was shared by the wallet.");

    // Step 2 — signature (proves ownership of the address)
    onStep("sign");
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const message = [
      `${location.host} wants you to sign in with your wallet:`,
      address,
      "",
      "Sign this message to verify you own this address. It costs no gas and sends no transaction.",
      "",
      `URI: ${location.origin}`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date().toISOString()}`,
    ].join("\n");
    const hex = "0x" + Array.from(new TextEncoder().encode(message), (b) => b.toString(16).padStart(2, "0")).join("");
    const sig = (await provider.request({ method: "personal_sign", params: [hex, address] })) as string;
    if (typeof sig !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new WalletError("The wallet returned an invalid signature.");
    return address;
  } catch (e) {
    throw friendly(e);
  }
}

/** Best effort: tells the wallet to forget this site's permission on sign-out. */
export async function revoke(provider?: Eip1193Provider) {
  try {
    await provider?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
  } catch {
    /* not every wallet supports it */
  }
}
