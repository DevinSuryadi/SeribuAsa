import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
import NotFound from "./pages/NotFound";
import { Toaster } from "sonner";
import Index from "./pages/Index";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import Privasi from "./pages/Privasi";
import Syarat from "./pages/Syarat";
import Kontak from "./pages/Kontak";
import LupaSandi from "./pages/auth/LupaSandi";
import ResetPassword from "./pages/auth/ResetPassword";
import Onboarding from "./pages/auth/Onboarding";
import ProtectedRoute from "./components/ProtectedRoute";
import DonorDashboard from "./pages/dashboard/DonorDashboard";
import BeneficiaryDashboard from "./pages/dashboard/BeneficiaryDashboard";
import DonorRiwayat from "./pages/dashboard/DonorRiwayat";
import Profile from "./pages/dashboard/Profile";
import VendorDashboard from "./pages/dashboard/VendorDashboard";
import AdminImpact from "./pages/dashboard/admin/AdminImpact";
import AdminDashboard from "./pages/dashboard/AdminDashboard";
import AdminUsersPage from "./pages/dashboard/admin/AdminUsersPage";
import AdminProductsPage from "./pages/dashboard/admin/AdminProductsPage";
import AdminBeneficiariesPage from "./pages/dashboard/admin/AdminBeneficiariesPage";
import AdminDonationsPage from "./pages/dashboard/admin/AdminDonationsPage";
import AdminOrdersPage from "./pages/dashboard/admin/AdminOrdersPage";
import AdminVouchersPage from "./pages/dashboard/admin/AdminVouchersPage";
import AdminReportsPage from "./pages/dashboard/admin/AdminReportsPage";
import AdminFacilityAllocations from "./pages/dashboard/admin/AdminFacilityAllocations";
import AdminFacilities from "./pages/dashboard/admin/AdminFacilities";
import DonationCheckout from "./pages/donation/DonationCheckout";
import CreateDonation from "./pages/donation/CreateDonation";
import DonationSuccess from "./pages/donation/DonationSuccess";
import { useAuth } from "./contexts/AuthContext";
import ScrollToTop from "./components/ScrollToTop";
// 1) Di dekat import lazy lainnya (di bawah baris KelolaProduk):

// 2) Di dalam <Routes>, di bawah route "/dashboard/kelola-produk":

// Heavy pages → lazy-loaded
const Donasi = lazy(() => import("./pages/Donasi"));
const Tentang = lazy(() => import("./pages/Tentang"));
const Dampak = lazy(() => import("./pages/Dampak"));
const MitraKami = lazy(() => import("./pages/landing/MitraKami"));
const DonorDampak = lazy(() => import("./pages/dashboard/DonorDampak"));
const DonorFamilyImpact = lazy(() => import("./pages/dashboard/DonorFamilyImpact"));
const PemantauanGizi = lazy(() => import("./pages/dashboard/PemantauanGizi"));
const KatalogPangan = lazy(() => import("./pages/dashboard/KatalogPangan"));
const DonorLangganan = lazy(() => import("./pages/dashboard/DonorLangganan"));
const KelolaProduk = lazy(() => import("./pages/dashboard/KelolaProduk"));
const VendorSettlement = lazy(() => import("./pages/dashboard/VendorSettlement"));
const SurveiFIES = lazy(() => import("./pages/dashboard/SurveiFIES"));
const DompetNutrisi = lazy(() => import("./pages/dashboard/DompetNutrisi"));
const RekomendasiAI = lazy(() => import("./pages/dashboard/RekomendasiAI"));
const CartManagement = lazy(() => import("./pages/dashboard/cart/CartManagement"));
// OrderHistoryPage merged into DompetNutrisi — see /dashboard/dompet-nutrisi?tab=pesanan
const OrderDetailPage = lazy(() => import("./pages/dashboard/orders/OrderDetailPage"));
const CheckoutPage = lazy(() => import("./pages/checkout/CheckoutPage"));
const CheckoutSuccess = lazy(() => import("./pages/checkout/CheckoutSuccess"));
const HealthFacilityDashboard = lazy(() => import("./pages/dashboard/HealthFacilityDashboard"));
const FacilityFamilyList = lazy(() => import("./pages/dashboard/facility/FamilyListTable"));
const FacilityFamilyDetail = lazy(() => import("./pages/dashboard/facility/FamilyDetail"));
const FacilityFamilyAssessment = lazy(() => import("./pages/dashboard/facility/FamilyAssessment"));
const FacilityCatalog = lazy(() => import("./pages/dashboard/facility/FacilityCatalog"));
const FacilityOrders = lazy(() => import("./pages/dashboard/facility/FacilityOrdersTable"));
const FacilityRedemptionHistory = lazy(() => import("./pages/dashboard/facility/FacilityRedemptionHistory"));
const FacilityDistributionHistory = lazy(() => import("./pages/dashboard/facility/FacilityDistributionHistory"));
const VendorFacilityOrders = lazy(() => import("./pages/dashboard/VendorFacilityOrders"));
const FacilityPayouts = lazy(() => import("./pages/dashboard/FacilityPayouts"));
const VendorFundAllocations = lazy(() => import("./pages/dashboard/VendorFundAllocations"));
const DetailProduk = lazy(() => import("./pages/dashboard/DetailProduk"));

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-green-600 border-t-transparent" />
    </div>
  );
}

function DashboardRedirect() {
  const { userRole, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-green-600 border-t-transparent"></div>
      </div>
    );
  }

  if (userRole === "donor") return <Navigate to="/dashboard/donor" replace />;
  if (userRole === "beneficiary") return <Navigate to="/dashboard/beneficiary" replace />;
  if (userRole === "vendor") return <Navigate to="/dashboard/vendor" replace />;
  if (userRole === "health_facility") return <Navigate to="/dashboard/health-facility" replace />;
  if (userRole === "admin") return <Navigate to="/dashboard/admin" replace />;
  if (userRole === "unassigned") return <Navigate to="/onboarding" replace />;

  return <Navigate to="/" replace />;
}

import { SWRConfig } from "swr";

function App() {
  return (
    <ErrorBoundary>
      <SWRConfig 
        value={{ 
          revalidateOnFocus: false,
          dedupingInterval: 5000,
          errorRetryCount: 3
        }}
      >
        <Toaster position="top-right" richColors />
        <ScrollToTop />
        <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public routes */}
        <Route path="/" element={<Index />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute allowedRoles={["unassigned"]}>
              <Onboarding />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donasi"
          element={
            <Suspense fallback={<PageLoader />}>
              <Donasi />
            </Suspense>
          }
        />
        <Route
          path="/tentang"
          element={
            <Suspense fallback={<PageLoader />}>
              <Tentang />
            </Suspense>
          }
        />
        <Route
          path="/dampak"
          element={
            <Suspense fallback={<PageLoader />}>
              <Dampak />
            </Suspense>
          }
        />
        <Route
          path="/mitra"
          element={
            <Suspense fallback={<PageLoader />}>
              <MitraKami />
            </Suspense>
          }
        />
        <Route path="/lupa-sandi" element={<LupaSandi />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/privasi" element={<Privasi />} />
        <Route path="/syarat" element={<Syarat />} />
        <Route path="/kontak" element={<Kontak />} />

        {/* Authenticated routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/donor"
          element={
            <ProtectedRoute allowedRoles={["donor", "admin"]}>
              <DonorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/beneficiary"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <BeneficiaryDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <HealthFacilityDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <FacilityFamilyList />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families/:familyId"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <FacilityFamilyDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families/:familyId/nutrition"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <PemantauanGizi />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families/:familyId/fies"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <SurveiFIES />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families/:familyId/assessment"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <FacilityFamilyAssessment />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/health-facility/families/:familyId/catalog"
          element={
            <ProtectedRoute allowedRoles={["health_facility"]}>
              <FacilityCatalog />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard/health-facility/catalog" element={<ProtectedRoute allowedRoles={["health_facility"]}><FacilityCatalog /></ProtectedRoute>} />
        <Route path="/dashboard/health-facility/orders" element={<ProtectedRoute allowedRoles={["health_facility"]}><FacilityOrders /></ProtectedRoute>} />
        <Route path="/dashboard/health-facility/redemptions" element={<ProtectedRoute allowedRoles={["health_facility"]}><FacilityDistributionHistory /></ProtectedRoute>} />
        <Route path="/dashboard/health-facility/families/:familyId/redemptions" element={<ProtectedRoute allowedRoles={["health_facility"]}><FacilityRedemptionHistory /></ProtectedRoute>} />
        <Route
          path="/dashboard/riwayat"
          element={
            <ProtectedRoute allowedRoles={["donor", "admin"]}>
              <DonorRiwayat />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/dampak"
          element={
            <ProtectedRoute allowedRoles={["donor", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <DonorDampak />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/dampak/keluarga/:familyId"
          element={
            <ProtectedRoute allowedRoles={["donor", "corporate_donor"]}>
              <Suspense fallback={<PageLoader />}>
                <DonorFamilyImpact />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/langganan"
          element={
            <ProtectedRoute allowedRoles={["donor", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <DonorLangganan />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/katalog"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <KatalogPangan />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/survei-fies"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <SurveiFIES />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/pemantauan-gizi"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <PemantauanGizi />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/dompet-nutrisi"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <DompetNutrisi />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/rekomendasi-ai"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <Suspense fallback={<PageLoader />}>
                <RekomendasiAI />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/penukaran-voucher"
          element={<Navigate to="/dashboard/vendor/facility-orders" replace />}
        />
        <Route
          path="/dashboard/scan-qr"
          element={<Navigate to="/dashboard/vendor/facility-orders" replace />}
        />
        <Route
          path="/dashboard/kelola-produk"
          element={
            <ProtectedRoute allowedRoles={["vendor", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <KelolaProduk />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/kelola-produk/:id"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <Suspense fallback={<PageLoader />}>
                <DetailProduk />
              </Suspense>
            </ProtectedRoute>
          }
/>
        <Route
          path="/dashboard/settlement"
          element={
            <ProtectedRoute allowedRoles={["vendor", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <VendorSettlement />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/vendor"
          element={
            <ProtectedRoute allowedRoles={["vendor", "admin"]}>
              <VendorDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard/vendor/facility-orders" element={<ProtectedRoute allowedRoles={["vendor"]}><VendorFacilityOrders /></ProtectedRoute>} />
        <Route path="/dashboard/vendor/facility-payouts" element={<ProtectedRoute allowedRoles={["vendor"]}><VendorFundAllocations /></ProtectedRoute>} />
        <Route
          path="/dashboard/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard/admin/facility-payouts" element={<ProtectedRoute allowedRoles={["admin"]}><FacilityPayouts /></ProtectedRoute>} />
        <Route path="/dashboard/admin/facility-allocations" element={<ProtectedRoute allowedRoles={["admin"]}><AdminFacilityAllocations /></ProtectedRoute>} />
        <Route path="/dashboard/admin/impact" element={<ProtectedRoute allowedRoles={["admin"]}><AdminImpact /></ProtectedRoute>} />
        <Route path="/dashboard/admin/facilities" element={<ProtectedRoute allowedRoles={["admin"]}><AdminFacilities /></ProtectedRoute>} />
        <Route
          path="/dashboard/admin/users"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/products"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminProductsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/beneficiaries"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminBeneficiariesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/donations"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDonationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/orders"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/vouchers"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminVouchersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/admin/reports"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        {/* New Cart & Voucher Dashboard Routes */}
        <Route
          path="/dashboard/cart"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <CartManagement />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Legacy /dashboard/vouchers redirects to DompetNutrisi */}
        <Route
          path="/dashboard/vouchers"
          element={<Navigate to="/dashboard/dompet-nutrisi" replace />}
        />
        {/* /dashboard/orders redirects to unified Dompet & Aktivitas page */}
        <Route
          path="/dashboard/orders"
          element={<Navigate to="/dashboard/dompet-nutrisi?tab=pesanan" replace />}
        />
        <Route
          path="/dashboard/orders/:orderId"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <OrderDetailPage />
              </Suspense>
            </ProtectedRoute>
          }
        />

        {/* Checkout Routes */}
        <Route
          path="/checkout"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <CheckoutPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/success/:orderId"
          element={
            <ProtectedRoute allowedRoles={["beneficiary", "admin"]}>
              <Suspense fallback={<PageLoader />}>
                <CheckoutSuccess />
              </Suspense>
            </ProtectedRoute>
          }
        />

        {/* Donation flow routes */}
        <Route
          path="/donation/checkout"
          element={
            <ProtectedRoute>
              <DonationCheckout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donation/create"
          element={
            <ProtectedRoute allowedRoles={["donor", "admin", "corporate_donor"]}>
              <CreateDonation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donation/success"
          element={
            <ProtectedRoute>
              <DonationSuccess />
            </ProtectedRoute>
          }
        />

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
        </Suspense>
      </SWRConfig>
    </ErrorBoundary>
  );
}

export default App;
