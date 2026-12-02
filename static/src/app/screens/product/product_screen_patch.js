/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { onMounted, onWillUnmount, useEffect } from "@odoo/owl";
import {
    AlertDialog,
    ConfirmationDialog,
} from "@web/core/confirmation_dialog/confirmation_dialog";
import { ProductScreen } from "@point_of_sale/app/screens/product_screen/product_screen";
import { makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { installCashPopupsHandler } from "@pos_cashier_tools/app/popups/cash_popups_patch";
import { ScalePricePopup } from "@pos_cashier_tools/app/popups/scale_price_popup";
import {
    cashierToolsState,
    saveToCache,
    readFromCache,
} from "@pos_cashier_tools/app/shared/shared_state";
import { _t } from "@web/core/l10n/translation";

function toMillis(value) {
    if (!value) return 0;
    if (typeof value === "number") return value;
    if (typeof value === "string") return Date.parse(value) || 0;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (typeof value.ts === "number") return value.ts;
    return 0;
}

/**
 * Guards against patching the number_buffer singleton more than once:
 * ProductScreen.setup() can re-run (e.g. screen re-mounts), but the
 * underlying service instance persists for the whole session.
 */
let numberBufferPatched = false;
let persistentStorageRequest;

async function requestPersistentStorage() {
    if (!navigator.storage?.persist || !navigator.storage?.persisted) {
        console.warn(
            "[pos_cashier_tools] El navegador no ofrece almacenamiento persistente."
        );
        return;
    }

    if (!persistentStorageRequest) {
        persistentStorageRequest = (async () => {
            try {
                if (await navigator.storage.persisted()) {
                    console.info(
                        "[pos_cashier_tools] El almacenamiento del POS ya es persistente."
                    );
                    return;
                }

                const granted = await navigator.storage.persist();
                if (granted) {
                    console.info(
                        "[pos_cashier_tools] El navegador concedió almacenamiento persistente."
                    );
                } else {
                    console.warn(
                        "[pos_cashier_tools] El navegador no concedió almacenamiento persistente."
                    );
                }
            } catch (error) {
                console.warn(
                    "[pos_cashier_tools] No se pudo solicitar almacenamiento persistente:",
                    error
                );
            }
        })();
    }

    await persistentStorageRequest;
}

patch(ProductScreen.prototype, {
    setup() {
        super.setup();
        this.orm = useService("orm");
        this.ui = useService("ui");
        this.dialog = useService("dialog");
        this.notification = useService("notification");
        this.numberBufferService = useService("number_buffer");

        this._patchNumberBufferBackspaceOnce();

        this._hotkeyRows = [];
        this._mobileButtons = [];
        this._cancelConfirmOpen = false;

        this._digitBurst = {
            digits: [],
            timestamps: [],
            idleTimer: null,
            cooldownUntil: 0,
        };

        /**
         * Fuerza el modo "Precio" en el numpad cada vez que cambia
         * la linea seleccionada de la orden. Cubre TODOS los casos
         * de una sola vez:
         *   - Click en un producto de la rejilla (crea + selecciona
         *     una linea nueva).
         *   - Escaneo de codigo de barras (crea + selecciona).
         *   - Click en una linea existente del pedido (selecciona).
         *   - Cualquier hotkey que agregue o seleccione una linea.
         *
         * Se apoya en `useEffect` de OWL observando el uuid de la
         * linea seleccionada actual. Cuando el uuid cambia (de null
         * a un valor, de un valor a otro, de un valor a null), el
         * efecto corre. Si hay una linea seleccionada, se fuerza
         * `numpadMode = "price"`.
         *
         * No observamos `numpadMode` como dependencia a proposito:
         * asi el cajero puede cambiar manualmente a Cantidad o
         * Descuento despues de seleccionar, y ese cambio no dispara
         * el efecto de vuelta a Precio. El modo se vuelve a forzar
         * solo cuando cambia la seleccion — el comportamiento exacto
         * que define el interruptor.
         */
        useEffect(
            () => {
                if (!cashierToolsState.alwaysPriceMode) {
                    return;
                }
                const order = this.pos.getOrder();
                const selected = order && order.getSelectedOrderline();
                if (selected) {
                    this.pos.numpadMode = "price";
                }
            },
            () => {
                const order = this.pos.getOrder();
                const selected = order && order.getSelectedOrderline();
                return [selected ? selected.uuid : null];
            }
        );

        this._installKeyboardInterceptors();
        installCashPopupsHandler(this.env);
        this._loadCashierToolsConfig();
        onMounted(() => this._applyMobileProductPane());

        onWillUnmount(() => {
            this._mobileButtons.forEach((button) => button.remove());
            this._mobileButtons = [];
            if (this._digitBurst.idleTimer) {
                clearTimeout(this._digitBurst.idleTimer);
                this._digitBurst.idleTimer = null;
            }
            if (this._hotkeyKeydown) {
                window.removeEventListener("keydown", this._hotkeyKeydown, true);
                this._hotkeyKeydown = null;
            }
            if (this._hotkeyKeyup) {
                window.removeEventListener("keyup", this._hotkeyKeyup, true);
                this._hotkeyKeyup = null;
            }
            this._uninstallSearchFocusGuard();
        });
    },

    _installKeyboardInterceptors() {
        this._hotkeyKeydown = (event) => {
            if (event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            // Si hay un diálogo abierto (confirmación, popup de
            // cantidad, selección de cliente, etc.), NO procesar
            // ningún atajo. Sin esto, cada pulsación de la tecla
            // disparaba la acción de nuevo — el ConfirmationDialog
            // de "Cancelar Orden" se apilaba uno sobre otro sin
            // cerrar el anterior. Además, otros atajos como "eliminar
            // línea" o "cambiar numpad" no deberían dispararse
            // mientras el cajero interactúa con un popup.
            const openDialogs = this.dialog?.dialogs;
            if (openDialogs && openDialogs.length > 0) {
                return;
            }

            const target = event.target;
            // Escape must be handled before ignoring editable fields, so the
            // cashier can leave product search and use the POS shortcuts again.
            if (
                event.key === "Escape" &&
                target?.tagName === "INPUT" &&
                target.matches(".pos-topheader input, .pos-search-bar input, .search-bar input") &&
                !target.closest('[role="dialog"], .modal')
            ) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this._searchExplicitFocus = false;
                target.blur();
                return;
            }
            if (
                target &&
                (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
                    target.isContentEditable)
            ) {
                return;
            }

            const isDigit = /^[0-9]$/.test(event.key);
            if (!isDigit && this._digitBurst.digits.length) {
                this._commitDigitBurst();
            }

            if (cashierToolsState.arrowKeyNavigation) {
                if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    this._navigateOrderlines(event.key === "ArrowDown" ? 1 : -1);
                    return;
                }
            }

            if (cashierToolsState.qtyArrowKeys) {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    this._adjustSelectedLineQuantity(event.key === "ArrowRight" ? 1 : -1);
                    return;
                }
            }

            const nb = this.numberBufferService;

            if (
                event.key === "." &&
                event.code === "NumpadDecimal" &&
                cashierToolsState.doubleZeroOnNumpad
            ) {
                event.preventDefault();
                event.stopImmediatePropagation();
                nb.sendKey("0");
                nb.sendKey("0");
                nb.capture();
                return;
            }
            if (event.key === "+" && cashierToolsState.plusAsBackspace) {
                event.preventDefault();
                event.stopImmediatePropagation();
                nb.sendKey("Backspace");
                nb.capture();
                return;
            }

            const normalizedKey =
                event.key.length === 1 ? event.key.toLowerCase() : event.key;
            const row = this._hotkeyRows.find((r) => r.hotkey === normalizedKey);
            if (row) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this._runHotkeyAction(row);
                return;
            }

            if (cashierToolsState.instantNumpad && /^[0-9]$/.test(event.key)) {
                if (event.repeat) {
                    if (this._digitBurst.digits.length) {
                        this._commitDigitBurst();
                    }
                    event.preventDefault();
                    this.numberBufferService.sendKey(event.key);
                    this.numberBufferService.capture();
                    return;
                }
                this._handleInstantDigit(event.key);
            }
        };

        this._hotkeyKeyup = (event) => {
            if (event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            const openDialogs = this.dialog?.dialogs;
            if (openDialogs && openDialogs.length > 0) {
                return;
            }

            const target = event.target;
            if (
                target &&
                (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
                    target.isContentEditable)
            ) {
                return;
            }

            if (
                event.key === "." &&
                event.code === "NumpadDecimal" &&
                cashierToolsState.doubleZeroOnNumpad
            ) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }

            if (cashierToolsState.instantNumpad && /^[0-9]$/.test(event.key)) {
                event.stopImmediatePropagation();
            }
        };

        window.addEventListener("keydown", this._hotkeyKeydown, true);
        window.addEventListener("keyup", this._hotkeyKeyup, true);
    },

    _handleInstantDigit(key) {
        const burst = this._digitBurst;
        const now = performance.now();

        if (now < burst.cooldownUntil) {
            return;
        }

        burst.digits.push(key);
        burst.timestamps.push(now);

        const minChars = cashierToolsState.barcodeMinChars || 3;
        const avgThreshold = cashierToolsState.barcodeAvgIntervalMs || 10;

        if (burst.digits.length >= minChars && burst.timestamps.length >= 2) {
            let total = 0;
            for (let i = 1; i < burst.timestamps.length; i++) {
                total += burst.timestamps[i] - burst.timestamps[i - 1];
            }
            const avg = total / (burst.timestamps.length - 1);
            if (avg < avgThreshold) {
                burst.digits = [];
                burst.timestamps = [];
                burst.cooldownUntil =
                    now + (cashierToolsState.barcodeCooldownMs || 250);
                if (burst.idleTimer) {
                    clearTimeout(burst.idleTimer);
                    burst.idleTimer = null;
                }
                return;
            }
        }

        if (burst.idleTimer) {
            clearTimeout(burst.idleTimer);
        }
        const idleMs = cashierToolsState.digitCommitIdleMs || 25;
        burst.idleTimer = setTimeout(() => this._commitDigitBurst(), idleMs);
    },

    _commitDigitBurst() {
        const burst = this._digitBurst;
        const digits = burst.digits;
        burst.digits = [];
        burst.timestamps = [];
        burst.idleTimer = null;
        if (!digits.length) {
            return;
        }
        for (const d of digits) {
            this.numberBufferService.sendKey(d);
        }
        this.numberBufferService.capture();
    },

    _discardDigitBurst() {
        const burst = this._digitBurst;
        if (burst.idleTimer) {
            clearTimeout(burst.idleTimer);
            burst.idleTimer = null;
        }
        burst.digits = [];
        burst.timestamps = [];
    },

    _patchNumberBufferBackspaceOnce() {
        if (numberBufferPatched) {
            return;
        }
        numberBufferPatched = true;

        const numberBufferProto = Object.getPrototypeOf(this.numberBufferService);
        patch(numberBufferProto, {
            _updateBuffer(input) {
                if (input === "Backspace" && cashierToolsState.clearBufferOnBackspace) {
                    if (this.isReset) {
                        this.state.buffer = "";
                        this.isReset = false;
                        return;
                    }
                    if (this.state.toStartOver) {
                        this.state.buffer = "";
                    }
                    const isEmpty = (val) => val === "" || val === null;
                    if (isEmpty(this.state.buffer)) {
                        this.state.buffer = null;
                    } else {
                        this.state.buffer = "";
                    }
                    this.isReset = false;
                    this.state.toStartOver = false;
                    this.trigger("buffer-update", this.state.buffer);
                    return;
                }
                return super._updateBuffer(input);
            },
        });
    },

    async _loadCashierToolsConfig() {
        const configId = this.pos.config.id;
        const cacheKey = "config_" + configId;
        let configData = null;
        let hotkeys = null;

        try {
            const [configResult, hotkeysResult] = await Promise.all([
                this.orm.read(
                    "pos.config",
                    [configId],
                    [
                        "pos_cashier_tools_clear_backspace",
                        "pos_cashier_tools_double_zero_numpad",
                        "pos_cashier_tools_line_delete_button",
                        "pos_cashier_tools_plus_as_backspace",
                        "pos_cashier_tools_search_on_click_only",
                        "pos_cashier_tools_instant_numpad",
                        "pos_cashier_tools_arrow_key_navigation",
                        "pos_cashier_tools_qty_arrow_keys",
                        "pos_cashier_tools_escape_as_back",
                        "pos_cashier_tools_select_last_line_on_return",
                        "pos_cashier_tools_price_mode_on_return",
                        "pos_cashier_tools_cash_popups_extras",
                        "pos_cashier_tools_cash_thousand_separator",
                        "pos_cashier_tools_always_price_mode",
                        "pos_cashier_tools_scale_pay_total",
                        "pos_cashier_tools_mobile_cart_on_product_screen",
                        "pos_cashier_tools_mobile_colombian_numpad",
                        "pos_cashier_tools_persistent_storage",
                        "pos_cashier_tools_barcode_avg_interval_ms",
                        "pos_cashier_tools_barcode_min_chars",
                        "pos_cashier_tools_digit_commit_idle_ms",
                        "pos_cashier_tools_barcode_cooldown_ms",
                    ]
                ),
                this.orm.searchRead(
                    "pos.cashier.hotkey",
                    [
                        ["config_id", "=", configId],
                        ["action", "not in", [
                            "validate_payment", "pay_with_method",
                            "pay_exact_amount", "new_order",
                            "print_receipt", "new_order_with_product",
                        ]],
                    ],
                    [
                        "hotkey", "action", "product_id", "employee_id",
                        "show_mobile_button", "mobile_button_icon",
                    ]
                ),
            ]);
            configData = configResult[0];
            hotkeys = hotkeysResult;
            saveToCache(cacheKey, { config: configData, hotkeys });
        } catch (error) {
            console.warn(
                "[pos_cashier_tools] RPC fallo, intentando cache:",
                error
            );
            const cached = readFromCache(cacheKey);
            if (cached) {
                configData = cached.config;
                hotkeys = cached.hotkeys;
            }
        }

        if (!configData || !hotkeys) {
            console.warn(
                "[pos_cashier_tools] No hay configuracion disponible " +
                "(ni RPC ni cache). Los atajos no estaran activos."
            );
            return;
        }

        const c = configData;
        cashierToolsState.clearBufferOnBackspace = Boolean(c.pos_cashier_tools_clear_backspace);
        cashierToolsState.doubleZeroOnNumpad = Boolean(c.pos_cashier_tools_double_zero_numpad);
        cashierToolsState.showLineDeleteButton = Boolean(c.pos_cashier_tools_line_delete_button);
        cashierToolsState.plusAsBackspace = Boolean(c.pos_cashier_tools_plus_as_backspace);
        cashierToolsState.searchOnClickOnly = Boolean(c.pos_cashier_tools_search_on_click_only);
        cashierToolsState.instantNumpad = Boolean(c.pos_cashier_tools_instant_numpad);
        cashierToolsState.arrowKeyNavigation = Boolean(c.pos_cashier_tools_arrow_key_navigation);
        cashierToolsState.qtyArrowKeys = Boolean(c.pos_cashier_tools_qty_arrow_keys);
        cashierToolsState.escapeAsBack = Boolean(c.pos_cashier_tools_escape_as_back);
        cashierToolsState.selectLastLineOnReturn = Boolean(c.pos_cashier_tools_select_last_line_on_return);
        cashierToolsState.priceModeOnReturn = Boolean(c.pos_cashier_tools_price_mode_on_return);
        cashierToolsState.cashPopupsExtras = Boolean(c.pos_cashier_tools_cash_popups_extras);
        cashierToolsState.cashThousandSeparator = Boolean(
            c.pos_cashier_tools_cash_thousand_separator
        );
        cashierToolsState.alwaysPriceMode = Boolean(c.pos_cashier_tools_always_price_mode);
        cashierToolsState.scalePayTotalPrice = Boolean(c.pos_cashier_tools_scale_pay_total);
        cashierToolsState.mobileCartOnProductScreen = Boolean(
            c.pos_cashier_tools_mobile_cart_on_product_screen
        );
        cashierToolsState.mobileColombianNumpad = Boolean(
            c.pos_cashier_tools_mobile_colombian_numpad
        );
        if (c.pos_cashier_tools_persistent_storage) {
            void requestPersistentStorage();
        }
        this._applyMobileProductPane();
        cashierToolsState.scalePayTotalPriceLoaded = true;
        cashierToolsState.barcodeAvgIntervalMs = c.pos_cashier_tools_barcode_avg_interval_ms || 10;
        cashierToolsState.barcodeMinChars = c.pos_cashier_tools_barcode_min_chars || 3;
        cashierToolsState.digitCommitIdleMs = c.pos_cashier_tools_digit_commit_idle_ms || 25;
        cashierToolsState.barcodeCooldownMs = c.pos_cashier_tools_barcode_cooldown_ms || 250;

        if (cashierToolsState.searchOnClickOnly) {
            this._installSearchFocusGuard();
        }

        this._hotkeyRows = hotkeys;

        for (const row of hotkeys) {
            if (row.show_mobile_button) {
                this._createMobileButton(row, this._mobileButtons.length);
            }
        }

        const employeeIds = hotkeys
            .filter((row) => row.action === "set_salesperson" && row.employee_id)
            .map((row) =>
                Array.isArray(row.employee_id) ? row.employee_id[0] : row.employee_id
            );
        if (employeeIds.length) {
            try {
                await this.pos.data.read("hr.employee", employeeIds, ["name"]);
            } catch (error) {
                console.warn(
                    "[pos_cashier_tools] No se pudieron preload empleados:",
                    error
                );
            }
        }

        const pendingProductId = cashierToolsState.pendingNewOrderProductId;
        if (pendingProductId) {
            cashierToolsState.pendingNewOrderProductId = null;
            await this._addPendingNewOrderProduct(pendingProductId);
        }

        if (cashierToolsState.selectLastLineOnReturn && cashierToolsState.returnedFromPayment) {
            this._selectLastOrderline();
        }
        if (cashierToolsState.priceModeOnReturn && cashierToolsState.returnedFromPayment) {
            this.pos.numpadMode = "price";
        }
        cashierToolsState.returnedFromPayment = false;
    },

    _applyMobileProductPane() {
        if (this.ui.isSmall && cashierToolsState.mobileCartOnProductScreen) {
            this.pos.mobile_pane = "left";
        }
    },

    _createMobileButton(row, index) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = row.mobile_button_icon || "+";
        button.setAttribute("aria-label", _t("Acceso Rapido"));
        Object.assign(button.style, {
            position: "fixed",
            right: "16px",
            bottom: `${16 + index * 64}px`,
            width: "52px",
            height: "52px",
            borderRadius: "50%",
            border: "none",
            backgroundColor: "#00a09d",
            color: "#ffffff",
            fontSize: "22px",
            lineHeight: "52px",
            textAlign: "center",
            padding: "0",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.35)",
            zIndex: "1000",
            cursor: "pointer",
        });
        button.addEventListener("click", () => this._runHotkeyAction(row));

        document.body.appendChild(button);
        this._mobileButtons.push(button);
    },

    _runHotkeyAction(row) {
        this._discardDigitBurst();
        switch (row.action) {
            case "add_product":
                return this._addConfiguredProduct(row, { priceMode: false });
            case "add_product_price":
                return this._addConfiguredProduct(row, { priceMode: true });
            case "delete_line":
                return this._deleteSelectedLine();
            case "numpad_quantity":
                return this.onNumpadClick("quantity");
            case "numpad_price":
                this.numberBufferService.reset();
                this.pos.numpadMode = "price";
                return;
            case "numpad_discount":
                this.numberBufferService.reset();
                this.pos.numpadMode = "discount";
                return;
            case "double_zero":
                return this._sendZeroDigits(2);
            case "triple_zero":
                return this._sendZeroDigits(3);
            case "go_to_payment":
                return this.pos.pay();
            case "set_salesperson":
                return this._setSalesperson(row);
            case "deselect_line":
                return this._deselectLine();
            case "reprint_last":
                return this._reprintLastReceipt();
            case "cancel_order":
                return this._cancelCurrentOrder();
            case "focus_search":
                return this._focusSearch();
            default:
                console.warn("[pos_cashier_tools] Unknown hotkey action:", row.action);
        }
    },

    async onNumpadClick(buttonValue) {
        const order = this.pos.getOrder();
        const line = order?.getSelectedOrderline();
        const isCashierToolsWeighableLine =
            buttonValue === "quantity" &&
            cashierToolsState.scalePayTotalPrice &&
            !order?.isRefund &&
            !line?.combo_parent_id &&
            line?.product_id?.product_tmpl_id?.to_weight;

        if (!isCashierToolsWeighableLine) {
            return super.onNumpadClick(...arguments);
        }

        this.numberBufferService.capture();
        this.numberBufferService.reset();

        const overridedValues = {};
        if (order.pricelist_id) {
            overridedValues.pricelist = order.pricelist_id;
        }
        if (order.fiscal_position_id) {
            overridedValues.fiscalPosition = order.fiscal_position_id;
        }

        const pricePerUnit = line.product_id.getTaxDetails({
            overridedValues,
        }).total_included;
        const weight = await makeAwaitable(this.dialog, ScalePricePopup, {
            pricePerUnit,
            currencySymbol: line.currency?.symbol || "$",
            title: _t("Editar cantidad por precio total"),
        });

        if (weight !== undefined && weight !== null) {
            line.setQuantity(weight);
        }
        this.numberBufferService.reset();
    },

    async _addConfiguredProduct(row, { priceMode }) {
        const order = this.pos.getOrder();
        if (!order || !row.product_id) {
            return;
        }
        const productId = Array.isArray(row.product_id) ? row.product_id[0] : row.product_id;
        const product = this.pos.models["product.product"].get(productId);
        if (!product) {
            this.dialog.add(AlertDialog, {
                title: _t("Acceso Rapido"),
                body: _t(
                    "El producto configurado para este atajo no esta " +
                    "disponible en esta sesion. Verifica que tenga " +
                    "'Disponible en TPV' activado y que pertenezca a " +
                    "una categoria cargada."
                ),
            });
            return;
        }

        const vals = {
            product_id: product,
            product_tmpl_id: product.product_tmpl_id,
        };
        if (priceMode) {
            vals.price_unit = product.lst_price || 0;
        }

        try {
            const line = await this.pos.addLineToCurrentOrder(vals, {});
            if (line) {
                this.numberBufferService.reset();
                if (priceMode) {
                    this.pos.numpadMode = "price";
                }
            }
        } catch (error) {
            console.error("[pos_cashier_tools] Failed to add product via hotkey:", error);
            this.dialog.add(AlertDialog, {
                title: _t("Acceso Rapido"),
                body: _t(
                    "No se pudo agregar el articulo. Intentalo de nuevo " +
                    "o contacta a tu administrador si el problema " +
                    "persiste."
                ),
            });
        }
    },

    /**
     * Agrega el producto indicado a la orden actual en modo precio.
     * Se usa desde el flujo de "Nueva Orden + Producto en Precio"
     * disparado desde ReceiptScreen.
     *
     * Diferencia clave con `_addConfiguredProduct`: si el producto no
     * esta cargado en la sesion POS, lo pide al servidor con
     * `pos.loadNewProducts` antes de agregarlo. En el flujo normal de
     * hotkeys, el gerente elige productos que ya estan visibles en la
     * pantalla, asi que raramente faltan; en este flujo, el producto
     * puede no haberse cargado nunca en la sesion, y forzar la carga
     * bajo demanda es mas robusto que fallar silenciosamente.
     */
    async _addPendingNewOrderProduct(productId) {
        let product = this.pos.models["product.product"].get(productId);
        if (!product) {
            try {
                await this.pos.loadNewProducts([["id", "=", productId]]);
            } catch (error) {
                console.error(
                    "[pos_cashier_tools] Failed to load pending product:",
                    error
                );
            }
            product = this.pos.models["product.product"].get(productId);
        }
        if (!product) {
            this.notification.add(
                _t("El producto configurado no esta disponible en esta sesion."),
                { type: "warning" }
            );
            return;
        }

        const vals = {
            product_id: product,
            product_tmpl_id: product.product_tmpl_id,
            price_unit: product.lst_price || 0,
        };
        try {
            const line = await this.pos.addLineToCurrentOrder(vals, {});
            if (line) {
                this.numberBufferService.reset();
                this.pos.numpadMode = "price";
            }
        } catch (error) {
            console.error(
                "[pos_cashier_tools] Failed to add product to new order:",
                error
            );
            this.notification.add(
                _t("No se pudo agregar el producto a la nueva orden."),
                { type: "danger" }
            );
        }
    },

    _deleteSelectedLine() {
        const order = this.pos.getOrder();
        if (!order) {
            return;
        }
        let selectedLine = order.getSelectedOrderline();
        if (!selectedLine) {
            return;
        }
        if (selectedLine.combo_parent_id) {
            selectedLine = selectedLine.combo_parent_id;
        }
        order.removeOrderline(selectedLine);
        this.numberBufferService.reset();
    },

    /**
     * Moves the selected order line by `direction` positions
     * (+1 = next/down, -1 = previous/up) within the current
     * order's line list.
     *
     * Falls back to selecting the first line (down) or last line
     * (up) when nothing is currently selected, so the first
     * arrow press always has a visible effect.
     *
     * Skips combo child lines: navigating through the children of
     * a combo one by one is not useful, and the cashier can already
     * expand a combo explicitly. Only top-level lines (no
     * `combo_parent_id`) participate.
     *
     * Calls `order.selectOrderline(line)` — the same public method
     * ProductScreen itself uses — and resets the number buffer so
     * digits typed for the previous line don't leak into the newly
     * selected one.
     */
    _navigateOrderlines(direction) {
        const order = this.pos.getOrder();
        if (!order) {
            return;
        }
        const lines = order.getOrderlines().filter((l) => !l.combo_parent_id);
        if (!lines.length) {
            return;
        }
        const current = order.getSelectedOrderline();
        const currentIndex = current ? lines.indexOf(current) : -1;

        let nextIndex;
        if (currentIndex === -1) {
            nextIndex = direction > 0 ? 0 : lines.length - 1;
        } else {
            nextIndex = currentIndex + direction;
            if (nextIndex < 0) nextIndex = 0;
            if (nextIndex >= lines.length) nextIndex = lines.length - 1;
        }

        const nextLine = lines[nextIndex];
        if (!nextLine || nextLine === current) {
            return;
        }
        this.numberBufferService.reset();
        this._discardDigitBurst();
        order.selectOrderline(nextLine);
    },

    /**
     * Selecciona la ultima linea de la orden actual, ignorando las
     * lineas hijas de combos.
     *
     * Se usa cuando el cajero vuelve a ProductScreen desde
     * PaymentScreen y tiene activada la opcion "Seleccionar Ultima
     * Linea al Volver". El objetivo es que la linea que estaba
     * trabajando antes de ir a cobrar quede seleccionada de nuevo,
     * lista para seguir editandola.
     *
     * Si la orden esta vacia, no hace nada.
     */
    _selectLastOrderline() {
        const order = this.pos.getOrder();
        if (!order) return;
        const lines = order.getOrderlines().filter((l) => !l.combo_parent_id);
        if (!lines.length) return;
        const lastLine = lines[lines.length - 1];
        this.numberBufferService.reset();
        this._discardDigitBurst();
        order.selectOrderline(lastLine);
    },

    /**
     * Adjusts the quantity of the currently selected order line by
     * `delta` (+1 / -1). Uses `line.setQuantity()` which is the public
     * API the POS itself uses for quantity changes — it handles the
     * price recomputation and line-merging side effects internally.
     *
     * Refuses to go below 1: decreasing to 0 would silently delete the
     * line, which is confusing when the cashier just wanted to adjust.
     * The dedicated "delete line" hotkey already covers full deletion.
     *
     * Silently does nothing on combo child lines (they have their own
     * quantity semantics that differ from top-level lines) or on
     * refund orders (where Odoo itself blocks quantity edits).
     */
    _adjustSelectedLineQuantity(delta) {
        const order = this.pos.getOrder();
        if (!order) return;
        const line = order.getSelectedOrderline();
        if (!line) return;
        if (line.combo_parent_id) return;
        if (order.isRefund) {
            this.notification.add(
                _t("No se puede cambiar la cantidad de una devolucion."),
                { type: "warning" }
            );
            return;
        }
        const newQty = line.qty + delta;
        if (newQty < 1) {
            return;
        }
        this.numberBufferService.reset();
        this._discardDigitBurst();
        line.setQuantity(newQty);
    },

    _setSalesperson(row) {
        const order = this.pos.getOrder();
        if (!order || !row.employee_id) {
            return;
        }
        const employeeId = Array.isArray(row.employee_id)
            ? row.employee_id[0]
            : row.employee_id;
        const employee = this.pos.models["hr.employee"].get(employeeId);
        if (!employee) {
            console.warn(
                "[pos_cashier_tools] Employee not loaded into POS registry:",
                employeeId
            );
            return;
        }
        order.employee_id = employee;
        this.notification.add(
            _t("Vendedor: %s", employee.name),
            { type: "success" }
        );
    },

    _deselectLine() {
        const order = this.pos.getOrder();
        if (!order) {
            return;
        }
        order.deselectOrderline();
        this.numberBufferService.reset();
    },

    _sendZeroDigits(count) {
        for (let i = 0; i < count; i++) {
            this.numberBufferService.sendKey("0");
        }
        this.numberBufferService.capture();
    },

    /**
     * Reimprime el ticket de la última orden pagada de la sesión
     * actual.
     */
    async _reprintLastReceipt() {
        const orders = this.pos.models["pos.order"].getAll();
        const paidOrders = orders
            .filter((o) => ["paid", "done", "invoiced"].includes(o.state))
            .sort((a, b) => toMillis(b.date_order) - toMillis(a.date_order));
        const lastOrder = paidOrders[0];
        if (!lastOrder) {
            this.notification.add(
                _t("No hay tickets previos para reimprimir."),
                { type: "warning" }
            );
            return;
        }
        try {
            await this.pos.printReceipt({ order: lastOrder });
        } catch (error) {
            console.error("[pos_cashier_tools] Failed to reprint receipt:", error);
            this.notification.add(
                _t("No se pudo reimprimir el ticket."),
                { type: "danger" }
            );
        }
    },

    /**
     * Cancela la orden actual tras confirmación explícita.
     *
     * La guardia global en `_installKeyboardInterceptors` ya impide
     * que la tecla se dispare mientras hay un diálogo abierto, pero
     * se añade además una bandera local como red de seguridad contra
     * el caso extremo de dos pulsaciones muy rápidas antes de que el
     * diálogo se registre en el servicio.
     *
     * Los callbacks `confirm` y `cancel` limpian la bandera para que
     * el próximo intento vuelva a funcionar. Si el usuario cierra el
     * diálogo con Escape o clic fuera, Odoo llama a `cancel`
     * automáticamente.
     */
    _cancelCurrentOrder() {
        if (this._cancelConfirmOpen) {
            return;
        }
        const order = this.pos.getOrder();
        if (!order) {
            return;
        }
        const hasLines = order.getOrderlines().length > 0;
        const hasPartner = Boolean(order.getPartner && order.getPartner());
        if (!hasLines && !hasPartner) {
            return;
        }
        this._cancelConfirmOpen = true;
        this.dialog.add(ConfirmationDialog, {
            title: _t("Cancelar Orden"),
            body: _t("Seguro que quieres cancelar la orden actual? Se perderan todas las lineas y los datos del cliente asociados."),
            confirmLabel: _t("Cancelar Orden"),
            cancelLabel: _t("Volver"),
            confirm: () => {
                this._cancelConfirmOpen = false;
                this.numberBufferService.reset();
                this._discardDigitBurst();

                const orderToCancel = this.pos.getOrder();
                if (orderToCancel) {
                    if (typeof this.pos.removeOrder === "function") {
                        try {
                            this.pos.removeOrder(orderToCancel);
                        } catch (err) {
                            console.warn("[pos_cashier_tools] pos.removeOrder failed, falling back to order.delete():", err);
                            if (typeof orderToCancel.delete === "function") {
                                try { orderToCancel.delete(); }
                                catch (err2) { console.error("[pos_cashier_tools] order.delete also failed:", err2); }
                            }
                        }
                    } else if (typeof orderToCancel.delete === "function") {
                        try { orderToCancel.delete(); }
                        catch (err) { console.error("[pos_cashier_tools] order.delete failed:", err); }
                    } else {
                        console.warn("[pos_cashier_tools] No public API to remove the current order; only a new empty order will be created.");
                    }
                }
                this.pos.addNewOrder();
            },
            cancel: () => {
                this._cancelConfirmOpen = false;
            },
        });
    },

    /**
     * Pone el foco en la barra de búsqueda del Product Screen.
     *
     * Pensado especialmente para usarse junto con el interruptor
     * "Buscador Solo con Clic": con ese flag activo, la barra nunca
     * recibe el foco automáticamente, así que un atajo que la enfoque
     * es la única forma de acceder a ella sin ratón.
     */
    _focusSearch() {
        if (this._searchGuardInstalled) {
            this._searchExplicitFocus = true;
        }

        const candidates = [
            ".pos-search-bar input",
            ".search-bar input",
            ".o_searchview_input",
            ".product-screen input.o_input",
            ".rightpane input.o_input",
        ];
        let target = null;
        for (const selector of candidates) {
            const el = document.querySelector(selector);
            if (el && !el.disabled && el.offsetParent !== null) {
                target = el;
                break;
            }
        }
        if (!target) {
            const inputs = document.querySelectorAll("input");
            for (const el of inputs) {
                if (el.type && el.type !== "text") continue;
                if (el.disabled) continue;
                if (el.offsetParent === null) continue;
                if (el.closest('[role="dialog"]')) continue;
                target = el;
                break;
            }
        }

        if (target) {
            target.focus();
        } else {
            console.warn(
                "[pos_cashier_tools] No se encontro la barra de busqueda " +
                "para enfocar."
            );
        }
    },

    _installSearchFocusGuard() {
        if (this._searchGuardInstalled) {
            return;
        }
        this._searchGuardInstalled = true;
        this._searchExplicitFocus = false;

        this._searchGuardMousedown = (event) => {
            const t = event.target;
            if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) {
                this._searchExplicitFocus = true;
            }
        };
        this._searchGuardFocusin = (event) => {
            const t = event.target;
            if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA")) {
                return;
            }
            if (t.closest('[role="dialog"]')) {
                return;
            }
            if (this._searchExplicitFocus) {
                return;
            }
            setTimeout(() => {
                if (!this._searchExplicitFocus && document.activeElement === t) {
                    t.blur();
                }
            }, 0);
        };
        this._searchGuardFocusout = (event) => {
            const t = event.target;
            if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) {
                this._searchExplicitFocus = false;
            }
        };

        window.addEventListener("mousedown", this._searchGuardMousedown, true);
        window.addEventListener("touchstart", this._searchGuardMousedown, true);
        window.addEventListener("focusin", this._searchGuardFocusin, true);
        window.addEventListener("focusout", this._searchGuardFocusout, true);

        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
            active.blur();
        }
    },

    _uninstallSearchFocusGuard() {
        if (!this._searchGuardInstalled) {
            return;
        }
        this._searchGuardInstalled = false;
        window.removeEventListener("mousedown", this._searchGuardMousedown, true);
        window.removeEventListener("touchstart", this._searchGuardMousedown, true);
        window.removeEventListener("focusin", this._searchGuardFocusin, true);
        window.removeEventListener("focusout", this._searchGuardFocusout, true);
    },
});
