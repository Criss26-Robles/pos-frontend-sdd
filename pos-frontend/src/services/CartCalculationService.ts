import type { Cart, CartItem, CartTotals, Discount, ValidationResult } from '../types/index';

/**
 * Calculates the discount amount for a single cart item.
 *
 * Discount is applied to the pre-tax line total (price × quantity).
 * - percentage: (value / 100) × (price × qty)
 * - fixed: min(value, price × qty)  — cannot exceed the line total
 */
export function calculateItemDiscount(item: CartItem): number {
  if (!item.discount) return 0;

  const lineTotal = item.product.price * item.quantity;
  const { type, value } = item.discount;

  if (type === 'percentage') {
    return (value / 100) * lineTotal;
  }

  // fixed — cap at line total so discount never goes negative
  return Math.min(value, lineTotal);
}

/**
 * Calculates the tax amount for a single cart item.
 *
 * Tax is applied to the post-discount price.
 * Returns 0 for tax-exempt items regardless of taxRate.
 *
 * Tax = taxRate × ((price × qty) − discountAmount)
 */
export function calculateItemTax(item: CartItem): number {
  if (item.product.taxExempt) return 0;

  const lineTotal = item.product.price * item.quantity;
  const discountAmount = calculateItemDiscount(item);
  const taxableAmount = lineTotal - discountAmount;

  return item.product.taxRate * taxableAmount;
}

/**
 * Calculates the final line total for a single cart item.
 *
 * Line total = (price × qty) − discountAmount + taxAmount
 */
export function calculateItemLineTotal(item: CartItem): number {
  const lineTotal = item.product.price * item.quantity;
  const discountAmount = calculateItemDiscount(item);
  const taxAmount = calculateItemTax(item);

  return lineTotal - discountAmount + taxAmount;
}

/**
 * Aggregates all cart items into a CartTotals summary.
 *
 * - subtotal            = sum of (price × qty) for all items
 * - itemDiscountTotal   = sum of calculateItemDiscount for all items
 * - cartDiscountAmount  = if cart.cartDiscount exists (percentage only):
 *                         (cartDiscount.value / 100) × (subtotal − itemDiscountTotal)
 * - discountTotal       = itemDiscountTotal + cartDiscountAmount
 * - taxTotal            = sum of calculateItemTax for all items
 *                         (tax is on post-item-discount price, before cart discount)
 * - total               = subtotal − discountTotal + taxTotal
 */
export function calculateTotals(cart: Cart): CartTotals {
  const subtotal = cart.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );

  const itemDiscountTotal = cart.items.reduce(
    (sum, item) => sum + calculateItemDiscount(item),
    0,
  );

  let cartDiscountAmount = 0;
  if (cart.cartDiscount && cart.cartDiscount.type === 'percentage') {
    cartDiscountAmount =
      (cart.cartDiscount.value / 100) * (subtotal - itemDiscountTotal);
  }

  const discountTotal = itemDiscountTotal + cartDiscountAmount;

  const taxTotal = cart.items.reduce(
    (sum, item) => sum + calculateItemTax(item),
    0,
  );

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotal,
    itemDiscountTotal,
    cartDiscountAmount,
    discountTotal,
    taxTotal,
    total,
  };
}

/**
 * Validates a proposed discount against the item's line total.
 *
 * - percentage: value > 100 is rejected (would exceed 100% of line total)
 * - fixed: value > lineTotal is rejected (would exceed the line total)
 *
 * Returns a ValidationResult indicating whether the discount is valid.
 */
export function validateDiscount(
  discount: Discount,
  lineTotal: number,
): ValidationResult {
  if (discount.type === 'percentage') {
    if (discount.value > 100) {
      return {
        valid: false,
        error: 'Percentage discount cannot exceed 100%.',
      };
    }
    return { valid: true };
  }

  // fixed
  if (discount.value > lineTotal) {
    return {
      valid: false,
      error: 'Fixed discount cannot exceed the item line total.',
    };
  }

  return { valid: true };
}
