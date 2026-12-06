import { site } from "../../config/site";
import { useApp } from "../../lib/app-state";
import { NFT_ADDRESS, explorerContract, isDeployed } from "../../lib/nft";

/** Footer: legal links, X and Telegram (when set), contract link and disclaimer. */
export function Footer() {
  const { navigate } = useApp();
  const F = site.footer;

  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px] text-muted">
          {F.links.map((l) => (
            <button key={l.label} onClick={() => navigate(l.page)} className="transition-colors hover:text-fg">
              {l.label}
            </button>
          ))}
          {F.x && (
            <a href={F.x} target="_blank" rel="noreferrer" className="transition-colors hover:text-fg">
              X
            </a>
          )}
          {F.telegram && (
            <a href={F.telegram} target="_blank" rel="noreferrer" className="transition-colors hover:text-fg">
              Telegram
            </a>
          )}
          {isDeployed && (
            <a href={explorerContract()} target="_blank" rel="noreferrer" className="tnum transition-colors hover:text-fg">
              Contract {NFT_ADDRESS.slice(0, 6)}…{NFT_ADDRESS.slice(-4)}
            </a>
          )}
        </div>
        <div className="flex flex-col gap-2 text-[12px] text-subtle sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[14px] text-muted">{F.copyright}</span>
          <span className="max-w-xl sm:text-right">{F.disclaimer}</span>
        </div>
      </div>
    </footer>
  );
}
