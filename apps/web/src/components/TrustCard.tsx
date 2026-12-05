type Props = {
  title: string;
  description: string;
  tone: "green" | "blue" | "warm";
};

export function TrustCard({ title, description, tone }: Props) {
  const tones = {
    green: "bg-verified-soft text-[#054F31]",
    blue: "bg-brand-soft text-[#122B73]",
    warm: "bg-warm-soft text-[#7A2E09]",
  };

  return (
    <article className={`flex flex-col gap-2 rounded-[20px] p-6 ${tones[tone]}`}>
      <h3 className="text-[18px] font-semibold">{title}</h3>
      <p className="text-[15px] leading-[1.5]">{description}</p>
    </article>
  );
}
