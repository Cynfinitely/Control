/** Re-mounts on every navigation, so each page fades in (see .page-enter). */
export default function DashboardTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="page-enter">{children}</div>;
}
