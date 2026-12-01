import { diffDays, fromIso, lateInterest, toIso } from '../../../credit/domain/model/credit-math';
import { Obligation } from '../../../credit/domain/model/purchase';
import { r2 } from '../../../shared/domain/money';
import { METODOS, MetodoPago } from './payment';

export interface Settlement { dm: number; mora: number; total: number; interes: number; capital: number }

/** F13 + F16: late interest on the cuota and imputation order mora → interés → capital. No partial payments (RN-13). */
export function settle(ob: Obligation, temMora: number, payDate: string): Settlement {
  const dm = Math.max(0, diffDays(fromIso(ob.vence), fromIso(payDate)));
  const mora = lateInterest(ob.total, temMora, dm);
  return { dm, mora, total: r2(ob.total + mora), interes: ob.interes, capital: ob.capital };
}

export function paymentErrors(i: { payDate: string; saleDate: string; today: string; metodo: MetodoPago; nroOperacion: string }): string[] {
  const e: string[] = [];
  if (!i.payDate) e.push('Indica la fecha de pago.');
  else if (i.payDate > i.today) e.push('La fecha de pago no puede ser futura.');
  else if (i.payDate < toIso(new Date(i.saleDate))) /* local calendar day of the sale, not the UTC one */ e.push('La fecha de pago no puede ser anterior a la venta.');
  if (i.metodo !== 'EFECTIVO' && !/^[A-Za-z0-9-]{4,30}$/.test(i.nroOperacion.trim())) e.push(`Ingresa el número de operación (${METODOS.find((m) => m.key === i.metodo)!.label}): 4 a 30 letras, números o guion.`);
  return e;
}
