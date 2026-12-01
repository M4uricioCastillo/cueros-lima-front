export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'YAPE_PLIN' | 'DEPOSITO';
export const METODOS: { key: MetodoPago; label: string }[] = [
  { key: 'EFECTIVO', label: 'Efectivo' },
  { key: 'TRANSFERENCIA', label: 'Transferencia' },
  { key: 'YAPE_PLIN', label: 'Yape / Plin' },
  { key: 'DEPOSITO', label: 'Depósito en banco' },
];
export const metodoLabel = (k: MetodoPago) => METODOS.find((m) => m.key === k)?.label ?? k;

export interface Payment {
  id?: number;
  customerId: number;
  purchaseId: number;
  nro: number; // cuota paid
  concepto: string;
  fechaVencimiento: string;
  fechaPago: string;
  diasMora: number;
  montoMora: number;
  montoInteres: number;
  montoCapital: number;
  total: number;
  metodo: MetodoPago;
  nroOperacion?: string;
  nota?: string;
  registradoPor: string;
  registradoEn: string;
  estado: 'REGISTRADO' | 'ANULADO';
  motivoAnulacion?: string;
  anuladoPor?: string;
  anuladoEn?: string;
}
