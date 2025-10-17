import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import logoImg from "@/assets/logo.png";

type StatusTone = "default" | "success" | "warning" | "danger" | "info";

interface StatusDescriptor {
  label: string;
  tone?: StatusTone;
}

interface MetaItem {
  label: string;
  value: ReactNode;
}

interface FormLayoutProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  beneficiaria?: string | null;
  status?: StatusDescriptor;
  meta?: MetaItem[];
  actions?: ReactNode;
  children: ReactNode;
}

const toneClasses: Record<StatusTone, string> = {
  default: "bg-primary/15 text-primary border-primary/30",
  success: "bg-emerald-100 text-emerald-700 border-emerald-200",
  warning: "bg-amber-100 text-amber-700 border-amber-200",
  danger: "bg-red-100 text-red-700 border-red-200",
  info: "bg-sky-100 text-sky-700 border-sky-200",
};

export function FormLayout({
  title,
  subtitle,
  backHref,
  backLabel = "Voltar",
  beneficiaria,
  status,
  meta = [],
  actions,
  children,
}: FormLayoutProps) {
  const metaItems: MetaItem[] = [];

  if (beneficiaria) {
    metaItems.push({ label: "Beneficiária", value: beneficiaria });
  }

  if (status) {
    metaItems.push({
      label: "Status",
      value: (
        <Badge
          variant="outline"
          className={cn(
            "px-3 py-1 font-medium uppercase tracking-wide",
            toneClasses[status.tone ?? "default"]
          )}
        >
          {status.label}
        </Badge>
      ),
    });
  }

  metaItems.push(...meta);

  return (
    <div className="space-y-6 pb-16 print:bg-white print:text-black">
      <header className="flex items-center justify-between px-2 md:px-0 print:hidden">
        {backHref ? (
          <Button variant="ghost" asChild>
            <Link to={backHref}>{backLabel}</Link>
          </Button>
        ) : (
          <span />
        )}
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-soft print:border print:border-border print:shadow-none">
        <div className="relative bg-gradient-to-r from-primary/15 via-primary/10 to-transparent print:bg-transparent">
          <div className="relative z-10 flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white shadow-md ring-1 ring-black/5 print:bg-white print:shadow-none">
                <img
                  src={logoImg}
                  alt="Instituto Move Marias"
                  className="h-12 w-12 object-contain"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Instituto Move Marias
                </p>
                <h1 className="text-2xl font-semibold leading-tight text-foreground md:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
                ) : null}
              </div>
            </div>
            <div className="hidden shrink-0 md:block">
              <div className="rounded-full bg-white/70 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-primary shadow-sm ring-1 ring-primary/30 print:bg-white">
                Documento institucional
              </div>
            </div>
          </div>
          <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-[radial-gradient(circle_at_top,_theme(colors.primary/30),_transparent_60%)] md:block print:hidden" />
        </div>

        {metaItems.length > 0 ? (
          <div className="grid gap-4 border-t border-border/60 bg-muted/30 px-6 py-4 md:grid-cols-2 lg:grid-cols-4 print:bg-transparent">
            {metaItems.map(({ label, value }, index) => (
              <div key={`${label}-${index}`} className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {label}
                </p>
                <div className="text-sm font-medium text-foreground">{value || "—"}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <main className="mx-auto max-w-6xl space-y-6 px-4 print:max-w-none print:px-0">
        {children}
      </main>
    </div>
  );
}

export default FormLayout;
