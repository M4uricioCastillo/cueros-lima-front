import { LIM, rangeError } from '../../../shared/domain/limits';

export const RECARGO_CRED = 0.18;
export const TIPOS_CUERO = ['Liso', 'Res grabado', 'Gamuza', 'Folia', 'Cabritilla', 'Otro'] as const;
export type ModalidadVenta = 'PAGO_UNICO' | 'CUOTAS' | 'AMBAS';

export interface Product {
  id?: number;
  codigo: string;
  nombre: string;
  tipoCuero: string;
  descripcion: string;
  precioContado: number; // S/ por pie
  precioCredito: number; // F5: contado x 1.18, nunca menor al contado
  modalidadVenta: ModalidadVenta;
  estado: 'A' | 'I';
}

/** Every rule of the product form, all at once. */
export function validateProduct(p: Product, all: Product[]): string[] {
  const e: string[] = [];
  const code = p.codigo.trim();
  if (!/^[A-Za-z0-9-]{2,15}$/.test(code)) e.push('El código tiene de 2 a 15 caracteres: letras, números o guion.');
  else if (all.some((x) => x.id !== p.id && x.codigo.trim().toLowerCase() === code.toLowerCase())) e.push(`El código ${code} ya lo usa otro producto.`);
  if (p.nombre.trim().length < 3 || p.nombre.length > 80) e.push('El nombre debe tener entre 3 y 80 caracteres.');
  if (!p.descripcion.trim() || p.descripcion.length > 250) e.push('Escribe una descripción de hasta 250 caracteres.');
  const c1 = rangeError('El precio contado (S/)', p.precioContado, LIM.precio.min, LIM.precio.max);
  const c2 = rangeError('El precio crédito (S/)', p.precioCredito, LIM.precio.min, LIM.precio.max);
  if (c1) e.push(c1); if (c2) e.push(c2);
  if (!c1 && !c2 && p.precioCredito < p.precioContado) e.push('El precio crédito no puede ser menor que el contado.');
  return e;
}
