import { environment } from '../../../../environments/environment';
import { applyGrace, buildPlan, Plan } from '../../../credit/domain/model/credit-math';
import { MAX_DIAS_PLAZO, MAX_GRACIA_MESES, Modalidad } from '../../../credit/domain/model/purchase';
import { Customer, rateWarnings } from '../../../customers/domain/model/customer';
import { isNum, LIM, rangeError } from '../../../shared/domain/limits';

/** Conditions the store can adjust for one sale. Percentages are typed as % (5 = 5 %). */
export interface Terms {
  fecha: string; // datetime-local
  nroCuotas: number;
  temPct: number;
  moraPct: number;
  dias: number | null; // null = automatic (from the cut day)
  graciaMeses: number; // plazo de gracia before the first cuota: 0 to 3 months
}

export const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export const defaultTerms = (c: Customer, nroCuotas: number): Terms => ({ fecha: nowLocal(), nroCuotas, temPct: +(c.tem * 100).toFixed(4), moraPct: +(c.temMora * 100).toFixed(4), dias: null, graciaMeses: 0 });

export interface Evaluation { errors: string[]; warnings: string[]; plan?: Plan; autoDias: number; when: Date; tem: number; temMora: number }

export function evaluateTerms(i: { capital: number; modalidad: Modalidad; terms: Terms; customer: Customer; disponible: number; blockOnLimit: boolean }): Evaluation {
  const { terms: t, customer: c } = i;
  const errors: string[] = []; const warnings: string[] = [];
  const push = (m: string) => { if (m) errors.push(m); };
  const when = new Date(t.fecha); const tem = Number(t.temPct) / 100; const temMora = Number(t.moraPct) / 100;
  const base = { when, tem, temMora };
  const validDate = !isNaN(when.getTime());
  const auto = validDate ? buildPlan({ capital: i.capital, modalidad: i.modalidad, nroCuotas: 2, when, tem: 0.05, corte: c.diaCorte, pago: c.diaPago }).dias : 0;

  if (!validDate) errors.push('Indica la fecha de la venta.');
  else if (when.getTime() > Date.now() + 60_000) errors.push('La fecha de la venta no puede ser futura.');
  push(rangeError('El interés mensual', t.temPct, LIM.temPct.min, LIM.temPct.max, { unit: ' %' }));
  push(rangeError('La tasa moratoria mensual', t.moraPct, LIM.moraPct.min, LIM.moraPct.max, { unit: ' %' }));
  if (isNum(t.temPct) && isNum(t.moraPct) && t.moraPct >= t.temPct) errors.push('La tasa moratoria debe ser menor que el interés mensual.');
  if (t.dias !== null) push(rangeError('Los días de plazo', t.dias, 0, MAX_DIAS_PLAZO, { int: true }));
  if (i.modalidad === 'CUOTAS') {
    push(rangeError('El número de cuotas', t.nroCuotas, LIM.cuotas.min, c.maxCuotas, { int: true }));
    push(rangeError('El plazo de gracia (meses)', t.graciaMeses, 0, MAX_GRACIA_MESES, { int: true }));
  }
  if (i.capital > i.disponible) {
    const msg = c.limiteCredito <= 0 ? 'El cliente aún no tiene línea de crédito asignada. Asígnala en Clientes.' : `El pedido (S/ ${i.capital.toFixed(2)}) supera la línea disponible (S/ ${Math.max(0, i.disponible).toFixed(2)}).`;
    (i.blockOnLimit ? errors : warnings).push(msg);
  }
  if (!errors.length) warnings.push(...rateWarnings({ tem, temMora }, environment.tasaMaxRef));
  if (errors.length) return { ...base, errors, warnings: i.capital > i.disponible && !i.blockOnLimit ? warnings : [], autoDias: auto };

  let plan = buildPlan({ capital: i.capital, modalidad: i.modalidad, nroCuotas: t.nroCuotas, when, tem, corte: c.diaCorte, pago: c.diaPago, dias: t.dias ?? undefined });
  if (i.modalidad === 'CUOTAS' && t.graciaMeses > 0) plan = { ...plan, obligaciones: applyGrace(plan.obligaciones, 1, t.graciaMeses, tem, plan.dueDay) };
  return { ...base, errors, warnings, plan, autoDias: auto };
}
