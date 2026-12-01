export type Modalidad = 'PAGO_UNICO' | 'CUOTAS';
export type TipoPedido = 'TIENDA' | 'PERSONALIZADO';

/** Allowed feet per order type (RN-04). */
export const PEDIDO_RANGOS: Record<TipoPedido, { min: number; max: number; label: string }> = {
  TIENDA: { min: 3, max: 600, label: 'En tienda (3 a 600 pies)' },
  PERSONALIZADO: { min: 500, max: 3000, label: 'Personalizado (500 a 3,000 pies)' },
};

export interface PurchaseLine { productId: number; nombre: string; pies: number; precioCredito: number; precioContado: number; subtotal: number }

/** One payable item (cuota or single payment). `nro` is 1-based and unique inside the package. */
export interface Obligation {
  nro: number;
  concepto: string;
  vence: string;
  saldoInicial: number;
  interes: number;
  capital: number; // amortización
  total: number; // cuota
  saldoFinal: number;
  tem: number; // tasa mensual aplicada en este periodo
  estado: 'PENDIENTE' | 'PAGADA';
  fechaPago?: string;
  paymentId?: number;
  /** Plazo de gracia: meses sin pagar cuota justo antes de esta, la deuda sigue generando interés (se capitaliza). */
  graciaMeses?: number;
  interesCapitalizado?: number;
}

export type ModType = 'TASA' | 'MORA' | 'PLAZO' | 'GRACIA';
export const MOD_LABEL: Record<ModType, string> = { TASA: 'Tasa de interés', MORA: 'Tasa moratoria', PLAZO: 'Días de plazo', GRACIA: 'Plazo de gracia' };

/** Every change the owner makes to an existing package is logged here. */
export interface Modification { fecha: string; tipo: ModType; detalle: string; motivo: string; registradoPor: string }

export interface GraceRequest { fecha: string; meses: number; motivo: string; estado: 'PENDIENTE' | 'RECHAZADA'; motivoRechazo?: string }

/** Plazo de gracia: maximum months of total grace a package can receive (sum of all grants, sale included). */
export const MAX_GRACIA_MESES = 3;
/** Maximum "días de plazo" (grace between the sale and the first due date). */
export const MAX_DIAS_PLAZO = 90;

/** A "paquete": one accepted order with its own schedule, independent from any other package. */
export interface Purchase {
  id?: number;
  orderId: number;
  customerId: number;
  fecha: string; // ISO date-time of the sale
  tipoPedido: TipoPedido;
  modalidad: Modalidad;
  nroCuotas: number;
  lines: PurchaseLine[];
  capital: number;
  diasGracia: number;
  fechaGracia: string; // ISO date when the grace period ends (capitalization)
  diaVence: number; // due day of the month for the cuotas
  capitalizado: number;
  tem: number; // current rate
  temInicial: number;
  temMora: number;
  modificaciones: Modification[];
  solicitudGracia?: GraceRequest;
  obligaciones: Obligation[];
}

export type PackageStatus = 'AL_DIA' | 'VENCIDO' | 'CANCELADO';

export function packageStatus(p: Purchase, today: string): PackageStatus {
  const pending = p.obligaciones.filter((o) => o.estado === 'PENDIENTE');
  if (!pending.length) return 'CANCELADO';
  return pending.some((o) => o.vence < today) ? 'VENCIDO' : 'AL_DIA';
}

export const nextDue = (p: Purchase) => p.obligaciones.find((o) => o.estado === 'PENDIENTE');
export const pendingCapital = (p: Purchase) => p.obligaciones.filter((o) => o.estado === 'PENDIENTE').reduce((s, o) => s + o.capital, 0);

export const graceUsed = (p: Purchase) => p.obligaciones.reduce((a, o) => a + (o.graciaMeses ?? 0), 0);
export const hasPaid = (p: Purchase) => p.obligaciones.some((o) => o.estado === 'PAGADA');
