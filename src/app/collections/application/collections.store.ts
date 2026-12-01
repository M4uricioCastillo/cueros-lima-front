import { inject, Injectable } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { Obligation, Purchase } from '../../credit/domain/model/purchase';
import { Change } from '../../credit/domain/model/purchase-changes';
import { PurchaseApi } from '../../credit/infrastructure/purchase-api';
import { Payment } from '../domain/model/payment';
import { Settlement } from '../domain/model/settlement';
import { PaymentApi } from '../infrastructure/payment-api';

@Injectable({ providedIn: 'root' })
export class CollectionsStore {
  private readonly purchases = inject(PurchaseApi);
  private readonly payments = inject(PaymentApi);

  getPurchase(id: number) { return this.purchases.get(id); }
  paymentsOf(purchaseId: number) { return this.payments.list({ purchaseId, _sort: 'id', _order: 'desc' }); }
  allPayments(customerId?: number) { return this.payments.list(customerId ? { customerId, _sort: 'id', _order: 'desc' } : { _sort: 'id', _order: 'desc' }); }

  /** Registers the payment of one cuota and marks it as paid. */
  pay(p: Purchase, ob: Obligation, s: Settlement, d: { payDate: string; metodo: Payment['metodo']; nroOperacion: string; nota: string }, by: string): Observable<unknown> {
    const payment: Omit<Payment, 'id'> = {
      customerId: p.customerId, purchaseId: p.id!, nro: ob.nro, concepto: ob.concepto, fechaVencimiento: ob.vence, fechaPago: d.payDate, diasMora: s.dm,
      montoMora: s.mora, montoInteres: s.interes, montoCapital: s.capital, total: s.total, metodo: d.metodo, nroOperacion: d.nroOperacion.trim() || undefined,
      nota: d.nota.trim() || undefined, registradoPor: by, registradoEn: new Date().toISOString(), estado: 'REGISTRADO',
    };
    return this.payments.create(payment).pipe(
      switchMap((created) => this.purchases.update(p.id!, { obligaciones: p.obligaciones.map((o) => (o.nro === ob.nro ? { ...o, estado: 'PAGADA' as const, fechaPago: d.payDate, paymentId: created.id } : o)) })),
    );
  }

  /** Voids a payment: the cuota goes back to pending. Only the latest payment of a package can be voided. */
  voidPayment(p: Purchase, pay: Payment, motivo: string, by: string): Observable<unknown> {
    const obligaciones = p.obligaciones.map((o) => {
      if (o.nro !== pay.nro) return o;
      const { fechaPago: _f, paymentId: _i, ...rest } = o;
      return { ...rest, estado: 'PENDIENTE' as const };
    });
    return this.purchases.update(p.id!, { obligaciones }).pipe(
      switchMap(() => this.payments.update(pay.id!, { estado: 'ANULADO', motivoAnulacion: motivo.trim(), anuladoPor: by, anuladoEn: new Date().toISOString() })),
    );
  }

  /** Saves a change computed by the credit domain (tasa, mora, plazo, gracia). */
  apply(p: Purchase, c: Change) { return 'error' in c ? null : this.purchases.update(p.id!, c.patch); }

  requestGrace(p: Purchase, meses: number, motivo: string) {
    return this.purchases.update(p.id!, { solicitudGracia: { fecha: new Date().toISOString(), meses, motivo: motivo.trim(), estado: 'PENDIENTE' } });
  }
  rejectGrace(p: Purchase, motivo: string) {
    return this.purchases.update(p.id!, { solicitudGracia: { ...p.solicitudGracia!, estado: 'RECHAZADA', motivoRechazo: motivo.trim() } });
  }
}
