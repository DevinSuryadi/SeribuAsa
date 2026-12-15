import { useEffect, useState, type MouseEvent } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiFetch, ApiError } from "@/services/api";
import { deleteProduct } from "@/services/products";
import type { VendorProduct } from "@/types/vendor";
import { formatIDR } from "@/lib/format";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { ProductImageTile } from "@/components/product/ProductImageTile";
import { productApprovalConfig } from "@/lib/status-config";
import { Trash2 } from "lucide-react";

const statusTone: Record<string, string> = {
  approved: "text-emerald-700",
  pending: "text-amber-700",
  rejected: "text-red-600",
};

export default function DetailProduk() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState<VendorProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let aktif = true;

    async function loadProduct() {
      if (!id) return;

      setLoading(true);
      setError(null);

      try {
        const res = await apiFetch(`/products/${id}`, { cache: "no-store" });
        if (!aktif) return;
        const data = res?.data || res;
        setProduct({
          ...data,
          price: Number(data.price),
          voucher_price: Number(data.voucher_price),
          stock: Number(data.stock ?? data.stock_quantity ?? 0),
        });
      } catch (err) {
        if (!aktif) return;
        if (err instanceof ApiError && err.status === 404) {
          setProduct(null); 
        } else {
          setError("Gagal memuat data produk.");
        }
      } finally {
        if (aktif) setLoading(false);
      }
    }

    loadProduct();

    return () => { aktif = false; };
  }, [id, retryKey]);

  async function handleDelete() {
    if (!id) return;

    setDeleting(true);

    try {
      await deleteProduct(id);
      toast.success("Produk berhasil dihapus");
      setConfirmOpen(false);
      navigate("/dashboard/kelola-produk");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus produk");
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  function renderIsi() {
    if (loading) {
      return (
        <div className="grid gap-6 rounded-[20px] bg-white p-5 shadow-[2px_4px_12px_rgba(0,0,0,0.06)] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Skeleton className="aspect-[3/2] w-full rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-[2px_4px_12px_rgba(0,0,0,0.06)]">
          <p className="text-slate-700">{error}</p>
          <Button variant="outline" className="mt-4 rounded-full" onClick={() => setRetryKey((k) => k + 1)}>
            Coba lagi
          </Button>
        </div>
      );
    }

    if (!product) {
      return (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-[2px_4px_12px_rgba(0,0,0,0.06)]">
          <p className="text-slate-500">Data tidak ditemukan.</p>
          <Button variant="outline" className="mt-4 rounded-full" onClick={() => navigate("/dashboard/kelola-produk")}>
            Kembali ke daftar produk
          </Button>
        </div>
      );
    }

    return (
      <article className="grid gap-6 rounded-[20px] bg-white p-3 shadow-[2px_4px_12px_rgba(0,0,0,0.06)] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ProductImageTile images={product.images} name={product.name} categoryName={product.category_name} />

        <div className="flex flex-col px-2 pb-2 md:px-0 md:py-4 md:pr-4">
          <p className={`text-xs font-medium ${statusTone[product.approval_status] || statusTone.pending}`}>
            {(productApprovalConfig[product.approval_status as keyof typeof productApprovalConfig]
              || productApprovalConfig.pending).label}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{product.name}</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {product.category_name || "Tanpa kategori"} · {product.service_regency_name || "Wilayah belum diisi"}
          </p>
          <p className="mt-3 text-sm text-slate-600">{product.description || "Tidak ada deskripsi."}</p>

          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Harga</dt>
              <dd className="text-slate-900">{formatIDR(product.price)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Harga voucher</dt>
              <dd className="font-semibold text-slate-900">{formatIDR(product.voucher_price)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Stok</dt>
              <dd className="text-slate-900">{product.stock} {product.unit}</dd>
            </div>
          </dl>

          <div className="mt-auto flex items-center gap-2 pt-5">
            <Button variant="outline" className="rounded-full" onClick={() => navigate("/dashboard/kelola-produk")}>
              Kembali
            </Button>
            <Button
              variant="ghost"
              className="rounded-full text-slate-600 hover:bg-red-50 hover:text-red-600"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Hapus
            </Button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <DashboardLayout title="Detail Produk" subtitle="Lihat informasi lengkap produk dan kelola produk ini.">
      {renderIsi()}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus produk ini?</AlertDialogTitle>
            <AlertDialogDescription>
              "{product?.name}" akan dihapus dan tidak bisa dikembalikan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e: MouseEvent<HTMLButtonElement>) => { e.preventDefault(); handleDelete(); }}
            >
              {deleting ? "Menghapus..." : "Ya, hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
