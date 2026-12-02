/** @odoo-module **/
// SPDX-License-Identifier: AGPL-3.0-only

import { Component, onMounted, onWillUnmount, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";

/**
 * Acción cliente que mide el intervalo entre caracteres del escáner
 * físico capturando eventos reales de `keydown`, y luego recomienda un
 * valor para `pos_cashier_tools_barcode_avg_interval_ms`.
 *
 * Corre entera en el navegador porque ahí es donde existen realmente
 * los tiempos de teclado — un enfoque por RPC añadiría latencia de red
 * entre caracteres y distorsionaría cada medición.
 *
 * Algoritmo
 * ---------
 * Una "ráfaga" es una secuencia de dígitos separada por menos de
 * IDLE_MS de inactividad. Cada ráfaga se registra como muestra con sus
 * intervalos entre caracteres. El umbral recomendado se deriva de la
 * MEDIANA de todos los intervalos (no la media), así un escaneo
 * mal medido no sesga el resultado:
 *
 *     recomendado = clamp(round(mediana * 1.5), 5, 15)
 *
 * Justificación de las constantes:
 *  - mediana * 1.5 → 50 % de margen sobre la velocidad observada,
 *    cubriendo el jitter normal sin acercarse a la velocidad humana.
 *  - mínimo 5 ms   → por debajo, incluso un humano muy rápido pasaría
 *    el chequeo de "escáner" en el POS, y precios reales se perderían.
 *  - máximo 15 ms  → por encima, un humano moderadamente lento podría
 *    confundirse con un escáner.
 */
class ScannerTestAction extends Component {
    static template = "pos_cashier_tools.ScannerTestAction";
    static props = {
        action: Object,
        actionId: { type: [Number, Boolean], optional: true },
        className: { type: String, optional: true },
    };

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.notification = useService("notification");

        this.state = useState({
            samples: [],
            currentBurst: null,
            isCapturing: true,
        });

        this._IDLE_MS = 500;
        this._idleTimer = null;
        this._onKeydown = this._handleKeydown.bind(this);

        onMounted(() => {
            window.addEventListener("keydown", this._onKeydown, true);
        });

        onWillUnmount(() => {
            window.removeEventListener("keydown", this._onKeydown, true);
            if (this._idleTimer) {
                clearTimeout(this._idleTimer);
                this._idleTimer = null;
            }
        });
    }

    _handleKeydown(event) {
        if (!this.state.isCapturing) {
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (!/^[0-9]$/.test(event.key)) {
            return;
        }

        const now = performance.now();
        if (!this.state.currentBurst) {
            this.state.currentBurst = { digits: [], timestamps: [] };
        }
        this.state.currentBurst.digits.push(event.key);
        this.state.currentBurst.timestamps.push(now);

        if (this._idleTimer) {
            clearTimeout(this._idleTimer);
        }
        this._idleTimer = setTimeout(() => this._closeBurst(), this._IDLE_MS);
    }

    _closeBurst() {
        const burst = this.state.currentBurst;
        this.state.currentBurst = null;
        this._idleTimer = null;
        if (!burst || burst.digits.length < 2) {
            return;
        }

        const intervals = [];
        for (let i = 1; i < burst.timestamps.length; i++) {
            intervals.push(burst.timestamps[i] - burst.timestamps[i - 1]);
        }
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;

        this.state.samples.push({
            digits: burst.digits.join(""),
            intervals,
            avg,
            count: burst.digits.length,
        });
    }

    get allIntervals() {
        return this.state.samples.flatMap((s) => s.intervals);
    }

    get avgInterval() {
        const arr = this.allIntervals;
        if (!arr.length) return 0;
        return arr.reduce((a, b) => a + b, 0) / arr.length;
    }

    get medianInterval() {
        const arr = [...this.allIntervals].sort((a, b) => a - b);
        if (!arr.length) return 0;
        const mid = Math.floor(arr.length / 2);
        return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
    }

    get minInterval() {
        const arr = this.allIntervals;
        return arr.length ? Math.min(...arr) : 0;
    }

    get maxInterval() {
        const arr = this.allIntervals;
        return arr.length ? Math.max(...arr) : 0;
    }

    get recommendedThreshold() {
        if (this.state.samples.length < 2) {
            return 0;
        }
        const median = this.medianInterval;
        if (median <= 0) return 0;
        const raw = Math.round(median * 1.5);
        return Math.max(5, Math.min(15, raw));
    }

    get hasEnoughSamples() {
        return this.state.samples.length >= 2;
    }

    get currentConfigId() {
        return this.props.action?.params?.config_id;
    }

    reset() {
        this.state.samples = [];
        this.state.currentBurst = null;
        if (this._idleTimer) {
            clearTimeout(this._idleTimer);
            this._idleTimer = null;
        }
    }

    async applyRecommendation() {
        const value = this.recommendedThreshold;
        const configId = this.currentConfigId;
        if (!value || !configId) {
            return;
        }
        try {
            await this.orm.write(
                "pos.config",
                [configId],
                { pos_cashier_tools_barcode_avg_interval_ms: value }
            );
            this.notification.add(
                _t("Umbral del escáner actualizado a %s ms.", value),
                { type: "success" }
            );
            this.action.restore();
        } catch (error) {
            console.error("[pos_cashier_tools] Failed to apply threshold:", error);
            this.notification.add(
                _t("No se pudo guardar el umbral. Inténtalo de nuevo."),
                { type: "danger" }
            );
        }
    }

    close() {
        this.action.restore();
    }
}

registry
    .category("actions")
    .add("pos_cashier_tools.scanner_test", ScannerTestAction);
