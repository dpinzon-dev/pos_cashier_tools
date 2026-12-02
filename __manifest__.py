# SPDX-License-Identifier: AGPL-3.0-only
# -*- coding: utf-8 -*-
{
    'name': 'POS Cashier Tools',
    'version': '19.0.3.0.5',
    'author': 'Diego Alexander Pinzon Camargo',
    'maintainer': 'Diego Alexander Pinzon Camargo',
    'website': 'https://github.com/dpinzon-dev/pos_cashier_tools',
    'icon': '/pos_cashier_tools/static/description/icon.png',
    'category': 'Point of Sale',
    'summary': 'Atajos de caja, teclado y escáner, pagos, efectivo, balanza y herramientas móviles para el TPV',
    'description': """
POS Cashier Tools — Herramientas para el cajero
================================================================================
Herramientas configurables por punto de venta para agilizar las pantallas
de Productos, Pagos y Recibo en equipos de escritorio y pantallas táctiles.
Incluye atajos, botones móviles, ajustes del teclado físico y táctil,
calibración del escáner, mejoras de efectivo y balanza, visualización del
cambio e indicadores de sincronización. Requiere Punto de Venta y POS HR.

Permite al gerente de tienda definir cualquier cantidad de atajos de
una sola tecla para la pantalla de Productos del TPV, cada uno mapeado
a una acción:

* Agregar un producto concreto como línea normal (funde cantidad).
* Agregar un producto concreto como línea NUEVA e independiente y
  cambiar el numpad directo al modo precio (para ítems varios / sin
  registrar).
* Eliminar la línea de la orden actualmente seleccionada.
* Ajustar la cantidad de la linea seleccionada y navegar entre lineas
  con las flechas del teclado.
* Cambiar el numpad a modo Cantidad, Precio o Descuento.
* Escribir "00" o "000" en el buffer del numpad en una pulsación.
* Validar el pago (solo en pantalla de Pagos).
* Pagar con un metodo especifico o el monto exacto (solo en pantalla
  de Pagos).
* Crear una nueva orden tras validar un pago (solo en pantalla de
  Recibo).
* Imprimir el recibo completo (solo en pantalla de Recibo).

Puntos clave de diseño
-----------------------
* Los atajos se gestionan desde TPV > un TPV > pestaña "Acceso
  Rápido", como lista editable — añade tantos como necesites.
* Cada tecla se valida contra la lista blanca del sistema de atajos
  propio de Odoo (letras minúsculas, dígitos, '<', '>') y se
  comprueba que no haya duplicados dentro de la misma pantalla y TPV.
* Los atajos se limitan a la pantalla correspondiente y nunca se
  disparan mientras el cajero escribe en un buscador, nota u otro
  campo de texto.
* La configuración usa RPC y se guarda en cache local para que siga
  disponible cuando el POS pierde la conexión.
* Un interruptor aparte permite que Backspace borre el valor completo
  de una sola vez en lugar de solo el último dígito.
* Un interruptor aparte permite que la barra de búsqueda reciba el
  foco solo con clic, evitando que las pulsaciones accidentales caigan
  en el buscador.
* Escape permite salir del buscador de productos sin borrar el texto
  de búsqueda y volver a utilizar los atajos del TPV.
* Los botones flotantes móviles muestran un emoji o texto corto
  configurable por fila, autodefinido según la acción pero editable.
* Ajustes móviles para abrir el carrito, capturar el importe y utilizar
  un teclado colombiano con 0, 00 y 000.
* Popups de efectivo con teclas especiales y separador de miles.
* Entrada de precio total para productos pesables y cálculo del peso
  aproximado a múltiplos de 5 gramos.
* Solicitud opcional de almacenamiento persistente, sujeto al permiso
  del navegador, e indicador de ventas pendientes y reintentos de sincronización.

Migración y licencia
--------------------------------------------------------------------------------
Para sustituir POS Quick Entry se utiliza el puente independiente
POS Cashier Migration, que respalda, restaura y verifica la configuración.
Licencia GNU AGPL versión 3: permite usar, modificar y reutilizar el código
en obras compatibles, conservando las obligaciones de copyleft y de acceso
al código fuente de las versiones modificadas ofrecidas por red.

Código fuente: disponible desde la información de este módulo, en
Aplicaciones > POS Cashier Tools > Información del módulo.
""",
    'depends': ['point_of_sale', 'pos_hr'],
    'data': [
        'security/pos_cashier_tools_security.xml',
        'security/ir.model.access.csv',
        'views/pos_config_views.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'pos_cashier_tools/static/src/scanner_test/scanner_test_action.js',
            'pos_cashier_tools/static/src/scanner_test/scanner_test_action.xml',
        ],
        'point_of_sale._assets_pos': [
            'pos_cashier_tools/static/src/app/shared/shared_state.js',
            'pos_cashier_tools/static/src/app/popups/cash_popups_patch.js',
            'pos_cashier_tools/static/src/app/popups/scale_price_popup.js',
            'pos_cashier_tools/static/src/app/popups/scale_price_popup.xml',
            'pos_cashier_tools/static/src/app/popups/closing_popup_template_patch.xml',
            'pos_cashier_tools/static/src/app/components/navbar/navbar_patch.js',
            'pos_cashier_tools/static/src/app/components/navbar/navbar_template_patch.xml',
            'pos_cashier_tools/static/src/app/components/numpad/numpad_patch.js',
            'pos_cashier_tools/static/src/app/components/orderline/orderline_patch.js',
            'pos_cashier_tools/static/src/app/components/orderline/orderline_template_patch.xml',
            'pos_cashier_tools/static/src/app/screens/product/product_screen_patch.js',
            'pos_cashier_tools/static/src/app/screens/payment/payment_screen_patch.js',
            'pos_cashier_tools/static/src/app/screens/receipt/receipt_screen_patch.js',
            'pos_cashier_tools/static/src/app/screens/receipt/receipt_screen_template_patch.xml',
        ],
    },
    'installable': True,
    'pre_init_hook': 'pre_init_hook',
    'post_init_hook': 'post_init_hook',
    'application': False,
    'license': 'AGPL-3',
}
