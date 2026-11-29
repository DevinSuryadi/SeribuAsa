import { Link } from "react-router-dom";
import { ArrowRight, Baby, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatIDR } from "@/lib/format";
import { getFiesStatus } from "@/lib/status-config";
import {
  useDonorImpactFamilies,
  type DonorImpactFamily,
  type FamilyStage,
  type ImpactDashboardReport,
} from "@/services/impact-dashboard";

const money = (value: number | string) => formatIDR(Number(value));

export const familyStageConfig: Record<FamilyStage, { label: string; className: string }> = {
  delivered: {
    label: "Bantuan diterima",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  at_facility: { label: "Tiba di Faskes", className: "border-sky-200 bg-sky-50 text-sky-800" },
  in_progress: {
    label: "Sedang diproses",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

/** Query string that carries the selected donation period to the family detail page. */
export function periodQuery(range: { start: string; end: string }) {
  const params = new URLSearchParams();
  if (range.start) params.set("start", range.start);
  if (range.end) params.set("end", range.end);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function FamilyCard({ family, query }: { family: DonorImpactFamily; query: string }) {
  const fiesStatus = getFiesStatus(family.latest_fies?.classification);
  const stage = familyStageConfig[family.stage];
  const { contribution } = family;
  return (
    <Link
      to={`/dashboard/dampak/keluarga/${encodeURIComponent(family.id)}${query}`}
      className="group flex flex-col rounded-2xl border bg-card p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{family.display_name}</p>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {family.facility_name}
            {family.regency_name && ` · ${family.regency_name}`}
          </p>
        </div>
        <Badge variant="outline" className={`shrink-0 ${stage.className}`}>
          {stage.label}
        </Badge>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline" className={fiesStatus.className}>
          {fiesStatus.shortLabel}
        </Badge>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Baby className="h-4 w-4 text-emerald-700" />
          {family.children} anak
          {family.unborn_children > 0 && ` + ${family.unborn_children} dalam kandungan`}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-2 border-t pt-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Dari donasi Anda</p>
          <p className="font-semibold text-emerald-800">{money(contribution.contributed)}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 group-hover:underline">
          {contribution.distributions} penukaran <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

function FamiliesSection({ range }: { range: { start: string; end: string } }) {
  const { data, error, isLoading, mutate } = useDonorImpactFamilies(range.start, range.end);
  const query = periodQuery(range);
  return (
    <article className="rounded-2xl border bg-card p-5" aria-labelledby="donor-families-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="donor-families-title" className="flex items-center gap-2 font-semibold">
          <Users className="h-4 w-4 text-emerald-700" />
          Keluarga yang dibantu
        </h3>
        {data && data.length > 0 && (
          <p className="text-xs text-muted-foreground">{data.length} keluarga</p>
        )}
      </div>
      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm">
          <p>Gagal memuat keluarga yang dibantu.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void mutate()}>
            Muat ulang keluarga
          </Button>
        </div>
      ) : isLoading || !data ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Memuat keluarga">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Donasi Anda belum dipakai untuk pesanan keluarga.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((family) => (
            <FamilyCard key={family.id} family={family} query={query} />
          ))}
        </div>
      )}
    </article>
  );
}

export default function DonorImpactDetails({
  report,
  range,
}: {
  report: ImpactDashboardReport;
  range: { start: string; end: string };
}) {
  const { summary } = report;
  const total = Number(summary.pooled_received);
  const used = Number(summary.reserved) + Number(summary.spent);
  const donations = report.recent_donations.filter((d) => d.flow === "pooled");
  return (
    <>
      {total === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Belum ada donasi berhasil pada periode ini.
        </p>
      )}
      <FamiliesSection range={range} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <article className="rounded-2xl border bg-card p-5">
          <h3 className="font-semibold">Penggunaan dana</h3>
          <div
            className="mt-4 h-2 overflow-hidden rounded bg-secondary"
            role="img"
            aria-label={`${total ? Math.round((used / total) * 100) : 0}% donasi sudah dipakai`}
          >
            <div
              className="h-full rounded bg-emerald-600"
              style={{ width: `${total ? Math.min(100, (used / total) * 100) : 0}%` }}
            />
          </div>
          <dl className="mt-4 space-y-3">
            {[
              ["Total donasi", summary.pooled_received],
              ["Sudah dipakai", used],
              ["Belum dipakai", summary.available],
              ["Diserahkan ke keluarga", summary.distributed],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b pb-3 text-sm">
                <dt>{label}</dt>
                <dd className="shrink-0 font-semibold">{money(value)}</dd>
              </div>
            ))}
          </dl>
        </article>
        <article className="overflow-hidden rounded-2xl border bg-card p-5">
          <h3 className="font-semibold">Jejak donasi</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Penggunaan setiap donasi Anda</caption>
              <thead>
                <tr className="border-b text-muted-foreground">
                  {["Tanggal", "Nominal", "Sudah dipakai", "Belum dipakai", "Keluarga"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => {
                  const spent = Number(d.reserved) + Number(d.spent);
                  return (
                    <tr key={d.id} className="border-b">
                      <td className="whitespace-nowrap px-3 py-3" title={d.id}>
                        {new Date(d.created_at).toLocaleDateString("id-ID", {
                          timeZone: "Asia/Jakarta",
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="whitespace-nowrap px-3">{money(d.amount)}</td>
                      <td className="whitespace-nowrap px-3">{money(spent)}</td>
                      <td className="whitespace-nowrap px-3">
                        {money(Math.max(0, Number(d.amount) - spent))}
                      </td>
                      <td className="whitespace-nowrap px-3">{d.families ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {donations.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada donasi berhasil.
              </p>
            )}
          </div>
        </article>
      </div>
      <p className="text-xs text-muted-foreground">
        Hanya keluarga yang dibiayai donasi Anda. Nama disamarkan untuk menjaga privasi.
      </p>
    </>
  );
}
