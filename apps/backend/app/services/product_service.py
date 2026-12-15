"""
Product Service
Business logic for category and product management
"""
from sqlalchemy import case
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload
from typing import Optional, List
from uuid import UUID
import logging

from app.models.nutrition import AuditLog
from app.models.product import Category, Product, Order
from app.models.user import VendorProfile
from app.schemas.product import CategoryCreate, ProductAuditAction, ProductCreate, ProductUpdate, ProductQueryParams
from app.services.regions import valid_area

logger = logging.getLogger(__name__)


class ProductService:
    @staticmethod
    def _commit_product_change(
        db: Session, product: Product, vendor_id: str | UUID, action: ProductAuditAction,
    ) -> None:
        actor_id = UUID(str(vendor_id))
        try:
            db.flush()
            db.add(AuditLog(
                user_id=actor_id,
                action=action,
                entity_type="product",
                entity_id=product.id,
            ))
            db.commit()
        except SQLAlchemyError:
            db.rollback()
            raise

    @staticmethod
    def get_product_history(db: Session, product_id: UUID) -> list[AuditLog]:
        return (
            db.query(AuditLog)
            .filter(
                AuditLog.entity_type == "product",
                AuditLog.entity_id == product_id,
                AuditLog.action.in_(("CREATE", "UPDATE", "DELETE")),
            )
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .all()
        )

    @staticmethod
    def get_categories(db: Session) -> List[Category]:
        return db.query(Category).filter(
            Category.is_active
        ).order_by(Category.display_order).all()

    @staticmethod
    def create_category(db: Session, data: CategoryCreate) -> Category:
        category = Category(
            name=data.name,
            slug=data.slug or data.name.lower().replace(" ", "-"),
            description=data.description,
            icon_url=data.icon_url,
            display_order=data.display_order,
        )
        db.add(category)
        db.commit()
        db.refresh(category)
        return category

    @staticmethod
    def get_products(
        db: Session,
        params: ProductQueryParams,
        include_unapproved: bool = False,
    ) -> List[Product]:
        query = db.query(Product).filter(Product.is_active).options(
            joinedload(Product.category),
            joinedload(Product.vendor_profile),
        )
        if not include_unapproved:
            query = query.join(Product.vendor_profile).filter(
                Product.approval_status == "approved",
                VendorProfile.approval_status == "approved",
                VendorProfile.settlement_status == "active",
                VendorProfile.is_active.is_(True),
            )

        if params.category_id:
            query = query.filter(Product.category_id == params.category_id)
        if params.vendor_id:
            query = query.filter(Product.vendor_id == params.vendor_id)
        if params.service_regency_code:
            query = query.filter(Product.service_regency_code == params.service_regency_code)
        if params.vendor_regency_code:
            query = query.filter(Product.vendor_profile.has(VendorProfile.regency_code == params.vendor_regency_code))
        if params.search:
            query = query.filter(Product.name.ilike(f"%{params.search}%"))
        if params.min_price is not None:
            query = query.filter(Product.price >= params.min_price)
        if params.max_price is not None:
            query = query.filter(Product.price <= params.max_price)
        if params.in_stock_only:
            query = query.filter(Product.stock_quantity > 0)

        return (
            query.order_by(
                case((Product.stock_quantity > 0, 0), else_=1),
                Product.created_at.desc(),
            )
            .offset((params.page - 1) * params.page_size)
            .limit(params.page_size)
            .all()
        )

    @staticmethod
    def get_products_count(
        db: Session,
        params: ProductQueryParams,
        include_unapproved: bool = False,
    ) -> int:
        query = db.query(Product).filter(Product.is_active)
        if not include_unapproved:
            query = query.join(Product.vendor_profile).filter(
                Product.approval_status == "approved",
                VendorProfile.approval_status == "approved",
                VendorProfile.settlement_status == "active",
                VendorProfile.is_active.is_(True),
            )

        if params.category_id:
            query = query.filter(Product.category_id == params.category_id)
        if params.vendor_id:
            query = query.filter(Product.vendor_id == params.vendor_id)
        if params.service_regency_code:
            query = query.filter(Product.service_regency_code == params.service_regency_code)
        if params.vendor_regency_code:
            query = query.filter(Product.vendor_profile.has(VendorProfile.regency_code == params.vendor_regency_code))
        if params.search:
            query = query.filter(Product.name.ilike(f"%{params.search}%"))
        if params.min_price is not None:
            query = query.filter(Product.price >= params.min_price)
        if params.max_price is not None:
            query = query.filter(Product.price <= params.max_price)
        if params.in_stock_only:
            query = query.filter(Product.stock_quantity > 0)

        return query.count()

    @staticmethod
    def get_product_by_id(
        db: Session,
        product_id: str,
        include_unapproved: bool = False,
    ) -> Optional[Product]:
        query = db.query(Product).filter(
            Product.id == product_id,
            Product.is_active
        ).options(
            joinedload(Product.category),
            joinedload(Product.vendor_profile),
        )
        if not include_unapproved:
            query = query.join(Product.vendor_profile).filter(
                Product.approval_status == "approved",
                VendorProfile.approval_status == "approved",
                VendorProfile.settlement_status == "active",
                VendorProfile.is_active.is_(True),
            )
        return query.first()

    @staticmethod
    def create_product(db: Session, vendor_id: str, data: ProductCreate) -> Product:
        if not valid_area(data.service_province_code, data.service_regency_code):
            raise ValueError("Kota/kabupaten tidak sesuai dengan provinsi")
        product = Product(
            vendor_id=vendor_id,
            category_id=data.category_id,
            name=data.name,
            description=data.description,
            price=data.price,
            voucher_price=data.voucher_price,
            stock_quantity=data.stock_quantity,
            unit=data.unit,
            images=data.images or [],
            service_province_code=data.service_province_code,
            service_regency_code=data.service_regency_code,
            approval_status="pending",
        )
        db.add(product)
        ProductService._commit_product_change(db, product, vendor_id, "CREATE")
        db.refresh(product)
        logger.info(f"Product created: {product.id} by vendor {vendor_id}")
        return product

    @staticmethod
    def update_product(db: Session, product_id: str, vendor_id: str, data: ProductUpdate) -> Optional[Product]:
        product = db.query(Product).filter(
            Product.id == product_id,
            Product.vendor_id == vendor_id,
            Product.is_active
        ).with_for_update().first()

        if not product:
            return None

        update_data = data.model_dump(exclude_unset=True)
        province_code = update_data.get("service_province_code", product.service_province_code)
        regency_code = update_data.get("service_regency_code", product.service_regency_code)
        if not valid_area(province_code, regency_code):
            raise ValueError("Kota/kabupaten tidak sesuai dengan provinsi")
        for key, value in update_data.items():
            setattr(product, key, value)
            
        product.approval_status = "pending"

        ProductService._commit_product_change(db, product, vendor_id, "UPDATE")
        db.refresh(product)
        logger.info(f"Product updated: {product.id}")
        return product

    @staticmethod
    def delete_product(db: Session, product_id: str, vendor_id: str) -> bool:
        product = db.query(Product).filter(
            Product.id == product_id,
            Product.vendor_id == vendor_id,
            Product.is_active
        ).with_for_update().first()

        if not product:
            return False

        has_active_orders = db.query(Order).join(
            Order.items
        ).filter(
            Order.items.any(product_id=product_id),
            Order.status.in_(["pending", "processing", "shipped"])
        ).first()

        if has_active_orders:
            raise ValueError("Cannot delete product with active orders")

        product.is_active = False
        ProductService._commit_product_change(db, product, vendor_id, "DELETE")
        logger.info(f"Product soft-deleted: {product_id}")
        return True
