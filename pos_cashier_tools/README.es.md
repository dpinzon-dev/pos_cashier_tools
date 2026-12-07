# POS Cashier Tools — Odoo 19

[English](README.md) | **Español**

Herramientas para agilizar el trabajo del cajero en Odoo 19 desde un teclado
físico, un teléfono o una pantalla táctil. Permite configurar atajos y ajustes
independientes para cada punto de venta en las pantallas de Productos, Pagos y
Recibo.

## Requisitos

- Odoo 19.
- Punto de Venta (`point_of_sale`) y POS HR (`pos_hr`).
- Productos, empleados y métodos de pago configurados para las acciones que
  los necesiten.

## Instalación

1. Colocar la carpeta `pos_cashier_tools` en un directorio incluido en el
   `addons_path` de Odoo.
2. Reiniciar Odoo, actualizar la lista de aplicaciones e instalar **POS Cashier
   Tools**.
3. Asignar los permisos correspondientes al usuario que configurará el módulo.
4. Abrir la configuración del punto de venta y entrar en la pestaña **Acceso
   Rápido (Cashier Tools)**.
5. Activar los ajustes deseados y agregar las filas de atajos. Guardar y volver
   a cargar el TPV para aplicar la configuración.

## Funciones

### Atajos por pantalla

Cada fila permite elegir una tecla, una acción y, cuando corresponda, un
producto, vendedor o método de pago. Las teclas admitidas son `a-z`, `0-9`,
`<` y `>`, sin combinaciones de modificadores. Se valida que no haya teclas
duplicadas dentro de la misma pantalla y punto de venta; una tecla puede
usarse para acciones distintas en pantallas diferentes.

Los atajos respetan los campos de texto: no ejecutan acciones mientras el
cajero escribe en un buscador, nota u otro campo de entrada.

| Pantalla | Acciones disponibles |
| --- | --- |
| Productos | Agregar un producto sumando cantidad; agregarlo como línea independiente y pasar a modo Precio; eliminar la línea seleccionada; cambiar a Cantidad, Precio o Descuento; escribir `00` o `000`; ir a Pagos; cambiar vendedor; enfocar el buscador; reimprimir el último ticket disponible; cancelar la orden con confirmación. |
| Pagos | Validar el pago; volver a Productos; cobrar con un método específico; pagar el saldo exacto. |
| Recibo | Crear una nueva orden; imprimir el recibo; iniciar una orden con un producto preseleccionado en modo Precio. |

Los atajos de cobro completan el saldo pendiente con el método elegido y
solicitan la validación. Si el método utiliza un terminal sin pagos rápidos,
respetan el proceso del terminal. Para el pago exacto, si no se elige un
método en el atajo, se prioriza el efectivo y después el primer método
configurado según su secuencia.

### Teclado físico y edición de líneas

- **Backspace borra todo:** permite limpiar el valor completo que se está
  editando en lugar de borrar solo el último dígito.
- **`+` como Backspace:** reutiliza la tecla de suma para corregir importes.
- **Punto del teclado numérico como `00`:** la tecla `NumpadDecimal` escribe
  dos ceros; el punto y la coma del resto del teclado conservan su función.
- **Respuesta instantánea:** reduce la espera al ingresar dígitos manualmente
  y utiliza parámetros ajustables para distinguirlos de un escaneo.
- **Flechas arriba/abajo:** permiten seleccionar las líneas del carrito.
- **Flechas izquierda/derecha:** restan o suman una unidad a la línea
  seleccionada, con un mínimo de una unidad.
- **Modo Precio al seleccionar:** cambia automáticamente a edición de precio
  al seleccionar o agregar una línea.

### Buscador y navegación

- Opción para evitar que el buscador reciba el foco automáticamente.
- Atajo configurable para entrar al buscador.
- `Esc` sale del buscador sin borrar la búsqueda y permite volver a usar
  los atajos.
- Opción para volver de Pagos a Productos con `Esc` cuando no hay un diálogo
  abierto.
- Opciones para seleccionar la última línea y activar el modo Precio al
  regresar de Pagos a Productos.

### Teléfonos y pantallas táctiles

- Botones flotantes para las acciones configuradas, con emoji o texto de hasta
  cuatro caracteres y orden definido por las filas de atajos.
- Opción para abrir el TPV móvil directamente en el carrito al iniciar o
  comenzar una nueva venta.
- Apertura del teclado de importe al agregar un método de pago en móvil.
- Teclado colombiano con una fila `0`, `00` y `000`, conservando la tecla
  de borrar, en teléfonos y equipos táctiles.
- Botón de papelera en las líneas editables del carrito para eliminarlas
  desde teléfonos y equipos táctiles.
- Ajuste del escaneo con cámara para alternarlo sin recrear la pantalla.

### Escáner de códigos de barras

La respuesta instantánea del teclado permite ajustar cuatro parámetros para
separar la escritura manual de las ráfagas de un lector:

| Parámetro | Valor inicial | Finalidad |
| --- | --- | --- |
| Umbral entre teclas | 10 ms | Identificar ráfagas rápidas como posibles escaneos. |
| Caracteres mínimos | 3 | Exigir una cantidad mínima de caracteres para detectar un escaneo. |
| Retardo de confirmación | 25 ms | Esperar una pausa breve antes de confirmar los dígitos manuales. |
| Enfriamiento tras escáner | 250 ms | Evitar que los últimos dígitos de un escaneo entren en el teclado numérico. |

Incluye una prueba de velocidad en el navegador para medir escaneos y aplicar
un umbral recomendado. Un botón restaura los cuatro parámetros iniciales sin
cambiar los demás interruptores.

### Efectivo, recibos y productos pesables

- Teclas especiales en ventanas de apertura, cierre y entrada/salida de
  efectivo: `+` para borrar y `.` o `,` para escribir `00`.
- Separador de miles en esas ventanas mientras se escribe, sin decimales.
- Visualización opcional del cambio en la pantalla posterior al pago,
  únicamente cuando hay un importe positivo por devolver.
- Entrada del precio total para productos pesables: calcula el peso a partir
  del precio por unidad y lo aproxima a múltiplos de `0,005 kg` (5 gramos).

### Configuración y seguimiento

- Configuración y atajos independientes para cada punto de venta.
- Roles de consulta y administración; el administrador puede gestionar las
  filas de atajos y los ajustes del TPV.
- Caché local de la última configuración cargada para recuperar los ajustes
  si falla su consulta al servidor.
- Indicadores en la barra del TPV para ventas pendientes de sincronizar y
  operaciones que llevan más de un intento.

Las opciones se activan por separado para adaptar el módulo a cada caja.

## Créditos

Autor y mantenedor: **Diego Alexander Pinzon Camargo**.

## Licencia

GNU AGPL versión 3. Permite modificar y reutilizar el código conservando el
copyleft y cumpliendo las obligaciones de publicación del código correspondiente.
Consultar [LICENCIA.md](LICENCIA.md) y [LICENSE](LICENSE).

Repositorio de código fuente: [POS Cashier Tools](https://github.com/dpinzon-dev/pos_cashier_tools).
