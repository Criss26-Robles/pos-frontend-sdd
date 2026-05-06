# Requirements Document

## Introduction

This document defines the requirements for a Supermarket Point of Sale (POS) Frontend application built with React and TypeScript (Node.js 18+). The system is used by supermarket cashiers to process customer purchases efficiently. It supports product lookup, barcode scanning, cart management, discount and tax handling, multi-method checkout, receipt generation, and offline operation for core workflows.

---

## Glossary

- **POS_App**: The React/TypeScript frontend application running in the cashier's browser.
- **Cashier**: The supermarket employee operating the POS terminal.
- **Product**: An item available for sale, identified by a barcode, name, and category.
- **Cart**: The in-session collection of products and quantities being purchased by a customer.
- **Cart_Item**: A single line in the Cart representing one Product and its quantity.
- **Barcode**: A numeric or alphanumeric string uniquely identifying a Product.
- **Scanner**: The camera-based or manual-entry component used to read barcodes.
- **Discount**: A price reduction applied to a Cart_Item or the entire Cart, expressed as a percentage or fixed amount.
- **Tax**: A percentage-based charge applied to eligible Cart_Items as defined by product category rules.
- **Subtotal**: The sum of all Cart_Item line totals before Tax and Discounts.
- **Total**: The final amount due after applying all Discounts and Taxes to the Subtotal.
- **Payment_Method**: The means by which a customer pays (cash, credit card, debit card, or mobile payment).
- **Receipt**: A structured summary of the completed transaction including items, discounts, taxes, total, and payment details.
- **Offline_Store**: The local browser storage (IndexedDB) used to persist product data and cart state when the network is unavailable.
- **Sync_Service**: The background service responsible for synchronising the Offline_Store with the remote backend when connectivity is restored.
- **Product_Catalog**: The complete set of Products available in the system, sourced from the backend or Offline_Store.

---

## Requirements

### Requirement 1: Product Search by Name

**User Story:** As a Cashier, I want to search for products by name, so that I can quickly find and add items to the Cart when a barcode is unavailable.

#### Acceptance Criteria

1. WHEN the Cashier types at least 2 characters into the search field, THE POS_App SHALL query the Product_Catalog and display matching products within 300ms.
2. WHEN the search query matches no products, THE POS_App SHALL display a "No products found" message.
3. WHEN the Cashier selects a product from the search results, THE POS_App SHALL add one unit of that product to the Cart.
4. THE POS_App SHALL display each search result with the product name, category, price, and stock availability.
5. IF the Product_Catalog is unavailable from the remote backend, THEN THE POS_App SHALL search the Offline_Store and display results from cached data.

---

### Requirement 2: Product Search by Category

**User Story:** As a Cashier, I want to filter products by category, so that I can browse a subset of the Product_Catalog when I do not know the exact product name.

#### Acceptance Criteria

1. THE POS_App SHALL display a list of all available product categories loaded from the Product_Catalog.
2. WHEN the Cashier selects a category, THE POS_App SHALL display all products belonging to that category.
3. WHEN the Cashier combines a category filter with a name search, THE POS_App SHALL display only products that match both the selected category and the search text.
4. WHEN a category contains no products, THE POS_App SHALL display a "No products in this category" message.

---

### Requirement 3: Manual Barcode Entry

**User Story:** As a Cashier, I want to enter a barcode manually, so that I can add a product to the Cart when the physical scanner is unavailable or the barcode is damaged.

#### Acceptance Criteria

1. THE POS_App SHALL provide a dedicated barcode input field that accepts numeric and alphanumeric strings.
2. WHEN the Cashier submits a valid barcode, THE POS_App SHALL look up the corresponding product in the Product_Catalog and add one unit to the Cart.
3. IF the submitted barcode does not match any product in the Product_Catalog, THEN THE POS_App SHALL display an error message identifying the unrecognised barcode.
4. WHEN the Cashier submits an empty barcode field, THE POS_App SHALL display a validation error and SHALL NOT perform a lookup.

---

### Requirement 4: Camera-Based Barcode Scanning

**User Story:** As a Cashier, I want to scan barcodes using the device camera, so that I can add products to the Cart quickly without manual data entry.

#### Acceptance Criteria

1. WHEN the Cashier activates the Scanner, THE POS_App SHALL request camera access from the browser.
2. IF the browser denies camera access, THEN THE POS_App SHALL display an error message and offer the manual barcode entry field as an alternative.
3. WHEN the Scanner successfully reads a barcode from the camera feed, THE POS_App SHALL look up the product and add one unit to the Cart without requiring additional Cashier input.
4. WHEN a barcode is successfully scanned, THE POS_App SHALL provide an audible or visual confirmation to the Cashier.
5. WHILE the Scanner is active, THE POS_App SHALL continuously process the camera feed and SHALL NOT require the Cashier to trigger each scan manually.

---

### Requirement 5: Shopping Cart Management

**User Story:** As a Cashier, I want to manage the contents of the Cart, so that I can accurately reflect the customer's intended purchase before checkout.

#### Acceptance Criteria

1. THE POS_App SHALL display all Cart_Items in a list showing product name, unit price, quantity, and line total.
2. WHEN the Cashier increases the quantity of a Cart_Item, THE POS_App SHALL update the line total and the Cart Total in real time.
3. WHEN the Cashier decreases the quantity of a Cart_Item to zero, THE POS_App SHALL remove that Cart_Item from the Cart.
4. WHEN the Cashier removes a Cart_Item explicitly, THE POS_App SHALL remove it from the Cart and recalculate the Total.
5. WHEN the Cashier clears the Cart, THE POS_App SHALL remove all Cart_Items and reset the Total to zero.
6. THE POS_App SHALL persist the Cart state to the Offline_Store so that a page reload does not result in loss of Cart_Items.

---

### Requirement 6: Real-Time Cart Totals

**User Story:** As a Cashier, I want to see the cart totals update immediately as items are added or modified, so that I can communicate the running total to the customer at any time.

#### Acceptance Criteria

1. THE POS_App SHALL display the Subtotal, total Discount amount, total Tax amount, and Total at all times while the Cart contains at least one Cart_Item.
2. WHEN any Cart_Item quantity changes, THE POS_App SHALL recalculate and display the updated Subtotal, Discount, Tax, and Total within 100ms.
3. WHEN a Discount is applied or removed, THE POS_App SHALL recalculate and display the updated Total within 100ms.
4. THE POS_App SHALL display all monetary values formatted to two decimal places in the local currency.

---

### Requirement 7: Discount Application

**User Story:** As a Cashier, I want to apply discounts to individual items or the entire cart, so that I can honour promotional pricing and customer vouchers.

#### Acceptance Criteria

1. THE POS_App SHALL allow the Cashier to apply a percentage-based Discount to a specific Cart_Item.
2. THE POS_App SHALL allow the Cashier to apply a fixed-amount Discount to a specific Cart_Item.
3. THE POS_App SHALL allow the Cashier to apply a percentage-based Discount to the entire Cart.
4. WHEN a Discount is applied to a Cart_Item, THE POS_App SHALL display the original price, the discount value, and the discounted line total for that item.
5. IF a Discount value exceeds the Cart_Item line total, THEN THE POS_App SHALL reject the Discount and display a validation error.
6. WHEN the Cashier removes a Discount from a Cart_Item, THE POS_App SHALL restore the original line total and recalculate the Cart Total.

---

### Requirement 8: Tax Calculation

**User Story:** As a Cashier, I want taxes to be calculated automatically based on product category rules, so that the correct amount is charged without manual computation.

#### Acceptance Criteria

1. THE POS_App SHALL apply the tax rate defined for each product's category when calculating the Cart Total.
2. THE POS_App SHALL display the tax amount per Cart_Item line and the aggregate Tax total for the Cart.
3. WHEN a Cart_Item is removed or its quantity changes, THE POS_App SHALL recalculate the Tax total accordingly.
4. WHERE a product category is tax-exempt, THE POS_App SHALL apply a zero tax rate to all Cart_Items in that category.
5. THE POS_App SHALL calculate Tax on the post-Discount price of each Cart_Item.

---

### Requirement 9: Checkout with Multiple Payment Methods

**User Story:** As a Cashier, I want to process payment using the customer's chosen payment method, so that the transaction can be completed accurately.

#### Acceptance Criteria

1. THE POS_App SHALL present the following Payment_Methods at checkout: cash, credit card, debit card, and mobile payment.
2. WHEN the Cashier selects cash as the Payment_Method, THE POS_App SHALL accept the tendered amount and display the change due to the Cashier.
3. IF the tendered cash amount is less than the Total, THEN THE POS_App SHALL display an insufficient funds error and SHALL NOT complete the transaction.
4. WHEN the Cashier selects a card or mobile Payment_Method, THE POS_App SHALL display a payment confirmation prompt and mark the transaction as complete upon Cashier confirmation.
5. WHEN a transaction is completed, THE POS_App SHALL clear the Cart and prepare the POS_App for the next customer.
6. WHEN a transaction is completed, THE POS_App SHALL generate a Receipt for the completed transaction.

---

### Requirement 10: Receipt Generation and Display

**User Story:** As a Cashier, I want a receipt to be generated at the end of each transaction, so that the customer has a record of their purchase.

#### Acceptance Criteria

1. WHEN a transaction is completed, THE POS_App SHALL generate a Receipt containing: transaction date and time, list of purchased products with quantities and prices, applied Discounts, Tax breakdown, Total, Payment_Method used, and change given (if applicable).
2. THE POS_App SHALL display the Receipt on screen immediately after transaction completion.
3. WHERE a printer is configured, THE POS_App SHALL send the Receipt to the configured printer.
4. THE POS_App SHALL allow the Cashier to reprint the most recent Receipt.
5. THE POS_App SHALL format the Receipt so that all monetary values are displayed to two decimal places.

---

### Requirement 11: Offline Support — Product Search and Cart Management

**User Story:** As a Cashier, I want the POS system to continue operating during a network outage, so that customer transactions are not interrupted by connectivity issues.

#### Acceptance Criteria

1. THE POS_App SHALL synchronise the Product_Catalog to the Offline_Store when a network connection is available.
2. WHILE the network is unavailable, THE POS_App SHALL serve product search and category filter requests from the Offline_Store.
3. WHILE the network is unavailable, THE POS_App SHALL allow the Cashier to manage the Cart, apply Discounts, calculate Taxes, and complete transactions.
4. THE POS_App SHALL display a visible offline status indicator to the Cashier whenever the network is unavailable.
5. WHEN network connectivity is restored, THE Sync_Service SHALL synchronise any transactions completed offline to the remote backend.
6. IF the Offline_Store does not contain a product matching a scanned or entered barcode, THEN THE POS_App SHALL display an error message indicating the product is not available offline.

---

### Requirement 12: Session and Error Resilience

**User Story:** As a Cashier, I want the application to recover gracefully from errors and unexpected interruptions, so that in-progress transactions are not lost.

#### Acceptance Criteria

1. THE POS_App SHALL persist the active Cart state to the Offline_Store after every Cart modification.
2. WHEN the POS_App is reloaded or the browser tab is restored, THE POS_App SHALL restore the most recently persisted Cart state.
3. IF a remote API call fails, THEN THE POS_App SHALL display a descriptive error message and SHALL NOT leave the UI in an inconsistent state.
4. WHEN an unhandled error occurs, THE POS_App SHALL log the error details and display a user-friendly error message to the Cashier.
