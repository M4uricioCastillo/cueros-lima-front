import { Component, computed, inject, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CreditStore } from '../../../credit/application/credit.store';
import { toIso } from '../../../credit/domain/model/credit-math';
import { CustomersStore } from '../../../customers/application/customers.store';
import { OrdersStore } from '../../../orders/application/orders.store';
import { orderCode, packageCode } from '../../domain/codes';
import { r2 } from '../../domain/money';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>Resumen</h1><p>Lo que necesita tu atención hoy.</p></div><a class="btn primary" routerLink="/orders/new">Registrar pedido</a></div>

      <div class="grid metrics">
        <a class="card stat link" routerLink="/orders"><b>{{ pendingOrders().length }}</b><span>Pedidos por revisar</span></a>
        <a class="card stat link" routerLink="/collections"><b [class.bad]="overdue().n > 0">S/ {{ overdue().total | number: '1.2-2' }}</b><span>Vencido · {{ overdue().n }} cuotas</span></a>
        <a class="card stat link" routerLink="/collections"><b>S/ {{ week() | number: '1.2-2' }}</b><span>Por cobrar en 7 días</span></a>
        <a class="card stat link" routerLink="/collections"><b>{{ requests() }}</b><span>Solicitudes de plazo de gracia</span></a>
        <a class="card stat link" routerLink="/customers"><b>{{ noLine() }}</b><span>Clientes sin línea asignada</span></a>
      </div>

      <div class="two">
        <div class="card table-wrap">
          <h2>Pedidos por revisar</h2>
          <table><tbody>
            @for (o of pendingOrders().slice(0, 6); track o.id) {
              <tr><td class="nw"><b>{{ code(o.id) }}</b><small class="sub">{{ o.creadoEn | date: 'dd/MM HH:mm' }}</small></td><td>{{ name(o.customerId) }}</td><td class="num">S/ {{ o.capital | number: '1.2-2' }}</td><td class="acts"><a class="btn sm primary" [routerLink]="['/orders', o.id]">Revisar</a></td></tr>
            } @empty { <tr><td class="empty">No hay pedidos pendientes.</td></tr> }
          </tbody></table>
        </div>
        <div class="card table-wrap">
          <h2>Próximos vencimientos</h2>
          <table><tbody>
            @for (d of upcoming().slice(0, 6); track d.p.id + '-' + d.nro) {
              <tr><td class="nw"><b>{{ d.vence | date: 'dd/MM/yyyy' }}</b><small class="sub" [class.late]="d.vence < today">{{ d.vence < today ? 'Vencida' : 'Pendiente' }}</small></td><td>{{ name(d.p.customerId) }}<small class="sub">{{ pcode(d.p.id) }} · {{ d.concepto }}</small></td><td class="num">S/ {{ d.total | number: '1.2-2' }}</td><td class="acts"><a class="btn sm" [routerLink]="['/collections', d.p.id]">Abrir</a></td></tr>
            } @empty { <tr><td class="empty">No hay cuotas pendientes.</td></tr> }
          </tbody></table>
        </div>
      </div>
    </div>
  `,
  styles: `
    .two { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); } @media (max-width: 480px) { .two { grid-template-columns: 1fr; } }
    .metrics { margin-bottom: 1.35rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 155px), 1fr)); }
    .metrics .card { margin: 0; border-top: 3px solid var(--sand); }
    .metrics a:hover { border-color: var(--gold-deep); }
    .two > * { min-width: 0; }
    a.stat.link { text-decoration: none; color: var(--text); } a.stat.link:hover b { color: var(--gold); } .stat b.bad { color: var(--danger); } .late { color: var(--danger); }
  `,
})
export class Dashboard implements OnInit {
  private readonly orders = inject(OrdersStore);
  private readonly credit = inject(CreditStore);
  private readonly customers = inject(CustomersStore);
  protected readonly code = orderCode; protected readonly pcode = packageCode;
  protected readonly today = toIso(new Date());

  protected readonly pendingOrders = computed(() => this.orders.orders().filter((o) => o.estado === 'PENDIENTE').sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)));
  private readonly pend = computed(() => this.credit.purchases().flatMap((p) => p.obligaciones.filter((o) => o.estado === 'PENDIENTE').map((o) => ({ ...o, p }))));
  protected readonly upcoming = computed(() => [...this.pend()].sort((a, b) => a.vence.localeCompare(b.vence)));
  protected readonly overdue = computed(() => { const l = this.pend().filter((o) => o.vence < this.today); return { n: l.length, total: r2(l.reduce((a, o) => a + o.total, 0)) }; });
  protected readonly week = computed(() => { const end = toIso(new Date(Date.now() + 7 * 86_400_000)); return r2(this.pend().filter((o) => o.vence >= this.today && o.vence <= end).reduce((a, o) => a + o.total, 0)); });
  protected readonly requests = computed(() => this.credit.purchases().filter((p) => p.solicitudGracia?.estado === 'PENDIENTE').length);
  protected readonly noLine = computed(() => this.customers.active().filter((c) => c.limiteCredito <= 0).length);

  ngOnInit() { this.orders.load(); this.credit.load(); this.customers.load(); }
  protected name(id: number) { return this.customers.customers().find((c) => c.id === id)?.nombres ?? `Cliente ${id}`; }
}
