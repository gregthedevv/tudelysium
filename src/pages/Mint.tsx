import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, ChevronDown, Loader2, Minus, Plus } from "lucide-react";
import { site } from "../config/site";
import { useApp } from "../lib/app-state";
import { ELYSIUM, switchToElysium } from "../lib/elysium";
import { cn } from "../lib/format";
import { checkLists, explorerContract, explorerToken, explorerTx, formatHype, isDeployed, mint, readState, scheduleStatus, startMintNow, stopMint, type MintState } from "../lib/nft";
import { logoMark } from "../components/ui/icons";

const C = site.collection;

const PHASES = C.phases;
const phaseName = (id: number) => PHASES.find((p) => p.id === id)?.name ?? "Mint";

const fmtLen = (mins: number) => (mins >= 60 && mins % 60 === 0 ? `${mins / 60} ${mins === 60 ? "hour" : "hours"}` : `${mins} min`);
const fmtLeft = (secs: number) => {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`;
};

function PhaseList({ st }: { st: MintState | null }) {
  return (
    <ol className="mt-5 space-y-2">
      {PHASES.map((p) => {
        const live = st?.phases.find((x) => x.id === p.id);
        const price = live ? formatHype(live.price) : p.price;
        const max = live?.maxPerWallet ?? p.maxPerWallet;
        const cap = live ? live.cap : p.cap; // 0 = whatever is left of the supply
        const secs = st?.schedule.durations[p.id - 1];
        const mins = secs ? Math.round(secs / 60) : p.minutes;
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
                {p.who} · max {max}/wallet{cap ? "" : " · rest of supply"}{mins ? ` · ${fmtLen(mins)}` : ""}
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
    <div className="relative h-full w-full" role="img" aria-label="The Ugly Duck preview">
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

  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const timer = st ? scheduleStatus(st, now) : null;
  // Reload right when the timer moves to the next phase
  const edge = timer?.kind === "phase" ? timer.until : timer?.kind === "before" ? timer.at : 0;
  useEffect(() => {
    if (edge && now >= edge) void load();
  }, [edge, now >= edge, load]);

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

  const isOwner = !!user && !!st?.owner && user.address.toLowerCase() === st.owner;
  const running = !!st && (st.phase !== 0 || timer?.kind === "before");
  const [ownerBusy, setOwnerBusy] = useState(false);
  const ownerAct = async (fn: typeof startMintNow, label: string) => {
    if (!user?.provider) return;
    setOwnerBusy(true);
    setMsg(null);
    try {
      const hash = await fn(user.provider, user.address, (h) => setMsg({ ok: true, text: `${label}… waiting for Elysium to confirm.`, hash: h }));
      setMsg({ ok: true, text: label === "Starting" ? "Mint started." : "Mint stopped.", hash });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setOwnerBusy(false);
      void load();
    }
  };
  const doStart = () => {
    if (!confirm("Start the mint now? Free mint opens right away and the timer runs to the end.")) return;
    void ownerAct(startMintNow, "Starting");
  };
  const doStop = () => {
    if (!confirm("Stop the mint now? It closes for everyone.")) return;
    void ownerAct(stopMint, "Stopping");
  };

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

      {timer && timer.kind !== "manual" && (
        <p className={cn("tnum mt-3 rounded-xl px-3 py-2 text-center text-[13px]", timer.kind === "phase" ? "bg-up/10 text-up" : "bg-raised text-muted")}>
          {timer.kind === "before"
            ? `${phaseName(1)} starts in ${fmtLeft(timer.at - now)}`
            : timer.kind === "phase"
              ? `${phaseName(timer.id)} ends in ${fmtLeft(timer.until - now)}${timer.id < 3 ? ` · then ${phaseName(timer.id + 1)}` : ""}`
              : "Mint has ended"}
        </p>
      )}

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

      {isOwner && st && (
        <div className="mt-4 rounded-2xl border border-dashed border-line-strong p-3">
          <p className="text-[12px] uppercase tracking-[0.12em] text-subtle">Owner</p>
          <p className="mt-1 text-[13px] text-muted">
            {running
              ? "The mint is running. Stop closes it right away."
              : `Start runs ${PHASES.map((p, i) => `${p.name} ${fmtLen(Math.round((st.schedule.durations[i] || p.minutes * 60) / 60))}`).join(" → ")}, then closes.`}
          </p>
          <button
            onClick={running ? doStop : doStart}
            disabled={ownerBusy || wrongNetwork}
            className={cn(
              "mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors disabled:opacity-50",
              running ? "bg-down/15 text-down hover:bg-down/25" : "bg-fg text-canvas hover:opacity-90",
            )}
          >
            {ownerBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            {running ? "Stop mint" : "Start mint now"}
          </button>
          {wrongNetwork && <p className="mt-2 text-[12px] text-warn">Switch to Elysium first.</p>}
        </div>
      )}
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

const TASKS_KEY = "tud-whitelist-tasks";
const ENTRY_KEY = "tud-whitelist-entry";
const WL_FORM = site.whitelist.form;
const WL_ENDPOINT = WL_FORM.action;

const isAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a.trim());
const isReplyLink = (u: string) => /^https:\/\/(www\.)?(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}(\?.*)?$/.test(u.trim());

function load<T>(key: string, fallback: T, ok: (v: unknown) => boolean): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return ok(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Posts an entry to the Google Form. Google doesn't let other sites read the answer (no-cors), so a
 * request that leaves the browser counts as sent; a network failure still rejects.
 */
async function sendEntry(e: { wallet: string; reply: string; tasks: string }) {
  const body = new URLSearchParams({ [WL_FORM.wallet]: e.wallet, [WL_FORM.reply]: e.reply, [WL_FORM.tasks]: e.tasks });
  await fetch(WL_FORM.action, { method: "POST", mode: "no-cors", body });
}

interface Entry {
  reply: string;
  wallet: string;
  sentWallet: string;
}
const EMPTY: Entry = { reply: "", wallet: "", sentWallet: "" };

/**
 * Whitelist tasks. Ticks are a personal checklist kept in this browser. The wallet is sent
 * to the team's Google Form (site.whitelist.form); the team verifies entries by hand.
 */
function WhitelistTasks() {
  const { user } = useApp();
  const tasks = site.whitelist.tasks;
  const [done, setDone] = useState<string[]>(() => load(TASKS_KEY, [], Array.isArray));
  const [entry, setEntry] = useState<Entry>(() => ({ ...EMPTY, ...load<Partial<Entry>>(ENTRY_KEY, {}, (v) => !!v && typeof v === "object") }));
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (user?.address) setEntry((e) => (e.wallet ? e : { ...e, wallet: user.address }));
  }, [user?.address]);
  useEffect(() => store(ENTRY_KEY, entry), [entry]);

  const valid = { reply: isReplyLink(entry.reply), wallet: isAddress(entry.wallet) };
  const isDone = (t: (typeof tasks)[number]) => ("input" in t && t.input ? valid[t.input] : done.includes(t.id));
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((d) => d !== id) : [...done, id];
    setDone(next);
    store(TASKS_KEY, next);
  };
  const count = tasks.filter(isDone).length;
  const requiredLeft = tasks.filter((t) => "required" in t && t.required && !isDone(t));
  const sent = !!entry.sentWallet && entry.sentWallet.toLowerCase() === entry.wallet.trim().toLowerCase();
  const ready = valid.wallet && requiredLeft.length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!WL_ENDPOINT || !ready || sending) return;
    setSending(true);
    setMsg(null);
    try {
      const wallet = entry.wallet.trim();
      await sendEntry({ wallet, reply: entry.reply.trim(), tasks: tasks.filter(isDone).map((t) => t.id).join(", ") });
      setEntry((x) => ({ ...x, sentWallet: wallet }));
      setMsg({ ok: true, text: "You're on the waitlist!" });
    } catch {
      setMsg({ ok: false, text: "Couldn't send your entry. Check your connection and try again." });
    } finally {
      setSending(false);
    }
  };

  const field = (kind: "reply" | "wallet") => {
    const v = entry[kind];
    const bad = v.trim() !== "" && !valid[kind];
    return (
      <div className="mt-3 w-full">
        <label htmlFor={`wl-${kind}`} className="sr-only">{kind === "reply" ? "Link to your reply on X" : "Wallet address"}</label>
        <input
          id={`wl-${kind}`}
          value={v}
          onChange={(e) => {
            setMsg(null);
            setEntry((x) => ({ ...x, [kind]: e.target.value }));
          }}
          placeholder={kind === "reply" ? "https://x.com/you/status/…" : "0x…"}
          inputMode={kind === "reply" ? "url" : "text"}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={bad}
          className={cn("tnum h-11 w-full rounded-xl border bg-canvas/60 px-3.5 text-[16px] outline-none placeholder:text-subtle", bad ? "border-down/60" : valid[kind] ? "border-up/50" : "border-line-strong focus:border-up")}
        />
        {bad && (
          <p className="mt-1.5 text-[12px] text-down">
            {kind === "reply" ? "Paste the link to your reply, like https://x.com/you/status/123…" : "A wallet address starts with 0x and has 42 characters."}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} className="rounded-3xl border border-line-strong bg-panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[18px] font-semibold tracking-[-0.02em]">Tasks</h3>
        <span className={cn("tnum rounded-full px-2.5 py-1 text-[12px]", count === tasks.length ? "bg-up/15 text-up" : "bg-raised text-muted")}>
          {count}/{tasks.length} done
        </span>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={count}>
        <div className="h-full rounded-full bg-up transition-[width] duration-500" style={{ width: `${(count / tasks.length) * 100}%` }} />
      </div>
      <ol className="mt-5 space-y-2">
        {tasks.map((t, i) => {
          const ok = isDone(t);
          const input = "input" in t ? t.input : undefined;
          return (
            <li key={t.id} className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-3", ok ? "border-up/40 bg-up/10" : "border-line bg-canvas/50")}>
              {input ? (
                <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full text-[13px] font-semibold", ok ? "bg-up text-canvas" : "bg-raised text-muted")} aria-hidden="true">
                  {ok ? <Check className="h-4 w-4" /> : i + 1}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(t.id)}
                  aria-pressed={ok}
                  aria-label={ok ? `Mark "${t.title}" as not done` : `Mark "${t.title}" as done`}
                  className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full text-[13px] font-semibold transition-colors", ok ? "bg-up text-canvas" : "bg-raised text-muted hover:text-fg")}
                >
                  {ok ? <Check className="h-4 w-4" /> : i + 1}
                </button>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("text-[14px] font-medium", ok && !input && "text-muted line-through")}>{t.title}</span>
                  {"required" in t && t.required && <span className="rounded-full bg-up/15 px-2 py-0.5 text-[11px] font-semibold text-up">Required</span>}
                </span>
                <span className="block text-[12px] text-subtle">{t.detail}</span>
              </span>
              {t.url ? (
                <a
                  href={t.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => !ok && !input && toggle(t.id)}
                  className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-up px-4 text-[13px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a]"
                >
                  {t.cta} <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              ) : t.cta ? (
                <span className="flex h-10 shrink-0 items-center rounded-full bg-raised px-4 text-[13px] text-subtle">Soon</span>
              ) : null}
              {input && field(input)}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 border-t border-line pt-5">
        <button
          type="submit"
          disabled={!WL_ENDPOINT || !ready || sending || sent}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors",
            WL_ENDPOINT && ready && !sent ? "bg-up text-canvas hover:bg-[#ffe27a]" : "cursor-not-allowed bg-raised text-subtle",
          )}
        >
          {sending && <Loader2 className="h-4 w-4 animate-spin" />}
          {sent ? "You're on the waitlist" : "Submit entry"}
        </button>
        <p className={cn("mt-3 text-[12px] leading-relaxed", msg ? (msg.ok ? "text-up" : "text-down") : "text-subtle")}>
          {msg
            ? msg.text
            : sent
              ? "You're on the waitlist. Change the wallet to send a new one."
              : requiredLeft.length
                ? `Finish the required tasks first: ${requiredLeft.map((t) => t.title).join(", ")}.`
                : !valid.wallet
                  ? "Add your wallet to send your entry."
                  : !WL_ENDPOINT
                    ? "Entries aren't open yet. Your wallet stays saved here."
                    : "Ready to send."}
        </p>
      </div>
    </form>
  );
}


function WhitelistCheck() {
  const { user } = useApp();
  const W = site.whitelist;
  const live = W.checkerLive && isDeployed;
  const [addr, setAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ free: boolean; whitelist: boolean } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (live && user?.address) setAddr((a) => a || user.address);
  }, [live, user?.address]);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!live) return;
    const a = addr.trim();
    setErr("");
    setRes(null);
    if (!isAddress(a)) return setErr("Enter a wallet address that starts with 0x (42 characters).");
    setBusy(true);
    try {
      setRes(await checkLists(a));
    } catch {
      setErr("Couldn't reach Elysium. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const tiers = [
    { k: "free" as const, name: "Free mint list", detail: "10 TUD · free · max 1 per wallet" },
    { k: "whitelist" as const, name: "Whitelist", detail: "Free · max 1 per wallet" },
  ];

  return (
    <div className="grid content-start gap-3">
      <form onSubmit={check} aria-disabled={!live} className={cn("rounded-3xl border p-5 sm:p-6", live ? "border-line-strong bg-panel" : "border-line bg-panel/60")}>
        <div className="flex items-center justify-between gap-3">
          <h2 className={cn("text-[18px] font-semibold tracking-[-0.02em]", !live && "text-muted")}>Check your wallet</h2>
          {!live && <span className="rounded-full bg-raised px-2.5 py-1 text-[12px] text-muted">Soon</span>}
        </div>
        <label htmlFor="wl-addr" className="mt-4 block text-[13px] text-subtle">Wallet address</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="wl-addr"
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            placeholder="0x…"
            spellCheck={false}
            autoComplete="off"
            disabled={!live}
            className="tnum h-12 w-full min-w-0 rounded-xl border border-line-strong bg-canvas/60 px-4 text-[16px] outline-none placeholder:text-subtle focus:border-up disabled:cursor-not-allowed disabled:border-line disabled:bg-raised/60"
          />
          <button
            type="submit"
            disabled={!live || busy}
            className={cn("flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-semibold transition-colors", live ? "bg-up text-canvas hover:bg-[#ffe27a] disabled:opacity-50" : "cursor-not-allowed bg-raised text-subtle")}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {live ? "Check" : "Soon"}
          </button>
        </div>
        {!live && <p className="mt-3 text-[13px] text-subtle">{W.soon}</p>}
        {err && <p className="mt-3 text-[13px] text-down">{err}</p>}
        {res && (
          <p className={cn("mt-3 text-[14px]", res.free || res.whitelist ? "text-up" : "text-muted")}>
            {res.free || res.whitelist
              ? `You're in: ${[res.free && "Free mint list", res.whitelist && "Whitelist"].filter(Boolean).join(" and ")}.`
              : "This wallet isn't on either list. You can still mint in the public phase."}
          </p>
        )}
      </form>
      {tiers.map((t) => {
        const on = res ? res[t.k] : null;
        return (
          <div key={t.k} className={cn("flex items-center gap-4 rounded-2xl border p-4", on ? "border-up/50 bg-up/10" : "border-line bg-panel")}>
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[14px] font-semibold", on ? "bg-up text-canvas" : "bg-raised text-muted")}>
              {on == null ? "?" : on ? "✓" : "–"}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{t.name}</span>
              <span className="block text-[13px] text-subtle">{t.detail}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Whitelist page (/whitelist): the tasks and entry form. */
export function WhitelistPage() {
  const W = site.whitelist;
  return (
    <div className="mx-auto max-w-[760px] px-4 pb-16 pt-8 sm:px-6 md:pt-12">
      <section id="whitelist">
        <h1 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">{W.title}</h1>
        <p className="mt-2 max-w-xl text-muted">{W.note}</p>
        <div className="mt-6">
          <WhitelistTasks />
        </div>
      </section>
    </div>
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

/** Whitelist checker page (#checker). */
export function CheckerPage() {
  return (
    <div className="mx-auto max-w-[560px] px-4 pb-16 pt-8 sm:px-6 md:pt-12">
      <h1 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">Whitelist checker</h1>
      <p className="mt-2 text-muted">See if your wallet is on the free mint list or the whitelist.</p>
      <div className="mt-6">
        <WhitelistCheck />
      </div>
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
    { k: "Whitelist", v: "Free · max 1" },
    { k: "Public", v: "0.25 HYPE" },
    { k: "Network", v: C.network },
    { k: "Symbol", v: C.symbol },
  ];

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
      {/* Hero */}
      <section className="relative mt-6 overflow-hidden rounded-3xl border border-line-strong md:mt-10">
        <img src={`${import.meta.env.BASE_URL}banner.jpg`} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        <div className="absolute inset-0 bg-gradient-to-r from-canvas/95 via-canvas/75 to-canvas/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-canvas/80 via-transparent to-transparent" />
        <div className="relative px-6 py-14 sm:px-10 md:py-24">
          <h1 className="text-[52px] font-bold leading-[0.95] tracking-[-0.05em] sm:text-[80px]">{site.hero.title}</h1>
          <p className="mt-5 max-w-[34rem] text-pretty text-[17px] leading-relaxed text-fg/85 sm:text-[19px]">{site.hero.lede}</p>
          <button onClick={() => navigate("whitelist")} className="mt-8 h-12 rounded-full bg-up px-7 text-[15px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a]">
            {site.hero.cta}
          </button>
        </div>
      </section>

      <div className="h-12" />
      {/* Collection */}
      <section id="collection" className="scroll-mt-28 border-t border-line py-14">
        <h2 className="text-[32px] font-bold tracking-[-0.04em] sm:text-[40px]">{G.title}</h2>
        <p className="mt-2 max-w-xl text-muted">{G.note}</p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {G.previews.length
            ? G.previews.slice(0, 24).map((src, i) => <img key={src} src={src} alt={`Duck preview ${i + 1}`} className="aspect-square w-full rounded-2xl border border-line object-cover" loading="lazy" />)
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
