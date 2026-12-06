import { site } from "../../config/site";
// Placeholder mark: replace src/assets/logo.svg (or point this import at a PNG) when the real logo is ready
import logoMark from "../../assets/logo.svg";

export { logoMark };

export function Logo({ className, onClick }: { className?: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2.5 ${className ?? ""}`} aria-label={`${site.brand.name} home`}>
      <img src={logoMark} alt="" className="h-9 w-9 object-contain" draggable={false} />
      <span className="text-[17px] font-semibold tracking-[-0.03em]">{site.brand.short}</span>
    </button>
  );
}
