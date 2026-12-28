import MobileSettings from "@/components/mobile/Settings";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import PageHeader from "@/components/PageHeader";
import { ProfileForm, PasswordForm } from "./ProfileForms";
import { ModeControl, ThemeGallery } from "@/components/ThemePicker";
import { getWeatherPreference } from "@/lib/queries/weather";
import { getDisabledModules } from "@/lib/queries/modules";
import WeatherLocationForm from "./WeatherLocationForm";
import ModulesForm from "./ModulesForm";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const sessionUser = await requireUser();
  const [user, weatherPref, disabledModules] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: sessionUser.id },
      select: { name: true, email: true, timezone: true },
    }),
    getWeatherPreference(sessionUser.id),
    getDisabledModules(sessionUser.id),
  ]);

  return (
    <div>
      <PageHeader
        help="settings"
        title="Settings"
        description="Manage your profile, modules, weather location, password, and appearance."
      />

      <div className="space-y-6">
        <MobileSettings />
        <ProfileForm
          name={user.name ?? ""}
          email={user.email}
          timezone={user.timezone}
        />
        <ModulesForm disabled={disabledModules} />
        {!disabledModules.includes("weather") && (
          <WeatherLocationForm current={weatherPref} />
        )}
        <section className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">Reminders</h2>
            <p className="hint">
              Plan-aware morning, afternoon and night messages, and delivery to
              Discord.
            </p>
          </div>
          <Link href="/dashboard/settings/reminders" className="btn-ghost">
            Open reminders
          </Link>
        </section>
        <PasswordForm />
        <section className="card space-y-5" aria-labelledby="appearance-title">
          <div>
            <h2 id="appearance-title" className="section-title">
              Appearance
            </h2>
            <p className="hint">
              Saved on this device. Every theme has a light and a dark mode.
            </p>
          </div>
          <div>
            <p className="label">Mode</p>
            <ModeControl />
          </div>
          <ThemeGallery />
        </section>
      </div>
    </div>
  );
}
