import { ProfileForm } from "./profile-form";

export default function ProfilePage() {
  return (
    <main className="min-h-screen bg-surface px-[clamp(16px,4vw,48px)] py-10">
      <div className="mx-auto max-w-[760px]">
        <ProfileForm />
      </div>
    </main>
  );
}
