# Cueros Lima · Frontend (Angular 21)

    npm install
    npm run api     # API mock (json-server) en :3000  -> server/db.json
    npm start       # http://localhost:4200

Usuarios de prueba (solo desarrollo, en `server/db.json`): `cueroslima_admin / Admin123` (dueño) · `rivera / Rivera123` (cliente).
Los clientes nuevos se crean solos desde **Crear cuenta**.

## Flujo del negocio
1. El cliente crea su cuenta (un documento = una persona; DNI y RUC 10 de la misma persona cuentan como uno).
2. El cliente envía un **pedido** (cueros, pies, forma de pago). Queda *Pendiente*.
3. El dueño lo **acepta** (ajustando fecha, interés, mora, días de plazo y cuotas) o lo **rechaza** con motivo. También puede **registrar** un pedido por el cliente.
4. Cada pedido aceptado crea un **paquete** con su propio cronograma, independiente de los demás.
5. El dueño **registra los pagos** de cada cuota (en orden). Pueden **anularse** si fue un error.
6. Dueño y cliente ven el **historial de pagos** (el dueño filtra por cliente, paquete y fechas).

## Ajustes de un paquete (solo dueño, con motivo; quedan en el historial)
- **Tasa de interés** desde la cuota N: se recalculan las cuotas pendientes sobre el saldo (tasa variable).
- **Tasa moratoria**: aplica a la mora que se calcule desde ese momento.
- **Días de plazo**: antes del primer pago.
- **Plazo de gracia**: de 1 a 3 meses por paquete (suma de todos), antes de una cuota. En la gracia no se paga cuota pero la
  deuda sigue generando interés: se suma al saldo, las cuotas se recalculan y se mueven de fecha. Se puede elegir al aceptar o
  registrar el pedido, o después (el cliente puede pedirlo). No se concede sobre cuotas ya vencidas.

## Reglas y validaciones
- La tasa moratoria siempre es **menor** que el interés mensual (cliente, pedido y paquete).
- Rangos (en `shared/domain/limits.ts`): interés y mora 0.01 %–20 % mensual, pies 1–3,000 (enteros), cuotas 2–60 (enteras),
  días de corte/pago 1–30, línea de crédito 0–1,000,000, precios 0.01–10,000, días de plazo 0–90, gracia 0–3 meses.
  Nada negativo ni vacío. Los topes referenciales del BCRP salen como advertencia.
- Documento único por persona; producto con código único; pagos en orden y no futuros.
- Fuera de alcance por ahora: notificaciones, seguridad real (hash de contraseñas, JWT), recuperar contraseña.

## Estructura (bounded contexts)
    src/app/<contexto>/
      domain/model/        entidades, tipos y lógica pura (credit-math.ts, purchase-changes.ts)
      application/         stores con signals
      infrastructure/      clientes HTTP (BaseApi) y guards
      presentation/        rutas lazy + vistas

    iam          login, registro, sesión, guard por rol
    catalog      productos (cueros por pie)
    customers    clientes, documentos únicos, condiciones
    orders       pedidos del cliente y su aprobación
    credit       paquete, cronograma francés, tasa variable, facilidad
    collections  cobranza, pagos, historial
    shared       layout, home, resumen, componentes comunes

## Para el backend real
Cambia `environment.apiBase` y reemplaza `IamApi` por el endpoint de auth. Las reglas que hoy valida el front
(documento único, orden de pagos, límites de línea, máximo de gracia) deben validarse también en el servidor.
Las contraseñas del mock están en texto plano: en producción van con hash. Datos de contacto del inicio: `environment.negocio`.
# cueros-lima-front
