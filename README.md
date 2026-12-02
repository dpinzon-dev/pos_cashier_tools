# POS Cashier Tools — Odoo 19

**Español** | [English](README.en.md)

Herramientas configurables para agilizar el trabajo del cajero en Productos,
Pagos y Recibo. Configuración por punto de venta en la pestaña **Acceso Rápido
(Cashier Tools)**, con permisos de consulta y administración.

- Atajos para agregar productos, editar o eliminar líneas, navegar, cambiar
  vendedor, seleccionar métodos de pago, pagar el importe exacto, imprimir y
  comenzar una nueva venta.
- Ajustes del teclado físico y táctil: 00/000, Backspace, modo precio, flechas,
  Escape y comportamiento del buscador.
- Escape sale del buscador de productos conservando la búsqueda y permite
  utilizar de nuevo los atajos del TPV.
- Botones móviles con iconos editables, carrito y teclado de cobro adaptados a
  pantallas táctiles, incluido teclado colombiano.
- Calibración de la detección del escáner y prueba de velocidad en navegador.
- Mejoras de ventanas de efectivo, separador de miles y visualización del cambio.
- Entrada de precio total para productos pesables y aproximación a 5 gramos.
- Caché local de configuración, solicitud opcional de almacenamiento persistente
  e indicador de ventas pendientes y operaciones con reintentos de sincronización.

Requiere `point_of_sale` y `pos_hr`. El almacenamiento persistente depende del
navegador y no reemplaza la sincronización de ventas.

## Instalación y migración

En una base nueva, colocar la carpeta `pos_cashier_tools` en el directorio de
addons, actualizar la lista de aplicaciones e instalar POS Cashier Tools.
Para sustituir `pos_quick_entry`, utilizar previamente el módulo independiente
POS Cashier Migration para respaldar, restaurar y verificar la configuración.
Ese módulo de migración se distribuye por separado.
El nuevo módulo rechaza la instalación mientras el anterior siga instalado.
No renombrar únicamente la carpeta de un módulo ya instalado.

El modelo de atajos es `pos.cashier.hotkey`, sus campos de configuración usan
`pos_cashier_tools_*` y los recursos frontend pertenecen a `@pos_cashier_tools`.
Las integraciones externas que usen nombres antiguos necesitan ajustarse.

## Créditos

Autor y mantenedor: **Diego Alexander Pinzon Camargo**.

## Licencia

GNU AGPL versión 3. Permite modificar y reutilizar el código conservando el
copyleft y cumpliendo las obligaciones de publicación del código correspondiente.
Consultar [LICENCIA.md](LICENCIA.md) y [LICENSE](LICENSE).

Repositorio de código fuente: [POS Cashier Tools](https://github.com/dpinzon-dev/pos_cashier_tools).
