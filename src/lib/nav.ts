import {
  MODULE_SECTIONS,
  MODULES,
  moduleFilter,
  type ModuleId,
} from "@/lib/modules";

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  /** The switchable module this item belongs to; absent for always-on pages. */
  module?: ModuleId;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

const HOME: NavItem = { href: "/dashboard", label: "Home", icon: "home" };

export const navSections: NavSection[] = MODULE_SECTIONS.map(title => ({
  title,
  items: [
    ...(title === "Today" ? [HOME] : []),
    ...MODULES.filter(m => m.section === title).map(m => ({
      href: m.href,
      label: m.label,
      icon: m.icon,
      module: m.id,
    })),
  ],
}));

/** Nav sections without the modules the user switched off; empty sections are dropped. */
export function visibleNavSections(
  disabled: readonly ModuleId[]
): NavSection[] {
  const modules = moduleFilter(disabled);
  return navSections
    .map(section => ({ ...section, items: modules.keep(section.items) }))
    .filter(section => section.items.length > 0);
}

/** True when `pathname` is `href` or a page below it ("/dashboard" only matches itself). */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Modules offered in the mobile bottom bar, in order of preference. */
const TAB_PREFERENCE: ModuleId[] = [
  "todos",
  "calendar",
  "plan",
  "journal",
  "food",
  "exercise",
];

/** Home plus the first two preferred modules the user has switched on. */
export function mobileTabs(disabled: readonly ModuleId[]): NavItem[] {
  const modules = moduleFilter(disabled);
  const picks = TAB_PREFERENCE.filter(modules.has)
    .slice(0, 2)
    .map(id => MODULES.find(m => m.id === id)!)
    .map(m => ({ href: m.href, label: m.label, icon: m.icon, module: m.id }));
  return [HOME, ...picks];
}
