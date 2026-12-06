import { useState } from "react";
import { Loader2, LogOut, TriangleAlert } from "lucide-react";
import { ELYSIUM, switchToElysium } from "../../lib/elysium";
import { site } from "../../config/site";
import { scrollToId, useApp } from "../../lib/app-state";
import { Logo } from "../ui/icons";

/** Floating pill header: logo · section links · Connect. */
export function Navbar() {
  const { navigate, page, user, setUser, openWallet } = useApp();
  const [switching, setSwitching] = useState(false);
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
    if (page !== "mint") navigate("mint");
    scrollToId(target);
  };

  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-4 rounded-full border border-line-strong bg-panel/80 pl-4 pr-2 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl">
        <Logo onClick={() => goTo("mint")} />
        <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="Main">
          {site.app.links.map((l) => (
            <button key={l.target} onClick={() => goTo(l.target)} className="rounded-full px-4 py-2 text-[14px] text-muted transition-colors hover:text-fg">
              {l.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {user ? (
            <>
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
              <span className="tnum flex h-10 items-center gap-2 rounded-full border border-line-strong bg-raised px-3 text-[13px]" title={`${user.wallet} · ${user.address}`}>
                <span className="h-2 w-2 rounded-full bg-up" />
                {user.name}
              </span>
              <button onClick={() => setUser(null)} aria-label={site.nav.signOut} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-fg">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button onClick={openWallet} className="h-12 rounded-full bg-up px-6 text-[15px] font-semibold text-canvas transition-colors hover:bg-[#ffe27a]">
              {site.app.connect}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
