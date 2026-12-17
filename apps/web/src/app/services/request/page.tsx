import { Suspense } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ServiceRequestForm } from "./service-request-form";

export default function ServiceRequestPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] w-full max-w-[900px] flex-col gap-6 px-[clamp(16px,4vw,48px)] py-[clamp(32px,5vw,56px)]">
        <Suspense fallback={null}>
          <ServiceRequestForm />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
