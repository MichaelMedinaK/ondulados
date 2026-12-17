# Ondulados — Informe del proyecto

Aplicación web para un local gastronómico: **catálogo público de pedidos** para clientes y **panel de gestión interno**
(`/gestion`) para ventas, pedidos, stock, catálogo, horarios del personal, usuarios y parámetros de precio.

> Guía para agentes de IA: [.github/copilot-instructions.md](.github/copilot-instructions.md).
>
> **Regla de mantenimiento:** al final de cada cambio en el código hay que actualizar este README y
> `.github/copilot-instructions.md` para que reflejen el estado real del proyecto.

## 1. Puesta en marcha

Requisitos: Node 18+, Docker Desktop.

```powershell
Copy-Item .env.example .env     # completar AUTH_SECRET (npx auth secret)
npm install
npm run db:up                   # PostgreSQL 16 en 127.0.0.1:5433
npm run db:migrate              # aplica prisma/migrations
npm run db:seed                 # roles + usuario ADMIN inicial
npm run dev                     # http://localhost:3000
```

Usuario inicial: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` del `.env` (por defecto `admin@ondulados.local` /
`cambiar-esta-clave-123`). Los empleados (GASTRONOMICO / OPERADOR) se crean desde **Gestión → Admin → Usuarios**.

### Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` / `DIRECT_URL` | Postgres (pooler / conexión directa para migraciones en Supabase o Neon). |
| `AUTH_SECRET` | Firma de la sesión JWT de Auth.js. |
| `APP_URL` | URL pública, usada en links de restablecimiento de contraseña. |
| `ORDERS_WHATSAPP_NUMBER` | WhatsApp del negocio (solo dígitos con código de país) para confirmar pedidos web. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_DATA` | Datos del seed. |

### Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` / `build` / `start` | Desarrollo, build de producción, servidor de producción. |
| `npm run typecheck` | Verificación de tipos (`tsc --noEmit`). |
| `npm run db:up` / `db:down` | Levantar / bajar Postgres en Docker. |
| `npm run db:migrate` / `db:deploy` | Migraciones en desarrollo / producción. |
| `npm run db:seed` / `db:studio` | Seed / Prisma Studio. |
| `node --import tsx --test src/lib/schedule.test.ts src/lib/stock.test.ts src/lib/validations.test.ts src/lib/whatsapp.test.ts` | Tests unitarios (lógica pura). |

## 2. Stack

Next.js 15 (App Router, Server Actions) · React 19 · TypeScript · Prisma 6 · PostgreSQL 16 · Auth.js v5 (Credentials + JWT)
· Zod 4 · Tailwind CSS 3 · lucide-react · bcryptjs.

## 3. Funcionalidades

### Catálogo público (`/`)
- El cliente arma el pedido con nombre y WhatsApp (con código de país). Para delivery indica barrio o localidad, calle, número, piso/depto opcional y una fecha y hora preferidas futuras (hora argentina). Para retiro en el local no se piden esos datos.
- El pedido web ingresa como `NUEVO`, sin pago. Antes y después de enviarlo se destaca que el subtotal no incluye delivery y que su costo se confirma por WhatsApp.
- En Gestión, el WhatsApp del cliente abre el chat con el número de pedido, los productos, el subtotal y la preferencia de entrega. El teléfono se guarda normalizado y el enlace se genera desde el pedido.

### Gestión (`/gestion`) — según rol

En móvil, la barra inferior reúne las secciones habilitadas. El inicio muestra indicadores del día,
un acceso rápido a **Nueva venta** y hasta tres pedidos en curso, según los permisos del rol.
Desde **Pedidos activos** y **Stock crítico** se abre la sección correspondiente.

| Sección | Quién | Qué hace |
| --- | --- | --- |
| Catálogo | GASTRONOMICO (edita), OPERADOR (ve) | Editá nombre, categoría, SKU, etiqueta de venta, artículo vinculado, unidades por presentación, costo manual, precios y visibilidad. |
| Stock | GASTRONOMICO (edita), OPERADOR (ve) | Editá nombre, unidades y mínimo de cada artículo físico. Siguen disponibles los ajustes rápidos y las alertas. |
| Nueva venta | GASTRONOMICO, OPERADOR | Venta en el local o delivery; descuenta stock al registrar. Ticket imprimible. |
| Pedidos | GASTRONOMICO, OPERADOR | Tablero Nuevos → En preparación → Listos → Finalizados, con alertas de demora (20/40 min). |
| Horarios | todos (GASTRONOMICO y ADMIN editan) | Calendario semanal lunes–domingo, 8 a 24 h, turnos superpuestos y tramos sin cubrir. |
| Admin → Pedidos | ADMIN | Todos los pedidos; único rol que gestiona pedidos web. |
| Admin → Usuarios | ADMIN | Alta, rol, activar/desactivar, restablecer contraseña. |
| Admin → Parámetros | ADMIN | Pautas de precio: % de ganancia, % de merma, redondeo. |
| Cuenta → Contraseña | todos | Cambio de contraseña (invalida sesiones anteriores vía `passwordVersion`). |

Las recetas y combos anteriores no aparecen en el menú público ni en nuevas ventas. Para reutilizar uno,
abrí **Catálogo → Productos anteriores fuera del menú → Convertir** y elegí su artículo de stock y costo manual.
La conversión conserva sus relaciones anteriores y no cambia los movimientos de stock ya registrados.

## 4. Roles y permisos

| Rol | Permisos |
| --- | --- |
| `ADMIN` | Ninguno de operación; acceso exclusivo a `/gestion/admin/*` y pedidos web. |
| `GASTRONOMICO` | `STOCK_READ`, `STOCK_WRITE`, `ORDER_CREATE`, `ORDER_READ`, `ORDER_UPDATE_STATUS`. |
| `OPERADOR` | `STOCK_READ`, `ORDER_CREATE`, `ORDER_READ`, `ORDER_UPDATE_STATUS`. |

Definidos en `src/lib/permissions.ts` y persistidos por el seed. El middleware solo exige sesión; cada página y
Server Action revalida rol, estado activo y versión de contraseña contra la DB (`src/lib/authz.ts`).

## 5. Modelo de datos (resumen)

- **Auth**: `Role`, `User` (+ `passwordVersion`), `PasswordResetToken` (hash SHA-256), modelos estándar de Auth.js.
- **Catálogo y stock**: `Product` (presentación, `packUnits`, costo manual y precios por canal) →
  `StockItem` (existencia física en unidades, `BigInt`). `usesLegacyCosting` separa los productos anteriores
  del menú; sus relaciones con `Recipe` y `ProductComponent` se conservan.
- **Pedidos**: `Order` (`number` autoincremental, estado, totales, `createdById` null = pedido web, `deliveryZone`),
  `OrderItem` (snapshot de nombre y precio), `DeliveryAddress`, fecha y hora preferidas de delivery (`requestedDeliveryDate` / `requestedDeliveryTime`), `OrderStockMovement` (lo descontado, para devolver
  exacto al cancelar).
- **Horarios**: `Shift` (usuario, fecha, `startHour`–`endHour`).
- **Costeo**: `Ingredient` (costo = `packPrice / packSize`), `Recipe` (con rinde; sin producto = sub-receta),
  `RecipeItem` (insumo **o** sub-receta, garantizado por `CHECK`), `PricingSettings` (fila `default`).

### Flujo de stock de un pedido
1. **Venta interna**: transacción que valida precios desde la DB, descuenta cada `StockItem` con update condicional
   (`stock >= requerido`) y registra `OrderStockMovement`.
2. **Pedido web**: no reserva stock al crearse; se descuenta cuando el ADMIN lo pasa a `EN_PREPARACION`.
3. **Cancelación**: repone exactamente los movimientos registrados.

## 6. Historial de cambios relevantes

| Migración | Cambio |
| --- | --- |
| `20261108140948_init` | Esquema inicial: usuarios, roles, productos, pedidos. |
| `20261111224655_add_recipes_and_costing` | Insumos, recetas y costeo. |
| `20261208170000_restrict_admin_to_settings` | ADMIN limitado a administración. |
| `20261208173000_add_password_version` | Invalidación de sesiones al cambiar contraseña. |
| `20261208220000_sub_recipes_combos_channels` | Sub-recetas, combos y precios por canal. |
| `20261211120000_add_shifts` | Calendario de horarios. |
| `20261217163000_separate_stock_from_catalog` | Stock separado del catálogo (`StockItem`, `OrderStockMovement`). |
| `20261217170000_public_order_requests` | Pedidos web públicos; estados renombrados a `NUEVO`/`LISTO`/`FINALIZADO`. |
| `20261217190000_web_delivery_preferences` | Fecha y hora preferidas de delivery; los pedidos anteriores conservan sus datos. |
| `20261217180000_hide_legacy_catalog_products` | Excluye de nuevas ventas los productos con receta, combo o precio automático hasta convertirlos explícitamente. |

El panel interno pasó de `/` a `/gestion`; `next.config.ts` redirige `/admin/*` y `/cuenta/*`.

## 7. Pendientes y riesgos conocidos

- Correo: `src/lib/mail.ts` solo imprime el link en consola; en producción falla hasta configurar un proveedor.
- Pedidos web públicos sin rate limiting ni captcha.
- Sin tests de integración (DB) ni de componentes; sin linter configurado.
