import { AudioLines } from "lucide-react";
import type { AppTranslations } from "@/lib/i18n";

export function AboutView({ t }: { t: AppTranslations }) {
  return (
    <div className="flex flex-col h-full">
      <header className="px-8 pt-8 pb-4">
        <h1 className="text-2xl font-semibold text-slate-900">{t.about.title}</h1>
      </header>
      <div className="flex-1 px-8 pb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <div className="size-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <AudioLines className="size-7" />
            </div>
            <div>
              <div className="text-lg font-semibold text-slate-900">kazlab</div>
              <div className="text-sm text-slate-500">
                {t.about.subtitle}
              </div>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600 leading-relaxed">
            {t.about.description}
          </p>
          <ul className="mt-4 text-sm text-slate-600 space-y-1 list-disc pl-5">
            {t.about.features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
