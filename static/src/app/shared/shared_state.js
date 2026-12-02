/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Mutable, module-level flags read synchronously by the patches in this
 * module (numpad, orderline, number_buffer, product/payment screens).
 * A plain shared object is enough here: there is only ever one active
 * POS session per browser tab, and several of these consumers
 * (Orderline, Numpad) render far too often, and in contexts with no
 * natural async boundary, to fetch their own config via RPC.
 * `product_screen_patch.js` and `payment_screen_patch.js` are
 * responsible for populating these values once, as soon as their own
 * screen's config is fetched.
 */
export const cashierToolsState = {
    clearBufferOnBackspace: false,
    doubleZeroOnNumpad: false,
    showLineDeleteButton: false,
    plusAsBackspace: false,
    instantNumpad: false,
    barcodeAvgIntervalMs: 10,
    barcodeMinChars: 3,
    digitCommitIdleMs: 25,
    barcodeCooldownMs: 250,
    searchOnClickOnly: false,
    arrowKeyNavigation: false,
    qtyArrowKeys: false,
    escapeAsBack: false,
    selectLastLineOnReturn: false,
    priceModeOnReturn: false,
    returnedFromPayment: false,
    pendingNewOrderProductId: null,
    cashPopupsExtras: false,
    cashThousandSeparator: false,
    alwaysPriceMode: false,
    scalePayTotalPrice: false,
    scalePayTotalPriceLoaded: false,
    mobileCartOnProductScreen: false,
    mobilePaymentAmountPopup: false,
    mobileColombianNumpad: false,
};

const CACHE_PREFIX = "pos_cashier_tools_cache_";
const CACHE_VERSION = "v1";

export function saveToCache(key, value) {
    try {
        const fullKey = CACHE_PREFIX + CACHE_VERSION + "_" + key;
        localStorage.setItem(fullKey, JSON.stringify(value));
    } catch (error) {
        console.warn("[pos_cashier_tools] No se pudo guardar en cache:", error);
    }
}

export function readFromCache(key) {
    try {
        const fullKey = CACHE_PREFIX + CACHE_VERSION + "_" + key;
        const raw = localStorage.getItem(fullKey);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (error) {
        console.warn("[pos_cashier_tools] No se pudo leer cache:", error);
        return null;
    }
}
