import { inject, Injectable, signal } from '@angular/core';
import { Purchase, pendingCapital } from '../domain/model/purchase';
import { PurchaseApi } from '../infrastructure/purchase-api';

/** Capital still owed across the packages of a customer (RN-12, F15 E_vigente). */
export const exposure = (purchases: Purchase[]) => purchases.reduce((a, p) => a + pendingCapital(p), 0);

@Injectable({ providedIn: 'root' })
export class CreditStore {
  private readonly api = inject(PurchaseApi);
  readonly purchases = signal<Purchase[]>([]);

  /** Owner: every package. Customer: only their own. */
  load(customerId?: number) {
    const params: Record<string, string | number> = { _sort: 'id', _order: 'desc' };
    if (customerId) params['customerId'] = customerId;
    this.api.list(params).subscribe((p) => this.purchases.set(p));
  }
}
