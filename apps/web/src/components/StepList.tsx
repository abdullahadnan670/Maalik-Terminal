import { useTranslations } from "next-intl";

export function StepList() {
  const t = useTranslations("steps");
  const steps = [
    ["1", t("searchTitle"), t("searchDescription")],
    ["2", t("compareTitle"), t("compareDescription")],
    ["3", t("moveTitle"), t("moveDescription")],
  ] as const;

  return (
    <div className="grid gap-6 md:grid-cols-3">
      {steps.map(([number, title, description]) => (
        <div key={number} className="flex flex-col gap-2.5">
          <div className="flex size-11 items-center justify-center rounded-full bg-brand font-bold text-white">
            {number}
          </div>
          <h3 className="text-[19px] font-semibold text-ink">{title}</h3>
          <p className="text-[15px] leading-[1.5] text-muted">{description}</p>
        </div>
      ))}
    </div>
  );
}
