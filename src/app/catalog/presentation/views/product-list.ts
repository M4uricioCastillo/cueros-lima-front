import { Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogStore } from '../../application/catalog.store';
import { Product, RECARGO_CRED, TIPOS_CUERO, validateProduct } from '../../domain/model/product';
import { r2 } from '../../../shared/domain/money';
import { Field } from '../../../shared/presentation/components/field';

const blank = (): Product => ({ codigo: '', nombre: '', tipoCuero: 'Liso', descripcion: '', precioContado: 0, precioCredito: 0, modalidadVenta: 'AMBAS', estado: 'A' });

@Component({
  selector: 'app-product-list',
  imports: [FormsModule, DecimalPipe, Field],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Productos</h1><p>Cueros que vendes por pie (30 × 30 cm).</p></div>
        <button class="btn primary" (click)="edit(blank())">Nuevo producto</button>
      </div>

      @if (form(); as f) {
        <form class="card" (ngSubmit)="save()">
          <h2>{{ f.id ? 'Editar producto' : 'Nuevo producto' }}</h2>
          <div class="grid">
            <app-field label="Código" help="Código interno único de la tienda. Ej.: CL-001."><input name="c" [(ngModel)]="f.codigo" required maxlength="15" /></app-field>
            <app-field label="Nombre" help="Nombre visible para el cliente."><input name="n" [(ngModel)]="f.nombre" required maxlength="80" /></app-field>
            <app-field label="Tipo de cuero" help="Liso, res grabado, gamuza, folia, cabritilla u otro.">
              <select name="t" [(ngModel)]="f.tipoCuero">@for (t of tipos; track t) { <option>{{ t }}</option> }</select>
            </app-field>
            <app-field label="Descripción" help="Color, acabado o usos recomendados."><input name="d" [(ngModel)]="f.descripcion" required maxlength="250" /></app-field>
            <app-field label="Precio contado (S/ por pie)" help="Precio por pie si se paga en el momento. Usa punto decimal, por ejemplo 9.00.">
              <input name="pc" type="number" step="0.01" min="0.01" [ngModel]="f.precioContado" (ngModelChange)="setContado(f, $event)" required />
            </app-field>
            <app-field label="Precio crédito (S/ por pie)" help="Contado × 1.18 por defecto. Puedes ajustarlo, pero nunca será menor al contado.">
              <input name="pk" type="number" step="0.01" [(ngModel)]="f.precioCredito" required />
            </app-field>
            <app-field label="Forma de venta" help="Si se puede vender a pago único a fin de mes, en cuotas o de ambas formas.">
              <select name="m" [(ngModel)]="f.modalidadVenta"><option value="AMBAS">Ambas</option><option value="PAGO_UNICO">Pago único</option><option value="CUOTAS">En cuotas</option></select>
            </app-field>
          </div>
          @for (m of errors(); track m) { <div class="alert err">{{ m }}</div> }
          <div class="actions"><button class="btn primary">Guardar</button><button type="button" class="btn" (click)="form.set(null)">Cancelar</button></div>
        </form>
      }

      <div class="card table-wrap">
        <table>
          <thead><tr><th>Código</th><th>Producto</th><th>Tipo</th><th class="num">Contado</th><th class="num">Crédito</th><th>Venta</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            @for (p of store.products(); track p.id) {
              <tr>
                <td>{{ p.codigo }}</td><td>{{ p.nombre }}</td><td>{{ p.tipoCuero }}</td>
                <td class="num">S/ {{ p.precioContado | number: '1.2-2' }}</td><td class="num">S/ {{ p.precioCredito | number: '1.2-2' }}</td>
                <td>{{ p.modalidadVenta === 'AMBAS' ? 'Ambas' : p.modalidadVenta === 'CUOTAS' ? 'Cuotas' : 'Pago único' }}</td>
                <td><span class="chip" [class.ok]="p.estado === 'A'">{{ p.estado === 'A' ? 'Activo' : 'De baja' }}</span></td>
                <td class="acts"><button class="btn sm" (click)="edit({ ...p })">Editar</button> <button class="btn sm" (click)="store.toggle(p)">{{ p.estado === 'A' ? 'Dar de baja' : 'Reactivar' }}</button></td>
              </tr>
            } @empty { <tr><td colspan="8" class="empty">Aún no hay productos. Crea el primero con “Nuevo producto”.</td></tr> }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class ProductList implements OnInit {
  protected readonly store = inject(CatalogStore);
  protected readonly tipos = TIPOS_CUERO;
  protected readonly form = signal<Product | null>(null);
  protected readonly errors = signal<string[]>([]);
  protected readonly blank = blank;

  ngOnInit() { this.store.load(); }
  protected edit(p: Product) { this.errors.set([]); this.form.set(p); }
  protected setContado(f: Product, v: number) { f.precioContado = v; f.precioCredito = Number.isFinite(v) && v > 0 ? r2(v * (1 + RECARGO_CRED)) : 0; }

  protected save() {
    const f = this.form()!;
    const errors = validateProduct(f, this.store.products());
    if (errors.length) return this.errors.set(errors);
    this.errors.set([]);
    this.store.save({ ...f, codigo: f.codigo.trim(), nombre: f.nombre.trim(), descripcion: f.descripcion.trim() }, () => this.form.set(null));
  }
}
