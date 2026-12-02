/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { Orderline } from "@point_of_sale/app/components/orderline/orderline";
import { cashierToolsState } from "@pos_cashier_tools/app/shared/shared_state";

patch(Orderline.prototype, {
    setup() {
        super.setup();
        this.numberBuffer = useService("number_buffer");
        this.ui = useService("ui");
    },

    get showCashierToolsDeleteButton() {
        return (
            cashierToolsState.showLineDeleteButton &&
            this.props.mode === "display" &&
            (this.ui.isSmall || navigator.maxTouchPoints > 0)
        );
    },

    deleteCashierToolsLine() {
        const order = this.line.order_id;
        if (!order) {
            return;
        }
        order.removeOrderline(this.line);
        this.numberBuffer.reset();
    },
});
