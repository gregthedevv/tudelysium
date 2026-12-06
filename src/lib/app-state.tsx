import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PageId } from "../config/site";
import { revoke, type Eip1193Provider } from "./wallet";

/**
 * Tiny router + app state. Pages: / (home), /mint, /whitelist, /checker, /terms, /privacy.
 */

const PAGES: PageId[] = ["home", "mint", "whitelist", "checker", "terms", "privacy", "signup", "signin"];

interface Route {
  page: PageId;
  /** Unused; kept so pages can share one route shape */
  symbol: string;
}

export interface User {
  /** Short address, shown where a display name is needed */
  name: string;
  address: string;
  wallet: string;
  company: string;
  provider?: Eip1193Provider;
  /** Network the wallet is currently on (Elysium is 99901) */
  chainId: number | null;
}

interface NavigateOptions {
  target?: string;
  symbol?: string;
}

interface AppState extends Route {
  navigate: (page: PageId, opts?: NavigateOptions) => void;
  user: User | null;
  setUser: (u: User | null) => void;
  /** Wallet picker (the only way to sign in) */
  walletOpen: boolean;
  openWallet: () => void;
  closeWallet: () => void;
}

const Ctx = createContext<AppState | null>(null);

/**
 * Pages live at real paths (/mint, /whitelist, /checker, /terms, /privacy; vercel.json sends them all to
 * index.html). Builds with VITE_ROUTER=hash (static previews that can only serve one file) use #page instead.
 * Old #page links still open the right page in path mode.
 */
const HASH_MODE = (import.meta.env.VITE_ROUTER as string | undefined) === "hash";
const isPage = (p: string): p is PageId => PAGES.includes(p as PageId) && p !== "signin" && p !== "signup";

function parseLocation(): Route {
  const hash = window.location.hash.replace(/^#/, "");
  if (HASH_MODE) return { page: isPage(hash) ? hash : "home", symbol: "" };
  const path = window.location.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  if (isPage(path)) return { page: path, symbol: "" };
  // Legacy #page link on the home path: open that page and move it to its own path
  if (!path && isPage(hash) && hash !== "home") {
    try {
      history.replaceState(null, "", `/${hash}`);
    } catch {
      /* ignore */
    }
    return { page: hash, symbol: "" };
  }
  return { page: "home", symbol: "" };
}

function writeLocation(route: Route) {
  const p = route.page;
  if (HASH_MODE) {
    if (window.location.hash.replace(/^#/, "") === p) return;
    try {
      history.pushState(null, "", `#${p}`);
    } catch {
      window.location.hash = p;
    }
    return;
  }
  const target = p === "home" ? "/" : `/${p}`;
  if (window.location.pathname === target && !window.location.hash) return;
  try {
    history.pushState(null, "", target);
  } catch {
    window.location.assign(target);
  }
}

export function scrollToId(id: string, tries = 20) {
  const el = document.getElementById(id);
  if (el) {
    const y = el.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top: y, behavior: "smooth" });
  } else if (tries > 0) setTimeout(() => scrollToId(id, tries - 1), 60);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<Route>(() => parseLocation());
  // Never restored from storage or the wallet: every visit starts signed out
  const [user, setUserState] = useState<User | null>(null);
  const [walletOpen, setWalletOpen] = useState(() => /^#sign(in|up)$/.test(window.location.hash));
  const openWallet = useCallback(() => setWalletOpen(true), []);
  const closeWallet = useCallback(() => setWalletOpen(false), []);
  const setUser = useCallback((u: User | null) => {
    setUserState((prev) => {
      if (!u && prev) void revoke(prev.provider);
      return u;
    });
  }, []);

  // Sign out if the wallet switches account or disconnects
  useEffect(() => {
    const p = user?.provider;
    if (!p?.on) return;
    const onAccounts = (a: string[]) => {
      if (!a?.length || a[0].toLowerCase() !== user!.address.toLowerCase()) setUserState(null);
    };
    const onDisconnect = () => setUserState(null);
    const onChain = (hex: string) => setUserState((u) => (u ? { ...u, chainId: parseInt(hex, 16) } : u));
    p.on("accountsChanged", onAccounts);
    p.on("disconnect", onDisconnect);
    p.on("chainChanged", onChain);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts);
      p.removeListener?.("disconnect", onDisconnect);
      p.removeListener?.("chainChanged", onChain);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.provider, user?.address]);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseLocation());
      if (/^#sign(in|up)$/.test(window.location.hash)) setWalletOpen(true);
    };
    window.addEventListener("hashchange", onPop);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("hashchange", onPop);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  const navigate = useCallback(
    (page: PageId, opts: NavigateOptions = {}) => {
      if (page === "signin" || page === "signup") {
        setWalletOpen(true);
        return;
      }
      const next: Route = { page, symbol: opts.symbol ?? route.symbol };
      const samePage = next.page === route.page && next.symbol === route.symbol;
      setRoute(next);
      writeLocation(next);
      if (opts.target) scrollToId(opts.target);
      else window.scrollTo({ top: 0, behavior: samePage ? "smooth" : "auto" });
    },
    [route.page, route.symbol],
  );

  const value = useMemo(
    () => ({ ...route, navigate, user, setUser, walletOpen, openWallet, closeWallet }),
    [route, navigate, user, setUser, walletOpen, openWallet, closeWallet],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used inside AppProvider");
  return c;
}
