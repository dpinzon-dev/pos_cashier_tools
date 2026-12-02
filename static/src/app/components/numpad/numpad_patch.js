/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import {
    Numpad,
    getButtons,
    DECIMAL,
    ZERO,
    BACKSPACE,
    SWITCHSIGN,
} from "@point_of_sale/app/components/numpad/numpad";
import { cashierToolsState } from "@pos_cashier_tools/app/shared/shared_state";

patch(Numpad.prototype, {
    setup() {
        super.setup();

        const numberBuffer = useService("number_buffer");
        const ui = useService("ui");
        const baseOnClick = this.onClick;

        this.onClick = (buttonValue) => {
            if (
                (ui.isSmall || navigator.maxTouchPoints > 0) &&
                cashierToolsState.mobileColombianNumpad &&
                (buttonValue === "00" || buttonValue === "000")
            ) {
                for (let index = 0; index < buttonValue.length; index++) {
                    baseOnClick("0");
                }
                numberBuffer.capture();
                return;
            }

            return baseOnClick(buttonValue);
        };

        this._cashierToolsUi = ui;
    },

    _isTouchColombianNumpad() {
        return (
            this._cashierToolsUi?.isSmall ||
            navigator.maxTouchPoints > 0
        );
    },

    get buttons() {
        const original = this.props.buttons || getButtons([DECIMAL, ZERO, BACKSPACE]);
        const isTouchColombianNumpad =
            this._isTouchColombianNumpad() &&
            cashierToolsState.mobileColombianNumpad;
        const getValue = (button) =>
            button && typeof button === "object" ? button.value : button;
        const asButton = (button) =>
            button && typeof button === "object" ? button : { value: button };

        if (!isTouchColombianNumpad || original.length < 4) {
            return original;
        }

        const lastRow = original.slice(-4);
        const signButton = lastRow.find(
            (button) => getValue(button) === SWITCHSIGN.value
        );
        const zeroButton = lastRow.find(
            (button) => getValue(button) === ZERO.value
        );
        const backspaceButton = lastRow.find(
            (button) => getValue(button) === BACKSPACE.value
        );

        if (!signButton || !zeroButton || !backspaceButton) {
            return original;
        }

        const start = original.length - 4;
        return [
            ...original.slice(0, start),
            { ...asButton(zeroButton), value: "0", text: "0" },
            { ...asButton(zeroButton), value: "00", text: "00" },
            { ...asButton(zeroButton), value: "000", text: "000" },
            original.at(-1),
        ];
    },
});
