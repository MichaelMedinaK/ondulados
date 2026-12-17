# Instrucciones para Copilot — Ondulados

Sistema interno de un local gastronómico (Argentina) + catálogo público de pedidos.
Idioma del producto, la UI, los comentarios y los mensajes de error: **español rioplatense**.
Informe completo del proyecto: [README.md](../README.md).

## Stack

- Next.js 15 (App Router, Server Components, Server Actions) + React 19 + TypeScript estricto.
- Prisma 6 + PostgreSQL 16 (local en Docker, puerto **5433**). Auth.js v5 (Credentials, sesión JWT).
- Tailwind CSS 3, `lucide-react` para íconos, Zod 4 para validación. Node 18.
- Alias de imports: `@/*` → `src/*`.

## Comandos verificados

```powershell
npm install                 # corre prisma generate (postinstall)
npm run db:up               # Postgres en Docker (127.0.0.1:5433)
npm run db:migrate          # prisma migrate dev
npm run db:seed             # roles + ADMIN inicial (+ demo si SEED_DEMO_DATA=true)
npm run dev                 # http://localhost:3000
npm run typecheck           # tsc --noEmit
npm run build               # prisma generate && next build
node --import tsx --test src/lib/schedule.test.ts src/lib/stock.test.ts src/lib/validations.test.ts src/lib/whatsapp.test.ts
```

- No hay script `test` ni linter configurado. En PowerShell los globs (`src/lib/*.test.ts`) **no** se expanden: listar los archivos explícitamente.
- Los tests son `node:test` + `node:assert/strict`, junto al módulo (`src/lib/*.test.ts`), y solo cubren lógica pura (sin DB).

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/page.tsx` | Catálogo público (`/`), sin login: el cliente arma un pedido web. |
| `src/app/(dashboard)/gestion/` | Panel interno `/gestion` (empleados) y `/gestion/admin/*` (ADMIN: pedidos, usuarios, horarios, parámetros). `/gestion/cuenta/contrasena`. |
| `src/app/(auth)/`, `src/app/login/` | Login, olvido y restablecimiento de contraseña. |
| `src/actions/*.ts` | Server Actions (`"use server"`): `auth`, `orders`, `stock`, `costing`, `schedule`, `users`. |
| `src/lib/` | Lógica: `authz` (autorización), `permissions`, `constants`, `validations` (Zod), `queries` (lecturas → DTO), `stock`, `costing` (puro) / `costing-server` (DB), `schedule`, `whatsapp`, `mail`. |
| `src/components/` | `dashboard/` (paneles y sheets), `admin/`, `storefront/`, `auth/`, `ui/` (primitivas), `brand/`. |
| `src/types/index.ts` | DTOs serializables y `ActionResult`. |
| `prisma/` | `schema.prisma`, migraciones SQL, `seed.ts`. |

`next.config.ts` redirige las rutas viejas `/admin/*` y `/cuenta/*` a `/gestion/...`.

## Reglas del dominio (no romper)

- **Roles** (`src/lib/permissions.ts`, sincronizado con los enums de Prisma y con `seed.ts`):
  - `ADMIN`: sin permisos de operación; gestiona usuarios, horarios, parámetros de precio y es el único que gestiona **pedidos web**. `/gestion` lo redirige a `/gestion/admin/pedidos`.
  - `GASTRONOMICO`: stock (lectura/escritura), ventas, pedidos, edita horarios.
  - `OPERADOR`: ventas y pedidos; stock solo lectura; ve horarios.
- **Autorización siempre en el servidor**: cada Server Action empieza con `authorize("PERMISO")`, `authorizeAdmin()` o `authorizeScheduleEditor()` de `@/lib/authz`, que relee el usuario de la DB (rol actual, `isActive`, `passwordVersion`). El middleware solo verifica que haya sesión. Las páginas consultan únicamente lo que el rol puede ver.
- **Catálogo vs. stock**: `Product` es la presentación que se vende (costo manual, precio, `packUnits` x6/x12…); `StockItem` es la existencia física (`BigInt`, en unidades). Varios productos comparten un `StockItem`. La edición de una cantidad absoluta usa el saldo que se mostró al abrir el formulario para no pisar ventas o ajustes concurrentes. Cálculos en `src/lib/stock.ts` (`stockRequirements`, `presentationAvailability`).
- **Pedidos** (`src/actions/orders.ts`):
  - Estados: `NUEVO → EN_PREPARACION → LISTO → FINALIZADO`; `CANCELADO` desde cualquiera activo (`ORDER_TRANSITIONS`).
  - Venta interna (`createOrder`): descuenta stock al crearse, dentro de `prisma.$transaction(..., TX_OPTIONS)`, bloqueando `StockItem` en orden por id y registrando `OrderStockMovement`.
  - Pedido web (`createWebOrder`, público, `createdById = null`, sin `paymentMethod`): **no** descuenta stock hasta que el ADMIN lo pasa a `EN_PREPARACION`. El delivery se confirma por WhatsApp (`ORDERS_WHATSAPP_NUMBER`, `src/lib/whatsapp.ts`).
  - Delivery web: guardar la dirección en `DeliveryAddress`, la zona en `deliveryZone` y la fecha y hora preferidas futuras en `Order` (hora argentina). Retiro no lleva esos datos. Generar el link de contacto con el teléfono normalizado y el resumen del pedido, sin almacenar una URL duplicada.
  - Cancelar devuelve exactamente lo registrado en `OrderStockMovement`.
  - Precios siempre desde la DB, nunca desde el cliente; `OrderItem.productName/unitPrice` son snapshots.
- **Costeo anterior**: los productos con `usesLegacyCosting` no se ofrecen en nuevas ventas. Su receta, combo y parámetros se conservan. Al convertirlos desde Catálogo, la presentación usa el stock vinculado y costo manual; el historial sigue usando sus snapshots y `OrderStockMovement`. No volver a inferir su modo de venta por la sola presencia de `Recipe` o `ProductComponent`.
- **Horarios**: el local abre de 8 a 24 h (`endHour 24` = 00:00); semana lunes–domingo; fechas como `YYYY-MM-DD` en zona `America/Argentina/Buenos_Aires` (`src/lib/schedule.ts`).
- Moneda `ARS`, locale `es-AR` (`src/lib/constants.ts`, `src/lib/format.ts`).
- Login por `username` (correo o usuario simple) contra `User.email`. Los errores de login distinguen usuario inexistente / clave incorrecta / inactivo a pedido del negocio.

## Convenciones de código

- Server Actions: validar con el schema Zod de `@/lib/validations` (`safeParse` → `{ ok: false, error: issues[0].message }`), devolver `ActionResult<T>` (`{ ok: true, data? } | { ok: false, error }`) y llamar a `revalidatePath` de las rutas afectadas (`/`, `/gestion`, `/gestion/admin/...`).
- Errores de negocio dentro de transacciones: `throw new BusinessError("mensaje")` y convertirlo en `{ ok: false, error }`; el resto se relanza.
- Escrituras que tocan stock o precios: `prisma.$transaction(async (tx) => ..., TX_OPTIONS)` y updates condicionales (`updateMany` con `where` del estado/stock leído) para detectar concurrencia.
- Las lecturas viven en `src/lib/queries.ts` y devuelven DTOs serializables (`Decimal`/`BigInt` → `number`, fechas → string).
- Si se agrega un rol, permiso, estado o tipo: actualizar **a la vez** `schema.prisma` (enum + migración), `src/lib/permissions.ts` / `src/lib/constants.ts` y etiquetas de UI.
- Migraciones: SQL en `prisma/migrations/<timestamp>_<nombre>/migration.sql`; preservar datos existentes (ver `20261217163000_separate_stock_from_catalog`). Constraints `CHECK` se escriben a mano en SQL.
- UI: componentes cliente con `"use client"`, clases utilitarias de `globals.css` (`btn-ghost`, `btn-secondary`, …), `cn()` de `@/lib/cn`, primitivas de `src/components/ui/` (`Sheet`, `Field`, `Toast`, `ConfirmDialog`, …). Mobile-first, modo claro/oscuro.
- Comentarios breves, en español, solo cuando explican un porqué.
- No levantar `npm run dev`, `npm run start` ni servicios de la aplicación para probar manualmente la UI o navegarla con un browser; esa verificación la hace el usuario. Validar con pruebas automatizadas y comprobaciones estáticas/build existentes, sin iniciar la aplicación, salvo que el usuario lo pida expresamente.

## Documentación (obligatorio al terminar cada cambio)

Al final de **todo** cambio, antes de darlo por terminado, actualizar siempre:

1. **Este archivo** (`.github/copilot-instructions.md`): stack, comandos, estructura, reglas del dominio, convenciones y pendientes que hayan cambiado o sean nuevos.
2. **`README.md`**: funcionalidades, roles y permisos, modelo de datos, variables de entorno, historial de cambios relevantes (sección 6, incluir migraciones nuevas) y pendientes/riesgos.

Si el cambio no afecta ninguno de los dos, decirlo explícitamente en el resumen final. Mantener ambos documentos coherentes entre sí y con el código.

## Pendientes conocidos

- `src/lib/mail.ts` solo loguea en desarrollo y lanza error en producción: falta un proveedor real de correo.
- `createWebOrder` es público y no tiene rate limiting ni captcha.
- Sin tests de integración con DB ni de componentes.
