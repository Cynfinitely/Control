import { MODULES, type ModuleId } from "@/lib/modules";
import type { ModuleReport } from "@/lib/reports/types";

/** Title, icon and link of a module, from the module registry. */
export function moduleMeta(
  id: ModuleId
): Pick<ModuleReport, "module" | "title" | "icon" | "href"> {
  const m = MODULES.find(x => x.id === id);
  return {
    module: id,
    title: m?.label ?? id,
    icon: m?.icon ?? "chart",
    href: m?.href ?? "/dashboard",
  };
}

/** Prisma `where` fragment for the combined current + previous window. */
export function windowWhere(w: { prevFrom: Date; end: Date }) {
  return { gte: w.prevFrom, lte: w.end };
}
