import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Baby,
  Building2,
  CalendarRange,
  ClipboardList,
  Heart,
  HeartHandshake,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBasket,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateShort, formatIDR } from "@/lib/format";
import { getFiesStatus } from "@/lib/status-config";
import {
  useDonorImpactFamilies,
  useImpactDashboard,
  type DonorImpactFamily,
  type FamilyStage,
  type ImpactDashboardReport,
} from "@/services/impact-dashboard";
import foto from "@/assets/header-donor.svg";

const money = (value: number | string) => formatIDR(Number(value));
const count = (value: number) => value.toLocaleString("id-ID");
const percent = (part: number, total: number) =>
  total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0;

type Range = { start: string; end: string };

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
export function periodQuery(range: Range) {
  const params = new URLSearchParams();
  if (range.start) params.set("start", range.start);
  if (range.end) params.set("end", range.end);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/**
 * Selected donation period. When persisted it lives in the URL so returning from a
 * family detail page restores it.
 */
export function usePeriodRange(persist = true) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [range, setRange] = useState<Range>(() =>
    persist
      ? { start: searchParams.get("start") ?? "", end: searchParams.get("end") ?? "" }
      : { start: "", end: "" }
  );
  const applyRange = (next: Range) => {
    setRange(next);
    if (!persist) return;
    const params = new URLSearchParams();
    if (next.start) params.set("start", next.start);
    if (next.end) params.set("end", next.end);
    setSearchParams(params, { replace: true });
  };
  return [range, applyRange] as const;
}

function ImpactBanner({ refreshing, onRefresh }: { refreshing: boolean; onRefresh: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="relative overflow-hidden rounded-[18px] border border-emerald-200 bg-gradient-to-r from-emerald-50 via-emerald-50/80 to-white px-5 py-4 shadow-sm sm:px-6 sm:py-5 lg:px-8">
      <div className="pointer-events-none absolute -right-10 -bottom-20 h-48 w-48 rounded-full bg-emerald-100/55 blur-3xl" />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-[80px] w-[120px] shrink-0 items-end justify-center overflow-hidden md:h-[90px] md:w-[140px]">
            <img
              src={foto}
              alt="Ilustrasi donatur mendukung nutrisi keluarga"
              className="h-full w-full object-contain object-bottom"
            />
          </div>
          <div className="max-w-xl">
            <p className="text-lg font-extrabold leading-tight text-emerald-900 sm:text-xl">
              Jejak kebaikan Anda
            </p>
            <p className="mt-2 max-w-lg text-sm font-medium leading-6 text-slate-700 sm:text-[15px]">
              Ikuti perjalanan donasi Anda dari dana bersama hingga paket pangan diterima
              keluarga.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="outline"
            className="h-9 rounded-xl border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            disabled={refreshing}
            onClick={onRefresh}
          >
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Perbarui
          </Button>
          <Button
            className="h-9 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800"
            onClick={() => navigate("/donation/checkout")}
          >
            <Plus className="mr-2 h-3.5 w-3.5" />
            Donasi Baru
          </Button>
        </div>
      </div>
    </div>
  );
}

function PeriodFilter({ range, onApply }: { range: Range; onApply: (next: Range) => void }) {
  const [draft, setDraft] = useState(range);
  const invalid = !!draft.start && !!draft.end && draft.start > draft.end;
  const current =
    range.start || range.end
      ? `${range.start ? formatDateShort(range.start) : "Sejak awal"} – ${
          range.end ? formatDateShort(range.end) : "hari ini"
        }`
      : "Semua periode";
  return (
    <Card className="rounded-[18px] border bg-white shadow-sm">
      <CardContent className="p-3.5">
        <form
          className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalid) onApply(draft);
          }}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Periode donasi</p>
              <p className="text-sm font-semibold text-slate-900">{current}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium text-slate-500">
              Donasi sejak
              <Input
                type="date"
                aria-label="Donasi sejak"
                className="mt-1 h-9 w-[150px] rounded-xl text-xs"
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
            </label>
            <label className="text-xs font-medium text-slate-500">
              Sampai tanggal
              <Input
                type="date"
                aria-label="Sampai tanggal"
                className="mt-1 h-9 w-[150px] rounded-xl text-xs"
                value={draft.end}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              />
            </label>
            <Button
              type="submit"
              disabled={invalid}
              className="h-9 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Terapkan
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 rounded-xl px-3 text-xs font-medium text-slate-700"
              onClick={() => {
                setDraft({ start: "", end: "" });
                onApply({ start: "", end: "" });
              }}
            >
              Semua periode
            </Button>
          </div>
        </form>
        {invalid && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            Tanggal mulai harus sebelum atau sama dengan tanggal akhir.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryCards({ summary }: { summary: ImpactDashboardReport["summary"] }) {
  const cards = [
    {
      label: "Donasi berhasil",
      value: money(summary.received),
      subtitle: `${count(summary.donations)} transaksi tercatat`,
      helper: "Donasi",
      icon: Heart,
      iconWrapClass: "bg-rose-50 text-rose-500",
      valueClass: "text-rose-600",
      borderClass: "border-rose-100",
    },
    {
      label: "Diserahkan ke keluarga",
      value: money(summary.distributed),
      subtitle: "Nilai pangan sesuai porsi donasi Anda",
      helper: "Penyaluran",
      icon: PackageCheck,
      iconWrapClass: "bg-emerald-50 text-emerald-500",
      valueClass: "text-emerald-600",
      borderClass: "border-emerald-100",
    },
    {
      label: "Keluarga dibantu",
      value: `${count(summary.families)} Keluarga`,
      subtitle: `Melalui ${count(summary.facilities)} Faskes`,
      helper: "Penerima",
      icon: Users,
      iconWrapClass: "bg-blue-50 text-blue-500",
      valueClass: "text-blue-600",
      borderClass: "border-blue-100",
    },
    {
      label: "Penukaran pangan",
      value: `${count(summary.distributions)} Penyerahan`,
      subtitle:
        Number(summary.reserved) > 0
          ? `${money(summary.reserved)} masih diproses`
          : "Penyerahan tercatat di Faskes",
      helper: "Faskes",
      icon: ShoppingBasket,
      iconWrapClass: "bg-violet-50 text-violet-500",
      valueClass: "text-violet-600",
      borderClass: "border-violet-100",
    },
  ];
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.label} className={`rounded-[18px] border bg-white shadow-sm ${card.borderClass}`}>
            <CardContent className="p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.iconWrapClass}`}>
                  <Icon className="h-3 w-3" />
                </div>
                <div className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  {card.helper}
                </div>
              </div>
              <div className="mt-3 space-y-0.5">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className={`break-words text-xl font-bold leading-tight tracking-tight ${card.valueClass}`}>
                  {card.value}
                </p>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">{card.subtitle}</p>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function FamilyCard({ family, query }: { family: DonorImpactFamily; query: string }) {
  const fiesStatus = getFiesStatus(family.latest_fies?.classification);
  const stage = familyStageConfig[family.stage];
  const { contribution } = family;
  const initial = family.display_name.replace(/^Keluarga\s+/, "").charAt(0).toUpperCase() || "K";
  const delivered = percent(Number(contribution.distributed), Number(contribution.contributed));
  return (
    <Link
      to={`/dashboard/dampak/keluarga/${encodeURIComponent(family.id)}${query}`}
      className="group flex flex-col rounded-[18px] border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-emerald-700">
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{family.display_name}</p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-500">
            <MapPin className="h-3 w-3 shrink-0" />
            {family.facility_name}
            {family.regency_name && ` · ${family.regency_name}`}
          </p>
        </div>
        <Badge variant="outline" className={`shrink-0 text-[10px] ${stage.className}`}>
          {stage.label}
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline" className={`text-[10px] ${fiesStatus.className}`}>
          {fiesStatus.shortLabel}
        </Badge>
        <span className="flex items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5 text-slate-600">
          <Baby className="h-3 w-3 text-emerald-600" />
          {family.children} anak
          {family.unborn_children > 0 && ` + ${family.unborn_children} dalam kandungan`}
        </span>
      </div>
      <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] text-slate-500">Dari donasi Anda</p>
          <p className="text-sm font-bold text-emerald-700">{money(contribution.contributed)}</p>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
          role="img"
          aria-label={`${delivered}% sudah diserahkan ke keluarga`}
        >
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${delivered}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {money(contribution.distributed)} sudah diserahkan
        </p>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs">
        <span className="text-slate-500">{contribution.distributions} penukaran</span>
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 group-hover:underline">
          Lihat detail <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

function FamiliesSection({ range }: { range: Range }) {
  const { data, error, isLoading, mutate } = useDonorImpactFamilies(range.start, range.end);
  const query = periodQuery(range);
  return (
    <Card className="rounded-[18px] border bg-white shadow-sm" aria-labelledby="donor-families-title">
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2.5">
        <div>
          <CardTitle id="donor-families-title" className="text-base font-bold text-slate-900">
            Keluarga yang dibantu
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs text-slate-500">
            Nama disamarkan untuk menjaga privasi keluarga.
          </CardDescription>
        </div>
        {data && data.length > 0 && (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            {data.length} keluarga
          </span>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p>Gagal memuat keluarga yang dibantu.</p>
            <Button variant="outline" size="sm" className="mt-3 rounded-xl" onClick={() => void mutate()}>
              Muat ulang keluarga
            </Button>
          </div>
        ) : isLoading || !data ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Memuat keluarga">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-52 rounded-[18px]" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <div className="flex min-h-[150px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50">
              <Users className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-slate-500">
              Donasi Anda belum dipakai untuk pesanan keluarga.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.map((family) => (
              <FamilyCard key={family.id} family={family} query={query} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function JourneyCard({ summary }: { summary: ImpactDashboardReport["summary"] }) {
  const total = Number(summary.pooled_received);
  const reserved = Number(summary.reserved);
  const spent = Number(summary.spent);
  const used = percent(reserved + spent, total);
  const steps = [
    {
      label: "Masuk dana bersama",
      helper: "Donasi Anda digabung untuk pesanan pangan",
      value: summary.pooled_received,
      icon: Wallet,
    },
    {
      label: "Dipesankan untuk keluarga",
      helper: "Pesanan sedang disiapkan vendor",
      value: summary.reserved,
      icon: ClipboardList,
    },
    {
      label: "Diterima Faskes",
      helper: "Paket pangan sudah tiba di Faskes",
      value: summary.spent,
      icon: Building2,
    },
    {
      label: "Diserahkan ke keluarga",
      helper: "Bagian dari dana yang diterima Faskes",
      value: summary.distributed,
      icon: HeartHandshake,
    },
  ];
  return (
    <Card className="rounded-[18px] border bg-white shadow-sm">
      <CardHeader className="pb-2.5">
        <CardTitle className="text-base font-bold text-slate-900">Perjalanan donasi</CardTitle>
        <CardDescription className="mt-0.5 text-xs text-slate-500">
          Status terbaru dana bersama dari donasi pada periode ini.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">Sudah dipakai</p>
            <p className="text-xl font-bold text-emerald-700">{used}%</p>
          </div>
          <div
            className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-200"
            role="img"
            aria-label={`${used}% donasi sudah dipakai`}
          >
            <div className="h-full bg-emerald-600" style={{ width: `${percent(spent, total)}%` }} />
            <div className="h-full bg-amber-400" style={{ width: `${percent(reserved, total)}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Diterima Faskes
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Dipesankan
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-300" />
              Belum dipakai {money(summary.available)}
            </span>
          </div>
        </div>
        <ol className="mt-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const reached = Number(step.value) > 0;
            return (
              <li key={step.label} className="relative flex gap-3 pb-4 last:pb-0">
                {index < steps.length - 1 && (
                  <span
                    className={`absolute left-4 top-8 h-[calc(100%-2rem)] w-px ${reached ? "bg-emerald-200" : "bg-slate-200"}`}
                    aria-hidden
                  />
                )}
                <div
                  className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    reached ? "bg-emerald-50 text-emerald-600" : "bg-slate-50 text-slate-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="flex min-w-0 flex-1 items-start justify-between gap-3 pt-0.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 sm:text-sm">{step.label}</p>
                    <p className="text-[11px] text-slate-500">{step.helper}</p>
                  </div>
                  <p className={`shrink-0 text-xs font-semibold sm:text-sm ${reached ? "text-slate-900" : "text-slate-400"}`}>
                    {money(step.value)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
        {Number(summary.legacy_received) > 0 && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
            {money(summary.legacy_received)} dari donasi alur lama ikut dihitung di total, tetapi
            tidak dilacak sampai ke keluarga.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function DonationTrail({ report }: { report: ImpactDashboardReport }) {
  const navigate = useNavigate();
  const donations = report.recent_donations.filter((d) => d.flow === "pooled");
  return (
    <Card className="overflow-hidden rounded-[18px] border bg-white shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2.5">
        <div>
          <CardTitle className="text-base font-bold text-slate-900">Jejak donasi</CardTitle>
          <CardDescription className="mt-0.5 text-xs text-slate-500">
            Penggunaan setiap donasi, maksimal 50 donasi terbaru.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 rounded-xl px-2.5 text-xs font-medium text-slate-700"
          onClick={() => navigate("/dashboard/riwayat")}
        >
          Riwayat
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <caption className="sr-only">Penggunaan setiap donasi Anda</caption>
            <thead>
              <tr className="border-b border-slate-100 text-xs text-slate-500">
                {["Tanggal", "Nominal", "Sudah dipakai", "Belum dipakai", "Keluarga"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {donations.map((d) => {
                const amount = Number(d.amount);
                const used = Number(d.reserved) + Number(d.spent);
                const usedPct = percent(used, amount);
                return (
                  <tr key={d.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900" title={d.id}>
                      {formatDateShort(d.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 font-semibold text-slate-900">{money(amount)}</td>
                    <td className="whitespace-nowrap px-3">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-700">{money(used)}</span>
                        <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 sm:block">
                          <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${usedPct}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 text-slate-500">
                      {money(Math.max(0, amount - used))}
                    </td>
                    <td className="whitespace-nowrap px-3">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {d.families ?? 0}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {donations.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-500">Belum ada donasi dana bersama.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyImpact() {
  const navigate = useNavigate();
  return (
    <Card className="rounded-[18px] border bg-white shadow-sm">
      <CardContent className="flex min-h-[200px] flex-col items-center justify-center p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
          <Heart className="h-4 w-4 text-emerald-600" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-slate-900">
          Belum ada donasi berhasil pada periode ini.
        </h3>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
          Pilih periode lain, atau mulai berdonasi untuk melihat perjalanan bantuan Anda.
        </p>
        <Button
          variant="link"
          onClick={() => navigate("/donation/checkout")}
          className="mt-2 h-auto p-0 text-xs font-semibold text-emerald-600"
        >
          Buat donasi
        </Button>
      </CardContent>
    </Card>
  );
}

/** The donor's full impact page: their own donations, journey and funded families. */
export function DonorImpactView() {
  const [range, applyRange] = usePeriodRange();
  const { data, error, isLoading, isValidating, mutate } = useImpactDashboard(range.start, range.end);
  const hasDonations = !!data && Number(data.summary.received) > 0;

  return (
    <section className="space-y-3" aria-label="Dashboard dampak">
      <ImpactBanner refreshing={isValidating} onRefresh={() => void mutate()} />
      <PeriodFilter range={range} onApply={applyRange} />
      {error ? (
        <Card role="alert" className="rounded-[18px] border-red-200 bg-red-50 shadow-sm">
          <CardContent className="p-5 text-sm text-red-800">
            <p>Gagal memuat data dampak. Silakan coba lagi.</p>
            <Button variant="outline" className="mt-3 rounded-xl" onClick={() => void mutate()}>
              Coba lagi
            </Button>
          </CardContent>
        </Card>
      ) : isLoading || !data ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Memuat dampak donasi…</span>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-[118px] rounded-[18px]" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-[18px]" />
        </div>
      ) : (
        <>
          <SummaryCards summary={data.summary} />
          {hasDonations ? (
            <>
              <FamiliesSection range={range} />
              <div className="grid gap-3 xl:grid-cols-[0.85fr_1.15fr]">
                <JourneyCard summary={data.summary} />
                <DonationTrail report={data} />
              </div>
            </>
          ) : (
            <EmptyImpact />
          )}
          <div className="flex items-start gap-3 rounded-[18px] border border-slate-100 bg-slate-50/70 px-4 py-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-xs leading-relaxed text-slate-500">
              Hanya keluarga yang dibiayai donasi Anda yang ditampilkan, tanpa KK, alamat, maupun
              bukti pribadi. Nilai bantuan dihitung dari barang yang diserahkan sesuai porsi donasi
              Anda dan tidak menunjukkan perbaikan status gizi. Diperbarui{" "}
              {new Date(data.generated_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}{" "}
              WIB.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
