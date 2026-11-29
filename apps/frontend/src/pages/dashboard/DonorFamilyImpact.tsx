import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, Baby, MapPin, RefreshCw, ShoppingBasket } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { familyStageConfig, periodQuery } from "@/components/dashboard/DonorImpactDetails";
import { prenatalStatusConfig } from "@/components/prenatal/prenatal-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/services/api";
import { formatDate, formatDateShort, formatIDR } from "@/lib/format";
import { getFiesStatus } from "@/lib/status-config";
import {
  useDonorImpactFamily,
  type DonorImpactChild,
  type DonorImpactFamilyDetail,
  type DonorRedemption,
  type RedemptionStage,
} from "@/services/impact-dashboard";
import type { PrenatalClassification } from "@/services/facility-families";

const money = (value: number | string) => formatIDR(Number(value));
const qty = (value: number | string) => Number(value).toLocaleString("id-ID");

const nutritionStatus: Record<string, { label: string; className: string }> = {
  normal: { label: "Gizi baik", className: "border-green-200 bg-green-50 text-green-700" },
  moderate_malnourished: {
    label: "Kurang gizi",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  severe_malnourished: { label: "Gizi buruk", className: "border-red-200 bg-red-50 text-red-700" },
};

function childStatus(child: DonorImpactChild) {
  if (!child.latest_classification) {
    return {
      label: child.status === "unborn" ? "Belum ada pemeriksaan" : "Belum diukur",
      className: "border-slate-200 bg-slate-50 text-slate-600",
    };
  }
  if (child.status === "unborn") {
    const cfg = prenatalStatusConfig[child.latest_classification as PrenatalClassification];
    if (cfg) return { label: cfg.label, className: `${cfg.border} ${cfg.bg} ${cfg.cls}` };
  }
  return (
    nutritionStatus[child.latest_classification] ?? {
      label: child.latest_classification,
      className: "border-slate-200 bg-slate-50 text-slate-600",
    }
  );
}

function ageLabel(months: number | null) {
  if (months === null) return "-";
  if (months < 12) return `${months} bulan`;
  const years = Math.floor(months / 12);
  return months % 12 ? `${years} tahun ${months % 12} bulan` : `${years} tahun`;
}

function childSubtitle(child: DonorImpactChild) {
  if (child.status === "unborn") {
    return child.gestational_age_weeks !== null
      ? `Dalam kandungan · ${child.gestational_age_weeks} minggu`
      : "Dalam kandungan";
  }
  const gender =
    child.gender === "male" ? "Laki-laki" : child.gender === "female" ? "Perempuan" : null;
  return [gender, ageLabel(child.age_months)].filter(Boolean).join(" · ");
}

function FiesCard({ family }: { family: DonorImpactFamilyDetail }) {
  const latest = family.latest_fies;
  const status = getFiesStatus(latest?.classification);
  const history = [...family.fies_history].reverse();
  return (
    <article className="rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Status rawan pangan</h2>
      {latest ? (
        <>
          <div className="mt-4 flex items-end justify-between gap-3">
            <p className="text-3xl font-bold tabular-nums">
              {latest.score}
              <span className="text-base font-medium text-muted-foreground">/8</span>
            </p>
            <Badge variant="outline" className={status.className}>
              {status.label}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Survei terakhir {formatDate(latest.survey_date)}
          </p>
          <ol className="mt-4 divide-y text-sm" aria-label="Riwayat survei rawan pangan">
            {history.map((survey) => {
              const cfg = getFiesStatus(survey.classification);
              return (
                <li
                  key={survey.survey_date}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="text-muted-foreground">
                    {formatDateShort(survey.survey_date)}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{survey.score}/8</span>
                    <Badge variant="outline" className={`px-2 py-0 text-[11px] ${cfg.className}`}>
                      {cfg.shortLabel}
                    </Badge>
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Belum ada survei rawan pangan.</p>
      )}
    </article>
  );
}

function GrowthPanel({ child }: { child: DonorImpactChild }) {
  if (child.status === "unborn") {
    return child.prenatal_checks.length ? (
      <ol className="divide-y text-sm" aria-label="Riwayat pemeriksaan kehamilan">
        {[...child.prenatal_checks].reverse().map((check) => {
          const cfg = prenatalStatusConfig[check.classification as PrenatalClassification];
          return (
            <li key={check.measurement_date} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                {formatDateShort(check.measurement_date)}
                <span className="ml-2 text-xs text-muted-foreground">
                  usia kandungan {check.gestational_age_weeks} minggu
                </span>
              </span>
              <Badge
                variant="outline"
                className={cfg ? `${cfg.border} ${cfg.bg} ${cfg.cls}` : undefined}
              >
                {cfg?.label ?? check.classification}
              </Badge>
            </li>
          );
        })}
      </ol>
    ) : (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Belum ada pemeriksaan kehamilan yang tercatat.
      </p>
    );
  }
  if (!child.measurements.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Belum ada pengukuran pertumbuhan yang tercatat.
      </p>
    );
  }
  const chart = child.measurements.map((m) => ({
    date: formatDateShort(m.measurement_date),
    weight: Number(m.weight),
    height: Number(m.height),
  }));
  return (
    <>
      <div
        className="h-64"
        role="img"
        aria-label={`Grafik berat dan tinggi badan ${child.display_name}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis yAxisId="weight" width={40} tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
            <YAxis
              yAxisId="height"
              orientation="right"
              width={40}
              tick={{ fontSize: 11 }}
              domain={["auto", "auto"]}
            />
            <Tooltip
              formatter={(value, name) => (name === "Berat (kg)" ? `${value} kg` : `${value} cm`)}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line
              yAxisId="weight"
              name="Berat (kg)"
              dataKey="weight"
              stroke="#047857"
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
            <Line
              yAxisId="height"
              name="Tinggi (cm)"
              dataKey="height"
              stroke="#0369a1"
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer">Lihat angka pengukuran</summary>
        <ul className="mt-2 divide-y">
          {[...child.measurements].reverse().map((m) => {
            const cfg = m.classification ? nutritionStatus[m.classification] : undefined;
            return (
              <li key={m.measurement_date} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {formatDateShort(m.measurement_date)} · BB {qty(m.weight)} kg · TB {qty(m.height)}{" "}
                  cm
                </span>
                <span className="text-xs text-muted-foreground">
                  {cfg?.label ?? m.classification ?? "-"}
                </span>
              </li>
            );
          })}
        </ul>
      </details>
    </>
  );
}

function ChildrenCard({ family }: { family: DonorImpactFamilyDetail }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const children = family.children_detail;
  const selected = children.find((child) => child.id === selectedId) ?? children[0];
  return (
    <article className="min-w-0 rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Anak &amp; pertumbuhan gizi</h2>
      {children.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Belum ada anak yang terdaftar.</p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <ul className="space-y-2" aria-label="Daftar anak">
            {children.map((child) => {
              const status = childStatus(child);
              const active = child.id === selected?.id;
              return (
                <li key={child.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(child.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-emerald-400 bg-emerald-50/60"
                        : "hover:border-emerald-200 hover:bg-secondary/40"
                    }`}
                  >
                    <p className="flex items-center gap-1.5 font-medium">
                      <Baby className="h-4 w-4 text-emerald-700" />
                      {child.display_name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{childSubtitle(child)}</p>
                    <Badge
                      variant="outline"
                      className={`mt-2 px-2 py-0 text-[11px] ${status.className}`}
                    >
                      {status.label}
                    </Badge>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected && (
            <div className="min-w-0">
              <p className="mb-2 text-sm font-medium">
                {selected.status === "unborn" ? "Pemeriksaan kehamilan" : "Pertumbuhan"} ·{" "}
                {selected.display_name}
              </p>
              <GrowthPanel child={selected} />
            </div>
          )}
        </div>
      )}
    </article>
  );
}

const redemptionStage: Record<RedemptionStage, { label: string; className: string }> = {
  ordered: { label: "Dipesan", className: familyStageConfig.in_progress.className },
  shipped: { label: "Dikirim vendor", className: familyStageConfig.in_progress.className },
  received: { label: "Diterima Faskes", className: familyStageConfig.at_facility.className },
  distributed: { label: "Diserahkan", className: familyStageConfig.delivered.className },
};

function RedemptionEntry({ redemption }: { redemption: DonorRedemption }) {
  const stage = redemptionStage[redemption.stage];
  const share = Math.round(Number(redemption.share) * 100);
  return (
    <li className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            Pesanan {formatDateShort(redemption.ordered_at)}
            {redemption.vendor_name && (
              <span className="font-normal text-muted-foreground"> · {redemption.vendor_name}</span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Bagian Anda {money(redemption.contributed)} dari {money(redemption.order_total)} (
            {share}%)
          </p>
        </div>
        <Badge variant="outline" className={stage.className}>
          {stage.label}
          {redemption.distributed_at && ` ${formatDateShort(redemption.distributed_at)}`}
        </Badge>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {redemption.items.map((item, index) => (
          <li
            key={`${item.product_name}-${index}`}
            className="flex flex-wrap justify-between gap-2"
          >
            <span>
              {item.product_name} · {qty(item.quantity)} {item.unit ?? ""}
            </span>
            {redemption.stage === "distributed" && (
              <span className="text-xs text-muted-foreground">
                {qty(item.distributed_quantity)} diserahkan
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
        Dari donasi{" "}
        {redemption.funded_by
          .map((f) => `${money(f.donation_amount)} (${formatDateShort(f.donated_at)})`)
          .join(", ")}
      </p>
    </li>
  );
}

export default function DonorFamilyImpact() {
  const { familyId } = useParams<{ familyId: string }>();
  const [searchParams] = useSearchParams();
  const range = { start: searchParams.get("start") ?? "", end: searchParams.get("end") ?? "" };
  const { data, error, isLoading, isValidating, mutate } = useDonorImpactFamily(
    familyId,
    range.start,
    range.end
  );
  const notFound = error instanceof ApiError && error.status === 404;
  const stage = data ? familyStageConfig[data.stage] : null;

  return (
    <DashboardLayout
      title="Detail Keluarga yang Dibantu"
      subtitle="Status keluarga dan bantuan dari donasi Anda."
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/dashboard/dampak${periodQuery(range)}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke dampak donasi
          </Link>
          <Button variant="outline" size="sm" disabled={isValidating} onClick={() => void mutate()}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isValidating ? "animate-spin" : ""}`} />
            Perbarui
          </Button>
        </div>
        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5">
            <p>
              {notFound
                ? "Keluarga ini tidak dibiayai oleh donasi Anda pada periode yang dipilih."
                : "Gagal memuat detail keluarga. Silakan coba lagi."}
            </p>
            {!notFound && (
              <Button variant="outline" className="mt-3" onClick={() => void mutate()}>
                Coba lagi
              </Button>
            )}
          </div>
        ) : isLoading || !data ? (
          <div className="space-y-4" role="status" aria-label="Memuat detail keluarga">
            <Skeleton className="h-36 rounded-2xl" />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <Skeleton className="h-64 rounded-2xl" />
              <Skeleton className="h-64 rounded-2xl" />
            </div>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-emerald-950">{data.display_name}</h2>
                  <p className="mt-1 flex items-center gap-1 text-sm text-emerald-900">
                    <MapPin className="h-4 w-4" />
                    {data.facility_name}
                    {data.regency_name && ` · ${data.regency_name}`}
                  </p>
                  <p className="mt-1 text-xs text-emerald-900/80">
                    {data.family_size ? `${data.family_size} anggota keluarga · ` : ""}
                    {data.children} anak
                    {data.unborn_children > 0 && `, ${data.unborn_children} dalam kandungan`}
                  </p>
                </div>
                {stage && (
                  <Badge variant="outline" className={stage.className}>
                    {stage.label}
                  </Badge>
                )}
              </div>
              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  ["Dari donasi Anda", money(data.contribution.contributed)],
                  ["Diserahkan ke keluarga", money(data.contribution.distributed)],
                  ["Penukaran pangan", `${data.contribution.distributions}`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/70 p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-1 text-lg font-bold text-emerald-800">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <FiesCard family={data} />
              <ChildrenCard family={data} />
            </div>

            <article className="rounded-2xl border bg-card p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <ShoppingBasket className="h-4 w-4 text-emerald-700" />
                Riwayat penukaran bahan pangan
              </h2>
              <ul className="mt-4 space-y-3">
                {data.redemptions.map((redemption) => (
                  <RedemptionEntry key={redemption.order_id} redemption={redemption} />
                ))}
              </ul>
            </article>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
