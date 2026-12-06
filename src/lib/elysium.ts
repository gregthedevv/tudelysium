/**
 * Elysium mainnet (Kinetiq): network details, network switching and read-only balance lookups.
 * USDC address from https://elysium.kinetiq.xyz/docs/contract-addresses — look-alike tokens exist,
 * so never swap it for one found elsewhere.
 */
import type { Eip1193Provider } from "./wallet";

export const ELYSIUM = {
  chainId: 99901,
  chainIdHex: "0x1863d",
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrl: ((import.meta.env.VITE_ELYSIUM_RPC_URL as string | undefined)?.trim() || "https://rpc.elysium.kinetiq.xyz"),
  explorerUrl: "https://elysium.kinetiq.xyz",
  usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65",
} as const;

export const explorerAddress = (a: string) => `${ELYSIUM.explorerUrl}/address/${a}`;

/** Reads the chain the wallet is on (no prompt). */
export async function walletChainId(provider: Eip1193Provider): Promise<number | null> {
  try {
    return parseInt((await provider.request({ method: "eth_chainId" })) as string, 16);
  } catch {
    return null;
  }
}

/**
 * Asks the wallet to switch to Elysium, adding the network first if the wallet doesn't know it.
 * Returns true when the wallet ends up on Elysium.
 */
export async function switchToElysium(provider: Eip1193Provider): Promise<boolean> {
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ELYSIUM.chainIdHex }] });
  } catch (e: any) {
    const unknownChain = e?.code === 4902 || e?.data?.originalError?.code === 4902 || /unrecognized|unknown chain|not added/i.test(e?.message ?? "");
    if (!unknownChain) throw e;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: ELYSIUM.chainIdHex,
          chainName: ELYSIUM.name,
          nativeCurrency: ELYSIUM.nativeCurrency,
          rpcUrls: [ELYSIUM.rpcUrl],
          blockExplorerUrls: [ELYSIUM.explorerUrl],
        },
      ],
    });
  }
  return (await walletChainId(provider)) === ELYSIUM.chainId;
}

/* ---------- read-only RPC (works whatever network the wallet is on) ---------- */

let rpcId = 0;
async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(ELYSIUM.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
    });
    // The public RPC rate-limits bursts; back off and retry a couple of times
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Elysium RPC error ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(json.error.message ?? "Elysium RPC error");
    return json.result as T;
  }
}

const pad = (addr: string) => addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
const call = (to: string, data: string) => rpc<string>("eth_call", [{ to, data }, "latest"]);

let usdcDecimals: number | null = null;

export interface Balances {
  hype: bigint;
  usdc: bigint;
  usdcDecimals: number;
}

export async function fetchBalances(address: string): Promise<Balances> {
  if (usdcDecimals == null) usdcDecimals = Number(BigInt(await call(ELYSIUM.usdc, "0x313ce567"))); // decimals()
  const [hype, usdc] = await Promise.all([
    rpc<string>("eth_getBalance", [address, "latest"]),
    call(ELYSIUM.usdc, "0x70a08231" + pad(address)), // balanceOf(address)
  ]);
  return { hype: BigInt(hype), usdc: BigInt(usdc === "0x" ? "0x0" : usdc), usdcDecimals };
}

export function formatUnits(value: bigint, decimals: number, maxFraction = 4) {
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = (value % base).toString().padStart(decimals, "0").slice(0, maxFraction).replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${frac ? "." + frac : ""}`;
}
