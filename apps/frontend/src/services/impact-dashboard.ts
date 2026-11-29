import useSWR from "swr";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "./api";

type Money = number | string;
export interface ImpactDashboardReport {
  scope: "personal" | "platform";
  period: { start_date: string | null; end_date: string };
  generated_at: string;
  summary: {
    received: Money;
    pooled_received: Money;
    legacy_received: Money;
    reserved: Money;
    spent: Money;
    available: Money;
    distributed: Money;
    donations: number;
    families: number;
    facilities: number;
    distributions: number;
  };
  trend: { month: string; amount: Money; count: number }[];
  regions: { code: string; name: string; amount: Money; families: number; distributions: number }[];
  recent_donations: {
    id: string;
    created_at: string;
    amount: Money;
    flow: string;
    reserved: Money;
    spent: Money;
    families?: number;
  }[];
}

export type FamilyStage = "in_progress" | "at_facility" | "delivered";

export interface DonorFamilyFies {
  score: number;
  classification: string;
  survey_date: string;
}

/** A family the signed-in donor's own donations paid for. Names are masked by the API. */
export interface DonorImpactFamily {
  id: string;
  display_name: string;
  facility_name: string;
  regency_name: string | null;
  stage: FamilyStage;
  latest_fies: DonorFamilyFies | null;
  children: number;
  unborn_children: number;
  contribution: {
    contributed: Money;
    reserved: Money;
    spent: Money;
    distributed: Money;
    orders: number;
    distributions: number;
    last_distributed_at: string | null;
  };
}

export interface DonorImpactChild {
  id: string;
  display_name: string;
  status: "unborn" | "born";
  gender: "male" | "female" | null;
  age_months: number | null;
  gestational_age_weeks: number | null;
  latest_classification: string | null;
  latest_checked_at: string | null;
  measurements: {
    measurement_date: string;
    weight: Money;
    height: Money;
    classification: string | null;
  }[];
  prenatal_checks: {
    measurement_date: string;
    gestational_age_weeks: number;
    classification: string;
  }[];
}

export type RedemptionStage = "ordered" | "shipped" | "received" | "distributed";

export interface DonorRedemption {
  order_id: string;
  ordered_at: string;
  vendor_name: string | null;
  stage: RedemptionStage;
  order_total: Money;
  contributed: Money;
  share: Money;
  distributed_value: Money;
  received_at: string | null;
  distributed_at: string | null;
  items_complete: boolean | null;
  items: {
    product_name: string;
    unit: string | null;
    quantity: Money;
    distributed_quantity: Money;
  }[];
  funded_by: {
    donation_id: string;
    donated_at: string;
    donation_amount: Money;
    amount: Money;
    status: "reserved" | "spent";
  }[];
}

export interface DonorImpactFamilyDetail extends DonorImpactFamily {
  family_size: number | null;
  fies_history: DonorFamilyFies[];
  children_detail: DonorImpactChild[];
  redemptions: DonorRedemption[];
}

function periodParams(start: string, end: string) {
  const params = new URLSearchParams();
  if (start) params.set("start_date", start);
  if (end) params.set("end_date", end);
  return params;
}

export function useImpactDashboard(start = "", end = "") {
  const { user } = useAuth();
  const params = periodParams(start, end);
  return useSWR<ImpactDashboardReport>(
    user ? ["impact-dashboard", user.id, start, end] : null,
    () => apiFetch(`/reports/impact-dashboard?${params}`, { cache: "no-store" }),
    { refreshInterval: 60000, revalidateOnFocus: true, keepPreviousData: false }
  );
}

/** Families funded by the donor's own donations created in the period. */
export function useDonorImpactFamilies(start = "", end = "", enabled = true) {
  const { user } = useAuth();
  const params = periodParams(start, end);
  return useSWR<DonorImpactFamily[]>(
    user && enabled ? ["donor-impact-families", user.id, start, end] : null,
    () => apiFetch(`/reports/impact-dashboard/families?${params}`, { cache: "no-store" }),
    { refreshInterval: 60000, revalidateOnFocus: true, keepPreviousData: false }
  );
}

export function useDonorImpactFamily(familyId: string | undefined, start = "", end = "") {
  const { user } = useAuth();
  const params = periodParams(start, end);
  return useSWR<DonorImpactFamilyDetail>(
    user && familyId ? ["donor-impact-family", user.id, familyId, start, end] : null,
    () =>
      apiFetch(`/reports/impact-dashboard/families/${encodeURIComponent(familyId!)}?${params}`, {
        cache: "no-store",
      }),
    { revalidateOnFocus: true, keepPreviousData: false }
  );
}
