import { site } from "../config/site";

type Doc = (typeof site.legal)["terms"];

function LegalPage({ doc }: { doc: Doc }) {
  return (
    <div className="mx-auto max-w-[760px] px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
      <h1 className="text-[32px] font-medium tracking-[-0.03em] sm:text-[40px]">{doc.title}</h1>
      <p className="mt-2 text-[13px] text-subtle">Last updated {site.legal.updated}</p>
      <p className="mt-6 text-pretty text-[16px] leading-relaxed text-muted">{doc.intro}</p>
      <div className="mt-10 space-y-8">
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-[18px] font-medium">{s.h}</h2>
            <p className="mt-2 text-pretty text-[15px] leading-relaxed text-muted">{s.p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export const TermsPage = () => <LegalPage doc={site.legal.terms} />;
export const PrivacyPage = () => <LegalPage doc={site.legal.privacy} />;
