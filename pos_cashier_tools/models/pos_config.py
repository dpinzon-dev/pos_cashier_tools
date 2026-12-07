# SPDX-License-Identifier: AGPL-3.0-only
# -*- coding: utf-8 -*-
from odoo import _, api, fields, models
from odoo.exceptions import AccessError, ValidationError


class PosConfig(models.Model):
    _inherit = 'pos.config'

    def _check_cashier_settings_access(self, vals):
        if (any(name.startswith('pos_cashier_tools_') or name == 'cashier_hotkey_ids'
                for name in vals) and not self.env.su
                and not self.env.user.has_group(
                    'pos_cashier_tools.group_pos_cashier_tools_manager')):
            raise AccessError(_("Only POS Cashier Tools administrators can change these settings."))

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            self._check_cashier_settings_access(vals)
        return super().create(vals_list)

    def write(self, vals):
        self._check_cashier_settings_access(vals)
        return super().write(vals)

    cashier_hotkey_ids = fields.One2many(
        'pos.cashier.hotkey',
        'config_id',
        string='Atajos de Teclado',
        help=(
            "Atajos de teclado disponibles en la pantalla de Productos "
            "del TPV. Cada fila asigna una tecla a una acción: agregar "
            "un producto concreto, cambiar el modo del numpad, eliminar "
            "la línea seleccionada, o escribir '00'/'000'."
        ),
    )

    pos_cashier_tools_clear_backspace = fields.Boolean(
        string='Backspace Borra Todo el Valor',
        default=False,
        help=(
            "Cuando está activado, al pulsar Backspace mientras se "
            "escribe un precio, cantidad o descuento en la pantalla de "
            "Productos, se borra el valor completo de una sola vez en "
            "lugar de eliminar solo el último dígito. Desactivado por "
            "defecto para conservar el comportamiento nativo del "
            "numpad de Odoo."
        ),
    )

    pos_cashier_tools_double_zero_numpad = fields.Boolean(
        string='Punto del teclado numérico físico como 00',
        default=False,
        help=(
            "Cuando está activado, solo la tecla punto del teclado "
            "numérico físico (NumpadDecimal) escribe '00'. La coma y "
            "el punto de la fila superior del teclado conservan su "
            "comportamiento normal."
        ),
    )

    pos_cashier_tools_line_delete_button = fields.Boolean(
        string='Eliminar líneas desde móviles y pantallas táctiles',
        default=False,
        help=(
            "Cuando está activado, aparece un icono de papelera en las "
            "líneas editables del carrito solo en teléfonos y equipos "
            "con pantalla táctil. No aparece en escritorio sin tacto ni "
            "en el recibo final."
        ),
    )

    pos_cashier_tools_show_change_on_receipt = fields.Boolean(
        string='Mostrar Cambio en Pantalla de Recibo',
        default=False,
        help=(
            "Cuando está activado, la pantalla de recibo (que aparece "
            "justo después de validar un pago) muestra el cambio que se "
            "debe devolver al cliente, debajo del monto pagado. Solo se "
            "muestra cuando la orden realmente tiene cambio a devolver "
            "(cambio > 0), así que las devoluciones y los pagos exactos "
            "no se ven afectados."
        ),
    )

    pos_cashier_tools_plus_as_backspace = fields.Boolean(
        string='Tecla + del Numpad como Backspace',
        default=False,
        help=(
            "Cuando está activado, pulsar la tecla física '+' (normalmente "
            "en la esquina superior derecha del teclado numérico) actúa "
            "como Backspace en lugar de su comportamiento nativo de "
            "cambiar el signo. Útil cuando el cajero necesita corregir "
            "el último dígito rápidamente sin mover la mano a la tecla "
            "Backspace."
        ),
    )

    pos_cashier_tools_instant_numpad = fields.Boolean(
        string='Respuesta Instantánea del Numpad Físico',
        default=False,
        help=(
            "Cuando está activado, los dígitos tecleados en el teclado "
            "físico mientras se edita un precio, cantidad o descuento se "
            "muestran inmediatamente, sin el retraso de detección de "
            "código de barras que Odoo aplica por defecto. Una ráfaga "
            "de caracteres que llegue más rápido que el 'Umbral Escáner' "
            "de abajo se trata como escaneo y se descarta, así que un "
            "lector físico sigue funcionando normal. Desactívalo si el "
            "escáner de esta tienda se comporta de forma rara."
        ),
    )

    pos_cashier_tools_barcode_avg_interval_ms = fields.Integer(
        string='Umbral Escáner (ms entre teclas)',
        default=10,
        help=(
            "Milisegundos promedio entre pulsaciones por debajo de los "
            "cuales una ráfaga de dígitos se trata como escaneo y se "
            "descarta. Escáner típico: ~3 ms. Humano más rápido en "
            "teclado numérico: ~30 ms. Los 10 ms por defecto quedan "
            "cómodos en el medio. Súbelo si un escáner lento está "
            "dejando dígitos en el numpad; bájalo si un cajero rápido "
            "está siendo confundido con un escáner."
        ),
    )

    pos_cashier_tools_barcode_min_chars = fields.Integer(
        string='Caracteres Mínimos para Escáner',
        default=3,
        help=(
            "Cantidad mínima de caracteres consecutivos en una ráfaga "
            "antes de que se active la detección de escáner. Tres es "
            "suficiente: ningún humano pulsa tres teclas a velocidad "
            "de escáner. Súbelo si precios cortos escritos a mano se "
            "están descartando; bájalo si códigos de barras muy cortos "
            "(4-5 caracteres) se están colando en el numpad."
        ),
    )

    pos_cashier_tools_digit_commit_idle_ms = fields.Integer(
        string='Retardo de Confirmación (ms)',
        default=25,
        help=(
            "Milisegundos de inactividad tras el último dígito antes de "
            "que una ráfaga humana se confirme al numpad. Más bajo = "
            "más instantáneo, pero arriesga confirmar antes de que los "
            "primeros caracteres de un escáner lleguen. 25 ms se siente "
            "instantáneo para un humano y da al detector margen "
            "suficiente."
        ),
    )

    pos_cashier_tools_barcode_cooldown_ms = fields.Integer(
        string='Enfriamiento tras Escáner (ms)',
        default=250,
        help=(
            "Después de que una ráfaga se detecta como código de barras, "
            "se ignoran los dígitos durante este tiempo para que la cola "
            "del escaneo no se cuele en el numpad. Debe ser cómodamente "
            "mayor que la duración total del escaneo (un código de 13 "
            "dígitos a 3 ms/carácter tarda ~40 ms)."
        ),
    )

    pos_cashier_tools_switch_sign_to_comma = fields.Boolean(
        string='Tecla +/- del Numpad Táctil como Coma',
        default=False,
        help=(
            "Cuando está activado, la tecla '+/-' (cambiar signo) del "
            "numpad táctil (pantalla de Productos y de Pagos) se "
            "reemplaza por una tecla ',' (separador decimal) en el "
            "mismo sitio. Útil cuando el cajero raramente necesita "
            "escribir importes negativos pero sí decimales. Solo afecta "
            "al numpad táctil; el teclado físico queda intacto."
        ),
    )

    pos_cashier_tools_search_on_click_only = fields.Boolean(
        string='Buscador Solo con Clic',
        default=False,
        help=(
            "Cuando está activado, la barra de búsqueda en la pantalla "
            "de Productos no recibe el foco automáticamente. El cajero "
            "debe hacer clic en ella antes de escribir, así las "
            "pulsaciones accidentales (por ejemplo, cuando olvida "
            "seleccionar una línea primero) no caen en el buscador ni "
            "roban el foco a los atajos de teclado."
        ),
    )

    pos_cashier_tools_arrow_key_navigation = fields.Boolean(
        string='Navegar Lineas con Flechas',
        default=False,
        help=(
            "Cuando esta activado, las flechas arriba/abajo del teclado "
            "fisico mueven la seleccion entre las lineas de la orden "
            "actual en la pantalla de Productos. Muy util para editar "
            "lineas rapidamente sin raton. Solo afecta a la pantalla "
            "de Productos; no interfiere con el numpad ni con la barra "
            "de busqueda."
        ),
    )

    pos_cashier_tools_qty_arrow_keys = fields.Boolean(
        string='Cantidad con Flechas Izquierda/Derecha',
        default=False,
        help=(
            "Cuando esta activado, las flechas izquierda y derecha del "
            "teclado fisico ajustan la cantidad de la linea seleccionada "
            "en la pantalla de Productos: izquierda resta 1, derecha "
            "suma 1. La cantidad nunca baja de 1 — para eliminar la "
            "linea usa el atajo o el boton de papelera. Solo funciona "
            "con al menos una linea seleccionada."
        ),
    )

    pos_cashier_tools_escape_as_back = fields.Boolean(
        string='Escape para Volver Atras',
        default=False,
        help=(
            "Cuando esta activado, pulsar Escape en la pantalla de "
            "Pagos vuelve a la pantalla de Productos sin necesidad de "
            "usar el raton. Escape sigue cerrando dialogos de forma "
            "nativa cuando hay un popup abierto — el atajo solo actua "
            "cuando no hay ningun dialogo activo."
        ),
    )

    pos_cashier_tools_select_last_line_on_return = fields.Boolean(
        string='Seleccionar Ultima Linea al Volver',
        default=False,
        help=(
            "Cuando esta activado, al volver de la pantalla de Pagos a "
            "la de Productos se selecciona automaticamente la ultima "
            "linea de la orden. Util para seguir editando la linea que "
            "se estaba trabajando antes de ir a cobrar. Se aplica "
            "siempre que se vuelva a ProductScreen desde PaymentScreen, "
            "sin importar como se haya disparado la vuelta."
        ),
    )

    pos_cashier_tools_price_mode_on_return = fields.Boolean(
        string='Modo Precio al Volver',
        default=False,
        help=(
            "Cuando esta activado, al volver de la pantalla de Pagos a "
            "la de Productos el numpad queda en modo Precio en lugar "
            "de Cantidad (el comportamiento nativo). Util cuando el "
            "cajero suele ir a la pantalla de Pagos para verificar algo "
            "y al volver sigue trabajando con precios."
        ),
    )

    pos_cashier_tools_cash_popups_extras = fields.Boolean(
        string='Teclas Especiales en Popups de Efectivo',
        default=False,
        help=(
            "Cuando esta activado, en los popups de entrada/salida de "
            "efectivo, apertura y cierre de caja, la tecla fisica '+' "
            "actua como Backspace (borra el ultimo caracter) y las "
            "teclas '.' o ',' insertan dos ceros de golpe ('00'). "
            "Pensado para igualar el comportamiento de las pantallas "
            "de Productos y Pagos."
        ),
    )

    pos_cashier_tools_cash_thousand_separator = fields.Boolean(
        string='Separador de Miles en Popups de Efectivo',
        default=False,
        help=(
            "Cuando esta activado, los montos en los popups de "
            "entrada/salida de efectivo, apertura y cierre de caja se "
            "muestran con separador de miles (por ejemplo '50.000') en "
            "tiempo real mientras el cajero escribe. No se muestran "
            "decimales."
        ),
    )

    pos_cashier_tools_always_price_mode = fields.Boolean(
        string='Modo Precio al Seleccionar',
        default=False,
        help=(
            "Cuando esta activado, cada vez que cambia la linea "
            "seleccionada en la orden — ya sea porque el cajero hace "
            "click en un producto de la rejilla, escanea un codigo de "
            "barras, hace click en una linea existente del pedido o "
            "usa cualquier atajo que agregue/ seleccione una linea — "
            "el numpad queda automaticamente en modo Precio. El cajero "
            "puede cambiar manualmente a Cantidad o Descuento despues "
            "de la seleccion; el modo se vuelve a forzar la proxima "
            "vez que cambie la seleccion."
        ),
    )

    pos_cashier_tools_scale_pay_total = fields.Boolean(
        string='Pago por Precio Total en Balanza',
        default=False,
        help=(
            "Cuando esta activado, los productos pesables abren un popup "
            "independiente para ingresar el precio total. El peso se "
            "calcula automaticamente y se aproxima a multiplos de 5 "
            "gramos (0.005 kg)."
        ),
    )

    pos_cashier_tools_mobile_cart_on_product_screen = fields.Boolean(
        string='Abrir POS móvil en el carrito',
        default=False,
        help=(
            "Cuando está activado, la pantalla de Productos del POS móvil "
            "muestra primero el carrito al iniciar el POS y al volver a "
            "vender después de una venta."
        ),
    )

    pos_cashier_tools_mobile_payment_amount_popup = fields.Boolean(
        string='Abrir teclado de importe al agregar un pago',
        default=False,
        help=(
            "Cuando está activado, el POS móvil abre el teclado numérico "
            "del importe al agregar un método de pago."
        ),
    )

    pos_cashier_tools_mobile_colombian_numpad = fields.Boolean(
        string='Teclado colombiano en móviles y pantallas táctiles',
        default=False,
        help=(
            "En teléfonos y equipos con pantalla táctil, reorganiza la "
            "última fila del numpad como 0, 00 y 000, conservando la "
            "tecla de borrar. No afecta al teclado físico ni a equipos "
            "sin pantalla táctil."
        ),
    )

    @api.constrains(
        'pos_cashier_tools_barcode_avg_interval_ms',
        'pos_cashier_tools_barcode_min_chars',
        'pos_cashier_tools_digit_commit_idle_ms',
        'pos_cashier_tools_barcode_cooldown_ms',
    )
    def _check_cashier_tools_thresholds(self):
        """Protege los parámetros de detección de escáner contra
        valores que romperían el detector en silencio.

        Sin esto, un gerente podría poner el umbral a 0 (la detección
        nunca se dispara, los dígitos escaneados caen en el numpad) o
        el mínimo de caracteres a 1 (cada dígito se trata como posible
        ráfaga de escáner, no se escribe nada). Los límites de abajo
        son permisivos para cualquier escáner real, pero rechazan los
        valores que dejan la lógica inservible.
        """
        for record in self:
            if record.pos_cashier_tools_barcode_avg_interval_ms < 1:
                raise ValidationError(_(
                    "El 'Umbral Escáner' debe ser al menos 1 ms."
                ))
            if record.pos_cashier_tools_barcode_min_chars < 2:
                raise ValidationError(_(
                    "Los 'Caracteres Mínimos para Escáner' deben ser al "
                    "menos 2 — con 1, ningún patrón de tecleo puede "
                    "distinguirse de un escaneo."
                ))
            if record.pos_cashier_tools_digit_commit_idle_ms < 5:
                raise ValidationError(_(
                    "El 'Retardo de Confirmación' debe ser al menos 5 ms."
                ))
            if record.pos_cashier_tools_barcode_cooldown_ms < 50:
                raise ValidationError(_(
                    "El 'Enfriamiento tras Escáner' debe ser al menos "
                    "50 ms — con menos, la cola del código de barras "
                    "puede colarse en el numpad."
                ))

    def action_open_scanner_test(self):
        """Abre el asistente de prueba de velocidad del escáner.

        Devuelve una acción cliente para que toda la prueba corra en el
        navegador (donde ocurren realmente los eventos de teclado) en
        lugar de enviar cada pulsación al servidor.
        """
        self.ensure_one()
        return {
            'type': 'ir.actions.client',
            'tag': 'pos_cashier_tools.scanner_test',
            'name': _('Probar Velocidad del Escáner'),
            'params': {'config_id': self.id},
        }

    def action_reset_scanner_defaults(self):
        """Restaura los cuatro parámetros de detección de escáner a sus
        valores de fábrica, sin tocar ninguno de los interruptores.

        Se mantiene separado de un "resetear todo" a propósito: los
        interruptores (backspace, doble cero, numpad instantáneo, ...)
        son decisiones explícitas del gerente, y apagarlos en silencio
        desactivaría el módulo completo. Solo se resetean las perillas
        de ajuste fino, que están pensadas para experimentar.

        Usa los valores por defecto del campo (`_fields[name].default`)
        en lugar de los números escritos a mano, así que si los
        predeterminados cambian en una versión futura del módulo, este
        método los sigue automáticamente.
        """
        for record in self:
            defaults = {}
            for field_name in (
                'pos_cashier_tools_barcode_avg_interval_ms',
                'pos_cashier_tools_barcode_min_chars',
                'pos_cashier_tools_digit_commit_idle_ms',
                'pos_cashier_tools_barcode_cooldown_ms',
            ):
                default = record._fields[field_name].default(record)
                defaults[field_name] = default
            record.write(defaults)
        return True
