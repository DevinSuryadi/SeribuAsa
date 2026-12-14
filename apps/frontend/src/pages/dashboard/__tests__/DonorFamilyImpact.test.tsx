import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import DonorFamilyImpact from "../DonorFamilyImpact";
import { ApiError } from "@/services/api";
import { useDonorImpactFamily, type DonorImpactFamilyDetail } from "@/services/impact-dashboard";

vi.mock("@/components/dashboard/DashboardLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/services/impact-dashboard", () => ({ useDonorImpactFamily: vi.fn() }));
// Charts need real layout sizes that jsdom does not provide.
vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  };
});

const detail: DonorImpactFamilyDetail = {
  id: "fam-1",
  display_name: "Keluarga Siti A.",
  facility_name: "Puskesmas Melati",
  regency_name: "Kota Jambi",
  stage: "delivered",
  latest_fies: { score: 4, classification: "moderate", survey_date: "2026-11-01T00:00:00Z" },
  children: 1,
  unborn_children: 1,
  family_size: 4,
  contribution: {
    contributed: "50000",
    reserved: "0",
    spent: "50000",
    distributed: "25000",
    orders: 1,
    distributions: 1,
    last_distributed_at: "2026-11-08T03:00:00Z",
  },
  fies_history: [
    { score: 7, classification: "severe", survey_date: "2026-09-01T00:00:00Z" },
    { score: 4, classification: "moderate", survey_date: "2026-11-01T00:00:00Z" },
  ],
  children_detail: [
    {
      id: "child-1",
      display_name: "Ani L.",
      status: "born",
      gender: "female",
      age_months: 18,
      gestational_age_weeks: null,
      latest_classification: "normal",
      latest_checked_at: "2026-11-02",
      measurements: [
        {
          measurement_date: "2026-09-02",
          weight: "7.10",
          height: "68.0",
          classification: "moderate_malnourished",
        },
        {
          measurement_date: "2026-11-02",
          weight: "8.00",
          height: "71.5",
          classification: "normal",
        },
      ],
      prenatal_checks: [],
    },
    {
      id: "child-2",
      display_name: "Calon bayi",
      status: "unborn",
      gender: null,
      age_months: null,
      gestational_age_weeks: 25,
      latest_classification: "kek_risk",
      latest_checked_at: "2026-11-10",
      measurements: [],
      prenatal_checks: [
        { measurement_date: "2026-11-10", gestational_age_weeks: 23, classification: "kek_risk" },
      ],
    },
  ],
  redemptions: [
    {
      order_id: "order-1",
      ordered_at: "2026-11-05T03:00:00Z",
      vendor_name: "Toko Sehat",
      stage: "distributed",
      order_total: "100000",
      contributed: "50000",
      share: "0.5",
      distributed_value: "25000",
      received_at: "2026-11-07T03:00:00Z",
      distributed_at: "2026-11-08T03:00:00Z",
      items_complete: false,
      items: [{ product_name: "Telur ayam", unit: "kg", quantity: "4", distributed_quantity: "2" }],
      funded_by: [
        {
          donation_id: "don-1",
          donated_at: "2026-11-03T03:00:00Z",
          donation_amount: "50000",
          amount: "50000",
          status: "spent",
        },
      ],
    },
  ],
};

function renderPage(state: object, url = "/dashboard/dampak/keluarga/fam-1") {
  const mutate = vi.fn();
  vi.mocked(useDonorImpactFamily).mockReturnValue({
    data: detail,
    mutate,
    ...state,
  } as unknown as ReturnType<typeof useDonorImpactFamily>);
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/dashboard/dampak/keluarga/:familyId" element={<DonorFamilyImpact />} />
      </Routes>
    </MemoryRouter>
  );
  return mutate;
}

describe("Donor family impact", () => {
  it("shows food insecurity, children growth and the donor's redemptions", () => {
    renderPage({}, "/dashboard/dampak/keluarga/fam-1?start=2026-11-01");
    expect(useDonorImpactFamily).toHaveBeenLastCalledWith("fam-1", "2026-11-01", "");
    expect(screen.getByRole("heading", { name: "Keluarga Siti A." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Kembali/ })).toHaveAttribute(
      "href",
      "/dashboard/dampak?start=2026-11-01"
    );
    expect(screen.getByText("Kerawanan pangan sedang")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Riwayat survei rawan pangan")).getAllByRole("listitem")
    ).toHaveLength(2);

    const children = screen.getByLabelText("Daftar anak");
    expect(within(children).getByText("Gizi baik")).toBeInTheDocument();
    expect(within(children).getByText("Dalam kandungan · 25 minggu")).toBeInTheDocument();
    expect(screen.getByLabelText("Grafik berat dan tinggi badan Ani L.")).toBeInTheDocument();
    fireEvent.click(within(children).getByRole("button", { name: /Calon bayi/ }));
    expect(screen.getByLabelText("Riwayat pemeriksaan kehamilan")).toHaveTextContent("Risiko KEK");

    expect(screen.getByText(/Telur ayam · 4 kg/)).toBeInTheDocument();
    expect(screen.getByText("2 diserahkan")).toBeInTheDocument();
    expect(
      screen.getByText(/Bagian Anda Rp\s?50\.000 dari Rp\s?100\.000 \(50%\)/)
    ).toBeInTheDocument();
  });

  it("explains when the family was not funded by this donor", () => {
    renderPage({ data: undefined, error: new ApiError("Not found", 404, "/x", {}) });
    expect(screen.getByRole("alert")).toHaveTextContent("tidak dibiayai oleh donasi Anda");
    expect(screen.queryByText("Coba lagi")).not.toBeInTheDocument();
  });

  it("offers retry for other failures", () => {
    const mutate = renderPage({ data: undefined, error: new Error("offline") });
    fireEvent.click(screen.getByText("Coba lagi"));
    expect(mutate).toHaveBeenCalled();
  });
});
