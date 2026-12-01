/** Rangos permitidos para los datos numéricos del sistema. Nada negativo, nada absurdo. */
export const LIM = {
  temPct: { min: 0.01, max: 20 }, // interés mensual, en %
  moraPct: { min: 0.01, max: 20 }, // mora mensual, en %
  pies: { min: 1, max: 3000 },
  credito: { min: 0, max: 1_000_000 }, // S/
  cuotas: { min: 2, max: 60 },
  dia: { min: 1, max: 30 },
  precio: { min: 0.01, max: 10_000 }, // S/ por pie
  graciaMeses: { min: 0, max: 3 },
} as const;

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

/** '' when `v` is a number inside [min, max] (and an integer when asked), otherwise a message for the user. */
export function rangeError(label: string, v: unknown, min: number, max: number, o: { int?: boolean; unit?: string } = {}): string {
  const unit = o.unit ?? '';
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return `${label}: ingresa un valor.`;
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label}: ingresa un número válido.`;
  if (o.int && !Number.isInteger(n)) return `${label}: debe ser un número entero.`;
  if (n < min || n > max) return `${label}: debe estar entre ${fmt(min)}${unit} y ${fmt(max)}${unit}.`;
  return '';
}

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
