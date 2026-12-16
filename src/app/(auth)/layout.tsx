import Providers from "@/components/Providers";
import Logo from "@/components/Logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Providers>
      <main
        id="main-content"
        className="flex min-h-dvh items-center justify-center px-4 py-10"
      >
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo variant="full" className="text-4xl" />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              Your personal life management helper
            </p>
          </div>
          {children}
        </div>
      </main>
    </Providers>
  );
}
