import Providers from "@/components/Providers";
import Logo from "@/components/Logo";

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Providers>
      <main id="main-content" className="min-h-dvh px-4 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-6 flex justify-center">
            <Logo variant="full" className="text-3xl" />
          </div>
          {children}
        </div>
      </main>
    </Providers>
  );
}
