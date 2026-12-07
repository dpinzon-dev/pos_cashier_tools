# SPDX-License-Identifier: AGPL-3.0-only
# -*- coding: utf-8 -*-
import string

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

# Refleja AUTHORIZED_KEYS del propio
# @web/core/hotkeys/hotkey_service.js de Odoo para pulsaciones únicas
# y sin modificadores: letras minúsculas, dígitos, '<' y '>'. Las teclas
# con nombre multi-carácter (p. ej. "escape", "arrowup") se excluyen a
# propósito porque este campo solo guarda un carácter físico tecleado.
AUTHORIZED_HOTKEY_CHARS = set(string.ascii_lowercase + string.digits + '<>')

# Acciones que requieren un producto seleccionado en la fila.
_PRODUCT_ACTIONS = ('add_product', 'add_product_price', 'new_order_with_product')

# Acciones que requieren un empleado seleccionado en la fila.
_EMPLOYEE_ACTIONS = ('set_salesperson',)

# En qué pantalla se registra realmente cada atajo (ver
# product_screen_patch.js / payment_screen_patch.js /
# receipt_screen_patch.js). Dos filas del mismo pos.config pueden
# compartir la misma tecla si pertenecen a pantallas distintas, ya que
# los atajos de una pantalla se desmontan en cuanto el cajero sale de
# ella — nunca están "vivos" a la vez. La unicidad solo tiene sentido
# dentro del mismo grupo.
_PRODUCT_SCREEN_ACTIONS = (
    'add_product', 'add_product_price', 'delete_line',
    'numpad_quantity', 'numpad_price', 'numpad_discount',
    'double_zero', 'triple_zero', 'go_to_payment',
    'set_salesperson',
    'reprint_last', 'cancel_order', 'focus_search',
)
_PAYMENT_SCREEN_ACTIONS = (
    'validate_payment', 'pay_with_method', 'pay_exact_amount',
    'go_back',
)
_PAYMENT_METHOD_ACTIONS = ('pay_with_method',)
_RECEIPT_SCREEN_ACTIONS = ('new_order', 'print_receipt', 'new_order_with_product')

# Ícono por defecto del botón flotante móvil según la acción. Se usa
# tanto en `_compute_mobile_button_icon` como documentación viva: un
# vistazo a este diccionario basta para saber qué emoji (o texto corto)
# aparece en el POS cuando el gerente marca "Mostrar como Botón
# Flotante". Si se añade una acción nueva, se añade aquí también.
_ACTION_DEFAULT_ICONS = {
    'add_product': '📦',
    'add_product_price': '💰',
    'delete_line': '🗑️',
    'numpad_quantity': '🔢',
    'numpad_price': '💵',
    'numpad_discount': '%',
    'double_zero': '00',
    'triple_zero': '000',
    'go_to_payment': '💳',
    'validate_payment': '✅',
    'pay_with_method': '💳',
    'pay_exact_amount': '💵',
    'set_salesperson': '👤',
    'new_order': '➕',
    'print_receipt': '🖨️',
    'go_back': '⬅️',
    'new_order_with_product': '⚡',
    'reprint_last': '🧾',
    'cancel_order': '❌',
    'focus_search': '🔍',
}


def _screen_group(action):
    if action in _PAYMENT_SCREEN_ACTIONS:
        return 'payment_screen'
    if action in _RECEIPT_SCREEN_ACTIONS:
        return 'receipt_screen'
    return 'product_screen'


class PosConfigHotkey(models.Model):
    _name = 'pos.cashier.hotkey'
    _description = 'Atajo de Teclado del TPV'
    _order = 'sequence, id'

    config_id = fields.Many2one(
        'pos.config',
        string='Punto de Venta',
        required=True,
        ondelete='cascade',
        index=True,
    )
    sequence = fields.Integer(default=10)
    hotkey = fields.Char(
        string='Tecla',
        size=1,
        required=True,
        help=(
            "Tecla única que dispara la acción de abajo en la pantalla "
            "de Productos. Debe ser una letra minúscula (a-z), un dígito "
            "(0-9), '<' o '>' — los únicos atajos de una sola tecla que "
            "reconoce el sistema de atajos de Odoo (símbolos como '/', "
            "'+' o '@' se rechazan)."
        ),
    )
    action = fields.Selection(
        selection=[
            ('add_product', 'Agregar Producto (normal, suma cantidad)'),
            ('add_product_price', 'Agregar Producto (línea nueva + modo precio)'),
            ('delete_line', 'Eliminar Línea Seleccionada'),
            ('numpad_quantity', 'Cambiar Numpad a Cantidad'),
            ('numpad_price', 'Cambiar Numpad a Precio'),
            ('numpad_discount', 'Cambiar Numpad a Descuento (%)'),
            ('double_zero', 'Escribir 00'),
            ('triple_zero', 'Escribir 000'),
            ('go_to_payment', 'Ir a Pantalla de Pagos'),
            ('validate_payment', 'Validar Pago'),
            ('go_back', 'Volver Atras (solo en pantalla de Pagos)'),
            ('set_salesperson', 'Cambiar Vendedor'),
            ('new_order', 'Nueva Orden (solo en pantalla de recibo)'),
            ('print_receipt', 'Imprimir Recibo (solo en pantalla de recibo)'),
            ('new_order_with_product', 'Nueva Orden + Producto en Precio (solo en pantalla de recibo)'),
            ('reprint_last', 'Reimprimir Último Ticket'),
            ('cancel_order', 'Cancelar Orden Actual'),
            ('pay_with_method', 'Pagar con metodo especifico (solo en pantalla de Pagos)'),
            ('pay_exact_amount', 'Pagar monto exacto (solo en pantalla de Pagos)'),
            ('focus_search', 'Enfocar Buscador'),
        ],
        string='Acción',
        required=True,
        default='add_product',
        help=(
            "'Ir a Pantalla de Pagos' solo funciona en la pantalla de "
            "Productos. 'Validar Pago' solo funciona en la pantalla de "
            "Pagos; no hará nada si se pulsa en otro sitio. 'Pagar con "
            "metodo especifico' y 'Pagar monto exacto' tambien funcionan "
            "solo en la pantalla de Pagos. 'Nueva "
            "Orden' e 'Imprimir Recibo' solo funcionan en la pantalla "
            "de recibo, que aparece justo después de validar un pago. "
            "'Cancelar Orden Actual' pide confirmación antes de "
            "ejecutarse."
        ),
    )
    product_id = fields.Many2one(
        'product.product',
        string='Producto',
        domain="[('available_in_pos', '=', True)]",
        help=(
            "Producto que se agrega a la orden al pulsar el atajo. "
            "Solo se usa en las dos acciones 'Agregar Producto'."
        ),
    )
    employee_id = fields.Many2one(
        'hr.employee',
        string='Vendedor',
        domain="[('active', '=', True)]",
        help=(
            "Empleado que se convierte en el vendedor de la orden "
            "actual al pulsar el atajo. Solo se usa en la acción "
            "'Cambiar Vendedor'."
        ),
    )
    payment_method_id = fields.Many2one(
        'pos.payment.method',
        string='Metodo de Pago',
        help=(
            "Metodo de pago que se usa al pulsar el atajo. Solo se usa "
            "en las acciones 'Pagar con metodo especifico' y 'Pagar "
            "monto exacto'. Debe pertenecer al Punto de Venta actual; "
            "la validacion se hace al guardar."
        ),
    )
    show_mobile_button = fields.Boolean(
        string='Mostrar como Botón Flotante (Móvil)',
        default=False,
        help=(
            "También muestra esta acción como un pequeño botón flotante "
            "en la pantalla de Productos, colocado de modo que nunca se "
            "solape con la rejilla de productos ni con el numpad. Útil "
            "en teléfonos/tablets donde no es posible teclear una tecla "
            "física."
        ),
    )
    mobile_button_icon = fields.Char(
        string='Ícono del Botón Flotante',
        compute='_compute_mobile_button_icon',
        store=True,
        readonly=False,
        size=4,
        help=(
            "Emoji o texto corto (hasta 4 caracteres) que aparece dentro "
            "del botón flotante móvil. Se rellena automáticamente con "
            "un valor por defecto al elegir la acción, pero puede "
            "editarlo libremente. Si se deja vacío, el botón muestra "
            "'+' como valor de reserva."
        ),
    )

    @api.depends('action')
    def _compute_mobile_button_icon(self):
        """Asigna un emoji o texto corto por defecto según la acción.

        El campo es `store=True, readonly=False`, así que el usuario
        puede sobrescribirlo manualmente. Al cambiar la acción, el
        ícono se recalcula y vuelve al predeterminado de la acción
        nueva — es intencional, porque el ícono describe la acción, no
        la fila.
        """
        for record in self:
            record.mobile_button_icon = _ACTION_DEFAULT_ICONS.get(
                record.action, '+'
            )

    @api.constrains('hotkey')
    def _check_hotkey_whitelist(self):
        for record in self:
            value = record.hotkey
            if not value or len(value) != 1 or value not in AUTHORIZED_HOTKEY_CHARS:
                raise ValidationError(_(
                    "'%(value)s' no es una tecla válida. Odoo solo "
                    "reconoce letras minúsculas (a-z), dígitos (0-9), "
                    "'<' o '>' como atajos de una sola tecla; símbolos "
                    "como '/', '+' o '@' no son compatibles con el "
                    "sistema de atajos propio de Odoo.",
                    value=value,
                ))

    @api.constrains('config_id', 'hotkey', 'action')
    def _check_hotkey_unique_per_config(self):
        """Una tecla solo puede disparar una acción por Punto de Venta,
        pero solo entre acciones que viven en la misma pantalla.

        Los atajos de la pantalla de Productos, la de Pagos y la de
        Recibo se registran y desmontan de forma independiente según
        cambia el cajero de pantalla (ver product_screen_patch.js /
        payment_screen_patch.js / receipt_screen_patch.js), así que
        nunca están activos a la vez — reutilizar la misma tecla en
        dos pantallas distintas es intencional y seguro, no un
        conflicto.
        """
        for record in self:
            screen = _screen_group(record.action)
            if screen == 'payment_screen':
                same_group_actions = _PAYMENT_SCREEN_ACTIONS
            elif screen == 'receipt_screen':
                same_group_actions = _RECEIPT_SCREEN_ACTIONS
            else:
                same_group_actions = _PRODUCT_SCREEN_ACTIONS

            duplicate = self.search([
                ('config_id', '=', record.config_id.id),
                ('hotkey', '=', record.hotkey),
                ('action', 'in', list(same_group_actions)),
                ('id', '!=', record.id),
            ], limit=1)
            if duplicate:
                raise ValidationError(_(
                    "La tecla '%(key)s' ya está asignada a otra acción "
                    "en la misma pantalla ('%(other_action)s'). Elige "
                    "una tecla diferente para una de las dos.",
                    key=record.hotkey,
                    other_action=dict(
                        duplicate._fields['action'].selection
                    ).get(duplicate.action, duplicate.action),
                ))

    @api.constrains('action', 'product_id')
    def _check_product_required(self):
        for record in self:
            if record.action in _PRODUCT_ACTIONS and not record.product_id:
                raise ValidationError(_(
                    "Selecciona un producto para la acción "
                    "'%(action)s', o cambia la acción a una que no lo "
                    "necesite.",
                    action=dict(record._fields['action'].selection).get(record.action),
                ))

    @api.constrains('action', 'employee_id')
    def _check_employee_required(self):
        for record in self:
            if record.action in _EMPLOYEE_ACTIONS and not record.employee_id:
                raise ValidationError(_(
                    "Selecciona un vendedor para la acción "
                    "'%(action)s', o cambia la acción a una que no lo "
                    "necesite.",
                    action=dict(record._fields['action'].selection).get(record.action),
                ))

    @api.constrains('action', 'payment_method_id')
    def _check_payment_method_required(self):
        for record in self:
            if record.action in _PAYMENT_METHOD_ACTIONS and not record.payment_method_id:
                raise ValidationError(_(
                    "Selecciona un metodo de pago para la accion "
                    "'%(action)s', o cambia la accion a una que no lo "
                    "necesite.",
                    action=dict(record._fields['action'].selection).get(record.action),
                ))

    @api.constrains('action', 'payment_method_id', 'config_id')
    def _check_payment_method_belongs_to_config(self):
        """El metodo de pago elegido en una fila debe pertenecer al POS
        configurado en `config_id`.

        El domain del campo no se puede usar para esto: en Odoo 17+ el
        cliente web evalua el domain de forma sincrona al abrir el
        autocompletar, y una referencia a `config_id.payment_method_ids`
        se resuelve a undefined durante la creacion de una fila nueva
        en un One2many (el padre aun no esta vinculado). Eso produce un
        domain invalido.

        La validacion se mueve por tanto al servidor: se rechaza el
        guardado si el metodo no esta en la lista `payment_method_ids`
        del POS. Se aplica solo a las acciones que usan el metodo
        (pay_with_method es obligatorio; pay_exact_amount es opcional
        y su fallback a efectivo se resuelve en runtime).
        """
        for record in self:
            if not record.payment_method_id:
                continue
            if (
                record.action not in _PAYMENT_METHOD_ACTIONS
                and record.action != 'pay_exact_amount'
            ):
                continue
            if not record.config_id:
                continue
            allowed = record.config_id.payment_method_ids
            if record.payment_method_id not in allowed:
                raise ValidationError(_(
                    "El metodo de pago '%(method)s' no esta configurado "
                    "en el Punto de Venta '%(config)s'. Elige un metodo "
                    "que este disponible en ese TPV, o agregalo primero "
                    "en la configuracion del TPV.",
                    method=record.payment_method_id.display_name,
                    config=record.config_id.display_name,
                ))