import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreditStore, exposure } from '../../../credit/application/credit.store';
import { toIso } from '../../../credit/domain/model/credit-math';
import { nextDue, packageStatus, PackageStatus, pendingCapital, Purchase } from '../../../credit/domain/model/purchase';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { packageCode } from '../../../shared/domain/codes';
import { r2 } from '../../../shared/domain/money';

type Filter = 'DEUDA' | 'VENCIDO' | 'CANCELADO' | 'TODOS';
const STATUS_LABEL: Record<PackageStatus, string> = { AL_DIA: 'Al día', VENCIDO: 'Con atraso', CANCELADO: 'Cancelado' };

/** One page, two audiences: the owner collects (all customers, filterable), the customer sees their own packages. */
@Component({
  selector: 'app-package-list',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink, Field],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>{{ isClient() ? 'Mi cuenta' : 'Cobranza' }}</h1><p>{{ isClient() ? 'Cada pedido aceptado es un paquete con sus propias cuotas.' : 'Paquetes de todos los clientes. Cada uno tiene su cronograma y sus pagos por separado.' }}</p></div>
        @if (isClient()) { <a class="btn primary" routerLink="/orders/new">Nuevo pedido</a> }
      </div>

      @if (isClient() && customer(); as c) {
        <div class="card grid">
          @if (c.limiteCredito > 0) {
            <div class="stat"><b>S/ {{ c.limiteCredito | number: '1.2-2' }}</b><span>Tu línea de crédito</span></div>
            <div class="stat"><b>S/ {{ owed() | number: '1.2-2' }}</b><span>Capital pendiente</span></div>
            <div class="stat"><b>S/ {{ c.limiteCredito - owed() | number: '1.2-2' }}</b><span>Disponible para pedir</span></div>
          } @else {
            <div class="stat"><b>En evaluación</b><span>La tienda aún no te asignó una línea de crédito. Puedes enviar pedidos igual.</span></div>
          }
          @if (soonest(); as s) { <div class="stat"><b>{{ s.vence | date: 'dd/MM/yyyy' }}</b><span>Próximo vencimiento · S/ {{ s.total | number: '1.2-2' }}</span></div> }
        </div>
      }
      @if (!isClient()) {
        <div class="card grid">
          <div class="stat"><b>S/ {{ totals().pending | number: '1.2-2' }}</b><span>Por cobrar</span></div>
          <div class="stat"><b [class.bad]="totals().overdue > 0">S/ {{ totals().overdue | number: '1.2-2' }}</b><span>Vencido · {{ totals().overdueCount }} cuotas</span></div>
          <div class="stat"><b>{{ totals().active }}</b><span>Paquetes con deuda</span></div>
          <div class="stat"><b>{{ totals().requests }}</b><span>Solicitudes de gracia</span></div>
        </div>
      }

      <div class="toolbar">
        <div class="tabs" role="tablist">
          @for (t of tabs; track t.key) { <button type="button" role="tab" [attr.aria-selected]="filter() === t.key" [class.on]="filter() === t.key" (click)="filter.set(t.key)">{{ t.label }} <span class="n">{{ count(t.key) }}</span></button> }
        </div>
        @if (!isClient()) {
          <app-field label="Cliente" help="Filtra los paquetes de un solo cliente.">
            <select name="fc" [ngModel]="customerFilter()" (ngModelChange)="customerFilter.set($event)">
              <option [ngValue]="null">Todos los clientes</option>
              @for (c of customers.customers(); track c.id) { <option [ngValue]="c.id">{{ c.nombres }}</option> }
            </select>
          </app-field>
        }
      </div>

      @if (isClient()) {
        <div class="pkgs">
          @for (r of shown(); track r.p.id) {
            <a class="pkg" [routerLink]="['/collections', r.p.id]">
              <div class="top"><b>{{ code(r.p.id) }}</b><span class="chip" [class.ok]="r.status === 'AL_DIA' || r.status === 'CANCELADO'" [class.bad]="r.status === 'VENCIDO'">{{ label[r.status] }}</span></div>
              <p class="what">{{ summary(r.p) }}</p>
              <div class="bar" role="img" [attr.aria-label]="r.paid + ' de ' + r.total + ' cuotas pagadas'"><i [style.width.%]="(r.paid / r.total) * 100"></i></div>
              <div class="foot"><span>{{ r.paid }} de {{ r.total }} {{ r.p.modalidad === 'CUOTAS' ? 'cuotas pagadas' : 'pago' }}</span>
                @if (r.next) { <span>Vence {{ r.next.vence | date: 'dd/MM/yyyy' }} · <b>S/ {{ r.next.total | number: '1.2-2' }}</b></span> } @else { <span>Sin deuda</span> }</div>
            </a>
          } @empty { <div class="card empty">{{ filter() === 'DEUDA' ? 'No tienes paquetes con deuda.' : 'No hay paquetes en esta vista.' }} <a routerLink="/orders/new">Hacer un pedido</a></div> }
        </div>
      } @else {
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Paquete</th><th>Cliente</th><th>Cueros</th><th class="num">Capital</th><th>Avance</th><th>Próximo vencimiento</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              @for (r of shown(); track r.p.id) {
                <tr>
                  <td class="nw"><b>{{ code(r.p.id) }}</b><small class="sub">{{ r.p.fecha | date: 'dd/MM/yyyy' }}</small></td>
                  <td>{{ name(r.p.customerId) }}</td><td>{{ summary(r.p) }}</td>
                  <td class="num">S/ {{ r.p.capital | number: '1.2-2' }}</td>
                  <td class="nw">{{ r.paid }} / {{ r.total }}@if (r.p.solicitudGracia?.estado === 'PENDIENTE') { <small class="sub gold">Pidió gracia</small> }</td>
                  <td class="nw">@if (r.next) { {{ r.next.vence | date: 'dd/MM/yyyy' }}<small class="sub">S/ {{ r.next.total | number: '1.2-2' }}</small> } @else { — }</td>
                  <td><span class="chip" [class.ok]="r.status === 'AL_DIA' || r.status === 'CANCELADO'" [class.bad]="r.status === 'VENCIDO'">{{ label[r.status] }}</span></td>
                  <td class="acts"><a class="btn sm" [class.primary]="r.status === 'VENCIDO'" [routerLink]="['/collections', r.p.id]">Abrir</a></td>
                </tr>
              } @empty { <tr><td colspan="8" class="empty">No hay paquetes en esta vista. Se crean cuando aceptas un pedido.</td></tr> }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    .pkgs .empty { grid-column: 1 / -1; } .pkgs { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
    .pkg { display: grid; gap: .6rem; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 1.2rem; text-decoration: none; color: var(--text); transition: border-color .15s; }
    .pkg:hover { border-color: var(--gold-deep); }
    .top { display: flex; justify-content: space-between; align-items: center; } .what { margin: 0; color: var(--muted); font-size: .9rem; }
    .bar { height: 6px; border-radius: 99px; background: var(--bg); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--gold-grad); }
    .foot { display: flex; justify-content: space-between; gap: .75rem; flex-wrap: wrap; font-size: .82rem; color: var(--muted); } .foot b { color: var(--text); }
    .stat b.bad { color: var(--danger); }
  `,
})
export class PackageList implements OnInit {
  private readonly credit = inject(CreditStore);
  protected readonly customers = inject(CustomersStore);
  private readonly iam = inject(IamStore);
  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly label = STATUS_LABEL;
  protected readonly code = packageCode;
  protected readonly filter = signal<Filter>('DEUDA');
  protected readonly customerFilter = signal<number | null>(null);
  protected readonly tabs: { key: Filter; label: string }[] = [{ key: 'DEUDA', label: 'Con deuda' }, { key: 'VENCIDO', label: 'Con atraso' }, { key: 'CANCELADO', label: 'Cancelados' }, { key: 'TODOS', label: 'Todos' }];
  private readonly today = toIso(new Date());

  protected readonly customer = computed(() => this.customers.customers()[0]);
  protected readonly owed = computed(() => r2(exposure(this.credit.purchases())));
  private readonly rows = computed(() =>
    this.credit.purchases().filter((p) => !this.customerFilter() || p.customerId === this.customerFilter()).map((p) => {
      const pending = p.obligaciones.filter((o) => o.estado === 'PENDIENTE');
      return { p, status: packageStatus(p, this.today), paid: p.obligaciones.length - pending.length, total: p.obligaciones.length, next: nextDue(p) };
    }),
  );
  protected readonly shown = computed(() => this.rows().filter((r) => this.match(r.status, this.filter())));
  protected count(k: Filter) { return this.rows().filter((r) => this.match(r.status, k)).length; }
  private match(s: PackageStatus, f: Filter) { return f === 'TODOS' || (f === 'DEUDA' ? s !== 'CANCELADO' : f === 'VENCIDO' ? s === 'VENCIDO' : s === 'CANCELADO'); }

  protected readonly totals = computed(() => {
    const ps = this.rows().map((r) => r.p); const pend = ps.flatMap((p) => p.obligaciones.filter((o) => o.estado === 'PENDIENTE'));
    const late = pend.filter((o) => o.vence < this.today);
    return { pending: r2(pend.reduce((a, o) => a + o.total, 0)), overdue: r2(late.reduce((a, o) => a + o.total, 0)), overdueCount: late.length, active: this.rows().filter((r) => r.status !== 'CANCELADO').length, requests: ps.filter((p) => p.solicitudGracia?.estado === 'PENDIENTE').length };
  });
  protected readonly soonest = computed(() => {
    const pend = this.credit.purchases().flatMap((p) => p.obligaciones.filter((o) => o.estado === 'PENDIENTE')).sort((a, b) => a.vence.localeCompare(b.vence));
    if (!pend.length) return null;
    return { vence: pend[0].vence, total: r2(pend.filter((o) => o.vence === pend[0].vence).reduce((a, o) => a + o.total, 0)) };
  });

  ngOnInit() {
    const own = this.iam.session()?.customerId;
    if (this.isClient() && own) { this.credit.load(own); this.customers.loadOwn(own); } else { this.credit.load(); this.customers.load(); }
  }
  protected name(id: number) { return this.customers.customers().find((c) => c.id === id)?.nombres ?? `Cliente ${id}`; }
  protected summary(p: Purchase) { const [a, ...rest] = p.lines; return `${a?.nombre ?? '—'}${rest.length ? ` y ${rest.length} más` : ''} · ${p.lines.reduce((s, l) => s + l.pies, 0)} pies`; }
  protected pendingCapital = pendingCapital;
}
