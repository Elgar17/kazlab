import { AudioLines, Clock3, Settings, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AppTranslations } from "@/lib/i18n";

export type NavKey = "tts" | "history" | "settings" | "about";

export interface SidebarProps {
  active: NavKey;
  onChange: (key: NavKey) => void;
  t: AppTranslations;
}

const TOP_ITEMS: { key: NavKey; labelKey: keyof AppTranslations["sidebar"]; icon: React.ReactNode }[] = [
  { key: "tts", labelKey: "tts", icon: <AudioLines className="size-4" /> },
  { key: "history", labelKey: "history", icon: <Clock3 className="size-4" /> },
];

const BOTTOM_ITEMS: { key: NavKey; labelKey: keyof AppTranslations["sidebar"]; icon: React.ReactNode }[] = [
  { key: "settings", labelKey: "settings", icon: <Settings className="size-4" /> },
  { key: "about", labelKey: "about", icon: <Info className="size-4" /> },
];

function NavButton({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
        active
          ? "bg-blue-50 text-blue-600"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function Sidebar({ active, onChange, t }: SidebarProps) {
  return (
    <aside className="w-56 shrink-0 h-full flex flex-col bg-white border-r border-slate-200">
      <div className="flex items-center gap-2 px-4 h-14 border-b border-slate-200">
        <AudioLines className="size-5 text-blue-600" />
        <div className="font-semibold text-slate-900">kazlab</div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {TOP_ITEMS.map((item) => (
          <NavButton
            key={item.key}
            active={active === item.key}
            label={t.sidebar[item.labelKey]}
            icon={item.icon}
            onClick={() => onChange(item.key)}
          />
        ))}
      </nav>
      <div className="p-3 space-y-1 border-t border-slate-200">
        {BOTTOM_ITEMS.map((item) => (
          <NavButton
            key={item.key}
            active={active === item.key}
            label={t.sidebar[item.labelKey]}
            icon={item.icon}
            onClick={() => onChange(item.key)}
          />
        ))}
      </div>
    </aside>
  );
}
