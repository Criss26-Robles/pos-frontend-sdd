// ─── Product ───────────────────────────────────────────────────────────────

export interface Product {
  id: string;
  barcode: string;
  name: string;
  category: string;
  price: number;          // unit price in minor currency units (e.g. cents)
  taxRate: number;        // e.g. 0.08 for 8%
  taxExempt: boolean;
  stockAvailable: boolean;
  updatedAt: string;      // ISO 8601 — used for sync conflict resolution
}

// ─── Cart ──────────────────────────────────────────────────────────────────

export type DiscountType = 'percentage' | 'fixed';

export interface Discount {
  type: DiscountType;
  value: number;          // percentage: 0–100; fixed: amount in minor units
}

export interface CartItem {
  id: string;             // uuid — stable across quantity changes
  product: Product;
  quantity: number;       // always >= 1
  discount: Discount | null;
}

export interface Cart {
  id: string;             // uuid — new per customer session
  items: CartItem[];
  cartDiscount: Discount | null;   // cart-wide percentage discount
  createdAt: string;
  updatedAt: string;
}

// ─── Totals (derived, never stored) ────────────────────────────────────────

export interface CartTotals {
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscountAmount: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
}

// ─── Checkout & Receipt ────────────────────────────────────────────────────

export type PaymentMethod = 'cash' | 'credit_card' | 'debit_card' | 'mobile';

export interface Payment {
  method: PaymentMethod;
  amountTendered: number;   // for cash; equals total for card/mobile
  changeGiven: number;      // 0 for non-cash
}

export interface ReceiptLineItem {
  productName: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  discount: Discount | null;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;        // post-discount, post-tax
}

export interface Receipt {
  id: string;
  transactionDate: string;  // ISO 8601
  items: ReceiptLineItem[];
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscountAmount: number;
  taxTotal: number;
  total: number;
  payment: Payment;
}

// ─── Offline / Sync ────────────────────────────────────────────────────────

export type SyncStatus = 'pending' | 'synced' | 'failed';

export interface PendingTransaction {
  id: string;
  receipt: Receipt;
  syncStatus: SyncStatus;
  createdAt: string;
  lastAttemptAt: string | null;
}

// ─── Errors ────────────────────────────────────────────────────────────────

export type ScannerError = 'camera_denied' | 'camera_unavailable' | 'decode_failed';

export interface AppError {
  code: string;
  message: string;
  context?: Record<string, unknown>;
}

// ─── Validation ────────────────────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  error?: string;
}
