import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, ChevronDown, Loader2, Minus, Plus } from "lucide-react";
import { site } from "../config/site";
import { useApp } from "../lib/app-state";
import { ELYSIUM, switchToElysium } from "../lib/elysium";
import { cn } from "../lib/format";
import { checkLists, explorerContract, explorerToken, explorerTx, formatHype, isDeployed, mint, readState, type MintState } from "../lib/nft";
import { logoMark } from "../components/ui/icons";

const C = site.collection;

const PHASES = C.phases;
const phaseName = (id: number) => PHASES.find((p) => p.id === id)?.name ?? "Mint";

function PhaseList({ st }: { st: MintState | null }) {
  return (
    <ol className="mt-5 space-y-2">
      {PHASES.map((p) => {
        const live = st?.phases.find((x) => x.id === p.id);
        const price = live ? formatHype(live.price) : p.price;
        const max = live?.maxPerWallet ?? p.maxPerWallet;
        const cap = live ? live.cap : p.cap; // 0 = whatever is left of the supply
        const active = st?.phase === p.id;
        const done = !!st && st.phase > p.id;
        return (
          <li key={p.id} className={cn("flex items-center gap-3 rounded-xl border p-3", active ? "border-up/50 bg-up/10" : "border-line bg-canvas/50")}>
            <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold", active ? "bg-up text-canvas" : done ? "bg-raised text-muted line-through" : "bg-raised text-muted")}>{p.id}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[14px] font-medium">
                {p.name}
                {active && <span className="rounded-full bg-up px-1.5 py-0.5 text-[10px] font-semibold uppercase text-canvas">Live</span>}
                {done && <span className="text-[11px] text-subtle">Ended</span>}
              </span>
              <span className="block text-[12px] text-subtle">
                {p.who} · max {max}/wallet · {cap ? (live ? `${live.minted}/${cap} TUD` : `${cap} TUD`) : "rest of supply"}
              </span>
            </span>
            <span className="tnum shrink-0 text-[14px]">{price === "0" ? "Free" : `${price} HYPE`}</span>
          </li>
        );
      })}
    </ol>
  );
}

const REEL = site.gallery.previews.slice(0, 10);

function DuckReel() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % REEL.length), 800);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative h-full w-full" role="img" aria-label="The Ughly Duck preview">
      {REEL.map((src, n) => (
        <img key={src} src={src} alt="" draggable={false} className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-200", n === i ? "opacity-100" : "opacity-0")} />
      ))}
    </div>
  );
}

function MintCard() {
  const { user, openWallet } = useApp();
  const [st, setSt] = useState<MintState | null>(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string; ids?: number[] } | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  const load = useCallback(async () => {
    if (!isDeployed) return;
    try {
      setSt(await readState(user?.address));
      setLoadErr(false);
    } catch {
      setLoadErr(true);
    }
  }, [user?.address]);

  useEffect(() => {
    void load();
    if (!isDeployed) return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  const supply = st?.maxSupply ?? C.supply;
  const minted = st?.minted ?? 0;
  const left = supply - minted;
  const soldOut = !!st && left <= 0;
  const live = !!st && st.phase !== 0;
  const phaseLeft = st && st.cap ? st.cap - st.mintedThisPhase : left;
  const phaseSoldOut = live && phaseLeft <= 0;
  const allowance = st ? Math.max(0, Math.min(st.maxPerWallet - st.userMinted, left, phaseLeft)) : 0;
  const maxQty = Math.max(1, user && st && live ? allowance : (st?.maxPerWallet || 2));
  const total = st && live ? formatHype(st.price * BigInt(qty)) : null;
  const wrongNetwork = !!user && user.chainId !== ELYSIUM.chainId;

  useEffect(() => setQty((q) => Math.min(Math.max(1, q), maxQty)), [maxQty]);

  const doMint = async () => {
    if (!user?.provider || !st) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await mint(user.provider, user.address, qty, st.price, (hash) => setMsg({ ok: true, text: "Minting… waiting for Elysium to confirm.", hash }));
      setMsg({ ok: true, text: `Minted TUD ${res.ids.map((i) => `#${i}`).join(", ")}. Welcome to the pond.`, hash: res.hash, ids: res.ids });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
      void load();
    }
  };

  let action: { label: string; onClick?: () => void; disabled?: boolean };
  if (!isDeployed) action = { label: site.mint.soon, disabled: true };
  else if (soldOut) action = { label: site.mint.soldOut, disabled: true };
  else if (st && !live) action = { label: site.mint.closed, disabled: true };
  else if (phaseSoldOut) action = { label: `${phaseName(st!.phase)} sold out`, disabled: true };
  else if (!user) action = { label: site.mint.connect, onClick: openWallet };
  else if (wrongNetwork) action = { label: site.mint.switch, onClick: () => user.provider && void switchToElysium(user.provider).catch(() => {}) };
  else if (st && !st.userAllowed) action = { label: site.mint.notListed, disabled: true };
  else if (allowance <= 0) action = { label: "Wallet limit reached for this phase", disabled: true };
  else action = { label: st && st.price === 0n ? `Free mint ${qty}` : site.mint.cta(qty), onClick: doMint, disabled: busy || !st };

  const status = !isDeployed ? "Soon" : soldOut ? "Sold out" : live ? phaseName(st!.phase) : st ? "Closed" : "…";

  return (
    <section id="mint" aria-label="Mint" className="scroll-mt-28 rounded-3xl border border-line-strong bg-panel p-5 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.9)] sm:p-6">
      <div className="-mx-5 -mt-5 mb-5 aspect-square overflow-hidden rounded-t-3xl border-b border-line bg-raised sm:-mx-6 sm:-mt-6">
        <DuckReel />
      </div>
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Mint</h2>
        <span className={cn("tnum rounded-full px-2.5 py-1 text-[12px]", live && !soldOut ? "bg-up/15 text-up" : "bg-raised text-muted")}>{status}</span>
      </div>

      <div className="mt-5">
        <div className="tnum flex items-end justify-between text-[13px] text-muted">
          <span>Minted</span>
          <span>
            <span className="text-[22px] text-fg">{minted}</span> / {supply}
          </span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={supply} aria-valuenow={minted}>
          <div className="h-full rounded-full bg-up transition-[width] duration-700" style={{ width: `${Math.min(100, (minted / supply) * 100)}%` }} />
        </div>
      </div>

      <PhaseList st={st} />

      {user && st && live && (
        <p className={cn("mt-3 text-[13px]", st.userAllowed ? "text-up" : "text-muted")}>
          {st.userAllowed ? `You can mint ${allowance} more in ${phaseName(st.phase)} (minted ${st.userMinted}/${st.maxPerWallet}).` : `This wallet isn't on the ${phaseName(st.phase).toLowerCase()} list.`}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-canvas/50 p-2">
        <button aria-label="Fewer" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} className="grid h-11 w-11 place-items-center rounded-lg text-fg hover:bg-raised disabled:opacity-30">
          <Minus className="h-4 w-4" />
        </button>
        <div className="text-center">
          <div className="tnum text-[24px] font-semibold">{qty}</div>
          <div className="tnum text-[12px] text-subtle">{total == null ? "—" : total === "0" ? "Free" : `${total} HYPE`}</div>
        </div>
        <button aria-label="More" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} className="grid h-11 w-11 place-items-center rounded-lg text-fg hover:bg-raised disabled:opacity-30">
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <button
        onClick={action.onClick}
        disabled={action.disabled}
        className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-up text-[16px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a] disabled:bg-raised disabled:text-muted"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {action.label}
      </button>

      <p className="mt-3 text-center text-[12px] text-subtle">{isDeployed ? site.mint.gasNote : site.mint.soonNote}</p>
      {loadErr && <p className="mt-2 text-center text-[12px] text-warn">Couldn't reach Elysium. Retrying…</p>}

      {msg && (
        <div className={cn("mt-4 rounded-xl px-3 py-2.5 text-[13px]", msg.ok ? "bg-up/10 text-up" : "bg-down/10 text-down")}>
          <p>{msg.text}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {msg.hash && (
              <a href={explorerTx(msg.hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                Transaction <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
            {msg.ids?.slice(0, 5).map((id) => (
              <a key={id} href={explorerToken(id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                #{id} <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const isAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a.trim());

function WhitelistCheck() {
  const { user } = useApp();
  const W = site.whitelist;
  const [addr, setAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ free: boolean; whitelist: boolean; addr: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (user?.address) setAddr((a) => a || user.address);
  }, [user?.address]);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    const a = addr.trim();
    setErr("");
    setRes(null);
    if (!isAddress(a)) return setErr("Enter a wallet address that starts with 0x (42 characters).");
    setBusy(true);
    try {
      setRes({ ...(await checkLists(a)), addr: a });
    } catch {
      setErr("Couldn't reach Elysium. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const tiers = [
    { k: "free" as const, name: "Free mint list", detail: "10 TUD · free · max 1 per wallet" },
    { k: "whitelist" as const, name: "Whitelist", detail: "50 TUD · 0.1 HYPE · max 2 per wallet" },
  ];

  return (
    <section id="whitelist" className="scroll-mt-28 border-t border-line py-14">
      <h2 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">{W.title}</h2>
      <p className="mt-2 max-w-xl text-muted">{W.note}</p>
      <div className="mt-8 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form onSubmit={check} className="rounded-3xl border border-line-strong bg-panel p-5 sm:p-6">
          <label htmlFor="wl-addr" className="text-[13px] text-muted">Wallet address</label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="wl-addr"
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
              placeholder="0x…"
              spellCheck={false}
              autoComplete="off"
              disabled={!isDeployed}
              className="tnum h-12 w-full min-w-0 rounded-xl sm:flex-1 border border-line-strong bg-canvas/60 px-4 text-[16px] outline-none placeholder:text-subtle focus:border-up disabled:opacity-50"
            />
            <button type="submit" disabled={!isDeployed || busy} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-up px-6 text-[15px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a] disabled:opacity-40">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Check
            </button>
          </div>
          {!isDeployed && <p className="mt-3 text-[13px] text-subtle">{W.soon}</p>}
          {err && <p className="mt-3 text-[13px] text-down">{err}</p>}
          {res && (
            <p className={cn("mt-3 text-[14px]", res.free || res.whitelist ? "text-up" : "text-muted")}>
              {res.free || res.whitelist
                ? `You're in: ${[res.free && "Free mint list", res.whitelist && "Whitelist"].filter(Boolean).join(" and ")}.`
                : "This wallet isn't on either list. You can still mint in the public phase."}
            </p>
          )}
        </form>
        <ul className="grid gap-3">
          {tiers.map((t) => {
            const on = res ? res[t.k] : null;
            return (
              <li key={t.k} className={cn("flex items-center gap-4 rounded-2xl border p-4", on ? "border-up/50 bg-up/10" : "border-line bg-panel")}>
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[14px] font-semibold", on ? "bg-up text-canvas" : "bg-raised text-muted")}>
                  {on == null ? "?" : on ? "✓" : "–"}
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t.name}</span>
                  <span className="block text-[13px] text-subtle">{t.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function MysteryCard({ n }: { n: number }) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-raised">
      <div className="absolute inset-0 grid place-items-center">
        <img src={logoMark} alt="" className="h-1/3 w-1/3 opacity-20 grayscale" draggable={false} />
      </div>
      <span className="tnum absolute bottom-2 left-2 rounded-full bg-canvas/70 px-2 py-0.5 text-[11px] text-muted">#{n}</span>
      <span className="absolute right-2 top-2 rounded-full bg-canvas/70 px-2 py-0.5 text-[11px] text-muted">?</span>
    </div>
  );
}

/** Dedicated mint page (#mint): the mint card on its own. */
export function MintPage() {
  return (
    <div className="mx-auto max-w-[480px] px-4 pb-16 pt-8 sm:px-6 md:pt-12">
      <MintCard />
    </div>
  );
}

export function HomePage() {
  const { navigate } = useApp();
  const G = site.gallery;
  const facts = [
    { k: "Supply", v: String(C.supply) },
    { k: "Free mint", v: "10 · max 1" },
    { k: "Whitelist", v: "50 · 0.1 HYPE" },
    { k: "Public", v: "0.25 HYPE" },
    { k: "Network", v: C.network },
    { k: "Symbol", v: C.symbol },
  ];

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
      {/* Hero */}
      <section className="pb-12 pt-10 md:pt-16">
        <h1 className="text-[52px] font-bold leading-[0.95] tracking-[-0.05em] sm:text-[80px]">{site.hero.title}</h1>
        <p className="mt-5 max-w-[34rem] text-pretty text-[17px] leading-relaxed text-muted sm:text-[19px]">{site.hero.lede}</p>
        <button onClick={() => navigate("mint")} className="mt-8 h-12 rounded-full bg-up px-7 text-[15px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a]">
          {site.hero.cta}
        </button>
      </section>

      <WhitelistCheck />

      {/* Collection */}
      <section id="collection" className="scroll-mt-28 border-t border-line py-14">
        <h2 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">{G.title}</h2>
        <p className="mt-2 max-w-xl text-muted">{G.note}</p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {G.previews.length
            ? G.previews.slice(0, 20).map((src, i) => <img key={src} src={src} alt={`Duck preview ${i + 1}`} className="aspect-square w-full rounded-2xl border border-line object-cover" loading="lazy" />)
            : [4, 5, 6, 7, 8, 9].map((n) => <MysteryCard key={n} n={n} />)}
        </div>
        <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {facts.map((f) => (
            <div key={f.k} className="rounded-2xl border border-line bg-panel p-4">
              <dt className="text-[12px] uppercase tracking-[0.12em] text-subtle">{f.k}</dt>
              <dd className="tnum mt-1.5 text-[18px]">{f.v}</dd>
            </div>
          ))}
        </dl>
        {isDeployed && (
          <a href={explorerContract()} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-fg">
            View contract on the Elysium explorer <ArrowUpRight className="h-4 w-4" />
          </a>
        )}
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-28 border-t border-line py-14">
        <h2 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">FAQ</h2>
        <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-panel">
          {site.faq.map((f) => (
            <details key={f.q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium">
                {f.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
