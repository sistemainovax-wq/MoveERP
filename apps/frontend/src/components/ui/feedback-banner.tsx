import { Info, Lightbulb, AlertTriangle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import React from "react";

type FeedbackBannerVariant = "info" | "tip" | "warning" | "success";

const ICONS: Record<FeedbackBannerVariant, React.ReactNode> = {
  info: <Info className="h-5 w-5" />,
  tip: <Lightbulb className="h-5 w-5" />,
  warning: <AlertTriangle className="h-5 w-5" />,
  success: <Sparkles className="h-5 w-5" />
};

const VARIANT_STYLES: Record<FeedbackBannerVariant, string> = {
  info: "bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-500/10 dark:text-blue-100 dark:border-blue-500/30",
  tip: "bg-violet-50 text-violet-900 border-violet-200 dark:bg-violet-500/10 dark:text-violet-100 dark:border-violet-500/30",
  warning: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/10 dark:text-amber-100 dark:border-amber-500/30",
  success: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-100 dark:border-emerald-500/30",
};

interface FeedbackBannerProps {
  title: string;
  description: React.ReactNode;
  variant?: FeedbackBannerVariant;
  className?: string;
  storageKey?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
}

export function FeedbackBanner({
  title,
  description,
  variant = "info",
  className,
  storageKey,
  ctaLabel,
  onCtaClick,
}: FeedbackBannerProps) {
  const [dismissed, setDismissed] = React.useState<boolean>(() => {
    if (!storageKey) return false;
    return localStorage.getItem(storageKey) === "dismissed";
  });

  const handleDismiss = React.useCallback(() => {
    setDismissed(true);
    if (storageKey) {
      localStorage.setItem(storageKey, "dismissed");
    }
  }, [storageKey]);

  if (dismissed) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border px-4 py-3 shadow-sm md:flex-row md:items-center md:justify-between",
        VARIANT_STYLES[variant],
        className
      )}
    >
      <div className="flex flex-1 items-start gap-3">
        <div className="mt-0.5 shrink-0">{ICONS[variant]}</div>
        <div className="space-y-1">
          <p className="text-sm font-semibold">{title}</p>
          <div className="text-sm leading-relaxed">{description}</div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {ctaLabel && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onCtaClick}
            className="whitespace-nowrap"
          >
            {ctaLabel}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={handleDismiss}>
          Entendi
        </Button>
      </div>
    </div>
  );
}

export default FeedbackBanner;
