import { tea } from '../../../credit/domain/model/credit-math';
import { isNum, LIM, rangeError } from '../../../shared/domain/limits';

export type TipoDoc = 'DNI' | 'RUC' | 'CE';

export interface Customer {
  id?: number;
  tipoDoc: TipoDoc;
  nroDoc: string;
  nombres: string;
  telefono: string;
  email?: string;
  tipoNegocio: string;
  limiteCredito: number; // 0 = línea aún no asignada por la tienda
  maxCuotas: number;
  tem: number; // 0.05 = 5 %
  temMora: number; // 0.10 = 10 %
  diaCorte: number;
  diaPago: number;
  estado: 'A' | 'I';
  origen?: 'AUTOREGISTRO' | 'TIENDA';
  fechaRegistro?: string;
}

/** Condiciones por defecto de un cliente nuevo: la tienda asigna la línea después de evaluarlo. */
export const DEFAULT_TERMS = { limiteCredito: 0, maxCuotas: 12, tem: 0.05, temMora: 0.01, diaCorte: 20, diaPago: 30 } as const;

/** Alerts when pactada rates exceed the BCRP reference cap (caso CV-10). Moratoria cap = 15 % of the cap. */
export function rateWarnings(c: Pick<Customer, 'tem' | 'temMora'>, tasaMaxRef: number): string[] {
  const out: string[] = [];
  if (tea(c.tem) > tasaMaxRef) out.push('La tasa de interés supera el tope referencial del BCRP.');
  if (tea(c.temMora) > tasaMaxRef * 0.15) out.push('La tasa moratoria supera el tope referencial (15 % del tope). Revisa la tasa pactada.');
  return out;
}

/* ---------- Documentos de identidad ---------- */

/** Dígito verificador del RUC (módulo 11, pesos SUNAT). */
function rucCheckDigit(first10: string): number {
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = first10.split('').reduce((a, d, i) => a + Number(d) * w[i], 0);
  const r = 11 - (sum % 11);
  return r === 10 ? 0 : r === 11 ? 1 : r;
}

export const normalizeDoc = (tipo: TipoDoc, nro: string) => (tipo === 'CE' ? nro.trim().toUpperCase() : nro.trim());

/** Returns an error message, or '' when the document is well formed. */
export function validateDocument(tipo: TipoDoc, raw: string): string {
  const nro = normalizeDoc(tipo, raw);
  if (!nro) return 'Ingresa el número de documento.';
  if (tipo === 'DNI') return /^\d{8}$/.test(nro) ? '' : 'El DNI tiene 8 dígitos.';
  if (tipo === 'CE') return /^[A-Z0-9]{9,12}$/.test(nro) ? '' : 'El carné de extranjería tiene entre 9 y 12 caracteres.';
  if (!/^\d{11}$/.test(nro)) return 'El RUC tiene 11 dígitos.';
  if (!['10', '15', '17', '20'].includes(nro.slice(0, 2))) return 'El RUC debe empezar con 10, 15, 17 o 20.';
  return rucCheckDigit(nro.slice(0, 10)) === Number(nro[10]) ? '' : 'El RUC no es válido. Revisa el último dígito.';
}

/**
 * Identidad única de una persona: un RUC que empieza con 10 contiene el DNI en las posiciones 3 a 10,
 * así que DNI 12345678 y RUC 10123456780 son el mismo usuario y no se pueden registrar dos veces.
 */
export function identityKey(tipo: TipoDoc, raw: string): string {
  const nro = normalizeDoc(tipo, raw);
  if (tipo === 'DNI') return `P:${nro}`;
  if (tipo === 'RUC') return nro.startsWith('10') ? `P:${nro.slice(2, 10)}` : `R:${nro}`;
  return `CE:${nro}`;
}

export function findDuplicate(list: Customer[], tipo: TipoDoc, nro: string, ignoreId?: number): Customer | undefined {
  const key = identityKey(tipo, nro);
  return list.find((c) => c.id !== ignoreId && identityKey(c.tipoDoc, c.nroDoc) === key);
}

export const validPhone = (t: string) => /^9\d{8}$/.test(t.trim());
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

/** Every rule of the customer form, all at once. `temPct` / `moraPct` are typed as % (5 = 5 %). */
export function validateCustomer(c: Customer, temPct: unknown, moraPct: unknown, all: Customer[]): string[] {
  const e: string[] = []; const push = (m: string) => { if (m) e.push(m); };
  const doc = validateDocument(c.tipoDoc, c.nroDoc);
  if (doc) e.push(doc);
  else { const dup = findDuplicate(all, c.tipoDoc, c.nroDoc, c.id); if (dup) e.push(`Esta persona ya está registrada como “${dup.nombres}” (${dup.tipoDoc} ${dup.nroDoc}).`); }
  if (c.nombres.trim().length < 3 || c.nombres.length > 100) e.push('El nombre o la razón social debe tener entre 3 y 100 caracteres.');
  if (c.tipoNegocio.length > 60) e.push('El tipo de negocio no puede pasar de 60 caracteres.');
  if (c.telefono && !validPhone(c.telefono)) e.push('El teléfono tiene 9 dígitos y empieza con 9.');
  if (c.email && !validEmail(c.email)) e.push('El correo no es válido.');
  push(rangeError('La línea de crédito (S/)', c.limiteCredito, LIM.credito.min, LIM.credito.max));
  push(rangeError('El máximo de cuotas', c.maxCuotas, LIM.cuotas.min, LIM.cuotas.max, { int: true }));
  push(rangeError('El día de corte', c.diaCorte, LIM.dia.min, LIM.dia.max, { int: true }));
  push(rangeError('El día de pago', c.diaPago, LIM.dia.min, LIM.dia.max, { int: true }));
  if (isNum(c.diaCorte) && isNum(c.diaPago) && c.diaPago <= c.diaCorte) e.push('El día de pago debe ser mayor al día de corte.');
  push(rangeError('El interés mensual', temPct, LIM.temPct.min, LIM.temPct.max, { unit: ' %' }));
  push(rangeError('La tasa moratoria mensual', moraPct, LIM.moraPct.min, LIM.moraPct.max, { unit: ' %' }));
  if (isNum(temPct) && isNum(moraPct) && moraPct >= temPct) e.push('La tasa moratoria debe ser menor que el interés mensual.');
  return e;
}
