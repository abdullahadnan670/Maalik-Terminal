import { Suspense } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { InboxClient } from "./inbox-client";

export default function InboxPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] w-full max-w-[1100px] flex-col gap-6 px-[clamp(16px,4vw,48px)] py-[clamp(32px,5vw,56px)]">
        <Suspense fallback={null}>
          <InboxClient />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
