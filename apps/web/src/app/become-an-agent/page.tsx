import { AgentApplicationForm } from "./agent-application-form";

export default function BecomeAnAgentPage() {
  return (
    <main className="min-h-screen bg-surface px-[clamp(16px,4vw,48px)] py-10">
      <div className="mx-auto max-w-[760px]">
        <AgentApplicationForm />
      </div>
    </main>
  );
}
