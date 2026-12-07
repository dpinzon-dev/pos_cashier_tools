# POS Cashier Tools — Odoo 19

**English** | [Español](README.es.md)

Tools that help cashiers work faster in Odoo 19 using a physical keyboard,
a phone, or a touchscreen. Configure separate shortcuts and settings for each
point of sale across the Products, Payment, and Receipt screens.

## Requirements

- Odoo 19.
- Point of Sale (`point_of_sale`) and POS HR (`pos_hr`).
- Products, employees, and payment methods configured for the actions that
  require them.

## Installation

1. Place the `pos_cashier_tools` folder in a directory included in Odoo's
   `addons_path`.
2. Restart Odoo, update the apps list, and install **POS Cashier Tools**.
3. Assign the appropriate permissions to the user who will configure the module.
4. Open the point of sale configuration and select the **Acceso Rápido
   (Cashier Tools)** tab.
5. Enable the desired settings and add shortcut rows. Save and reload the POS
   to apply the configuration.

## Features

### Shortcuts by screen

Each row assigns a key to an action and, where needed, a product, cashier, or
payment method. Supported keys are `a-z`, `0-9`, `<`, and `>`, without modifier
combinations. Duplicate keys within the same screen and point of sale are
rejected; the same key can perform different actions on different screens.

Shortcuts respect text fields: they do not trigger actions while the cashier
is typing in a search field, note, or another text input.

| Screen | Available actions |
| --- | --- |
| Products | Add a product and merge its quantity; add it as a separate line and switch to Price mode; delete the selected line; switch to Quantity, Price, or Discount mode; enter `00` or `000`; open Payment; switch cashier; focus search; reprint the latest available receipt; cancel the order with confirmation. |
| Payment | Validate payment; return to Products; pay using a specific method; pay the exact outstanding balance. |
| Receipt | Create a new order; print the receipt; start an order with a preselected product in Price mode. |

Payment shortcuts fill the outstanding balance using the selected method and
request validation. For methods using a terminal without fast payments, they
respect the terminal's payment flow. When no method is selected for exact
payment, cash is preferred, followed by the first configured method in sequence.

### Physical keyboard and order line editing

- **Clear the whole value with Backspace:** clear the value being edited
  instead of deleting only its last digit.
- **Use `+` as Backspace:** repurpose the plus key to correct amounts.
- **Numeric keypad decimal key as `00`:** `NumpadDecimal` enters two zeros;
  decimal punctuation elsewhere on the keyboard keeps its normal behavior.
- **Instant response:** reduce the delay when entering digits manually, with
  adjustable parameters to distinguish typing from barcode scans.
- **Up/down arrows:** select order lines in the cart.
- **Left/right arrows:** decrease or increase the selected line's quantity
  by one, with a minimum quantity of one.
- **Price mode on selection:** automatically switch to price editing when
  selecting or adding an order line.

### Search and navigation

- Option to prevent search from automatically receiving focus.
- Configurable shortcut to focus the search field.
- `Esc` leaves the search field without clearing the search and lets cashiers
  use shortcuts again.
- Option to return from Payment to Products with `Esc` when no dialog is open.
- Options to select the last order line and activate Price mode when returning
  from Payment to Products.

### Phones and touchscreens

- Quick-access buttons for configured actions, with an emoji or label of up to
  four characters, ordered by shortcut rows. Phones use floating buttons for
  one or two actions and a horizontal scrollable toolbar at the bottom for
  three or more. Larger screens use floating buttons.
- Option to open the mobile POS directly in the cart on startup or when
  starting a new sale.
- Automatically open the amount keypad when adding a payment method on mobile.
- Colombian currency keypad with a `0`, `00`, and `000` row while keeping the
  delete key, on phones and touchscreen devices.
- Trash button on editable cart lines to remove them on phones and touchscreens.
- Camera scanning adjustment to toggle scanning without recreating the screen.

### Barcode scanner

Instant keyboard response includes four adjustable parameters to distinguish
manual typing from scanner bursts:

| Parameter | Initial value | Purpose |
| --- | --- | --- |
| Interval threshold | 10 ms | Identify fast bursts as possible scans. |
| Minimum characters | 3 | Require a minimum burst length to detect a scan. |
| Commit delay | 25 ms | Wait for a short pause before committing manually entered digits. |
| Scanner cooldown | 250 ms | Prevent trailing scan digits from reaching the numeric keypad. |

Includes a browser-based speed test to measure scans and apply a recommended
threshold. A reset button restores the four initial parameters without changing
other toggles.

### Cash, receipts, and weighed products

- Special keys in opening, closing, and cash in/out dialogs: `+` to delete
  and `.` or `,` to enter `00`.
- Thousands separators in those dialogs while typing, without decimal places.
- Optional change display on the screen shown after payment, only when there
  is a positive amount to return.
- Total price entry for weighed products: calculate weight from the unit price
  and round it to multiples of `0.005 kg` (5 grams).

### Configuration and monitoring

- Separate settings and shortcuts for each point of sale.
- Viewing and administration roles; administrators can manage shortcut rows
  and POS settings.
- Local cache of the last loaded configuration to recover settings if the
  server request fails.
- POS navbar indicators for sales awaiting synchronization and operations
  with more than one attempt.

Options can be enabled independently to suit each checkout.

## Credits

Author and maintainer: **Diego Alexander Pinzon Camargo**.

## License

GNU AGPL version 3. Modification and reuse are permitted subject to the license's
copyleft and corresponding source code requirements.
See [LICENCIA.md](LICENCIA.md) (Spanish) and [LICENSE](LICENSE) (English).

Source repository (Odoo 19): [POS Cashier Tools](https://github.com/dpinzon-dev/pos_cashier_tools/tree/19.0).
