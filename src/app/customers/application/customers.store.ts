import { computed, inject, Injectable, signal } from '@angular/core';
import { Customer } from '../domain/model/customer';
import { CustomerApi } from '../infrastructure/customer-api';

@Injectable({ providedIn: 'root' })
export class CustomersStore {
  private readonly api = inject(CustomerApi);
  readonly customers = signal<Customer[]>([]);
  readonly active = computed(() => this.customers().filter((c) => c.estado === 'A'));

  /** A customer only needs to read their own record. */
  loadOwn(id: number) { this.api.get(id).subscribe((c) => this.customers.set([c])); }
  load() { this.api.list().subscribe((c) => this.customers.set(c)); }
  save(c: Customer, done: () => void) { (c.id ? this.api.update(c.id, c) : this.api.create(c)).subscribe(() => { this.load(); done(); }); }
  toggle(c: Customer) { this.api.update(c.id!, { estado: c.estado === 'A' ? 'I' : 'A' }).subscribe(() => this.load()); }
}
