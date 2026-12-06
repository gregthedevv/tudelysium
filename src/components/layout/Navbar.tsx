import { useEffect, useRef, useState } from "react";
import { Loader2, LogOut, Menu, TriangleAlert, X } from "lucide-react";
import { ELYSIUM, switchToElysium } from "../../lib/elysium";
import { site } from "../../config/site";
import { scrollToId, useApp } from "../../lib/app-state";
import { Logo } from "../ui/icons";

/** Floating pill header: logo · section links · menu (links + wallet). */
export function Navbar() {
  const { navigate, page, user, setUser, openWallet } = useApp();
  const [switching, setSwitching] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const wrongNetwork = !!user && user.chainId !== ELYSIUM.chainId;
  const switchNetwork = async () => {
    if (!user?.provider) return;
    setSwitching(true);
    try {
      await switchToElysium(user.provider);
    } catch {
      /* declined in the wallet */
    } finally {
      setSwitching(false);
    }
  };
  const goTo = (target: string) => {
    setOpen(false);
    if (target === "mint" || target === "whitelist" || target === "checker") return navigate(target);
    if (page !== "home") navigate("home");
    scrollToId(target);
  };

  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-4 rounded-full border border-line-strong bg-panel/80 pl-4 pr-2 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl">
        <Logo onClick={() => { setOpen(false); navigate("home"); }} />
        <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="Main">
          {site.app.links.map((l) => (
            <button key={l.target} onClick={() => goTo(l.target)} className="rounded-full px-4 py-2 text-[14px] text-muted transition-colors hover:text-fg">
              {l.label}
            </button>
          ))}
        </nav>
        <div ref={menuRef} className="relative ml-auto flex items-center gap-2 md:ml-0">
          {wrongNetwork && (
            <button
              onClick={switchNetwork}
              disabled={switching}
              title="Your wallet is on another network. Switch to Elysium."
              className="flex h-10 items-center gap-2 rounded-full border border-warn/40 bg-warn/10 px-3 text-[13px] font-medium text-warn transition-colors hover:bg-warn/20"
            >
              {switching ? <Loader2 className="h-4 w-4 animate-spin" /> : <TriangleAlert className="h-4 w-4" />}
              <span className="hidden sm:inline">Switch to Elysium</span>
              <span className="sm:hidden">Elysium</span>
            </button>
          )}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="site-menu"
            className="relative grid h-12 w-12 place-items-center rounded-full bg-up text-canvas transition-colors hover:bg-[#ffe27a]"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            {user && !open && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-up bg-canvas" />}
          </button>

          {open && (
            <div id="site-menu" className="absolute right-0 top-[calc(100%+12px)] w-[min(300px,calc(100vw-24px))] rounded-3xl border border-line-strong bg-panel p-2 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
              <nav aria-label="Menu" className="flex flex-col">
                {site.app.links.map((l) => (
                  <button key={l.target} onClick={() => goTo(l.target)} className="rounded-2xl px-4 py-3 text-left text-[15px] text-muted transition-colors hover:bg-raised hover:text-fg">
                    {l.label}
                  </button>
                ))}
              </nav>
              <div className="mt-2 border-t border-line pt-2">
                {user ? (
                  <div className="flex items-center gap-2 p-1">
                    <span className="tnum flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-raised px-3 text-[13px]" title={`${user.wallet} · ${user.address}`}>
                      <span className="h-2 w-2 shrink-0 rounded-full bg-up" />
                      <span className="truncate">{user.name}</span>
                    </span>
                    <button
                      onClick={() => {
                        setUser(null);
                        setOpen(false);
                      }}
                      aria-label={site.nav.signOut}
                      title={site.nav.signOut}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-muted hover:bg-raised hover:text-fg"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setOpen(false);
                      openWallet();
                    }}
                    className="h-12 w-full rounded-2xl bg-up text-[15px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a]"
                  >
                    {site.nav.signIn}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
