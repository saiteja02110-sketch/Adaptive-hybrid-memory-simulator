import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accentClass?: string;
}

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accentClass = "bg-cyan-500/15 text-cyan-300",
}: StatCardProps) {
  return (
    <div className="card flex items-start gap-4">
      <div className={`rounded-lg p-2.5 ${accentClass}`}>
        <Icon size={22} />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {title}
        </div>
        <div className="mt-0.5 truncate text-2xl font-bold text-slate-50">
          {value}
        </div>
        {subtitle && (
          <div className="mt-0.5 text-xs text-slate-400">{subtitle}</div>
        )}
      </div>
    </div>
  );
}
