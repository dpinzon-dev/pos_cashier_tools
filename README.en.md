# POS Cashier Tools — Odoo 19

[Español](README.md) | **English**

Configurable tools that help cashiers work faster on the Products, Payment,
and Receipt screens. Settings are managed per point of sale in the **Acceso
Rápido (Cashier Tools)** tab, with separate viewing and administration permissions.

- Keyboard shortcuts to add products, edit or delete order lines, navigate,
  switch cashiers, select payment methods, pay the exact amount, print receipts,
  and start a new sale.
- Physical and on-screen keyboard settings: 00/000, Backspace, price mode,
  arrow keys, Escape, and search behavior.
- Escape leaves the product search field without clearing the search, allowing
  POS shortcuts to be used again.
- Mobile buttons with editable icons, cart navigation, and payment keyboards
  adapted for touchscreens, including a Colombian currency keyboard.
- Barcode scanner detection calibration and a browser-based scanning speed test.
- Cash dialog improvements, thousands separators, and change display.
- Total price entry for weighed products, with weight rounded to 5-gram increments.
- Local settings cache and indicators for pending sales and synchronization retries.

Requires `point_of_sale` and `pos_hr`.

## Installation

Place the `pos_cashier_tools` folder in an addons directory,
update the apps list, and install POS Cashier Tools.

## Credits

Author and maintainer: **Diego Alexander Pinzon Camargo**.

## License

GNU AGPL version 3. Modification and reuse are permitted subject to the license's
copyleft and corresponding source code requirements.
See [LICENCIA.md](LICENCIA.md) (Spanish) and [LICENSE](LICENSE) (English).

Source repository: [POS Cashier Tools](https://github.com/dpinzon-dev/pos_cashier_tools).
