# Plan: Configuración de precios base + override por evento

> Documento de diseño, todavía no implementado. Fecha: 2026-07-05.
> Referencia relacionada: [PROJECT_STATUS.md](./PROJECT_STATUS.md) sección 3 y 4 ("Precio fijo de $5/foto hardcodeado").

## 1. Problema actual

En `src/orders/orders.service.ts:73`, el precio por foto está hardcodeado:

```ts
const basePhotoPrice = 5; // $5 per photo
```

No hay forma de:
- Cambiar el precio base sin tocar código y redeployar.
- Tener un precio distinto por evento (ej. bodas vs. sesiones casuales, promociones puntuales).

Nota: `Event.basePrice` (ya existe en `event.entity.ts`) es un concepto **distinto** — hoy se usa como precio de paquete/seña para eventos públicos (`addClientToPublicEvent`), no como precio por foto. No hay que confundirlos ni reusarlo para esto.

## 2. Modelo de datos propuesto

### 2.1 Tabla nueva: `pricing_settings` (precios base globales)

Nueva entidad `PricingSetting` en `src/pricing/entities/pricing-setting.entity.ts`:

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid, PK | |
| `pricePerPhoto` | decimal(10,2) | precio base por foto, aplica a todo evento que no tenga override |
| `currency` | varchar, default `'USD'` | preparado para multi-moneda a futuro, no se usa todavía en cálculos |
| `updatedBy` | uuid, nullable, FK a `users` | quién hizo el último cambio (auditoría mínima) |
| `createdAt` / `updatedAt` | timestamps | |

Se modela como **singleton editable** (una sola fila vigente), no como histórico versionado: mantenemos una sola fila y la hacemos `UPDATE` in place. Si más adelante se quiere auditoría de cambios de precio, se agrega una tabla `pricing_history` aparte — fuera de alcance de este plan.

Si al arrancar la tabla está vacía, `PricingService.getBasePricing()` crea la fila por defecto con `pricePerPhoto = 5` (mismo valor que hoy está hardcodeado, para no romper nada en el primer deploy).

### 2.2 Columna nueva en `events`: override por evento

En `src/events/entities/event.entity.ts`, agregar:

```ts
@Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
pricePerPhoto: number; // null = usa el precio base global
```

`nullable: true` es la clave: `null` significa "no hay override, usar el precio global". No usar `0` como sentinel porque `0` podría ser un precio real (evento promocional gratis).

## 3. Regla de precedencia

Al calcular el total de una orden por selección de fotos:

```
precio_efectivo = event.pricePerPhoto ?? pricingSettings.pricePerPhoto
```

Es decir: si el evento tiene su propio precio seteado, gana ese; si no, se usa el global. No hay una tercera capa (no hay precio "por cliente" ni "por foto individual" en este plan — ver sección 7).

## 4. Cambios por módulo

### 4.1 Módulo nuevo: `pricing`
- `src/pricing/entities/pricing-setting.entity.ts`
- `src/pricing/pricing.service.ts`
  - `getBasePricing(): Promise<PricingSetting>` — devuelve la fila vigente, la crea con default si no existe.
  - `updateBasePricing(dto: UpdatePricingDto, updatedBy: string): Promise<PricingSetting>` — admin-only.
- `src/pricing/pricing.controller.ts`
  - `GET /pricing` — cualquier usuario autenticado (para que el front pueda mostrar precios).
  - `PATCH /pricing` — roles `ADMIN`, `SUPER_USER`.
- `src/pricing/dto/update-pricing.dto.ts` — `{ pricePerPhoto: number }` con `@IsNumber() @Min(0)`.
- `src/pricing/pricing.module.ts` — exporta `PricingService` para que `OrdersModule` lo importe.

### 4.2 `events`
- `event.entity.ts`: agregar columna `pricePerPhoto` (ver 2.2).
- `create-event.dto.ts`: agregar `pricePerPhoto?: number` opcional (`@IsNumber() @IsOptional() @Min(0)`). `UpdateEventDto` lo hereda automáticamente vía `PartialType`.
- No requiere cambios de servicio: `create()` y `update()` ya hacen `Object.assign`/spread del DTO completo, el campo nuevo pasa solo.

### 4.3 `orders`
- `orders.module.ts`: importar `PricingModule`.
- `orders.service.ts`:
  - Inyectar `PricingService` y `EventsService` (este último ya está inyectado).
  - Reescribir `createFromPhotoSelection`:
    ```ts
    async createFromPhotoSelection(clientId: string, eventId: string, photoIds: string[]): Promise<Order> {
      const event = await this.eventsService.findOne(eventId);
      const pricePerPhoto = event.pricePerPhoto ?? (await this.pricingService.getBasePricing()).pricePerPhoto;
      const totalAmount = photoIds.length * pricePerPhoto;
      ...
    }
    ```
  - `create()` (alta manual de orden por admin) no cambia: sigue recibiendo `totalAmount` explícito en el DTO, el admin puede seguir fijando cualquier monto a mano.

### 4.4 `app.module.ts`
- Registrar `PricingModule` en los `imports`.

## 5. Endpoints — resumen de la API nueva/modificada

| Método | Ruta | Rol | Cambio |
|---|---|---|---|
| `GET` | `/pricing` | autenticado | **nuevo** — precio base global vigente |
| `PATCH` | `/pricing` | admin/super_user | **nuevo** — actualiza precio base global |
| `POST` | `/events` | admin/super_user | **modificado** — acepta `pricePerPhoto` opcional |
| `PATCH` | `/events/:id` | admin/super_user | **modificado** — acepta `pricePerPhoto` opcional |
| `GET` | `/events`, `/events/:id` | — | **modificado** — la respuesta ahora incluye `pricePerPhoto` (heredado, sin cambio de código) |

## 6. Casos borde a cubrir

- **Evento sin `pricePerPhoto` y tabla `pricing_settings` vacía**: `getBasePricing()` la crea con default `5` antes de devolver, para que `createFromPhotoSelection` nunca falle por falta de configuración.
- **Cambiar el precio base global no afecta órdenes ya creadas**: el precio se resuelve y se congela en `order.totalAmount` al momento de crear la orden, no hay recálculo retroactivo.
- **Cambiar `pricePerPhoto` de un evento después de que ya existan órdenes**: mismo caso anterior, no retroactivo — solo aplica a selecciones nuevas.
- **`pricePerPhoto = 0` en un evento**: válido (evento de cortesía), distinto de `null` (sin override). Falta decidir si el DTO debe permitir `0` explícitamente (sí, `@Min(0)` lo permite).

## 7. Fuera de alcance (para no sobre-diseñar)

- Precio distinto por *tipo* de foto (digital vs. impresa) — no existe ese concepto en el modelo actual (`Photo` no tiene tipo/categoría).
- Descuentos por volumen o cupones.
- Historial/auditoría de cambios de precio más allá de `updatedBy`.
- Multi-moneda real (el campo `currency` queda preparado pero no se usa en ningún cálculo todavía).

## 8. Pasos de implementación sugeridos (orden)

1. Crear entidad `PricingSetting` + módulo `pricing` (service/controller/dto).
2. Agregar `pricePerPhoto` a `Event` entity + DTOs.
3. Actualizar `OrdersService.createFromPhotoSelection` con la regla de precedencia (sección 3).
4. Registrar `PricingModule` en `AppModule` y en `OrdersModule`.
5. Con `synchronize: true` los cambios de schema se aplican solos en dev — igual conviene anotar esto en el pendiente de migraciones ya existente en `PROJECT_STATUS.md` (no hay migración formal para este cambio).
6. Probar manualmente: crear evento sin override → confirmar que usa precio global; crear evento con override → confirmar que lo usa; cambiar precio global → confirmar que no afecta órdenes viejas.
