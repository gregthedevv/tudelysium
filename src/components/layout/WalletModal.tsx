import { useEffect, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Loader2, PenLine, ShieldCheck, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../../lib/app-state";
import { cn } from "../../lib/format";
import {
  WALLETS,
  connectAndVerify,
  discoverWallets,
  findWallet,
  isMobile,
  otherWallets,
  shortAddress,
  type Step,
  type WalletOption,
} from "../../lib/wallet";
import { ELYSIUM, switchToElysium, walletChainId } from "../../lib/elysium";

type Phase = { kind: "list" } | { kind: "verify"; wallet: WalletOption; icon?: string; step: Step; error?: string } | { kind: "missing"; wallet: WalletOption };

function WalletIcon({ wallet, icon, size = 36 }: { wallet: WalletOption; icon?: string; size?: number }) {
  // Bundled brand logo first, then the icon the wallet announces, then a monogram
  const src = wallet.logo ?? icon;
  if (src) return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-[10px] bg-white object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="grid shrink-0 place-items-center rounded-[10px] text-[13px] font-semibold text-white" style={{ width: size, height: size, background: wallet.color }}>
      {wallet.name[0]}
    </span>
  );
}

/** Wallet-only sign-in. Opens over the current page; the navbar stays as it is. */
export function WalletModal() {
  const { walletOpen, closeWallet, setUser, user } = useApp();
  const [phase, setPhase] = useState<Phase>({ kind: "list" });
  const [, rerender] = useState(0);

  // Look for installed wallets only while the picker is open (read-only, nothing connects)
  useEffect(() => {
    if (!walletOpen) return;
    setPhase({ kind: "list" });
    discoverWallets();
    const t = setTimeout(() => rerender((n) => n + 1), 250);
    return () => clearTimeout(t);
  }, [walletOpen]);

  // Close if already signed in
  useEffect(() => {
    if (walletOpen && user && phase.kind === "list") closeWallet();
  }, [walletOpen, user, phase.kind, closeWallet]);

  useEffect(() => {
    if (!walletOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeWallet();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [walletOpen, closeWallet]);

  const start = async (wallet: WalletOption) => {
    const { provider, icon } = findWallet(wallet);
    if (!provider) {
      if (isMobile() && wallet.deeplink) {
        window.location.href = wallet.deeplink(window.location.href.split("#")[0]);
        return;
      }
      setPhase({ kind: "missing", wallet });
      return;
    }
    setPhase({ kind: "verify", wallet, icon, step: "approve" });
    try {
      const address = await connectAndVerify(provider, (step) => setPhase({ kind: "verify", wallet, icon, step }));
      const chainId = await walletChainId(provider);
      setUser({ name: shortAddress(address), address, wallet: wallet.name, company: "", provider, chainId });
      closeWallet();
      // Then ask the wallet to move to Elysium; declining keeps the session and the navbar offers it again
      if (chainId !== ELYSIUM.chainId) void switchToElysium(provider).catch(() => {});
    } catch (e) {
      setPhase((p) => (p.kind === "verify" ? { ...p, error: (e as Error).message } : p));
    }
  };

  const list = [...WALLETS, ...otherWallets()];
  const detected = (w: WalletOption) => !!findWallet(w).provider;
  const sorted = [...list].sort((a, b) => Number(detected(b)) - Number(detected(a)));

  return (
    <AnimatePresence>
      {walletOpen && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center p-3 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeWallet} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Connect a wallet"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-[420px] overflow-hidden rounded-[22px] border border-line-strong bg-panel shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-line px-5 py-4">
              {phase.kind !== "list" && (
                <button onClick={() => setPhase({ kind: "list" })} aria-label="Back" className="-ml-2 grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-raised hover:text-fg">
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <h2 className="text-[16px] font-medium">{phase.kind === "list" ? "Connect a wallet" : phase.wallet.name}</h2>
              <button onClick={closeWallet} aria-label="Close" className="ml-auto grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-raised hover:text-fg">
                <X className="h-4 w-4" />
              </button>
            </div>

            {phase.kind === "list" && (
              <div className="p-3">
                <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
                  {sorted.map((w) => {
                    const { icon } = findWallet(w);
                    const on = detected(w);
                    return (
                      <li key={w.id}>
                        <button onClick={() => start(w)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-raised">
                          <WalletIcon wallet={w} icon={icon} />
                          <span className="flex-1 text-[15px]">{w.name}</span>
                          {on ? (
                            <span className="rounded-full bg-up/10 px-2 py-0.5 text-[11px] font-medium text-up">Detected</span>
                          ) : (
                            <span className="text-[11px] text-subtle">{isMobile() && w.deeplink ? "Open app" : "Install"}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="px-3 pb-1 pt-3 text-[12px] leading-relaxed text-subtle">
                  Sign-in is wallet only. You'll confirm twice in your wallet: once to connect, once to sign a message. Signing is free and sends no transaction.
                </p>
              </div>
            )}

            {phase.kind === "verify" && (
              <div className="p-6">
                <div className="flex justify-center">
                  <WalletIcon wallet={phase.wallet} icon={phase.icon} size={56} />
                </div>
                <ol className="mt-6 space-y-2">
                  {(
                    [
                      { id: "approve", title: "Approve connection", body: "Choose an account and allow this site to see its address.", Icon: ShieldCheck },
                      { id: "sign", title: "Verify ownership", body: "Sign a message to prove the address is yours. No gas, no transaction.", Icon: PenLine },
                    ] as const
                  ).map((s, i) => {
                    const done = phase.step === "sign" && s.id === "approve";
                    const active = phase.step === s.id;
                    return (
                      <li key={s.id} className={cn("flex gap-3 rounded-xl border p-3", active ? "border-up/40 bg-up/5" : "border-line")}>
                        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border", done ? "border-up bg-up text-canvas" : "border-line-strong text-muted")}>
                          {done ? <Check className="h-4 w-4" /> : active && !phase.error ? <Loader2 className="h-4 w-4 animate-spin text-up" /> : <s.Icon className="h-4 w-4" />}
                        </span>
                        <span>
                          <span className="block text-[14px] font-medium">
                            {i + 1}. {s.title}
                          </span>
                          <span className="block text-[12px] text-muted">{s.body}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {phase.error ? (
                  <div className="mt-5 space-y-3">
                    <p className="rounded-lg bg-down/10 px-3 py-2 text-[13px] text-down">{phase.error}</p>
                    <button onClick={() => start(phase.wallet)} className="h-11 w-full rounded-full bg-fg text-[14px] font-medium text-canvas hover:bg-white">
                      Try again
                    </button>
                  </div>
                ) : (
                  <p className="mt-5 text-center text-[13px] text-muted">Confirm step {phase.step === "approve" ? "1" : "2"} of 2 in {phase.wallet.name}…</p>
                )}
              </div>
            )}

            {phase.kind === "missing" && (
              <div className="p-6 text-center">
                <div className="flex justify-center">
                  <WalletIcon wallet={phase.wallet} size={56} />
                </div>
                <p className="mt-4 text-[15px] font-medium">{phase.wallet.name} isn't installed</p>
                <p className="mt-1 text-[13px] text-muted">Install it, refresh this page, then connect again.</p>
                {phase.wallet.install && (
                  <a href={phase.wallet.install} target="_blank" rel="noreferrer" className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-[14px] font-medium text-canvas hover:bg-white">
                    Get {phase.wallet.name} <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
