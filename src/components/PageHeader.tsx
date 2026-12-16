import PageHelp from "@/components/PageHelp";
import type { HelpKey } from "@/lib/help";

export default function PageHeader({
  title,
  description,
  action,
  breadcrumb,
  help,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** Rendered above the title (e.g. <Breadcrumb />). */
  breadcrumb?: React.ReactNode;
  /** Which guide the "?" beside the title opens. Required so no page ships without one. */
  help: HelpKey;
  /** Rendered below the title row (e.g. section <TabNav />). */
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6">
      {breadcrumb}
      <div className="flex flex-col items-stretch gap-3 @2xl:flex-row @2xl:items-start @2xl:justify-between @2xl:gap-4">
        <div className="min-w-0">
          <div className="flex items-start gap-1">
            <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[1.75rem] sm:leading-9">
              {title}
            </h1>
            <PageHelp topic={help} />
          </div>
          {description && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {description}
            </p>
          )}
        </div>
        {action ? (
          <div className="flex flex-wrap gap-2 @2xl:max-w-[60%] @2xl:justify-end @2xl:pt-0.5 [&>*]:flex-1 @md:[&>*]:flex-none">
            {action}
          </div>
        ) : null}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}
