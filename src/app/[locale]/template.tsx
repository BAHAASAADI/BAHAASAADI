/**
 * Re-created on every page change, so each new page enters with a short
 * fade-and-rise and a line of light sweeping across the top (CSS only;
 * switched off for visitors who prefer reduced motion).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter flex flex-1 flex-col">{children}</div>;
}
