# Estado del Proyecto — RF Photography Backend

> Documento de referencia interno. Última actualización: 2026-07-05 (commit `1100109`).
> Objetivo: reflejar qué está construido, qué falta y qué decisiones quedaron pendientes, para no tener que re-descubrirlo cada vez.

## 1. Qué es esto

API backend (NestJS + TypeORM + PostgreSQL) para un negocio de fotografía de eventos:
admin sube fotos de un evento → cliente recibe link de WhatsApp → selecciona fotos → se genera una orden → paga → descarga/retira.

Stack: NestJS 11, TypeORM 0.3 (Postgres), Passport (JWT + Google/Facebook OAuth + Local), Sharp (thumbnails/watermark), fetch nativo contra la Graph API de WhatsApp, Swagger en `/api`.

## 2. Módulos existentes (todos implementados, no placeholders vacíos)

| Módulo | Estado | Notas |
|---|---|---|
| `auth` | Funcional | Register/login local, estrategias Google/Facebook/JWT/Local. Genera JWT con `sub/email/role`. |
| `users` | Funcional | Roles `client/admin/super_user`, activar/desactivar, `client-account` (relación cliente↔evento). |
| `events` | Funcional | Eventos públicos/privados, alta de cliente a evento público, cambio de estado. |
| `photos` | Funcional | Upload múltiple (hasta 50), genera original/thumbnail/watermark con Sharp, selección vía token JWT de 30 min. |
| `orders` | Funcional | Número de orden autogenerado `RFyymmddNNN`, pagos parciales, cálculo de `remainingAmount`, notificaciones WhatsApp en hitos. |
| `whatsapp` | Funcional (real, no mock) | Llama directo a Graph API v18 con `fetch`. Si faltan credenciales, loguea warning y devuelve `false` (no rompe el flujo). |
| `common` | Guards (JWT/Local/Roles), decorators (`@CurrentUser`, `@Roles`), `FileService` (sharp + fs). |

No hay stubs/mocks a medias: cada servicio que existe tiene lógica real. Lo que falta son piezas completas, no partes de piezas — ver sección 4.

## 3. Decisiones de diseño ya tomadas (no re-litigar)

- **Precio fijo de $5/foto** hardcodeado en `orders.service.ts` (`createFromPhotoSelection`) — no hay tabla de precios ni configuración por evento.
- **`synchronize: true`** en TypeORM (`app.module.ts`) — no hay sistema de migraciones. Aceptable en dev, riesgoso en prod.
- **Sin pasarela de pago real**: `processPayment` solo registra un monto recibido manualmente (efectivo/transferencia asumida), no integra Stripe/MercadoPago/etc.
- **Watermark** es un SVG de texto simple superpuesto (`FileService.generateWatermarkSvg`), no un logo/imagen real.
- **Token de selección de fotos** usa el mismo `JwtService` que la auth de usuarios (mismo secreto, distinto payload) — expira en 30 min.
- **Notificaciones WhatsApp** son "best effort": si fallan o faltan credenciales, no bloquean la operación principal (orden/pago se guardan igual).

## 4. Pendientes detectados (gaps reales, no lista de deseos)

### Seguridad / autorización
- `orders.controller.ts:57` — `GET /orders/:id` tiene un TODO explícito: **cualquier usuario autenticado puede ver cualquier orden por id**, no solo la suya. Es el único endpoint sin ese chequeo (los demás sí filtran por rol/cliente).
- `photos.controller.ts` — `GET /photos/selection` y `POST /photos/select` (por token) no tienen `@UseGuards` propio, dependen 100% de la validez del JWT de selección — revisar si eso es intencional o falta rate-limiting/anti-brute-force sobre el token.

### Infraestructura / configuración
- **No hay migraciones TypeORM** — con `synchronize: true` cualquier cambio de entidad altera el schema directo. Antes de producción hay que generar migraciones reales y apagar `synchronize`.
- `docker-compose.yml` solo levanta Postgres, no la app — ok para dev local con `pnpm start:dev`, pero no hay Dockerfile para la propia API.

### Testing
- **Cero tests**: no hay ni un `.spec.ts` en `src/`, y `test/` solo tiene `jest-e2e.json` (config, sin specs). `pnpm test` correría 0 archivos.

### Pagos
- No hay integración con pasarela de pago (Stripe/MercadoPago/etc.) — todo pago es manual vía `POST /orders/:id/payment`, sin conciliación automática ni webhooks.

### Otros cabos sueltos observados
- `auth.service.ts` (`validateOAuthUser`): usa `user[userData.provider + 'Id']` con indexado dinámico sobre la entidad `User` — funciona pero es frágil ante rename de columnas (`googleId`/`facebookId`).
- `whatsappNumber: ''` por defecto al crear usuario vía OAuth — si el flujo depende de WhatsApp para notificaciones, un usuario que entra por Google/Facebook puede quedar sin número y silenciosamente no recibir nada (falla soft, sin alerta).

## 5. Próximos pasos sugeridos (orden propuesto, no decidido por el usuario)

1. Cerrar el gap de autorización en `GET /orders/:id`.
2. Definir estrategia de migraciones antes de tocar producción (apagar `synchronize`).
3. Decidir si se necesita pasarela de pago real o el flujo manual es el modelo de negocio deseado.
4. Tests: al menos cobertura de `auth`, `orders` (cálculo de montos) y `photos` (token de selección), que son las partes con lógica de negocio no trivial.

## Resuelto

- **2026-07-05** — Se agregó `.env.example` en la raíz del repo, con todas las variables realmente leídas por el código (verificado por grep de `configService.get`/`process.env`), no solo las del README. Nota agregada: `MAX_FILE_SIZE` está documentada pero el código no la usa todavía (no hay límite de tamaño real en el upload, solo límite de cantidad de archivos).
- **2026-07-05** — Se mapeó el diseño de precios configurables (base global + override por evento) en [PRICING_PLAN.md](./PRICING_PLAN.md), pendiente de implementar.

## 6. Cómo actualizar este documento

Cuando se cierre un pendiente de la sección 4, moverlo a una sub-sección "Resuelto" con fecha, o borrarlo si ya no aplica. Cuando se tome una decisión de diseño nueva, agregarla a la sección 3 en vez de dejarla implícita en el código.
