/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { Navbar } from "@point_of_sale/app/components/navbar/navbar";

patch(Navbar.prototype, {
    get cashierToolsSyncStatus() {
        const orders = this.pos.models["pos.order"] || [];
        const pendingOrders = orders.filter(
            (order) => order.isUnsyncedPaid && order.state !== "cancel"
        ).length;
        const unsyncedRequests = this.pos.data.network.unsyncData || [];
        const retryFailures = unsyncedRequests.filter(
            (request) => request.try > 1
        ).length;

        return {
            pendingOrders,
            retryFailures,
            title: _t(
                "Ventas pendientes de sincronizar: %s. Operaciones con reintentos: %s.",
                pendingOrders,
                retryFailures
            ),
        };
    },

    /**
     * Sobreescribimos el método nativo de escaneo para evitar que
     * llame a `this.pos.navigate()`. Al navegar a la misma pantalla,
     * Odoo destruye el componente de la cámara antes de que pueda
     * inicializarse, dejando la pantalla en negro.
     */
    onClickScan() {
        if (!this.pos.scanning) {
            // Forzamos que en móvil se muestre el panel de la derecha (donde está la cámara)
            this.pos.mobile_pane = "right";
        }
        // Simplemente alternamos el estado de escaneo
        this.pos.scanning = !this.pos.scanning;
    }
});
