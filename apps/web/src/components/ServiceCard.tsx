import { useTranslations } from "next-intl";

type Props = {
  titleKey: "shiftingTitle" | "renovationTitle" | "interiorTitle" | "repairTitle";
  descriptionKey:
    "shiftingDescription" | "renovationDescription" | "interiorDescription" | "repairDescription";
  linkKey: "shiftingLink" | "renovationLink" | "interiorLink" | "repairLink";
  slug: "shifting" | "renovation" | "interior-design" | "electrician-plumber";
  warm?: boolean;
  icon: "truck" | "tool" | "chair" | "bolt";
};

export function ServiceCard({ titleKey, descriptionKey, linkKey, slug, warm, icon }: Props) {
  const t = useTranslations("services");
  const iconPaths = {
    truck: (
      <>
        <path d="M2 6h12v10H2zM14 9h4l4 4v3h-8z" />
        <circle cx="7" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    tool: (
      <>
        <rect x="3" y="3" width="14" height="6" rx="1" />
        <path d="M17 6h3v5H11v4" />
        <rect x="9" y="15" width="4" height="6" rx="1" />
      </>
    ),
    chair: (
      <>
        <path d="M4 11V8a3 3 0 013-3h10a3 3 0 013 3v3" />
        <path d="M2 13a2 2 0 014 0v2h12v-2a2 2 0 014 0v5H2z" />
        <path d="M5 18v2M19 18v2" />
      </>
    ),
    bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  };

  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-line p-6">
      <div
        className={`flex size-[52px] items-center justify-center rounded-[14px] ${warm ? "bg-warm-soft text-warm-ink" : "bg-brand-soft text-brand"}`}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {iconPaths[icon]}
        </svg>
      </div>
      <h3 className="text-[19px] font-semibold text-ink">{t(titleKey)}</h3>
      <p className="text-[15px] leading-[1.5] text-muted">{t(descriptionKey)}</p>
      <a
        href={`/services/${slug}`}
        className="min-h-11 py-2 text-[15px] font-semibold text-brand hover:text-brand-dark"
      >
        {t(linkKey)} →
      </a>
    </article>
  );
}
