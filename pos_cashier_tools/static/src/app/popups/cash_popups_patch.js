/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { CashMovePopup } from "@point_of_sale/app/components/popups/cash_move_popup/cash_move_popup";
import { NumberPopup } from "@point_of_sale/app/components/popups/number_popup/number_popup";
import { makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { cashierToolsState } from "@pos_cashier_tools/app/shared/shared_state";

let _installed = false;
let _env = null;

function _isCashPopupInput(input) {
    if (!input || !input.closest) {
        return false;
    }
    const dialog = input.closest('[role="dialog"], .modal');
    if (!dialog) {
        return false;
    }
    return Boolean(
        dialog.querySelector(".input-type") ||
        dialog.querySelector(".close-pos-popup") ||
        dialog.querySelector(".opening-cash-section")
    );
}

export function _formatWithThousandSeparator(value) {
    const digits = (value || "").replace(/[^\d]/g, "");
    if (!digits) {
        return "";
    }
    const cleaned = digits.replace(/^0+(?=\d)/, "");
    let groupSep = ".";
    try {
        if (_env && _env.services && _env.services.localization) {
            groupSep = _env.services.localization.thousandsSeparator || ".";
        }
    } catch (error) {
        console.warn(
            "[pos_cashier_tools] No se pudo obtener el separador de miles:",
            error
        );
    }
    return cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
}

function _handleKeydown(event) {
    if (!cashierToolsState.cashPopupsExtras) {
        return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
    }
    const target = event.target;
    if (!target || target.tagName !== "INPUT") {
        return;
    }
    if (!_isCashPopupInput(target) || target.readOnly || target.disabled) {
        return;
    }

    if (event.key === "+") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const val = target.value || "";
        if (!val) {
            return;
        }
        target.value = val.slice(0, -1);
        try {
            target.setSelectionRange(target.value.length, target.value.length);
        } catch (error) {
            console.warn(
                "[pos_cashier_tools] No se pudo ajustar la posicion del cursor:",
                error
            );
        }
        target.dispatchEvent(new Event("input", { bubbles: true }));
        return;
    }

    if (event.key === "." || event.key === ",") {
        event.preventDefault();
        event.stopImmediatePropagation();
        target.value = (target.value || "") + "00";
        try {
            target.setSelectionRange(target.value.length, target.value.length);
        } catch (error) {
            console.warn(
                "[pos_cashier_tools] No se pudo ajustar la posicion del cursor:",
                error
            );
        }
        target.dispatchEvent(new Event("input", { bubbles: true }));
    }
}

function _handleInput(event) {
    if (!cashierToolsState.cashThousandSeparator) {
        return;
    }
    const target = event.target;
    if (!target || target.tagName !== "INPUT" || !_isCashPopupInput(target)) {
        return;
    }

    const raw = target.value || "";
    const formatted = _formatWithThousandSeparator(raw);
    if (formatted === raw) {
        return;
    }

    target.value = formatted;
    try {
        target.setSelectionRange(formatted.length, formatted.length);
    } catch (error) {
        console.warn(
            "[pos_cashier_tools] No se pudo ajustar la posicion del cursor:",
            error
        );
    }
}

export function installCashPopupsHandler(env) {
    if (_installed) {
        return;
    }
    _installed = true;
    _env = env;
    window.addEventListener("keydown", _handleKeydown, true);
    window.addEventListener("input", _handleInput, true);
}

patch(CashMovePopup.prototype, {
    async openNumpadDialog() {
        if (!this.ui.isSmall) {
            return;
        }
        if (!cashierToolsState.cashThousandSeparator) {
            return super.openNumpadDialog();
        }
        const result = await makeAwaitable(this.dialog, NumberPopup, {
            title: _t("Amount"),
            startingValue: this.state.amount,
            formatDisplayedValue: (buffer) =>
                _formatWithThousandSeparator(buffer),
        });
        if (result) {
            this.state.amount = result;
        }
    },
});
