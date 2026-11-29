import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ImpactDashboard from "../ImpactDashboard";
import { useDonorImpactFamilies, useImpactDashboard } from "@/services/impact-dashboard";

vi.mock("@/services/impact-dashboard", () => ({
  useImpactDashboard: vi.fn(),
  useDonorImpactFamilies: vi.fn(),
}));

const family = {
  id: "fam-1",
  display_name: "Keluarga Siti A.",
  facility_name: "Puskesmas Melati",
  regency_name: "Kota Jambi",
  stage: "delivered",
  latest_fies: { score: 4, classification: "moderate", survey_date: "2026-11-01T00:00:00Z" },
  children: 1,
  unborn_children: 1,
  contribution: {
    contributed: "50000",
    reserved: "0",
    spent: "50000",
    distributed: "25000",
    orders: 1,
    distributions: 1,
    last_distributed_at: "2026-11-08T03:00:00Z",
  },
};

function mockFamilies(state: object) {
  vi.mocked(useDonorImpactFamilies).mockReturnValue({
    data: [family],
    mutate: vi.fn(),
    ...state,
  } as unknown as ReturnType<typeof useDonorImpactFamilies>);
}

const report = {
  scope: "personal",
  period: { start_date: null, end_date: "2026-02-01" },
  generated_at: "2026-02-01T12:00:00Z",
  summary: {
    received: "100",
    pooled_received: "100",
    legacy_received: "0",
    reserved: "0",
    spent: "100",
    available: "0",
    distributed: "50",
    donations: 1,
    families: 1,
    facilities: 1,
    distributions: 1,
  },
  trend: [],
  regions: [],
  recent_donations: [],
};

function setup(state: object, props = {}, url = "/dashboard/dampak", familiesState = {}) {
  const mutate = vi.fn();
  vi.mocked(useImpactDashboard).mockReturnValue({
    data: report,
    mutate,
    ...state,
  } as unknown as ReturnType<typeof useImpactDashboard>);
  mockFamilies(familiesState);
  render(
    <MemoryRouter initialEntries={[url]}>
      <ImpactDashboard {...props} />
    </MemoryRouter>
  );
  return mutate;
}

const platformReport = { ...report, scope: "platform" };

describe("Impact dashboard", () => {
  it("provides loading and retry states", () => {
    setup({ data: undefined, isLoading: true });
    expect(screen.getByRole("status")).toHaveTextContent("Memuat dampak");
  });
  it("retries failed requests without displaying stale figures", () => {
    const mutate = setup({ error: new Error("offline") });
    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat");
    expect(screen.queryByText("Keluarga terjangkau")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Coba lagi"));
    expect(mutate).toHaveBeenCalled();
  });
  it("shows empty delivery states and explains shared attribution to admins", () => {
    setup({ data: platformReport }, { admin: true });
    expect(screen.getByText("Belum ada penyerahan ke keluarga yang tercatat.")).toBeInTheDocument();
    expect(screen.getByText(/keluarga yang dibiayai bersama/i)).toBeInTheDocument();
    expect(screen.queryByText(/45.5/)).not.toBeInTheDocument();
  });
  it("shows donors only their funded families instead of platform sections", () => {
    setup({});
    expect(screen.getByText("Keluarga dibantu")).toBeInTheDocument();
    expect(screen.getByText("Donasi berhasil")).toBeInTheDocument();
    expect(screen.getAllByText("Diserahkan ke keluarga").length).toBeGreaterThan(0);
    expect(screen.queryByText("Faskes menyalurkan")).not.toBeInTheDocument();
    expect(screen.queryByText(/per kabupaten\/kota/)).not.toBeInTheDocument();
    const card = screen.getByRole("link", { name: /Keluarga Siti A\./ });
    expect(card).toHaveAttribute("href", "/dashboard/dampak/keluarga/fam-1");
    expect(card).toHaveTextContent("Rawan sedang");
    expect(card).toHaveTextContent("Bantuan diterima");
    expect(card).toHaveTextContent("+ 1 dalam kandungan");
  });
  it("explains when a donation has not funded any family yet", () => {
    setup({}, {}, "/dashboard/dampak", { data: [] });
    expect(
      screen.getByText("Donasi Anda belum dipakai untuk pesanan keluarga.")
    ).toBeInTheDocument();
  });
  it("lists only new-flow donations in the donor's donation trail", () => {
    const donation = { created_at: "2026-11-03T03:00:00Z", reserved: "0", spent: "50000" };
    setup({
      data: {
        ...report,
        recent_donations: [
          { ...donation, id: "pooled-1", amount: "50000", flow: "pooled", families: 1 },
          { ...donation, id: "legacy-1", amount: "40000", flow: "legacy_wallet" },
        ],
      },
    });
    expect(screen.getByRole("table").querySelectorAll("tbody tr")).toHaveLength(1);
    expect(screen.queryByText(/Alur lama/)).not.toBeInTheDocument();
    expect(screen.queryByText(/40\.000/)).not.toBeInTheDocument();
  });
  it("keeps the selected period when opening a family", () => {
    setup({}, {}, "/dashboard/dampak?start=2026-11-01&end=2026-11-30");
    expect(useImpactDashboard).toHaveBeenLastCalledWith("2026-11-01", "2026-11-30");
    expect(useDonorImpactFamilies).toHaveBeenLastCalledWith("2026-11-01", "2026-11-30");
    expect(screen.getByRole("link", { name: /Keluarga Siti A\./ })).toHaveAttribute(
      "href",
      "/dashboard/dampak/keluarga/fam-1?start=2026-11-01&end=2026-11-30"
    );
  });
  it("validates dates and applies a valid donation cohort", () => {
    setup({});
    fireEvent.change(screen.getByLabelText("Donasi sejak"), { target: { value: "2026-02-02" } });
    fireEvent.change(screen.getByLabelText("Sampai tanggal"), { target: { value: "2026-02-01" } });
    expect(screen.getByRole("button", { name: "Terapkan" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Sampai tanggal"), { target: { value: "2026-02-03" } });
    fireEvent.click(screen.getByRole("button", { name: "Terapkan" }));
    expect(useImpactDashboard).toHaveBeenLastCalledWith("2026-02-02", "2026-02-03");
  });
  it("links the admin overview to the protected impact page", () => {
    setup({}, { compact: true, admin: true });
    expect(screen.getByRole("link", { name: /Lihat dampak lengkap/ })).toHaveAttribute(
      "href",
      "/dashboard/admin/impact"
    );
    expect(screen.queryByLabelText("Donasi sejak")).not.toBeInTheDocument();
  });
});
