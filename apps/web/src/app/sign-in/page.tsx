import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SignInForm } from "./sign-in-form";

export default function SignInPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex min-h-[70vh] items-center justify-center px-4 py-12">
        <SignInForm />
      </main>
      <SiteFooter />
    </>
  );
}
