/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { onWillUnmount } from "@odoo/owl";
import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";
import { NumberPopup } from "@point_of_sale/app/components/popups/number_popup/number_popup";
import { enhancedButtons } from "@point_of_sale/app/components/numpad/numpad";
import { makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { parseFloat } from "@web/views/fields/parsers";
import {
    cashierToolsState,
    saveToCache,
    readFromCache,
} from "@pos_cashier_tools/app/shared/shared_state";

patch(PaymentScreen.prototype, {
    setup() {
        super.setup();
        this.orm = useService("orm");
        this.dialog = useService("dialog");
        this.numberBufferService = useService("number_buffer");

        this._hotkeyRows = [];
        this._digitBurst = {
            digits: [],
            timestamps: [],
            idleTimer: null,
            cooldownUntil: 0,
        };

        this._installKeyboardInterceptors();
        this._cashierToolsPaymentConfigPromise = this._loadValidatePaymentConfig();

        onWillUnmount(() => {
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
        });
    },

    async addNewPaymentLine(paymentMethod) {
        await this._cashierToolsPaymentConfigPromise;
        const added = await super.addNewPaymentLine(paymentMethod);
        if (
            !added ||
            !this.ui.isSmall ||
            !cashierToolsState.mobilePaymentAmountPopup ||
            this._cashierToolsAmountPopupOpen
        ) {
            return added;
        }

        const paymentLine = this.selectedPaymentLine;
        if (!paymentLine) {
            return added;
        }

        this._cashierToolsAmountPopupOpen = true;
        try {
            const amount = await makeAwaitable(this.dialog, NumberPopup, {
                title: _t("New amount"),
                buttons: enhancedButtons(),
                startingValue: this.env.utils.formatCurrency(
                    paymentLine.getAmount(),
                    false
                ),
            });
            if (amount !== undefined) {
                this.updateSelectedPaymentline(parseFloat(amount));
            }
        } finally {
            this._cashierToolsAmountPopupOpen = false;
        }
        return added;
    },

    _installKeyboardInterceptors() {
        this._hotkeyKeydown = (event) => {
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

            if (event.key === "Escape" && cashierToolsState.escapeAsBack) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this._goBackToProductScreen();
                return;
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
                this._runPaymentHotkeyAction(row);
                return;
            }

            if (cashierToolsState.instantNumpad && /^[0-9]$/.test(event.key)) {
                event.preventDefault();
                this._handleInstantDigit(event.key);
            }
        };

        this._hotkeyKeyup = (event) => {
            if (event.ctrlKey || event.metaKey || event.altKey) {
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

    async _loadValidatePaymentConfig() {
        const configId = this.pos.config.id;
        const cacheKey = "payment_config_" + configId;
        let configData = null;
        let hotkeys = null;

        try {
            const [configResult, hotkeysResult] = await Promise.all([
                this.orm.read(
                    "pos.config",
                    [configId],
                    [
                        "pos_cashier_tools_double_zero_numpad",
                        "pos_cashier_tools_plus_as_backspace",
                        "pos_cashier_tools_instant_numpad",
                        "pos_cashier_tools_escape_as_back",
                        "pos_cashier_tools_mobile_payment_amount_popup",
                        "pos_cashier_tools_mobile_colombian_numpad",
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
                        ["action", "in", [
                            "validate_payment", "pay_with_method",
                            "pay_exact_amount", "go_back",
                        ]],
                    ],
                    ["hotkey", "action", "payment_method_id"]
                ),
            ]);
            configData = configResult[0];
            hotkeys = hotkeysResult;
            saveToCache(cacheKey, { config: configData, hotkeys });
        } catch (error) {
            console.warn(
                "[pos_cashier_tools] RPC payment fallo, intentando cache:",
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
                "[pos_cashier_tools] No hay config de pago disponible."
            );
            return;
        }

        const c = configData;
        cashierToolsState.doubleZeroOnNumpad = Boolean(c.pos_cashier_tools_double_zero_numpad);
        cashierToolsState.plusAsBackspace = Boolean(c.pos_cashier_tools_plus_as_backspace);
        cashierToolsState.instantNumpad = Boolean(c.pos_cashier_tools_instant_numpad);
        cashierToolsState.escapeAsBack = Boolean(c.pos_cashier_tools_escape_as_back);
        cashierToolsState.mobilePaymentAmountPopup = Boolean(
            c.pos_cashier_tools_mobile_payment_amount_popup
        );
        cashierToolsState.mobileColombianNumpad = Boolean(
            c.pos_cashier_tools_mobile_colombian_numpad
        );
        cashierToolsState.barcodeAvgIntervalMs = c.pos_cashier_tools_barcode_avg_interval_ms || 10;
        cashierToolsState.barcodeMinChars = c.pos_cashier_tools_barcode_min_chars || 3;
        cashierToolsState.digitCommitIdleMs = c.pos_cashier_tools_digit_commit_idle_ms || 25;
        cashierToolsState.barcodeCooldownMs = c.pos_cashier_tools_barcode_cooldown_ms || 250;

        this._hotkeyRows = hotkeys;
    },

    /**
     * Dispatches a configured payment-screen hotkey row to its action.
     */
    _runPaymentHotkeyAction(row) {
        switch (row.action) {
            case "validate_payment":
                return this.validateOrder();
            case "go_back":
                this._goBackToProductScreen();
                return;
            case "pay_with_method":
                return this._payWithMethod(row.payment_method_id);
            case "pay_exact_amount":
                return this._payExactAmount(row.payment_method_id);
            default:
                console.warn(
                    "[pos_cashier_tools] Unknown payment hotkey action:",
                    row.action
                );
        }
    },

    /**
     * Vuelve a la pantalla de Productos para la orden actual.
     *
     * El POS de Odoo 19 no expone el servicio `router` del web client
     * — usa su propio mecanismo interno. Además, el nombre exacto del
     * método de navegación ha cambiado entre builds menores, así que
     * en lugar de depender de un único método se prueban varias vías
     * en orden descendente de "oficialidad":
     *
     *   1. `pos.navigate(screenName, params)` — API del pos_store en
     *      las builds modernas.
     *   2. `pos.showScreen(screenName, params)` — nombre antiguo, se
     *      mantiene por compatibilidad entre versiones.
     *   3. `env.services.router.navigate(url)` — si por casualidad el
     *      servicio sí está registrado en esta build.
     *   4. `window.location.href = url` — último recurso. Provoca un
     *      recargado de la SPA del POS, pero garantiza que el cajero
     *      llega a la pantalla de Productos en el peor caso.
     *
     * El orden importa: los primeros tres mantienen el estado del POS
     * en memoria; el cuarto lo pierde. Solo se llega al cuarto si
     * ninguna de las APIs esperadas existe, lo cual indicaría que la
     * versión de Odoo es inesperadamente distinta a la prevista.
     *   /pos/ui/<config_id>/product/<orderUuid>
     */
    _goBackToProductScreen() {
        const orderUuid = this.props.orderUuid;
        if (!orderUuid) {
            console.warn(
                "[pos_cashier_tools] go_back: orderUuid no disponible"
            );
            return;
        }
        const url =
            "/pos/ui/" + odoo.pos_config_id + "/product/" + orderUuid;

        cashierToolsState.returnedFromPayment = true;

        if (this.pos && typeof this.pos.navigate === "function") {
            try {
                this.pos.navigate("ProductScreen", { orderUuid });
                return;
            } catch (error) {
                console.warn(
                    "[pos_cashier_tools] pos.navigate fallo, probando siguiente metodo:",
                    error
                );
            }
        }
        if (this.pos && typeof this.pos.showScreen === "function") {
            try {
                this.pos.showScreen("ProductScreen", { orderUuid });
                return;
            } catch (error) {
                console.warn(
                    "[pos_cashier_tools] pos.showScreen fallo, probando siguiente metodo:",
                    error
                );
            }
        }
        const router = this.env && this.env.services && this.env.services.router;
        if (router && typeof router.navigate === "function") {
            try {
                router.navigate(url);
                return;
            } catch (error) {
                console.warn(
                    "[pos_cashier_tools] router.navigate fallo, cayendo a window.location:",
                    error
                );
            }
        }
        console.warn(
            "[pos_cashier_tools] Ninguna API de navegacion disponible; " +
            "recargando la pagina para volver a ProductScreen."
        );
        window.location.href = url;
    },

    /**
     * Adds a payment line with the given method for the full remaining
     * due amount and validates the order immediately.
     *
     * `payment_method_id` is loaded from POS model data as an ID; the
     * lookup below also supports `[id, name]` pairs for compatibility.
     * `addNewPaymentLine` receives a real model instance, not a raw ID.
     *
     * Refuses when:
     *  - the method is missing (misconfigured row),
     *  - the order is already fully paid (nothing to add),
     *  - the method uses a payment terminal that is not
     *    fast-payment enabled: in that case the terminal must be
     *    allowed to run its own flow and validate on its own, so we
     *    only add the line and stop there.
     */
    async _payWithMethod(rawMethodId) {
        const methodId = Array.isArray(rawMethodId)
            ? rawMethodId[0]
            : rawMethodId;
        if (!methodId) {
            console.warn("[pos_cashier_tools] pay_with_method: no method configured");
            return;
        }
        const method = this.pos.models["pos.payment.method"].get(methodId);
        if (!method) {
            console.warn(
                "[pos_cashier_tools] pay_with_method: method not loaded",
                methodId
            );
            return;
        }
        const order = this.pos.getOrder();
        if (!order) return;
        if (order.isPaid && order.isPaid()) {
            this.notification.add(
                _t("La orden ya esta pagada."),
                { type: "warning" }
            );
            return;
        }

        const due = order.remainingDue;
        if (!due || due <= 0) {
            this.notification.add(
                _t("No hay monto pendiente por cobrar en esta orden."),
                { type: "warning" }
            );
            return;
        }

        const amountDue = due;
        const added = await this.addNewPaymentLine(method);
        if (!added) {
            return;
        }

        this.numberBuffer.set(amountDue.toString());
        this.updateSelectedPaymentline(amountDue);

        if (method.use_payment_terminal && !method.payment_terminal?.fastPayments) {
            return;
        }

        this.validateOrder();
    },

    /**
     * Pays the exact remaining due without any typing. Prefers the
     * payment method configured on the hotkey row; falls back to the
     * first cash method available on the POS; if none, the first
     * configured method.
     *
     * Uses `addNewPaymentLine` so the same side effects (line
     * selection, terminal kickoff for fast payments) apply as if the
     * cashier had tapped the method manually.
     */
    async _payExactAmount(rawMethodId) {
        const methodId = Array.isArray(rawMethodId)
            ? rawMethodId[0]
            : rawMethodId;
        let method = null;
        if (methodId) {
            method = this.pos.models["pos.payment.method"].get(methodId);
        }
        if (!method) {
            const methods = this.pos.config.payment_method_ids
                .slice()
                .sort((a, b) => a.sequence - b.sequence);
            method = methods.find((m) => m.type === "cash") || methods[0];
        }
        if (!method) {
            this.notification.add(
                _t("No hay metodos de pago configurados en este TPV."),
                { type: "warning" }
            );
            return;
        }

        const order = this.pos.getOrder();
        if (!order) return;
        if (order.isPaid && order.isPaid()) {
            this.notification.add(
                _t("La orden ya esta pagada."),
                { type: "warning" }
            );
            return;
        }

        const due = order.remainingDue;
        if (!due || due <= 0) {
            this.notification.add(
                _t("No hay monto pendiente por cobrar en esta orden."),
                { type: "warning" }
            );
            return;
        }

        const amountDue = due;
        const added = await this.addNewPaymentLine(method);
        if (!added) {
            return;
        }
        this.numberBuffer.set(amountDue.toString());
        this.updateSelectedPaymentline(amountDue);

        if (method.use_payment_terminal && !method.payment_terminal?.fastPayments) {
            return;
        }
        this.validateOrder();
    },
});
