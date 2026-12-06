import { site } from "../../config/site";
// Collection logo (yellow ski-mask duck)
import logoMark from "../../assets/logo.jpg";

export { logoMark };

export function Logo({ className, onClick }: { className?: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2.5 ${className ?? ""}`} aria-label={`${site.brand.name} home`}>
      <img src={logoMark} alt="" className="h-9 w-9 rounded-full object-cover ring-1 ring-line-strong" draggable={false} />
      <span className="text-[17px] font-semibold tracking-[-0.03em]">{site.brand.short}</span>
    </button>
  );
}
