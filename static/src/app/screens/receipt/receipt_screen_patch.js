/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { onWillUnmount, useState } from "@odoo/owl";
import { ReceiptScreen } from "@point_of_sale/app/screens/receipt_screen/receipt_screen";
import {
    cashierToolsState,
    saveToCache,
    readFromCache,
} from "@pos_cashier_tools/app/shared/shared_state";

/**
 * Añade dos funciones independientes a la pantalla de recibo:
 *
 * 1. Una tarjeta opcional de "Cambio", justo debajo del banner verde
 *    de "Pago exitoso", controlada por el interruptor
 *    `pos_cashier_tools_show_change_on_receipt`.
 *
 * 2. Atajos de teclado opcionales para las acciones que solo tienen
 *    sentido en esta pantalla: "Nueva Orden" e "Imprimir Recibo".
 *    Cada uno se configura como una fila de `pos.cashier.hotkey` con
 *    `action = 'new_order'` o `'print_receipt'`. Ambos se registran
 *    al montar la pantalla y se desmontan al salir, así que nunca
 *    interfieren con los atajos de ProductScreen o PaymentScreen.
 *
 * La configuracion usa RPC con respaldo en cache local para funcionar
 * tambien cuando el POS pierde la conexion.
 *
 * `order.change` se guarda en NEGATIVO cuando al cliente se le debe
 * dinero (confirmado en el recibo impreso, que muestra "-$8.348", y
 * en `payment_screen.js::addTip()`, que envuelve el campo con
 * `Math.abs()`), por eso la comprobación usa el valor absoluto.
 */
patch(ReceiptScreen.prototype, {
    setup() {
        super.setup();
        this.orm = useService("orm");
        this.receiptCashierTools = useState({ showChange: false });
        this._receiptHotkeyRows = [];
        this._loadReceiptCashierToolsConfig();

        onWillUnmount(() => {
            if (this._receiptKeydown) {
                window.removeEventListener("keydown", this._receiptKeydown, true);
                this._receiptKeydown = null;
            }
        });
    },

    async _loadReceiptCashierToolsConfig() {
        const configId = this.pos.config.id;
        const cacheKey = "receipt_config_" + configId;
        let configData = null;
        let hotkeys = null;

        try {
            const [configResult, hotkeysResult] = await Promise.all([
                this.orm.read(
                    "pos.config",
                    [configId],
                    ["pos_cashier_tools_show_change_on_receipt"]
                ),
                this.orm.searchRead(
                    "pos.cashier.hotkey",
                    [
                        ["config_id", "=", configId],
                        ["action", "in", [
                            "new_order", "print_receipt",
                            "new_order_with_product",
                        ]],
                    ],
                    ["hotkey", "action", "product_id"]
                ),
            ]);
            configData = configResult[0];
            hotkeys = hotkeysResult;
            saveToCache(cacheKey, { config: configData, hotkeys });
        } catch (error) {
            console.warn(
                "[pos_cashier_tools] RPC receipt fallo, intentando cache:",
                error
            );
            const cached = readFromCache(cacheKey);
            if (cached) {
                configData = cached.config;
                hotkeys = cached.hotkeys;
            }
        }

        if (!configData) {
            console.warn(
                "[pos_cashier_tools] No hay config de recibo disponible."
            );
            return;
        }

        this.receiptCashierTools.showChange = Boolean(
            configData.pos_cashier_tools_show_change_on_receipt
        );

        if (hotkeys && hotkeys.length) {
            this._installReceiptHotkeys(hotkeys);
        }
    },

    /**
     * Registra un único listener `keydown` en fase de captura que
     * despacha las filas configuradas para esta pantalla.
     *
     * `preventDefault()` + `stopImmediatePropagation()` evitan que el
     * carácter acabe en el campo de email u otro input que el usuario
     * tenga enfocado.
     */
    _installReceiptHotkeys(rows) {
        this._receiptHotkeyRows = rows;
        this._receiptKeydown = (event) => {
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
            const normalizedKey =
                event.key.length === 1 ? event.key.toLowerCase() : event.key;
            const row = this._receiptHotkeyRows.find((r) => r.hotkey === normalizedKey);
            if (!row) {
                return;
            }
            event.preventDefault();
            event.stopImmediatePropagation();
            this._runReceiptHotkeyAction(row);
        };
        window.addEventListener("keydown", this._receiptKeydown, true);
    },

    /**
     * Despacha una fila configurada para la pantalla de recibo.
     * Cada acción usa exactamente el mismo método público que el
     * botón nativo correspondiente en la plantilla del recibo.
     */
    _runReceiptHotkeyAction(row) {
        switch (row.action) {
            case "new_order":
                return this.pos.orderDone(this.currentOrder);
            case "print_receipt":
                return this.pos.printReceipt({ order: this.currentOrder });
            case "new_order_with_product":
                return this._newOrderWithProduct(row);
            default:
                console.warn(
                    "[pos_cashier_tools] Unknown receipt hotkey action:",
                    row.action
                );
        }
    },

    /**
     * Crea una orden nueva y agrega el producto configurado en modo
     * precio, todo en una sola pulsacion.
     *
     * Flujo:
     *  1. Guarda el `product_id` en `cashierToolsState` como pendiente.
     *  2. Llama a `pos.orderDone()`, que cierra la orden actual y
     *     navega a ProductScreen con una orden nueva.
     *  3. ProductScreen, al terminar su `_loadCashierToolsConfig`,
     *     detecta el pendiente y ejecuta la agregacion del producto
     *     con price_mode activado.
     *
     * El paso intermedio por `cashierToolsState` es deliberado: intentar
     * agregar el producto inmediatamente desde esta pantalla depende
     * de que la navegacion a ProductScreen se complete y de que la
     * nueva orden sea ya la "actual" — ambos eventos son asincronos y
     * no exponen una promesa clara. Diferir la accion al montaje de
     * ProductScreen es la forma robusta.
     */
    _newOrderWithProduct(row) {
        const productId = Array.isArray(row.product_id)
            ? row.product_id[0]
            : row.product_id;
        if (!productId) {
            console.warn(
                "[pos_cashier_tools] new_order_with_product: no product configured"
            );
            return;
        }
        cashierToolsState.pendingNewOrderProductId = productId;
        this.pos.orderDone(this.currentOrder);
    },

    get shouldShowChange() {
        return (
            this.receiptCashierTools.showChange &&
            this.currentOrder &&
            Math.abs(this.currentOrder.change) > 0
        );
    },

    get formattedChange() {
        return this.env.utils.formatCurrency(Math.abs(this.currentOrder.change));
    },
});
