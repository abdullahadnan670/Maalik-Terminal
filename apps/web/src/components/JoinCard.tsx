type Props = {
  title: string;
  description: string;
  linkLabel: string;
  href: string;
  tone: "dark" | "brand";
};

export function JoinCard({ title, description, linkLabel, href, tone }: Props) {
  return (
    <article
      className={`flex flex-col items-start gap-3 rounded-[24px] p-8 text-white ${tone === "dark" ? "bg-ink" : "bg-brand"}`}
    >
      <h3 className="text-[24px] font-semibold">{title}</h3>
      <p className="text-[16px] leading-[1.5] text-[#D0D5DD]">{description}</p>
      <a
        href={href}
        className="mt-2 min-h-11 rounded-full bg-white px-6 py-3.5 text-[15px] font-semibold text-ink"
      >
        {linkLabel}
      </a>
    </article>
  );
}
