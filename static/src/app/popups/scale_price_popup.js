/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { Component, onMounted, useRef, useState } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { PosStore } from "@point_of_sale/app/services/pos_store";
import { makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { cashierToolsState } from "@pos_cashier_tools/app/shared/shared_state";

const PRICE_WEIGHT_HANDLED = Symbol("pos_cashier_tools_price_weight_handled");

export class ScalePricePopup extends Component {
    static template = "pos_cashier_tools.ScalePricePopup";
    static components = { Dialog };
    static props = {
        getPayload: Function,
        close: Function,
        pricePerUnit: Number,
        currencySymbol: String,
        title: { type: String, optional: true },
    };

    setup() {
        this.dialog = useService("dialog");
        this.ui = useService("ui");
        this.uiState = useState({ manualPrice: "" });
        this.priceInputRef = useRef("priceInput");

        onMounted(() => {
            if (!this.ui.isSmall) {
                this.priceInputRef.el?.focus();
            }
        });
    }

    get title() {
        return this.props.title || _t("Pago por precio total");
    }

    get currencySymbol() {
        return this.props.currencySymbol;
    }

    formatPrice(value) {
        if (!value) {
            return "";
        }
        return value.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }

    onInputPrice(event) {
        const raw = event.target.value.replace(/\D/g, "");
        const formatted = this.formatPrice(raw);
        if (event.target.value !== formatted) {
            event.target.value = formatted;
        }
        this.uiState.manualPrice = formatted;
    }

    onKeydown(event) {
        const allowedKeys = [
            "Backspace",
            "Delete",
            "Tab",
            "ArrowLeft",
            "ArrowRight",
            "Enter",
        ];
        const isNumber = /^[0-9]$/.test(event.key);
        const isCtrl = event.ctrlKey || event.metaKey;
        const isDoubleZeroKey =
            event.key === "." &&
            event.code === "NumpadDecimal" &&
            cashierToolsState.doubleZeroOnNumpad;
        const isPlusBackspaceKey =
            event.key === "+" && cashierToolsState.plusAsBackspace;

        if (
            !isNumber &&
            !allowedKeys.includes(event.key) &&
            !isCtrl &&
            !isDoubleZeroKey &&
            !isPlusBackspaceKey
        ) {
            event.preventDefault();
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.confirmByPrice();
            return;
        }

        if (
            event.key === "." &&
            event.code === "NumpadDecimal" &&
            cashierToolsState.doubleZeroOnNumpad
        ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            const raw = this.getRawPrice() + "00";
            this.uiState.manualPrice = this.formatPrice(raw);
            return;
        }

        if (event.key === "Backspace" && cashierToolsState.clearBufferOnBackspace) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.uiState.manualPrice = "";
            return;
        }

        if (event.key === "+" && cashierToolsState.plusAsBackspace) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (cashierToolsState.clearBufferOnBackspace) {
                this.uiState.manualPrice = "";
            } else {
                this.uiState.manualPrice = this.formatPrice(
                    this.getRawPrice().slice(0, -1)
                );
            }
        }
    }

    getRawPrice() {
        return String(this.uiState.manualPrice || "").replace(/\D/g, "");
    }

    onNumpadClick(value) {
        const rawPrice = this.getRawPrice();
        if (value === "clear") {
            this.uiState.manualPrice = "";
        } else if (value === "Backspace") {
            this.uiState.manualPrice = this.formatPrice(
                cashierToolsState.clearBufferOnBackspace
                    ? ""
                    : rawPrice.slice(0, -1)
            );
        } else {
            this.uiState.manualPrice = this.formatPrice(rawPrice + value);
        }
    }

    confirmByPrice() {
        const rawPrice = this.getRawPrice();
        const price = rawPrice ? Number(rawPrice) : this.props.pricePerUnit;
        if (!Number.isFinite(price) || price <= 0) {
            return;
        }

        const pricePerUnit = this.props.pricePerUnit;

        if (!Number.isFinite(pricePerUnit) || pricePerUnit <= 0) {
            this.dialog.add(AlertDialog, {
                title: _t("Error"),
                body: _t("No se pudo detectar el precio por kilo del producto."),
            });
            return;
        }

        let weight = Math.round((price / pricePerUnit) / 0.005) * 0.005;
        if (weight <= 0) {
            weight = 0.005;
        }

        this.props.getPayload(Number(weight.toFixed(3)));
        this.props.close();
    }

    cancel() {
        this.props.close();
    }
}

let scalePriceConfigPromise;

patch(PosStore.prototype, {
    async addLineToOrder(vals, order, opts = {}, configure = true) {
        // CORRECCIÓN: Usar this.models en lugar de this.data.models
        const productTemplate = typeof vals.product_tmpl_id === "number"
            ? this.models["product.template"].get(vals.product_tmpl_id)
            : vals.product_tmpl_id;

        if (
            configure &&
            productTemplate?.to_weight &&
            (await this._isScalePricePopupEnabled())
        ) {
            let product = vals.product_id || productTemplate.product_variant_ids[0];
            if (typeof product === "number") {
                product = this.models["product.product"].get(product);
            }

            if (product) {
                const overridedValues = {};
                if (order.pricelist_id) {
                    overridedValues.pricelist = order.pricelist_id;
                }
                if (order.fiscal_position_id) {
                    overridedValues.fiscalPosition = order.fiscal_position_id;
                }

                // CORRECCIÓN: Protección por si getTaxDetails falla
                let pricePerUnit = product.lst_price || 0;
                try {
                    const taxDetails = product.getTaxDetails({ overridedValues });
                    if (taxDetails && taxDetails.total_included !== undefined) {
                        pricePerUnit = taxDetails.total_included;
                    }
                } catch (error) {
                    console.warn("[pos_cashier_tools] Error calculando precio con impuestos:", error);
                }

                if (pricePerUnit > 0) {
                    const weight = await makeAwaitable(
                        this.env.services.dialog,
                        ScalePricePopup,
                        {
                            pricePerUnit,
                            currencySymbol: this.currency?.symbol || "$",
                        }
                    );
                    if (!weight) {
                        return; // El usuario canceló
                    }

                    vals = { ...vals, qty: weight };
                    vals[PRICE_WEIGHT_HANDLED] = true;
                }
            }
        }

        return super.addLineToOrder(vals, order, opts, configure);
    },

    async handleWeighableProduct(values, order, configure) {
        if (values[PRICE_WEIGHT_HANDLED]) {
            delete values[PRICE_WEIGHT_HANDLED];
            return true;
        }
        // CORRECCIÓN: Protección por si el método nativo no existe en esta versión
        if (super.handleWeighableProduct) {
            return super.handleWeighableProduct(values, order, configure);
        }
        return true;
    },

    async _isScalePricePopupEnabled() {
        if (cashierToolsState.scalePayTotalPriceLoaded) {
            return cashierToolsState.scalePayTotalPrice;
        }

        if (!scalePriceConfigPromise) {
            scalePriceConfigPromise = this.env.services.orm
                .read(
                    "pos.config",
                    [this.config.id],
                    ["pos_cashier_tools_scale_pay_total"]
                )
                .then((records) => {
                    if (!records.length) {
                        throw new Error("POS configuration was not returned");
                    }
                    cashierToolsState.scalePayTotalPrice = Boolean(
                        records[0].pos_cashier_tools_scale_pay_total
                    );
                    cashierToolsState.scalePayTotalPriceLoaded = true;
                })
                .catch((error) => {
                    scalePriceConfigPromise = null;
                    throw error;
                });
        }

        try {
            await scalePriceConfigPromise;
        } catch (error) {
            console.error(
                "[pos_cashier_tools] No se pudo cargar la configuración del popup de peso:",
                error
            );
            return false;
        }
        return cashierToolsState.scalePayTotalPrice;
    },
});
