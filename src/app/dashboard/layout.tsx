import Sync from "@/components/mobile/Sync";
import Providers from "@/components/Providers";
import Sidebar from "@/components/nav/Sidebar";
import CommandPalette from "@/components/CommandPalette";
import MainContainer from "@/components/MainContainer";
import ModulesProvider from "@/components/ModulesProvider";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getModuleState } from "@/lib/queries/modules";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const { disabled: disabledModules, needsOnboarding } = await getModuleState(
    user.id
  );
  // A new account chooses its modules before it sees the app.
  if (needsOnboarding) redirect("/onboarding");

  return (
    <Providers>
      <div className="flex min-h-dvh">
        <Sidebar
          name={user.name ?? "User"}
          email={user.email ?? ""}
          isAdmin={isAdmin}
          disabledModules={disabledModules}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 overflow-x-clip pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-[var(--header-h)] outline-none md:pb-0"
        >
          <ModulesProvider disabled={disabledModules}>
            <Sync
              build={process.env.VERCEL_GIT_COMMIT_SHA ?? "local"}
              owner={user.id}
            />
            <MainContainer>{children}</MainContainer>
          </ModulesProvider>
        </main>
      </div>
      <CommandPalette isAdmin={isAdmin} disabledModules={disabledModules} />
    </Providers>
  );
}
