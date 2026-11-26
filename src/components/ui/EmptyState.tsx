import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-fg/30 px-4 py-10 text-center">
      <Icon aria-hidden="true" className="h-10 w-10 text-fg/50" />
      <p className="text-base font-bold">{title}</p>
      {description && <p className="max-w-xs text-sm text-fg/70">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
