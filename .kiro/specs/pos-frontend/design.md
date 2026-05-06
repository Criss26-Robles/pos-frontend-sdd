# Design Document: POS Frontend

## Overview

The POS Frontend is a React/TypeScript single-page application (SPA) that runs in a cashier's browser. It provides a complete point-of-sale workflow: product discovery (search by name, category, or barcode), cart management, discount and tax calculation, multi-method checkout, receipt generation, and full offline operation backed by IndexedDB.

The application is designed for reliability in a retail environment where network connectivity may be intermittent. All core workflows — scanning, cart management, discounting, tax calculation, and checkout — must function without a network connection. A background sync service reconciles offline transactions with the remote backend when connectivity is restored.

### Key Design Goals

- **Offline-first**: Core workflows never block on network availability.
- **Real-time feedback**: Cart totals, discounts, and taxes update within 100ms of any change.
- **Session resilience**: Cart state survives page reloads and browser restarts.
- **Separation of concerns**: UI components are decoupled from business logic and storage.
- **Testability**: Pure calculation functions are isolated and property-testable.

---

## Architecture

The application follows a layered architecture:

```
┌─────────────────────────────────────────────────────────┐
│                     React UI Layer                       │
│  (Pages, Feature Components, Shared UI Components)       │
└────────────────────────┬────────────────────────────────┘
                         │ hooks / context
┌────────────────────────▼────────────────────────────────┐
│                  State Management Layer                   │
│  (Zustand stores: cartStore, sessionStore, uiStore)      │
└────────────────────────┬────────────────────────────────┘
                         │ service calls
┌────────────────────────▼────────────────────────────────┐
│                    Service Layer                          │
│  ProductService │ CartService │ CheckoutService          │
│  ReceiptService │ SyncService │ BarcodeService           │
└──────┬──────────────────────────────────────┬───────────┘
       │ remote API (fetch)                   │ local storage
┌──────▼──────────┐                  ┌────────▼────────────┐
│  Remote Backend │                  │  IndexedDB          │
│  (REST API)     │                  │  (Offline_Store)    │
└─────────────────┘                  └─────────────────────┘
```

### Technology Stack

| Concern | Choice | Rationale |
|---|---|---|
| UI framework | React 18 + TypeScript | Required by spec; concurrent features aid responsiveness |
| State management | Zustand | Lightweight, no boilerplate, easy to persist slices |
| Offline storage | IndexedDB via `idb` library | Structured storage, async API, large capacity |
| Barcode scanning | `@zxing/browser` | Well-maintained, supports common 1D/2D formats in-browser |
| Build tool | Vite | Fast HMR, native ESM, TypeScript support |
| Testing | Vitest + React Testing Library + `fast-check` | Vitest for unit/component tests; fast-check for PBT |
| Styling | CSS Modules + Tailwind CSS | Scoped styles with utility classes for rapid UI |
| HTTP client | `fetch` with a thin wrapper | No extra dependency; interceptors for offline detection |

---

## Components and Interfaces

### Component Hierarchy

```
App
├── NetworkStatusBanner          # offline indicator (Req 11.4)
├── ErrorBoundary                # unhandled error catch (Req 12.4)
└── POSLayout
    ├── ProductPanel
    │   ├── CategoryFilter        # Req 2
    │   ├── SearchBar             # Req 1
    │   ├── BarcodeInput          # Req 3
    │   ├── CameraScanner         # Req 4
    │   └── ProductList           # Req 1, 2
    ├── CartPanel
    │   ├── CartItemList          # Req 5
    │   │   └── CartItemRow       # quantity controls, discount badge
    │   ├── DiscountControls      # Req 7
    │   ├── CartSummary           # Req 6 — subtotal, discount, tax, total
    │   └── CartActions           # clear cart, proceed to checkout
    └── CheckoutModal             # Req 9
        ├── PaymentMethodSelector
        ├── CashTenderInput       # cash only
        └── ReceiptView           # Req 10
```

### Key Component Interfaces

```typescript
// ProductList
interface ProductListProps {
  products: Product[];
  onAddToCart: (product: Product) => void;
  isLoading: boolean;
}

// CartItemRow
interface CartItemRowProps {
  item: CartItem;
  onQuantityChange: (itemId: string, delta: number) => void;
  onRemove: (itemId: string) => void;
  onDiscountChange: (itemId: string, discount: Discount | null) => void;
}

// CartSummary
interface CartSummaryProps {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
}

// CheckoutModal
interface CheckoutModalProps {
  cart: Cart;
  onComplete: (receipt: Receipt) => void;
  onCancel: () => void;
}

// CameraScanner
interface CameraScannerProps {
  onScan: (barcode: string) => void;
  onError: (error: ScannerError) => void;
  active: boolean;
}
```

---

## Data Models

### Core Domain Types

```typescript
// ─── Product ───────────────────────────────────────────────────────────────

interface Product {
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

type DiscountType = 'percentage' | 'fixed';

interface Discount {
  type: DiscountType;
  value: number;          // percentage: 0–100; fixed: amount in minor units
}

interface CartItem {
  id: string;             // uuid — stable across quantity changes
  product: Product;
  quantity: number;       // always >= 1
  discount: Discount | null;
}

interface Cart {
  id: string;             // uuid — new per customer session
  items: CartItem[];
  cartDiscount: Discount | null;   // cart-wide percentage discount
  createdAt: string;
  updatedAt: string;
}

// ─── Totals (derived, never stored) ────────────────────────────────────────

interface CartTotals {
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscountAmount: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
}

// ─── Checkout & Receipt ────────────────────────────────────────────────────

type PaymentMethod = 'cash' | 'credit_card' | 'debit_card' | 'mobile';

interface Payment {
  method: PaymentMethod;
  amountTendered: number;   // for cash; equals total for card/mobile
  changeGiven: number;      // 0 for non-cash
}

interface ReceiptLineItem {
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

interface Receipt {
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

type SyncStatus = 'pending' | 'synced' | 'failed';

interface PendingTransaction {
  id: string;
  receipt: Receipt;
  syncStatus: SyncStatus;
  createdAt: string;
  lastAttemptAt: string | null;
}

// ─── Errors ────────────────────────────────────────────────────────────────

type ScannerError = 'camera_denied' | 'camera_unavailable' | 'decode_failed';

interface AppError {
  code: string;
  message: string;
  context?: Record<string, unknown>;
}
```

### IndexedDB Schema (Offline_Store)

| Object Store | Key | Indexes | Purpose |
|---|---|---|---|
| `products` | `id` | `barcode`, `category`, `name` | Product catalog cache |
| `categories` | `id` | — | Category list cache |
| `cart` | `id` | — | Active cart persistence (single record) |
| `pendingTransactions` | `id` | `syncStatus` | Offline-completed transactions awaiting sync |
| `appMeta` | `key` | — | Catalog version, last sync timestamp |

---

## State Management

Zustand is used with three stores. Each store slice that needs persistence is connected to IndexedDB via a custom middleware (not `localStorage`, to avoid size limits and blocking I/O).

### `cartStore`

Owns the active `Cart` and exposes all mutation actions. Every mutation persists the updated cart to IndexedDB synchronously (within the same microtask).

```typescript
interface CartStore {
  cart: Cart;
  totals: CartTotals;           // derived, recomputed on every mutation

  // mutations
  addItem: (product: Product) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  applyItemDiscount: (itemId: string, discount: Discount) => void;
  removeItemDiscount: (itemId: string) => void;
  applyCartDiscount: (discount: Discount) => void;
  removeCartDiscount: () => void;

  // session restore
  loadPersistedCart: () => Promise<void>;
}
```

`CartTotals` is recomputed by a pure `calculateTotals(cart: Cart): CartTotals` function on every mutation. This function is the primary target for property-based testing.

### `productStore`

Manages product search state and the category list.

```typescript
interface ProductStore {
  categories: string[];
  searchResults: Product[];
  selectedCategory: string | null;
  searchQuery: string;
  isLoading: boolean;
  error: AppError | null;

  setSearchQuery: (query: string) => void;
  setCategory: (category: string | null) => void;
  search: () => Promise<void>;
  loadCategories: () => Promise<void>;
}
```

### `sessionStore`

Tracks checkout flow state, the last receipt, and network/offline status.

```typescript
interface SessionStore {
  isOnline: boolean;
  checkoutStep: 'cart' | 'payment' | 'receipt';
  lastReceipt: Receipt | null;
  pendingTransactions: PendingTransaction[];

  setOnline: (online: boolean) => void;
  setCheckoutStep: (step: SessionStore['checkoutStep']) => void;
  setLastReceipt: (receipt: Receipt) => void;
}
```

---

## Service Layer

Services are plain TypeScript modules (not classes) that encapsulate I/O and business logic. They are injected into stores via closures, making them easy to mock in tests.

### `ProductService`

```typescript
interface ProductService {
  searchByName(query: string, category?: string): Promise<Product[]>;
  getByBarcode(barcode: string): Promise<Product | null>;
  getCategories(): Promise<string[]>;
  syncCatalog(): Promise<void>;          // fetches from backend, writes to IndexedDB
}
```

Resolution order: if online → remote API → cache result in IndexedDB; if offline → IndexedDB only.

### `CartCalculationService`

Pure functions with no I/O — the core of the business logic.

```typescript
interface CartCalculationService {
  calculateItemDiscount(item: CartItem): number;
  calculateItemTax(item: CartItem): number;
  calculateItemLineTotal(item: CartItem): number;
  calculateTotals(cart: Cart): CartTotals;
  validateDiscount(discount: Discount, lineTotal: number): ValidationResult;
}
```

All functions operate on immutable data and return new values. No side effects.

### `CheckoutService`

```typescript
interface CheckoutService {
  processPayment(cart: Cart, payment: Payment): Promise<Receipt>;
  calculateChange(tendered: number, total: number): number;
  validateCashPayment(tendered: number, total: number): ValidationResult;
}
```

When offline, `processPayment` stores the receipt in `pendingTransactions` and returns it immediately. When online, it posts to the remote API and then stores the receipt.

### `ReceiptService`

```typescript
interface ReceiptService {
  buildReceipt(cart: Cart, payment: Payment, totals: CartTotals): Receipt;
  formatForDisplay(receipt: Receipt): string;
  printReceipt(receipt: Receipt): Promise<void>;   // uses window.print() or a print API
  getLastReceipt(): Promise<Receipt | null>;
}
```

### `SyncService`

```typescript
interface SyncService {
  start(): void;                          // registers online/offline listeners
  stop(): void;
  syncPendingTransactions(): Promise<void>;
  getSyncStatus(): Promise<SyncStatus[]>;
}
```

`SyncService.start()` registers `window.addEventListener('online', ...)` and triggers `syncPendingTransactions()` when connectivity is restored. It retries failed transactions with exponential backoff (max 5 attempts).

### `BarcodeService`

```typescript
interface BarcodeService {
  startCamera(videoElement: HTMLVideoElement): Promise<void>;
  stopCamera(): void;
  onDecode(callback: (barcode: string) => void): void;
  onError(callback: (error: ScannerError) => void): void;
}
```

Wraps `@zxing/browser`'s `BrowserMultiFormatReader`. Runs in a `useEffect` lifecycle tied to the `CameraScanner` component.

---

## Offline / Sync Strategy

### Offline Detection

`navigator.onLine` is polled on mount and supplemented by `window` `online`/`offline` events. The result is stored in `sessionStore.isOnline` and drives the `NetworkStatusBanner` visibility and service resolution logic.

### Product Catalog Sync

On app startup (and periodically while online), `ProductService.syncCatalog()` fetches the full product catalog from the backend and writes it to the `products` and `categories` IndexedDB stores. A `lastSyncAt` timestamp in `appMeta` prevents redundant full syncs; incremental updates use a `?updatedSince=<timestamp>` query parameter.

### Cart Persistence

Every `cartStore` mutation calls `db.put('cart', cart)` before returning. On app load, `cartStore.loadPersistedCart()` reads from IndexedDB and restores the cart. This satisfies Requirements 5.6, 12.1, and 12.2.

### Offline Transaction Queue

When `CheckoutService.processPayment()` is called offline:
1. A `Receipt` is built locally from cart data.
2. A `PendingTransaction` record (`syncStatus: 'pending'`) is written to IndexedDB.
3. The cart is cleared and the receipt is displayed normally.

When `SyncService.syncPendingTransactions()` runs:
1. All `pending` records are fetched from IndexedDB.
2. Each is POSTed to the backend `/transactions` endpoint.
3. On success: `syncStatus` → `'synced'`.
4. On failure: `syncStatus` → `'failed'`, retry counter incremented.

### Conflict Resolution

Product catalog conflicts are resolved by `updatedAt` timestamp (last-write-wins). Transaction conflicts are not expected because each transaction has a client-generated UUID; the backend treats them as idempotent inserts.

---

## Error Handling

| Scenario | Handling |
|---|---|
| Remote API failure | Display descriptive error toast; fall back to offline data where possible |
| Camera access denied | Show error message; surface manual barcode input |
| Barcode not found | Display "Product not found for barcode: {barcode}" error |
| Discount exceeds line total | Reject with validation error; do not apply |
| Insufficient cash tendered | Display "Insufficient funds" error; block transaction completion |
| Unhandled JS error | `ErrorBoundary` catches; logs to console (and remote logger if online); shows friendly message |
| IndexedDB unavailable | Degrade gracefully; warn cashier; disable offline features |
| Sync failure | Mark transaction as `failed`; surface retry option in UI; alert supervisor |

All API calls are wrapped in a `safeCall` utility that catches network errors and returns a typed `Result<T, AppError>` to prevent unhandled promise rejections from leaving the UI in an inconsistent state (Req 12.3).

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Cart totals are internally consistent

*For any* cart containing one or more items with arbitrary quantities, prices, per-item discounts (percentage or fixed), and an optional cart-wide percentage discount, the computed `CartTotals` SHALL satisfy all of the following simultaneously:
- `subtotal` equals the sum of `(item.product.price × item.quantity)` for all items
- each item's discount amount is computed on the item's pre-tax line total
- each item's tax is computed on the post-discount price (`taxRate × (lineTotal − discountAmount)`)
- `discountTotal` equals the sum of all per-item discount amounts plus the cart-wide discount amount
- `taxTotal` equals the sum of all per-item tax amounts
- `total` equals `subtotal − discountTotal + taxTotal`

**Validates: Requirements 6.2, 6.3, 8.1, 8.3, 8.5**

### Property 2: Empty and whitespace-only barcodes are rejected without side effects

*For any* string composed entirely of whitespace characters (including the empty string), submitting it as a barcode SHALL produce a validation error, SHALL NOT trigger a product lookup, and SHALL leave the cart in exactly the same state as before the submission.

**Validates: Requirements 3.4**

### Property 3: Discount amount never exceeds the item line total

*For any* cart item and any proposed discount, if the computed discount amount is strictly greater than the item's undiscounted line total (`price × quantity`), the discount SHALL be rejected with a validation error and the cart item SHALL remain unchanged.

**Validates: Requirements 7.5**

### Property 4: Cart persistence round-trip

*For any* cart state (including empty carts, carts with discounts, and carts with multiple items), writing the cart to IndexedDB and then reading it back SHALL produce a cart that is structurally equivalent to the original — same item IDs, product references, quantities, per-item discounts, and cart-level discount.

**Validates: Requirements 5.6, 12.1, 12.2**

### Property 5: Cash change is exact and non-negative

*For any* tendered cash amount that is greater than or equal to the cart total, the computed change due SHALL equal exactly `tendered − total` and SHALL be non-negative. *For any* tendered amount strictly less than the cart total, the transaction SHALL be rejected with an insufficient-funds error and the cart SHALL remain unchanged.

**Validates: Requirements 9.2, 9.3**

### Property 6: Removing an item reduces the cart by exactly one

*For any* cart containing at least one item, removing a specific item by its ID SHALL produce a cart whose item count is exactly one less than before, and the removed item's ID SHALL not appear anywhere in the resulting cart's item list.

**Validates: Requirements 5.3, 5.4**

### Property 7: Tax-exempt items always contribute zero tax

*For any* cart item whose product has `taxExempt: true`, the computed tax amount for that item SHALL be exactly zero, regardless of the numeric value of the product's `taxRate` field or the category's default rate.

**Validates: Requirements 8.4**

### Property 8: Receipt data is consistent with the completed transaction

*For any* completed transaction (any cart, any valid payment method), the generated receipt SHALL satisfy all of the following:
- `receipt.total` equals the sum of all `ReceiptLineItem.lineTotal` values minus `receipt.cartDiscountAmount`
- every item present in the cart at checkout appears in `receipt.items` with matching quantity and price
- `receipt.payment.changeGiven` equals `amountTendered − total` for cash payments and zero for all other payment methods
- all monetary value strings in the receipt are formatted to exactly two decimal places

**Validates: Requirements 9.6, 10.1, 10.5**

### Property 9: Category filter returns only matching products

*For any* product catalog and any selected category, the filtered result set SHALL contain only products whose `category` field exactly matches the selected category, and SHALL contain every product in the catalog that matches that category. When a name search is combined with a category filter, the result set SHALL be the intersection — only products matching both predicates.

**Validates: Requirements 2.2, 2.3**

---

## Testing Strategy

### Dual Testing Approach

Unit tests cover specific examples, edge cases, and integration points. Property-based tests verify universal correctness properties across a wide input space. Both are required for comprehensive coverage.

### Property-Based Testing

The property-based testing library is **`fast-check`** (TypeScript-native, works with Vitest).

Each property test runs a minimum of **100 iterations**. Tests are tagged with a comment referencing the design property:

```typescript
// Feature: pos-frontend, Property 1: Cart totals are internally consistent
it.prop([arbCart])('totals are internally consistent', (cart) => { ... });
```

Properties 1–9 above map directly to property-based tests targeting `CartCalculationService`, `CheckoutService`, and `ReceiptService` pure functions. The primary targets are:

| Property | Target function(s) |
|---|---|
| 1 — Cart totals consistency | `calculateTotals(cart)` |
| 2 — Empty barcode rejection | `validateBarcode(input)` |
| 3 — Discount validation | `validateDiscount(discount, lineTotal)` |
| 4 — Cart persistence round-trip | `db.put('cart', cart)` + `db.get('cart', id)` |
| 5 — Cash change / insufficient funds | `calculateChange(tendered, total)`, `validateCashPayment(...)` |
| 6 — Item removal | `cartStore.removeItem(id)` |
| 7 — Tax-exempt zero tax | `calculateItemTax(item)` |
| 8 — Receipt consistency | `buildReceipt(cart, payment, totals)` |
| 9 — Category filter | `filterProducts(catalog, category, query)` |

### Unit Tests

Unit tests (Vitest + React Testing Library) cover:

- **Component rendering**: `CartItemRow`, `CartSummary`, `ReceiptView` render correctly with given props.
- **Search debounce**: `SearchBar` debounces input and calls `ProductService` after 300ms.
- **Barcode input validation**: empty and whitespace inputs show validation errors.
- **Camera scanner lifecycle**: `CameraScanner` requests camera on mount, stops on unmount.
- **Offline banner**: `NetworkStatusBanner` appears when `isOnline` is false.
- **Error boundary**: `ErrorBoundary` renders fallback UI on thrown errors.
- **Checkout flow**: payment method selection, cash tender input, change display.

### Integration Tests

Integration tests (Vitest with a real IndexedDB via `fake-indexeddb`) cover:

- Cart persistence: write cart → reload → verify restored cart.
- Offline transaction queue: complete transaction offline → go online → verify sync.
- Product catalog sync: fetch from mock API → verify IndexedDB contents.

### Test Configuration

```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
```

Property tests use `fast-check` arbitraries defined in `src/test/arbitraries/`:

- `arbProduct`: generates valid `Product` objects with realistic price ranges.
- `arbCartItem`: generates `CartItem` with optional discounts.
- `arbCart`: generates `Cart` with 1–20 items, optional cart discount.
- `arbDiscount`: generates `Discount` of either type with valid value ranges.
- `arbPayment`: generates `Payment` for all four payment methods.
