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
- Local settings cache, an optional persistent storage request, and indicators
  for pending sales and synchronization retries.

Requires `point_of_sale` and `pos_hr`. Persistent storage depends on the browser
and does not replace sales synchronization.

## Installation and migration

For a new database, place the `pos_cashier_tools` folder in an addons directory,
update the apps list, and install POS Cashier Tools.
To replace `pos_quick_entry`, first use the separate POS Cashier Migration module
to back up, restore, and verify settings. The migration module is distributed
separately.
The new module blocks installation while the old module is still installed.
Do not simply rename the folder of an installed module.

The shortcut model is `pos.cashier.hotkey`, configuration fields use the
`pos_cashier_tools_*` prefix, and frontend resources belong to `@pos_cashier_tools`.
External integrations that use the old names must be updated.

## Credits

Author and maintainer: **Diego Alexander Pinzon Camargo**.

## License

GNU AGPL version 3. Modification and reuse are permitted subject to the license's
copyleft and corresponding source code requirements.
See [LICENCIA.md](LICENCIA.md) (Spanish) and [LICENSE](LICENSE) (English).

Source repository: [POS Cashier Tools](https://github.com/dpinzon-dev/pos_cashier_tools).
