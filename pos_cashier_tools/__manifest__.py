# SPDX-License-Identifier: AGPL-3.0-only
# -*- coding: utf-8 -*-
{
    'name': 'POS Cashier Tools',
    'version': '19.0.3.0.12',
    'author': 'Diego Alexander Pinzon Camargo',
    'maintainer': 'Diego Alexander Pinzon Camargo',
    'website': 'https://github.com/dpinzon-dev/pos_cashier_tools/tree/19.0',
    'icon': '/pos_cashier_tools/static/description/icon.png',
    'images': ['static/description/cover.png'],
    'category': 'Point of Sale',
    'summary': 'POS shortcuts, keyboard and scanner settings, cash tools, weighed products and mobile controls',
    'description': """
POS Cashier Tools
=================
Configurable tools for Odoo 19 cashiers using a physical keyboard, phone or
touchscreen. Settings and shortcuts are managed separately for each point
of sale. Requires Point of Sale and POS HR.

Keyboard shortcuts by screen
----------------------------
* Products: add a product with merged quantity or as a separate line in Price
  mode; delete the selected line; switch to Quantity, Price or Discount;
  enter 00 or 000; open Payment; switch cashier; focus search; reprint the
  latest available receipt; cancel the current order with confirmation.
* Payment: validate payment, return to Products, pay using a selected method
  or fill the exact outstanding balance, respecting payment terminal flows.
* Receipt: print the receipt, start a new order or start an order with a
  preselected product in Price mode.
* Shortcuts use a-z, 0-9, < or > and respect text input fields. Duplicate
  keys within the same screen and point of sale are rejected.

Keyboard, search and navigation
-------------------------------
* Optional whole-value deletion with Backspace and use of + as Backspace.
* Optional numeric keypad decimal key as 00 and instant digit entry with
  adjustable barcode scanner detection.
* Arrow keys to select order lines and adjust quantities.
* Optional Price mode when selecting a line or returning from Payment.
* Search focus control and Escape to leave search without clearing it.
* Optional Escape navigation from Payment back to Products.

Mobile, cash and weighed products
--------------------------------
* Configurable quick-access buttons with editable icons or short labels.
  Phones use floating buttons for one or two actions and a bottom scrollable
  toolbar for three or more. Larger screens use floating buttons.
* Mobile cart-first navigation and automatic payment amount keypad.
* Touchscreen keypad with 0, 00 and 000, plus editable cart line deletion.
* Camera scanning adjustment to toggle scanning without recreating the screen.
* Cash dialog shortcuts and optional thousands separators.
* Optional change display on the screen shown after payment.
* Total price entry for weighed products with weight rounded to 5 grams.

Configuration and monitoring
----------------------------
* Browser-based scanner speed test, recommended threshold and parameter reset.
* Viewing and administration roles for shortcut configuration.
* Local settings cache and indicators for pending sales and retrying operations.

License and source code
-----------------------
GNU Affero General Public License version 3 (AGPL-3).
Corresponding source code is included with this module. See LICENSE for the
license terms and README.md for documentation and source repository details.
Author and maintainer: Diego Alexander Pinzon Camargo.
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
            'pos_cashier_tools/static/src/app/screens/product/product_screen_template_patch.xml',
            'pos_cashier_tools/static/src/app/screens/payment/payment_screen_patch.js',
            'pos_cashier_tools/static/src/app/screens/receipt/receipt_screen_patch.js',
            'pos_cashier_tools/static/src/app/screens/receipt/receipt_screen_template_patch.xml',
        ],
    },
    'installable': True,
    'application': False,
    'license': 'AGPL-3',
}
