# Implementation Plan: POS Frontend

## Overview

Incremental implementation of a React 18 + TypeScript POS frontend. Each task builds on the previous, starting from project scaffolding and ending with a fully wired, offline-capable application. The implementation language is **TypeScript** throughout.

## Tasks

- [x] 1. Scaffold project and configure tooling
  - Initialise a Vite project with the `react-ts` template
  - Install all required dependencies: `zustand`, `idb`, `@zxing/browser`, `tailwindcss`, `vitest`, `@vitest/ui`, `@testing-library/react`, `@testing-library/user-event`, `fast-check`, `fake-indexeddb`, `uuid`
  - Configure `vitest.config.ts` with `jsdom` environment and `./src/test/setup.ts` setup file
  - Configure Tailwind CSS (`tailwind.config.ts`, `postcss.config.js`)
  - Create `src/test/setup.ts` (import `@testing-library/jest-dom` matchers)
  - Create the top-level directory structure: `src/types`, `src/services`, `src/stores`, `src/components`, `src/pages`, `src/test/arbitraries`, `src/hooks`, `src/utils`
  - _Requirements: all_

- [x] 2. Define core TypeScript types
  - Create `src/types/index.ts` with all domain interfaces and types from the design: `Product`, `Discount`, `DiscountType`, `CartItem`, `Cart`, `CartTotals`, `PaymentMethod`, `Payment`, `ReceiptLineItem`, `Receipt`, `SyncStatus`, `PendingTransaction`, `ScannerError`, `AppError`, `ValidationResult`
  - _Requirements: 5.1, 6.1, 7.1, 8.1, 9.1, 10.1_

- [ ] 3. Implement CartCalculationService (pure functions)
  - Create `src/services/CartCalculationService.ts`
  - Implement `calculateItemDiscount(item: CartItem): number` — applies percentage or fixed discount to the item's pre-tax line total
  - Implement `calculateItemTax(item: CartItem): number` — applies `taxRate` to post-discount price; returns 0 for `taxExempt` items
  - Implement `calculateItemLineTotal(item: CartItem): number` — post-discount, post-tax line total
  - Implement `calculateTotals(cart: Cart): CartTotals` — aggregates subtotal, itemDiscountTotal, cartDiscountAmount, discountTotal, taxTotal, total
  - Implement `validateDiscount(discount: Discount, lineTotal: number): ValidationResult` — rejects discounts exceeding line total
  - _Requirements: 6.2, 6.3, 7.5, 8.1, 8.3, 8.4, 8.5_

  - [ ]* 3.1 Write property test — Property 1: Cart totals are internally consistent
    - **Property 1: Cart totals are internally consistent**
    - **Validates: Requirements 6.2, 6.3, 8.1, 8.3, 8.5**
    - Create `src/test/arbitraries/index.ts` with `arbProduct`, `arbDiscount`, `arbCartItem`, `arbCart` fast-check arbitraries
    - Write test in `src/services/__tests__/CartCalculationService.prop.test.ts`
    - Assert: subtotal = sum of (price × qty); discountTotal = itemDiscounts + cartDiscount; taxTotal = sum of per-item taxes; total = subtotal − discountTotal + taxTotal

  - [ ]* 3.2 Write property test — Property 3: Discount amount never exceeds item line total
    - **Property 3: Discount amount never exceeds the item line total**
    - **Validates: Requirements 7.5**
    - Write test in `src/services/__tests__/CartCalculationService.prop.test.ts`
    - Assert: `validateDiscount` returns an error result whenever `discountAmount > lineTotal`

  - [ ]* 3.3 Write property test — Property 7: Tax-exempt items always contribute zero tax
    - **Property 7: Tax-exempt items always contribute zero tax**
    - **Validates: Requirements 8.4**
    - Write test in `src/services/__tests__/CartCalculationService.prop.test.ts`
    - Assert: for any item with `product.taxExempt === true`, `calculateItemTax(item) === 0`

- [ ] 4. Implement IndexedDB layer
  - Create `src/services/db.ts` — open the `Offline_Store` database using `idb`, define all five object stores: `products` (indexes: `barcode`, `category`, `name`), `categories`, `cart`, `pendingTransactions` (index: `syncStatus`), `appMeta`
  - Export typed helper functions: `getDb()`, `putCart(cart)`, `getCart(id)`, `putProduct(product)`, `getProductByBarcode(barcode)`, `searchProducts(query, category?)`, `getCategories()`, `putPendingTransaction(tx)`, `getPendingTransactions(status?)`, `updateTransactionStatus(id, status)`
  - _Requirements: 5.6, 11.1, 11.2, 12.1, 12.2_

  - [ ]* 4.1 Write property test — Property 4: Cart persistence round-trip
    - **Property 4: Cart persistence round-trip**
    - **Validates: Requirements 5.6, 12.1, 12.2**
    - Write test in `src/services/__tests__/db.prop.test.ts` using `fake-indexeddb`
    - Assert: for any generated cart, `putCart(cart)` followed by `getCart(cart.id)` returns a structurally equivalent cart (same item IDs, quantities, discounts)

- [ ] 5. Implement ProductService
  - Create `src/services/ProductService.ts`
  - Implement `searchByName(query: string, category?: string): Promise<Product[]>` — if online, fetch from remote API and cache results in IndexedDB; if offline, query IndexedDB only
  - Implement `getByBarcode(barcode: string): Promise<Product | null>` — same online/offline resolution order
  - Implement `getCategories(): Promise<string[]>` — load from IndexedDB; refresh from remote when online
  - Implement `syncCatalog(): Promise<void>` — fetch full catalog (or incremental via `?updatedSince=`) from backend, write to `products` and `categories` stores, update `appMeta.lastSyncAt`
  - Implement `filterProducts(catalog: Product[], category: string | null, query: string): Product[]` — pure filter used by the store and tests
  - Wrap all remote calls in the `safeCall` utility (see task 6)
  - _Requirements: 1.1, 1.2, 1.5, 2.1, 2.2, 2.3, 2.4, 11.1, 11.2, 11.6_

  - [ ]* 5.1 Write property test — Property 9: Category filter returns only matching products
    - **Property 9: Category filter returns only matching products**
    - **Validates: Requirements 2.2, 2.3**
    - Write test in `src/services/__tests__/ProductService.prop.test.ts`
    - Assert: `filterProducts(catalog, category, '')` contains only products with `product.category === category` and contains every such product; combined filter is the intersection of both predicates

- [ ] 6. Implement utility helpers
  - Create `src/utils/safeCall.ts` — async wrapper that catches network errors and returns `Result<T, AppError>`; define `Result<T, E>` discriminated union type
  - Create `src/utils/formatCurrency.ts` — formats a number (minor currency units) to two decimal places in local currency
  - Create `src/utils/validateBarcode.ts` — `validateBarcode(input: string): ValidationResult`; rejects empty and whitespace-only strings
  - _Requirements: 3.4, 6.4, 10.5, 12.3_

  - [ ]* 6.1 Write property test — Property 2: Empty and whitespace-only barcodes are rejected
    - **Property 2: Empty and whitespace-only barcodes are rejected without side effects**
    - **Validates: Requirements 3.4**
    - Write test in `src/utils/__tests__/validateBarcode.prop.test.ts`
    - Assert: for any string composed entirely of whitespace (including empty string), `validateBarcode` returns an error result

- [ ] 7. Implement CheckoutService and ReceiptService
  - Create `src/services/CheckoutService.ts`
    - Implement `calculateChange(tendered: number, total: number): number`
    - Implement `validateCashPayment(tendered: number, total: number): ValidationResult` — rejects when `tendered < total`
    - Implement `processPayment(cart: Cart, payment: Payment): Promise<Receipt>` — builds receipt via `ReceiptService.buildReceipt`; if offline, writes `PendingTransaction` to IndexedDB; if online, POSTs to backend then writes; clears cart after success
  - Create `src/services/ReceiptService.ts`
    - Implement `buildReceipt(cart: Cart, payment: Payment, totals: CartTotals): Receipt` — constructs full `Receipt` with all `ReceiptLineItem` entries, payment details, and change
    - Implement `formatForDisplay(receipt: Receipt): string` — human-readable text representation
    - Implement `printReceipt(receipt: Receipt): Promise<void>` — calls `window.print()` or configured print API
    - Implement `getLastReceipt(): Promise<Receipt | null>` — reads from IndexedDB `appMeta`
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 10.1, 10.2, 10.3, 10.4, 10.5, 11.3_

  - [ ]* 7.1 Write property test — Property 5: Cash change is exact and non-negative
    - **Property 5: Cash change is exact and non-negative**
    - **Validates: Requirements 9.2, 9.3**
    - Write test in `src/services/__tests__/CheckoutService.prop.test.ts`
    - Assert: when `tendered >= total`, `calculateChange` returns exactly `tendered − total` (≥ 0); when `tendered < total`, `validateCashPayment` returns an error

  - [ ]* 7.2 Write property test — Property 8: Receipt data is consistent with the completed transaction
    - **Property 8: Receipt data is consistent with the completed transaction**
    - **Validates: Requirements 9.6, 10.1, 10.5**
    - Create `src/test/arbitraries/index.ts` entry for `arbPayment`
    - Write test in `src/services/__tests__/ReceiptService.prop.test.ts`
    - Assert: `receipt.total` equals sum of `lineTotal` values minus `cartDiscountAmount`; every cart item appears in receipt with matching qty and price; `changeGiven` = `amountTendered − total` for cash, 0 otherwise; all monetary values formatted to two decimal places

- [ ] 8. Implement Zustand stores
  - Create `src/stores/cartStore.ts` — implement `CartStore` interface; every mutation calls `calculateTotals` and persists cart to IndexedDB via `db.putCart`; implement `loadPersistedCart()` to restore from IndexedDB on app load
  - Create `src/stores/productStore.ts` — implement `ProductStore` interface; `search()` debounces via a 300ms timeout and calls `ProductService.searchByName`; `loadCategories()` calls `ProductService.getCategories`
  - Create `src/stores/sessionStore.ts` — implement `SessionStore` interface; initialise `isOnline` from `navigator.onLine`
  - _Requirements: 1.1, 1.3, 2.1, 5.1–5.6, 6.1–6.3, 7.1–7.6, 8.1–8.5, 11.4, 12.1, 12.2_

  - [ ]* 8.1 Write property test — Property 6: Removing an item reduces the cart by exactly one
    - **Property 6: Removing an item reduces the cart by exactly one**
    - **Validates: Requirements 5.3, 5.4**
    - Write test in `src/stores/__tests__/cartStore.prop.test.ts`
    - Assert: for any cart with ≥ 1 item, after `removeItem(id)` the item count is exactly one less and the removed ID does not appear in the resulting items list

- [ ] 9. Checkpoint — verify service and store layer
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Implement BarcodeService
  - Create `src/services/BarcodeService.ts`
  - Wrap `@zxing/browser`'s `BrowserMultiFormatReader`
  - Implement `startCamera(videoElement: HTMLVideoElement): Promise<void>` — requests camera access; throws `ScannerError` on denial or unavailability
  - Implement `stopCamera(): void` — stops the reader and releases the camera stream
  - Implement `onDecode(callback: (barcode: string) => void): void`
  - Implement `onError(callback: (error: ScannerError) => void): void`
  - _Requirements: 4.1, 4.2, 4.3, 4.5_

- [ ] 11. Implement SyncService
  - Create `src/services/SyncService.ts`
  - Implement `start()` — registers `window` `online`/`offline` event listeners; updates `sessionStore.isOnline`; triggers `syncPendingTransactions()` on `online` event
  - Implement `stop()` — removes event listeners
  - Implement `syncPendingTransactions()` — fetches all `pending` records from IndexedDB; POSTs each to `/transactions`; on success sets `syncStatus` to `'synced'`; on failure sets `syncStatus` to `'failed'` and increments retry counter with exponential backoff (max 5 attempts)
  - Implement `getSyncStatus(): Promise<SyncStatus[]>`
  - _Requirements: 11.4, 11.5_

- [ ] 12. Build shared UI components
  - Create `src/components/NetworkStatusBanner.tsx` — reads `sessionStore.isOnline`; renders a visible offline indicator when false (_Requirements: 11.4_)
  - Create `src/components/ErrorBoundary.tsx` — class component; catches unhandled errors; logs to console; renders a user-friendly fallback message (_Requirements: 12.4_)
  - Create `src/components/CartSummary.tsx` — accepts `CartSummaryProps`; displays subtotal, discount total, tax total, and total formatted to two decimal places (_Requirements: 6.1, 6.4_)
  - Create `src/components/ReceiptView.tsx` — accepts a `Receipt`; renders all line items, totals, payment method, and change due (_Requirements: 10.1, 10.2, 10.5_)
  - _Requirements: 6.1, 6.4, 10.1, 10.2, 10.5, 11.4, 12.4_

  - [ ]* 12.1 Write unit tests for shared UI components
    - Test `CartSummary` renders correct subtotal, discount, tax, and total values
    - Test `NetworkStatusBanner` is visible when `isOnline` is false and hidden when true
    - Test `ErrorBoundary` renders fallback UI when a child throws
    - Test `ReceiptView` renders all line items with correct monetary formatting

- [ ] 13. Build ProductPanel components
  - Create `src/components/SearchBar.tsx` — controlled input; debounces calls to `productStore.setSearchQuery` by 300ms (_Requirements: 1.1_)
  - Create `src/components/CategoryFilter.tsx` — renders category list from `productStore.categories`; calls `productStore.setCategory` on selection (_Requirements: 2.1, 2.2_)
  - Create `src/components/BarcodeInput.tsx` — dedicated input field; on submit calls `validateBarcode` then `ProductService.getByBarcode`; displays validation and not-found errors (_Requirements: 3.1, 3.2, 3.3, 3.4_)
  - Create `src/components/CameraScanner.tsx` — accepts `CameraScannerProps`; calls `BarcodeService.startCamera` on mount when `active`; calls `BarcodeService.stopCamera` on unmount; shows visual confirmation on successful scan (_Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_)
  - Create `src/components/ProductList.tsx` — accepts `ProductListProps`; renders product cards with name, category, price, stock availability; calls `onAddToCart` on selection; shows "No products found" when empty (_Requirements: 1.2, 1.4, 2.4_)
  - _Requirements: 1.1–1.5, 2.1–2.4, 3.1–3.4, 4.1–4.5_

  - [ ]* 13.1 Write unit tests for ProductPanel components
    - Test `SearchBar` debounces and calls store action after 300ms
    - Test `BarcodeInput` shows validation error on empty/whitespace submit and does not call lookup
    - Test `CameraScanner` requests camera on mount and stops on unmount
    - Test `ProductList` renders product details and shows empty-state message

- [ ] 14. Build CartPanel components
  - Create `src/components/CartItemRow.tsx` — accepts `CartItemRowProps`; renders product name, unit price, quantity controls (+/−), line total, discount badge; calls `onQuantityChange`, `onRemove`, `onDiscountChange` (_Requirements: 5.1, 5.2, 5.3, 7.4_)
  - Create `src/components/DiscountControls.tsx` — renders inputs for percentage or fixed discount; validates and calls `cartStore.applyItemDiscount` or `cartStore.applyCartDiscount`; shows error when discount exceeds line total (_Requirements: 7.1, 7.2, 7.3, 7.5, 7.6_)
  - Create `src/components/CartItemList.tsx` — renders list of `CartItemRow` components from `cartStore.cart.items` (_Requirements: 5.1_)
  - Create `src/components/CartActions.tsx` — "Clear Cart" button calls `cartStore.clearCart`; "Proceed to Checkout" button sets `sessionStore.checkoutStep` to `'payment'` (_Requirements: 5.5, 9.1_)
  - _Requirements: 5.1–5.5, 7.1–7.6_

  - [ ]* 14.1 Write unit tests for CartPanel components
    - Test `CartItemRow` renders quantity controls and calls handlers correctly
    - Test `DiscountControls` shows validation error when discount exceeds line total
    - Test `CartActions` clear button resets cart and checkout button advances step

- [ ] 15. Build CheckoutModal
  - Create `src/components/CheckoutModal.tsx` — accepts `CheckoutModalProps`; renders `PaymentMethodSelector`, conditionally renders `CashTenderInput` for cash, shows `ReceiptView` after completion
  - Create `src/components/PaymentMethodSelector.tsx` — renders four payment method options (cash, credit card, debit card, mobile); calls back with selected method (_Requirements: 9.1_)
  - Create `src/components/CashTenderInput.tsx` — numeric input for tendered amount; calls `CheckoutService.validateCashPayment`; displays change due; blocks submission when tendered < total (_Requirements: 9.2, 9.3_)
  - Wire `CheckoutService.processPayment` to the confirm action; on success call `onComplete(receipt)`, clear cart, set `sessionStore.checkoutStep` to `'receipt'` (_Requirements: 9.4, 9.5, 9.6_)
  - _Requirements: 9.1–9.6_

  - [ ]* 15.1 Write unit tests for CheckoutModal
    - Test payment method selection renders correct sub-components
    - Test `CashTenderInput` displays change due and blocks when tendered < total
    - Test checkout completion clears cart and advances to receipt step

- [ ] 16. Assemble POSLayout and App root
  - Create `src/pages/POSLayout.tsx` — composes `ProductPanel`, `CartPanel`, and `CheckoutModal` (conditionally rendered based on `sessionStore.checkoutStep`)
  - Create `src/App.tsx` — wraps layout in `ErrorBoundary`; renders `NetworkStatusBanner`; calls `cartStore.loadPersistedCart()`, `productStore.loadCategories()`, `ProductService.syncCatalog()`, and `SyncService.start()` on mount
  - Wire `sessionStore.isOnline` to `window` `online`/`offline` events in `App.tsx` (or delegate to `SyncService.start`)
  - _Requirements: 1.1, 2.1, 5.6, 11.1, 11.4, 12.1, 12.2, 12.4_

- [ ] 17. Checkpoint — full integration smoke test
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 18. Implement offline integration tests
  - Create `src/test/integration/offlineCart.test.ts` using `fake-indexeddb`
    - Test: write cart → simulate reload (call `loadPersistedCart`) → verify restored cart matches original (_Requirements: 5.6, 12.1, 12.2_)
    - Test: complete transaction offline → call `syncPendingTransactions` with mock online API → verify `syncStatus` transitions to `'synced'` (_Requirements: 11.3, 11.5_)
    - Test: `syncCatalog` fetches from mock API and writes products to IndexedDB (_Requirements: 11.1_)

- [ ] 19. Final checkpoint — all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `fast-check` arbitraries defined in `src/test/arbitraries/index.ts`
- Unit tests use Vitest + React Testing Library
- Integration tests use `fake-indexeddb` to exercise the real IndexedDB code paths
- Checkpoints at tasks 9, 17, and 19 ensure incremental validation before proceeding
- All monetary values must be formatted to two decimal places (Requirements 6.4, 10.5)
- The `safeCall` utility (task 6) must wrap every remote API call to satisfy Requirement 12.3
