import { environment } from '../../../../environments/environment';
import { rateWarnings } from '../../../customers/domain/model/customer';
import { LIM, rangeError } from '../../../shared/domain/limits';
import { applyGrace, buildPlan, reschedule, tea, toIso } from './credit-math';
import { graceUsed, hasPaid, MAX_DIAS_PLAZO, MAX_GRACIA_MESES, Modification, ModType, Obligation, Purchase } from './purchase';

/** Result of an owner change: the patch to save, or why it is not allowed. */
export type Change = { error: string } | { patch: Partial<Purchase>; preview: Obligation[] };

const pct = (n: number) => `${(n * 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} %`;
const log = (p: Purchase, tipo: ModType, detalle: string, motivo: string, by: string): Modification[] => [
  ...p.modificaciones, { fecha: new Date().toISOString(), tipo, detalle, motivo: motivo.trim(), registradoPor: by },
];
const pendings = (p: Purchase) => p.obligaciones.filter((o) => o.estado === 'PENDIENTE');
const firstPending = (p: Purchase) => pendings(p)[0];
const pendingFrom = (p: Purchase, nro: number) => { const o = p.obligaciones.find((x) => x.nro === nro); const f = firstPending(p); return o && f && o.estado === 'PENDIENTE' && o.nro >= f.nro ? o : undefined; };
/** The lowest monthly interest still to be charged: the late rate must stay under it. */
const minPendingTem = (p: Purchase) => Math.min(p.tem, ...pendings(p).map((o) => o.tem));

export const rateChangeWarnings = (tem: number, temMora: number) => rateWarnings({ tem, temMora }, environment.tasaMaxRef);

/** Tasa variable: new interest rate from cuota `fromNro` on. */
export function changeRate(p: Purchase, fromNro: number, temPct: unknown, motivo: string, by: string): Change {
  if (p.modalidad !== 'CUOTAS') return { error: 'Solo los paquetes en cuotas pueden cambiar de tasa.' };
  const ob = pendingFrom(p, fromNro);
  if (!ob) return { error: 'Elige una cuota pendiente.' };
  const bad = rangeError('El interés mensual', temPct, LIM.temPct.min, LIM.temPct.max, { unit: ' %' });
  if (bad) return { error: bad };
  const tem = Number(temPct) / 100;
  if (tem <= p.temMora) return { error: `El interés mensual debe ser mayor que la tasa moratoria (${pct(p.temMora)}). Baja primero la mora.` };
  if (Math.abs(tem - ob.tem) < 1e-9) return { error: 'La nueva tasa es igual a la actual.' };
  if (motivo.trim().length < 5) return { error: 'Escribe el motivo del cambio.' };
  const obligaciones = reschedule(p.obligaciones, fromNro, tem);
  const detalle = `Desde la cuota ${fromNro}: ${pct(ob.tem)} → ${pct(tem)} mensual (TEA ${(tea(tem) * 100).toFixed(2)} %). Cuota ${ob.total.toFixed(2)} → ${obligaciones.find((o) => o.nro === fromNro)!.total.toFixed(2)}.`;
  return { patch: { obligaciones, tem, modificaciones: log(p, 'TASA', detalle, motivo, by) }, preview: obligaciones };
}

/** Tasa moratoria: applies to every mora calculated from now on. Always lower than the interest rate. */
export function changeMora(p: Purchase, moraPct: unknown, motivo: string, by: string): Change {
  const bad = rangeError('La tasa moratoria mensual', moraPct, LIM.moraPct.min, LIM.moraPct.max, { unit: ' %' });
  if (bad) return { error: bad };
  const temMora = Number(moraPct) / 100;
  const tem = minPendingTem(p);
  if (temMora >= tem) return { error: `La tasa moratoria debe ser menor que el interés mensual (${pct(tem)}).` };
  if (Math.abs(temMora - p.temMora) < 1e-9) return { error: 'La nueva tasa es igual a la actual.' };
  if (motivo.trim().length < 5) return { error: 'Escribe el motivo del cambio.' };
  return { patch: { temMora, modificaciones: log(p, 'MORA', `${pct(p.temMora)} → ${pct(temMora)} mensual.`, motivo, by) }, preview: p.obligaciones };
}

export const canChangePlazo = (p: Purchase) => !hasPaid(p) && !p.modificaciones.some((m) => m.tipo === 'TASA' || m.tipo === 'GRACIA') && !p.obligaciones.some((o) => o.graciaMeses);

/** Días de plazo: rebuilds the whole plan. Only before the first payment and before any rate / grace change. */
export function changePlazo(p: Purchase, dias: unknown, motivo: string, by: string): Change {
  if (hasPaid(p)) return { error: 'Ya hay cuotas pagadas. Para mover fechas usa un plazo de gracia.' };
  if (!canChangePlazo(p)) return { error: 'El paquete ya tiene cambios de tasa o plazo de gracia. Los días de plazo ya no se pueden modificar.' };
  const bad = rangeError('Los días de plazo', dias, 0, MAX_DIAS_PLAZO, { int: true });
  if (bad) return { error: bad };
  const d = Number(dias);
  if (d === p.diasGracia) return { error: 'El plazo es igual al actual.' };
  if (motivo.trim().length < 5) return { error: 'Escribe el motivo del cambio.' };
  const plan = buildPlan({ capital: p.capital, modalidad: p.modalidad, nroCuotas: p.nroCuotas, when: new Date(p.fecha), tem: p.tem, corte: 1, pago: 1, dias: d });
  return {
    patch: { diasGracia: plan.dias, fechaGracia: toIso(plan.ref), diaVence: plan.dueDay, capitalizado: plan.capitalizado, obligaciones: plan.obligaciones, modificaciones: log(p, 'PLAZO', `${p.diasGracia} → ${plan.dias} días. Primer vencimiento: ${plan.obligaciones[0].vence}.`, motivo, by) },
    preview: plan.obligaciones,
  };
}

export const graceLeft = (p: Purchase) => Math.max(0, MAX_GRACIA_MESES - graceUsed(p));
export const hasOverdue = (p: Purchase, today = toIso(new Date())) => pendings(p).some((o) => o.vence < today);

/**
 * Plazo de gracia: 1 to 3 months in total per package, before cuota `fromNro`. The customer does not pay during
 * those months but the debt keeps generating interest: it is added to the balance (capitalized) and the
 * remaining cuotas are recalculated and moved later. It is agreed before the due date, never over an overdue debt.
 */
export function grantGrace(p: Purchase, fromNro: number, meses: unknown, motivo: string, by: string, today = toIso(new Date())): Change {
  if (p.modalidad !== 'CUOTAS') return { error: 'El plazo de gracia aplica a paquetes en cuotas.' };
  if (hasOverdue(p, today)) return { error: 'El paquete tiene cuotas vencidas. Cobra primero lo vencido: el plazo de gracia se acuerda antes del vencimiento.' };
  const ob = pendingFrom(p, fromNro);
  if (!ob) return { error: 'Elige una cuota pendiente.' };
  const left = graceLeft(p);
  if (left === 0) return { error: `Este paquete ya usó los ${MAX_GRACIA_MESES} meses de gracia permitidos.` };
  const bad = rangeError('Los meses de gracia', meses, 1, left, { int: true });
  if (bad) return { error: bad };
  const m = Number(meses);
  if (motivo.trim().length < 5) return { error: 'Escribe el motivo del plazo de gracia.' };
  const obligaciones = applyGrace(p.obligaciones, fromNro, m, ob.tem, p.diaVence);
  const nuevo = obligaciones.find((o) => o.nro === fromNro)!;
  return {
    patch: { obligaciones, solicitudGracia: undefined, modificaciones: log(p, 'GRACIA', `${m} ${m === 1 ? 'mes' : 'meses'} de gracia antes de la cuota ${fromNro}. Interés que se suma a la deuda: S/ ${nuevo.interesCapitalizado!.toFixed(2)}; cuota ${ob.total.toFixed(2)} → ${nuevo.total.toFixed(2)}; nuevo vencimiento ${nuevo.vence}.`, motivo, by) },
    preview: obligaciones,
  };
}
