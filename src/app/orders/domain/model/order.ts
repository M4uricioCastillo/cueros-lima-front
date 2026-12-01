import { Modalidad, PEDIDO_RANGOS, Purchase, PurchaseLine, TipoPedido } from '../../../credit/domain/model/purchase';
import { toIso } from '../../../credit/domain/model/credit-math';
import { Evaluation } from './terms';
import { Customer } from '../../../customers/domain/model/customer';
import { LIM, rangeError } from '../../../shared/domain/limits';
import { Product } from '../../../catalog/domain/model/product';

export type OrderStatus = 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO' | 'CANCELADO';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { PENDIENTE: 'Pendiente', ACEPTADO: 'Aceptado', RECHAZADO: 'Rechazado', CANCELADO: 'Cancelado' };

export interface Order {
  id?: number;
  customerId: number;
  creadoEn: string; // ISO date-time
  origen: 'CLIENTE' | 'TIENDA';
  tipoPedido: TipoPedido;
  lines: PurchaseLine[];
  pies: number;
  capital: number; // sum of subtotals at the prices the customer saw
  modalidad: Modalidad;
  nroCuotas: number;
  nota?: string;
  estado: OrderStatus;
  resueltoEn?: string;
  resueltoPor?: string;
  motivo?: string; // reason for rejection
  purchaseId?: number; // package created when accepted
}

export interface DraftLine { productId: number | null; pies: number }

/** Lines with a product and feet > 0, priced with the credit price. */
export function toLines(draft: DraftLine[], products: Product[]): PurchaseLine[] {
  return draft
    .filter((l) => l.productId && l.pies > 0)
    .map((l) => {
      const p = products.find((x) => x.id === l.productId)!;
      return { productId: p.id!, nombre: p.nombre, pies: Math.floor(l.pies), precioCredito: p.precioCredito, precioContado: p.precioContado, subtotal: Math.round(Math.floor(l.pies) * p.precioCredito * 100) / 100 };
    });
}

/** Business rules every order must satisfy, whoever registers it (cuotas, rates and dates are checked in evaluateTerms). */
export function validateOrder(i: { tipo: TipoPedido; modalidad: Modalidad; draft: DraftLine[]; lines: PurchaseLine[]; products: Product[] }): string[] {
  const errors: string[] = [];
  const name = (id: number | null) => i.products.find((p) => p.id === id)?.nombre ?? 'el cuero';
  const seen = new Set<number>();
  for (const l of i.draft) {
    if (!l.productId && !l.pies) continue;
    if (!l.productId) { errors.push('Elige el cuero de cada línea o quita la que sobra.'); continue; }
    const bad = rangeError(`Pies de ${name(l.productId)}`, l.pies || null, LIM.pies.min, LIM.pies.max, { int: true });
    if (bad) errors.push(bad);
    if (seen.has(l.productId)) errors.push(`${name(l.productId)} está repetido. Suma los pies en una sola línea.`);
    seen.add(l.productId);
  }
  const pies = i.lines.reduce((a, l) => a + l.pies, 0);
  const rango = PEDIDO_RANGOS[i.tipo];
  if (i.lines.length && (pies < rango.min || pies > rango.max)) errors.push(`La cantidad total debe estar entre ${rango.min} y ${rango.max} pies para este tipo de pedido (hay ${pies}).`);
  for (const l of i.lines) {
    const p = i.products.find((x) => x.id === l.productId);
    if (p && p.modalidadVenta !== 'AMBAS' && p.modalidadVenta !== i.modalidad) errors.push(`${p.nombre} solo se vende ${p.modalidadVenta === 'CUOTAS' ? 'en cuotas' : 'con pago único'}.`);
  }
  return errors;
}

/** The package (purchase) created when an order is accepted, built from the evaluated terms. */
export function toPurchase(o: Order, ev: Evaluation, customer: Customer, nroCuotas: number): Omit<Purchase, 'id'> {
  const plan = ev.plan!;
  return {
    orderId: o.id!, customerId: o.customerId, fecha: ev.when.toISOString(), tipoPedido: o.tipoPedido, modalidad: o.modalidad,
    nroCuotas: o.modalidad === 'CUOTAS' ? nroCuotas : 1, lines: o.lines, capital: o.capital, diasGracia: plan.dias, fechaGracia: toIso(plan.ref), diaVence: plan.dueDay,
    capitalizado: plan.capitalizado, tem: ev.tem, temInicial: ev.tem, temMora: ev.temMora, modificaciones: [], obligaciones: plan.obligaciones,
  };
}
