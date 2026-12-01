import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { orderCode } from '../../../shared/domain/codes';
import { OrdersStore } from '../../application/orders.store';
import { Order, ORDER_STATUS_LABEL, OrderStatus } from '../../domain/model/order';

type Filter = OrderStatus | 'TODOS';

@Component({
  selector: 'app-order-list',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink, Field],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>{{ isClient() ? 'Mis pedidos' : 'Pedidos' }}</h1><p>{{ isClient() ? 'Lo que pediste y la respuesta de la tienda. Cada pedido aceptado tiene su propio plan de pagos.' : 'Pedidos de los clientes por revisar, y los que ya respondiste.' }}</p></div>
        <a class="btn primary" routerLink="/orders/new">{{ isClient() ? 'Nuevo pedido' : 'Registrar pedido' }}</a>
      </div>
      @if (flash) { <div class="alert ok">{{ flash }}</div> }

      <div class="toolbar">
        <div class="tabs" role="tablist">
          @for (t of tabs; track t.key) { <button type="button" role="tab" [attr.aria-selected]="filter() === t.key" [class.on]="filter() === t.key" (click)="filter.set(t.key)">{{ t.label }} <span class="n">{{ count(t.key) }}</span></button> }
        </div>
        @if (!isClient()) {
          <app-field label="Cliente" help="Filtra los pedidos de un solo cliente.">
            <select name="fc" [ngModel]="customerFilter()" (ngModelChange)="customerFilter.set($event)">
              <option [ngValue]="null">Todos los clientes</option>
              @for (c of customers.customers(); track c.id) { <option [ngValue]="c.id">{{ c.nombres }}</option> }
            </select>
          </app-field>
        }
      </div>

      <div class="card table-wrap">
        <table>
          <thead><tr><th>Pedido</th><th>Fecha</th>@if (!isClient()) { <th>Cliente</th> }<th>Cueros</th><th class="num">Total</th><th>Pago</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            @for (o of shown(); track o.id) {
              <tr>
                <td class="nw"><b>{{ code(o.id) }}</b>@if (o.origen === 'TIENDA' && isClient()) { <small class="sub">Registrado por la tienda</small> }</td>
                <td class="nw">{{ o.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
                @if (!isClient()) { <td>{{ name(o.customerId) }}</td> }
                <td>{{ summary(o) }}<small class="sub">{{ o.pies }} pies</small></td>
                <td class="num">S/ {{ o.capital | number: '1.2-2' }}</td>
                <td class="nw">{{ o.modalidad === 'CUOTAS' ? o.nroCuotas + ' cuotas' : 'Pago único' }}</td>
                <td><span class="chip" [class.warn]="o.estado === 'PENDIENTE'" [class.ok]="o.estado === 'ACEPTADO'" [class.bad]="o.estado === 'RECHAZADO'" [class.muted]="o.estado === 'CANCELADO'">{{ label[o.estado] }}</span></td>
                <td class="acts"><a class="btn sm" [class.primary]="!isClient() && o.estado === 'PENDIENTE'" [routerLink]="['/orders', o.id]">{{ !isClient() && o.estado === 'PENDIENTE' ? 'Revisar' : 'Ver' }}</a></td>
              </tr>
            } @empty { <tr><td [attr.colspan]="isClient() ? 7 : 8" class="empty">{{ emptyText() }}</td></tr> }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class OrderList implements OnInit {
  protected readonly store = inject(OrdersStore);
  protected readonly customers = inject(CustomersStore);
  private readonly iam = inject(IamStore);
  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly label = ORDER_STATUS_LABEL;
  protected readonly flash: string = history.state?.flash ?? '';
  protected readonly filter = signal<Filter>(this.iam.role() === 'CLIENTE' ? 'TODOS' : 'PENDIENTE');
  protected readonly customerFilter = signal<number | null>(null);
  protected readonly code = orderCode;
  protected readonly tabs: { key: Filter; label: string }[] = [
    { key: 'PENDIENTE', label: 'Pendientes' }, { key: 'ACEPTADO', label: 'Aceptados' }, { key: 'RECHAZADO', label: 'Rechazados' }, { key: 'CANCELADO', label: 'Cancelados' }, { key: 'TODOS', label: 'Todos' },
  ];

  private readonly byCustomer = computed(() => this.store.orders().filter((o) => !this.customerFilter() || o.customerId === this.customerFilter()));
  protected readonly shown = computed(() => this.byCustomer().filter((o) => this.filter() === 'TODOS' || o.estado === this.filter()));
  protected count(k: Filter) { return k === 'TODOS' ? this.byCustomer().length : this.byCustomer().filter((o) => o.estado === k).length; }
  protected readonly emptyText = computed(() => (this.filter() === 'PENDIENTE' ? (this.isClient() ? 'No tienes pedidos pendientes.' : 'No hay pedidos por revisar.') : 'No hay pedidos en esta vista.'));

  ngOnInit() {
    const own = this.iam.session()?.customerId;
    if (this.isClient() && own) this.store.load(own); else { this.store.load(); this.customers.load(); }
  }
  protected name(id: number) { return this.customers.customers().find((c) => c.id === id)?.nombres ?? `Cliente ${id}`; }
  protected summary(o: Order) { const [a, ...rest] = o.lines; return a ? `${a.nombre}${rest.length ? ` y ${rest.length} más` : ''}` : '—'; }
}
