import { inject, Injectable, signal } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { PurchaseApi } from '../../credit/infrastructure/purchase-api';
import { Customer } from '../../customers/domain/model/customer';
import { Order } from '../domain/model/order';
import { toPurchase } from '../domain/model/order';
import { Evaluation } from '../domain/model/terms';
import { OrderApi } from '../infrastructure/order-api';

@Injectable({ providedIn: 'root' })
export class OrdersStore {
  private readonly api = inject(OrderApi);
  private readonly purchases = inject(PurchaseApi);
  readonly orders = signal<Order[]>([]);

  /** Owner: every order. Customer: only their own. */
  load(customerId?: number) {
    const params: Record<string, string | number> = { _sort: 'id', _order: 'desc' };
    if (customerId) params['customerId'] = customerId;
    this.api.list(params).subscribe((o) => this.orders.set(o));
  }
  get(id: number) { return this.api.get(id); }

  /** Customer request: waits for the owner. */
  request(o: Omit<Order, 'id'>) { return this.api.create(o); }

  /** Owner registers a sale: the order is born accepted and its package is created right away. */
  registerAccepted(o: Omit<Order, 'id'>, ev: Evaluation, customer: Customer, by: string): Observable<number> {
    const now = new Date().toISOString();
    return this.api.create({ ...o, estado: 'ACEPTADO', resueltoEn: now, resueltoPor: by }).pipe(
      switchMap((created) => this.purchases.create(toPurchase(created, ev, customer, o.nroCuotas)).pipe(
        switchMap((p) => this.api.update(created.id!, { purchaseId: p.id }).pipe(switchMap(() => [p.id!])))),
      ),
    );
  }

  accept(o: Order, ev: Evaluation, customer: Customer, nroCuotas: number, by: string): Observable<number> {
    return this.purchases.create(toPurchase(o, ev, customer, nroCuotas)).pipe(
      switchMap((p) => this.api.update(o.id!, { estado: 'ACEPTADO', nroCuotas: o.modalidad === 'CUOTAS' ? nroCuotas : 1, resueltoEn: new Date().toISOString(), resueltoPor: by, purchaseId: p.id }).pipe(switchMap(() => [p.id!]))),
    );
  }

  reject(o: Order, motivo: string, by: string) { return this.api.update(o.id!, { estado: 'RECHAZADO', motivo, resueltoEn: new Date().toISOString(), resueltoPor: by }); }
  cancel(o: Order) { return this.api.update(o.id!, { estado: 'CANCELADO', resueltoEn: new Date().toISOString(), resueltoPor: 'Cliente' }); }
}
