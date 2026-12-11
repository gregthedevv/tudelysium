/**
 * The Ugly Duck contract on Elysium: read state over the public RPC, mint through the user's wallet.
 * Selectors come from `solc --hashes public/contracts/UghlyDuck.sol`.
 */
import { ELYSIUM } from "./elysium";
import type { Eip1193Provider } from "./wallet";

export const NFT_ADDRESS = ((import.meta.env.VITE_NFT_CONTRACT as string | undefined) ?? "").trim();
export const isDeployed = /^0x[0-9a-fA-F]{40}$/.test(NFT_ADDRESS);

const SEL = {
  mintInfo: "0x4ba59aeb",
  schedule: "0xb0604a26",
  owner: "0x8da5cb5b",
  startSchedule: "0x746c7c3c", // startSchedule(uint256), 0 = now
  setPhase: "0xc03afb59", // setPhase(uint8) // schedule() → start, free, whitelist, public (seconds)
  phaseConfig: "0xea5923d0",
  phaseMinted: "0x0c7f8b93",
  mint: "0xa0712d68",
  allowlist: "0x149813c6", // allowlist(uint8,address)
};
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

/** Custom errors → plain words (selectors of UghlyDuck's errors). */
const ERRORS: Record<string, string> = {
  "0x589ed34b": "Mint isn't open right now.",
  "0x06fb10a9": "This wallet isn't on the list for this phase.",
  "0xf4f5b733": "Choose at least 1.",
  "0x52df9fe5": "Not enough ducks left for that amount.",
  "0x25d8c52d": "This phase is sold out.",
  "0x5426a580": "That's more than this wallet can mint in this phase.",
  "0x788a686f": "Payment doesn't match the price. Refresh and try again.",
};

const word = (v: bigint | string) => (typeof v === "bigint" ? v.toString(16) : v.replace(/^0x/, "").toLowerCase()).padStart(64, "0");

let rpcId = 0;
const limited = (m: string) => /rate limit|too many requests/i.test(m);
async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  // The public Elysium RPC rate-limits busy moments (like a mint): retry with a growing pause
  for (let i = 0; ; i++) {
    const r = await fetch(ELYSIUM.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
    });
    const busy = r.status === 429;
    const j = busy ? null : r.ok ? await r.json() : null;
    if (!busy && !r.ok) throw new Error(`Elysium RPC error ${r.status}`);
    if (j && !j.error) return j.result as T;
    if (i < 4 && (busy || limited(j?.error?.message ?? ""))) {
      await new Promise((res) => setTimeout(res, 800 * 2 ** i));
      continue;
    }
    if (busy || limited(j?.error?.message ?? "")) throw new Error("Elysium is busy right now. Try again in a moment.");
    throw Object.assign(new Error(j.error.message ?? "RPC error"), { data: j.error.data });
  }
}

const callRaw = (data: string) => rpc<string>("eth_call", [{ to: NFT_ADDRESS, data }, "latest"]);

/** Several eth_calls in one HTTP request (JSON-RPC batch), so a page load is one hit on the rate limit. */
async function callBatch(datas: string[]): Promise<string[]> {
  for (let i = 0; ; i++) {
    let res: Response | null = null;
    try {
      res = await fetch(ELYSIUM.rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(datas.map((data, k) => ({ jsonrpc: "2.0", id: k, method: "eth_call", params: [{ to: NFT_ADDRESS, data }, "latest"] }))),
      });
    } catch {
      /* network hiccup: retry below */
    }
    const out = res && res.ok ? await res.json().catch(() => null) : null;
    if (Array.isArray(out) && out.length === datas.length && out.every((x) => x && !x.error)) {
      return out.sort((a, b) => a.id - b.id).map((x) => x.result as string);
    }
    const busy = !res || res.status === 429 || (Array.isArray(out) && out.some((x) => limited(x?.error?.message ?? ""))) || limited(out?.error?.message ?? "");
    if (busy && i < 4) {
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
      continue;
    }
    if (busy) throw new Error("Elysium is busy right now. Try again in a moment.");
    // Node without batch support (or one call failed): fall back to single calls
    return Promise.all(datas.map(callRaw));
  }
}
const words = (hex: string) => (hex.replace(/^0x/, "").match(/.{64}/g) ?? []).map((w) => BigInt("0x" + w));

export type PhaseId = 0 | 1 | 2 | 3; // closed, free, whitelist, public

export interface PhaseInfo {
  id: 1 | 2 | 3;
  price: bigint;
  maxPerWallet: number;
  cap: number; // 0 = up to max supply
  allowlistOnly: boolean;
  minted: number;
}

export interface MintState {
  phase: PhaseId;
  minted: number;
  maxSupply: number;
  price: bigint;
  maxPerWallet: number;
  cap: number;
  mintedThisPhase: number;
  userMinted: number;
  userAllowed: boolean;
  phases: PhaseInfo[];
  /** Contract owner (lowercase); only this wallet sees the start/stop controls */
  owner: string;
  /** Timed mint: start (unix seconds, 0 = phases run by hand) and each phase's length in seconds */
  schedule: { start: number; durations: [number, number, number] };
}

/** Where the timed mint stands at `now` (unix seconds): which phase window and when it ends/starts. */
export function scheduleStatus(st: MintState, now: number): { kind: "manual" } | { kind: "before"; at: number } | { kind: "phase"; id: 1 | 2 | 3; until: number } | { kind: "over"; at: number } {
  const { start, durations } = st.schedule;
  if (!start) return { kind: "manual" };
  if (now < start) return { kind: "before", at: start };
  let t = start;
  for (let i = 0; i < 3; i++) {
    t += durations[i];
    if (now < t) return { kind: "phase", id: (i + 1) as 1 | 2 | 3, until: t };
  }
  return { kind: "over", at: t };
}

const ZERO = "0x0000000000000000000000000000000000000000";

export async function readState(user?: string): Promise<MintState> {
  const [info, sched, ownerRaw, ...rest] = await callBatch([
    SEL.mintInfo + word(user ?? ZERO),
    SEL.schedule,
    SEL.owner,
    ...[1, 2, 3].flatMap((p) => [SEL.phaseConfig + word(BigInt(p)), SEL.phaseMinted + word(BigInt(p))]),
  ]);
  const w = words(info);
  const phases: PhaseInfo[] = [1, 2, 3].map((id, i) => {
    const c = words(rest[i * 2]);
    return { id: id as 1 | 2 | 3, price: c[0], maxPerWallet: Number(c[1]), cap: Number(c[2]), allowlistOnly: c[3] === 1n, minted: Number(words(rest[i * 2 + 1])[0]) };
  });
  return {
    phase: Number(w[0]) as PhaseId,
    minted: Number(w[1]),
    maxSupply: Number(w[2]),
    price: w[3],
    maxPerWallet: Number(w[4]),
    cap: Number(w[5]),
    mintedThisPhase: Number(w[6]),
    userMinted: Number(w[7]),
    userAllowed: w[8] === 1n,
    phases,
    owner: ownerRaw.length >= 42 ? ("0x" + ownerRaw.slice(-40)).toLowerCase() : "",
    schedule: (() => {
      const s = words(sched);
      return { start: Number(s[0] ?? 0n), durations: [Number(s[1] ?? 0n), Number(s[2] ?? 0n), Number(s[3] ?? 0n)] as [number, number, number] };
    })(),
  };
}

/** Whether an address is on the free mint list (phase 1) and the whitelist (phase 2). */
export async function checkLists(address: string): Promise<{ free: boolean; whitelist: boolean }> {
  const [f, w] = await Promise.all([1n, 2n].map((p) => callRaw(SEL.allowlist + word(p) + word(address))));
  return { free: BigInt(f) === 1n, whitelist: BigInt(w) === 1n };
}

export function formatHype(wei: bigint, max = 4) {
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, max).replace(/0+$/, "");
  return `${whole}${frac ? "." + frac : ""}`;
}

function friendly(e: any): Error {
  const raw = e?.data?.data ?? e?.data ?? e?.error?.data ?? "";
  const sel = typeof raw === "string" ? raw.slice(0, 10).toLowerCase() : "";
  if (ERRORS[sel]) return new Error(ERRORS[sel]);
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? "")) return new Error("Cancelled in your wallet.");
  if (/insufficient funds/i.test(e?.message ?? "")) return new Error("Not enough HYPE for the mint price plus gas.");
  return new Error(e?.message || "Mint failed.");
}

/**
 * Sends mint(quantity) with the exact price. Dry-runs it first so the user sees the reason
 * before signing if it would fail. Returns the minted token ids.
 */
export async function mint(provider: Eip1193Provider, from: string, quantity: number, price: bigint, onSent?: (hash: string) => void): Promise<{ hash: string; ids: number[] }> {
  const data = SEL.mint + word(BigInt(quantity));
  const value = "0x" + (price * BigInt(quantity)).toString(16);
  try {
    await rpc("eth_call", [{ from, to: NFT_ADDRESS, data, value }, "latest"]);
  } catch (e) {
    throw friendly(e);
  }
  let hash: string;
  try {
    hash = (await provider.request({ method: "eth_sendTransaction", params: [{ from, to: NFT_ADDRESS, data, value }] })) as string;
  } catch (e) {
    throw friendly(e);
  }
  onSent?.(hash);
  for (let i = 0; i < 180; i++) {
    const r = await rpc<any>("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) {
      if (r.status !== "0x1") throw new Error("The mint transaction failed on-chain.");
      const ids = (r.logs as any[])
        .filter((l) => l.address?.toLowerCase() === NFT_ADDRESS.toLowerCase() && l.topics?.[0] === TRANSFER_TOPIC && BigInt(l.topics[1]) === 0n)
        .map((l) => Number(BigInt(l.topics[3])));
      return { hash, ids };
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error("Still pending. Check the explorer in a minute.");
}

/** Owner-only transaction (start / stop the mint). Dry-runs first so a wrong wallet fails before signing. */
async function ownerTx(provider: Eip1193Provider, from: string, data: string, onSent?: (hash: string) => void): Promise<string> {
  try {
    await rpc("eth_call", [{ from, to: NFT_ADDRESS, data }, "latest"]);
  } catch {
    throw new Error("Only the owner wallet can do this.");
  }
  let hash: string;
  try {
    hash = (await provider.request({ method: "eth_sendTransaction", params: [{ from, to: NFT_ADDRESS, data }] })) as string;
  } catch (e) {
    throw friendly(e);
  }
  onSent?.(hash);
  for (let i = 0; i < 180; i++) {
    const r = await rpc<any>("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) {
      if (r.status !== "0x1") throw new Error("The transaction failed on-chain.");
      return hash;
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error("Still pending. Check the explorer in a minute.");
}

/** Start the timed mint now: Free mint → Whitelist → Public, then closed. */
export const startMintNow = (p: Eip1193Provider, from: string, onSent?: (h: string) => void) => ownerTx(p, from, SEL.startSchedule + word(0n), onSent);
/** Close the mint right away (also stops the timer). */
export const stopMint = (p: Eip1193Provider, from: string, onSent?: (h: string) => void) => ownerTx(p, from, SEL.setPhase + word(0n), onSent);

export const explorerTx = (h: string) => `${ELYSIUM.explorerUrl}/tx/${h}`;
export const explorerToken = (id: number) => `${ELYSIUM.explorerUrl}/token/${NFT_ADDRESS}/instance/${id}`;
export const explorerContract = () => `${ELYSIUM.explorerUrl}/address/${NFT_ADDRESS}`;
