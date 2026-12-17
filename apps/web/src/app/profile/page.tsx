import { BackButton } from "@/components/BackButton";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ProfileForm } from "./profile-form";

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-surface px-[clamp(16px,4vw,48px)] py-8">
        <div className="mx-auto max-w-[760px]">
          <BackButton />
          <ProfileForm />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
