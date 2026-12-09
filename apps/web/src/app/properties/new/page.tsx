import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ListingCreationForm } from "./listing-creation-form";

export default function NewPropertyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[60vh] max-w-[900px] px-[clamp(16px,4vw,48px)] py-10 sm:py-14">
        <ListingCreationForm />
      </main>
      <SiteFooter />
    </>
  );
}
