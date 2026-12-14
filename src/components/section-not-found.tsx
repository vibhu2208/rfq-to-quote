import Link from "next/link";

type SectionNotFoundProps = {
  title: string;
  backHref: string;
  backLabel: string;
};

export function SectionNotFound({ title, backHref, backLabel }: SectionNotFoundProps) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-2xl border border-light-green/25 bg-white/55 px-6 py-12 text-center shadow-[0_8px_30px_rgba(11,43,38,0.05)]">
      <p className="text-sm font-medium text-dark-primary">{title}</p>
      <Link
        href={backHref}
        className="mt-4 inline-flex h-9 items-center rounded-full bg-mid-green px-3.5 text-sm font-medium text-background hover:bg-dark-secondary"
      >
        {backLabel}
      </Link>
    </div>
  );
}