import { r2 } from '../../../shared/domain/money';
import { Modalidad, Obligation } from './purchase';

/** Pure financial model of the informe (sección 6.5, F1–F13). Base 360, mes comercial de 30 días. */
export const ted = (tem: number) => Math.pow(1 + tem, 1 / 30) - 1; // F2
export const tea = (tem: number) => Math.pow(1 + tem, 12) - 1; // F1
/** F3 with d = 30: nominal rate (period of D days, m capitalizations) -> TEM. */
export const nominalToTem = (tn: number, m: number, D: number) => Math.pow(1 + tn / m, (30 * m) / D) - 1;

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diffDays = (from: Date, to: Date) => Math.round((dayStart(to).getTime() - dayStart(from).getTime()) / 86_400_000);
export const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const clampDay = (y: number, m: number, day: number) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));

/** F7: purchases up to the cut day (23:59:59) pay this month; later ones pay next month. */
export function paymentRefDate(purchase: Date, corte: number, pago: number): Date {
  const cut = new Date(purchase.getFullYear(), purchase.getMonth(), corte, 23, 59, 59);
  return clampDay(purchase.getFullYear(), purchase.getMonth() + (purchase <= cut ? 0 : 1), pago);
}

/** F8–F9: single payment at month end. */
export const singlePayment = (P: number, tem: number, d: number) => {
  const interes = r2(P * (Math.pow(1 + tem, d / 30) - 1));
  return { interes, total: r2(P + interes) };
};

export interface Installment { nro: number; vence: string; saldoInicial: number; interes: number; amortizacion: number; cuota: number; saldoFinal: number }

/** F10–F12: total grace capitalization + French method with constant installments. */
export function frenchSchedule(P: number, tem: number, g: number, n: number, ref: Date, pago: number) {
  const capitalizado = r2(P * Math.pow(1 + tem, g / 30)); // F10
  const factor = (tem * Math.pow(1 + tem, n)) / (Math.pow(1 + tem, n) - 1);
  const cuota = r2(capitalizado * factor); // F11
  let saldo = capitalizado;
  const cuotas: Installment[] = [];
  for (let k = 1; k <= n; k++) {
    const interes = r2(saldo * tem);
    const amortizacion = k === n ? saldo : r2(cuota - interes); // last one absorbs rounding
    cuotas.push({
      nro: k, vence: toIso(clampDay(ref.getFullYear(), ref.getMonth() + k, pago)), saldoInicial: saldo, interes, amortizacion,
      cuota: k === n ? r2(interes + amortizacion) : cuota, saldoFinal: r2(saldo - amortizacion),
    });
    saldo = r2(saldo - amortizacion);
  }
  return { capitalizado, cuota, cuotas };
}

/** F13: late-payment interest over the total due. */
export const lateInterest = (totalDue: number, temMora: number, dm: number) => (dm > 0 ? r2(totalDue * (Math.pow(1 + temMora, dm / 30) - 1)) : 0);

const frenchFactor = (tem: number, n: number) => (tem * Math.pow(1 + tem, n)) / (Math.pow(1 + tem, n) - 1);

export interface Plan { dias: number; ref: Date; dueDay: number; capitalizado: number; obligaciones: Obligation[] }

/** Adds whole months to an ISO date keeping `day` as the due day (clamped to the month length). */
export const addMonthsIso = (iso: string, months: number, day: number) => { const d = fromIso(iso); return toIso(clampDay(d.getFullYear(), d.getMonth() + months, day)); };

/**
 * Builds the full plan of a package: single payment at month end, or grace capitalization + French cuotas.
 * `dias` overrides the "días de plazo" computed from the cut day; the first due date then falls `dias` after the sale.
 */
export function buildPlan(i: { capital: number; modalidad: Modalidad; nroCuotas: number; when: Date; tem: number; corte: number; pago: number; dias?: number }): Plan {
  const custom = i.dias !== undefined;
  const ref = custom ? new Date(i.when.getFullYear(), i.when.getMonth(), i.when.getDate() + i.dias!) : paymentRefDate(i.when, i.corte, i.pago);
  const dias = diffDays(i.when, ref);
  const dueDay = custom ? ref.getDate() : i.pago;
  if (i.modalidad === 'PAGO_UNICO') {
    const sp = singlePayment(i.capital, i.tem, dias);
    return {
      dias, ref, dueDay, capitalizado: i.capital,
      obligaciones: [{ nro: 1, concepto: 'Pago único', vence: toIso(ref), saldoInicial: i.capital, interes: sp.interes, capital: i.capital, total: sp.total, saldoFinal: 0, tem: i.tem, estado: 'PENDIENTE' }],
    };
  }
  const f = frenchSchedule(i.capital, i.tem, dias, i.nroCuotas, ref, dueDay);
  return {
    dias, ref, dueDay, capitalizado: f.capitalizado,
    obligaciones: f.cuotas.map((q) => ({ nro: q.nro, concepto: `Cuota ${q.nro}/${i.nroCuotas}`, vence: q.vence, saldoInicial: q.saldoInicial, interes: q.interes, capital: q.amortizacion, total: q.cuota, saldoFinal: q.saldoFinal, tem: i.tem, estado: 'PENDIENTE' as const })),
  };
}

/**
 * Tasa variable: from cuota `fromNro` on, the remaining balance is financed again with the new rate
 * over the remaining periods (same idea as a rate change in the middle of a French schedule).
 * Paid cuotas and earlier pending ones are untouched.
 */
export function reschedule(obs: Obligation[], fromNro: number, newTem: number): Obligation[] {
  const idx = obs.findIndex((o) => o.nro === fromNro);
  if (idx < 0) throw new Error('Cuota inexistente.');
  const n = obs.length - idx;
  let saldo = obs[idx].saldoInicial;
  const cuota = r2(saldo * frenchFactor(newTem, n));
  const tail = obs.slice(idx).map((o, k) => {
    const last = k === n - 1;
    const interes = r2(saldo * newTem);
    const capital = last ? saldo : r2(cuota - interes);
    const total = last ? r2(interes + capital) : cuota;
    const row: Obligation = { ...o, saldoInicial: saldo, interes, capital, total, saldoFinal: r2(saldo - capital), tem: newTem };
    saldo = r2(saldo - capital);
    return row;
  });
  return [...obs.slice(0, idx), ...tail];
}

/**
 * Plazo de gracia: `meses` of total grace before cuota `fromNro`. The balance grows with that interest
 * (capitalization, like the "T" period of a French schedule), the remaining cuotas are recalculated and
 * their due dates move `meses` later.
 */
export function applyGrace(obs: Obligation[], fromNro: number, meses: number, tem: number, dueDay: number): Obligation[] {
  const idx = obs.findIndex((o) => o.nro === fromNro);
  if (idx < 0) throw new Error('Cuota inexistente.');
  const base = obs[idx].saldoInicial;
  const cap = r2(base * Math.pow(1 + tem, meses));
  const moved = obs.map((o, k) => (k < idx ? o : { ...o, vence: addMonthsIso(o.vence, meses, dueDay) }));
  moved[idx] = { ...moved[idx], saldoInicial: cap, graciaMeses: (moved[idx].graciaMeses ?? 0) + meses, interesCapitalizado: r2((moved[idx].interesCapitalizado ?? 0) + cap - base) };
  return reschedule(moved, fromNro, tem);
}
