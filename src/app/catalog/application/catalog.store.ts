import { computed, inject, Injectable, signal } from '@angular/core';
import { Product } from '../domain/model/product';
import { ProductApi } from '../infrastructure/product-api';

@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly api = inject(ProductApi);
  readonly products = signal<Product[]>([]);
  readonly active = computed(() => this.products().filter((p) => p.estado === 'A'));

  readonly failed = signal(false);
  readonly loaded = signal(false);

  load() { this.api.list().subscribe({ next: (p) => { this.products.set(p); this.failed.set(false); this.loaded.set(true); }, error: () => { this.failed.set(true); this.loaded.set(true); } }); }

  save(p: Product, done: () => void) {
    const req = p.id ? this.api.update(p.id, p) : this.api.create(p);
    req.subscribe(() => { this.load(); done(); });
  }

  /** Baja lógica: se conserva el historial. */
  toggle(p: Product) { this.api.update(p.id!, { estado: p.estado === 'A' ? 'I' : 'A' }).subscribe(() => this.load()); }
}
