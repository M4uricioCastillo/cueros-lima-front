import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CreditStore, exposure } from '../../../credit/application/credit.store';
import { ScheduleTable } from '../../../credit/presentation/components/schedule-table';
import { toIso } from '../../../credit/domain/model/credit-math';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { orderCode } from '../../../shared/domain/codes';
import { r2 } from '../../../shared/domain/money';
import { OrdersStore } from '../../application/orders.store';
import { Order, ORDER_STATUS_LABEL } from '../../domain/model/order';
import { defaultTerms, evaluateTerms, Terms } from '../../domain/model/terms';
import { PlanTerms } from '../components/plan-terms';

@Component({
  selector: 'app-order-detail',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink, Field, PlanTerms, ScheduleTable],
  template: `
    <div class="page">
      @if (order(); as o) {
        <div class="page-head">
          <div><h1>{{ code(o.id) }}</h1><p>{{ customer()?.nombres }} · {{ o.creadoEn | date: 'dd/MM/yyyy HH:mm' }}{{ o.origen === 'TIENDA' ? ' · registrado por la tienda' : '' }}</p></div>
          <span class="chip big" [class.warn]="o.estado === 'PENDIENTE'" [class.ok]="o.estado === 'ACEPTADO'" [class.bad]="o.estado === 'RECHAZADO'" [class.muted]="o.estado === 'CANCELADO'">{{ label[o.estado] }}</span>
        </div>
        @if (flash()) { <div class="alert ok">{{ flash() }}</div> }

        <div class="card">
          <h2>Cueros pedidos</h2>
          <div class="table-wrap"><table>
            <thead><tr><th>Producto</th><th class="num">Pies</th><th class="num">Precio por pie</th><th class="num">Subtotal</th></tr></thead>
            <tbody>
              @for (l of o.lines; track l.productId) { <tr><td>{{ l.nombre }}</td><td class="num">{{ l.pies }}</td><td class="num">S/ {{ l.precioCredito | number: '1.2-2' }}</td><td class="num">S/ {{ l.subtotal | number: '1.2-2' }}</td></tr> }
              <tr class="total"><td>Total · {{ o.tipoPedido === 'TIENDA' ? 'en tienda' : 'personalizado' }}</td><td class="num">{{ o.pies }}</td><td></td><td class="num">S/ {{ o.capital | number: '1.2-2' }}</td></tr>
            </tbody>
          </table></div>
          <p class="meta">Forma de pago solicitada: <b>{{ o.modalidad === 'CUOTAS' ? o.nroCuotas + ' cuotas' : 'pago único' }}</b>.@if (o.nota) { Nota del cliente: “{{ o.nota }}”. }</p>
          @if (o.estado === 'RECHAZADO') { <div class="alert err">Motivo del rechazo: {{ o.motivo }}</div> }
          @if (o.estado === 'ACEPTADO' && o.purchaseId) { <div class="actions"><a class="btn primary" [routerLink]="['/collections', o.purchaseId]">Ver paquete de pagos</a></div> }
        </div>

        @if (o.estado === 'PENDIENTE') {
          @if (isClient()) {
            <div class="card">
              <h2>Esperando a la tienda</h2>
              <p class="meta">Te avisaremos aquí cuando lo acepten o rechacen. Mientras tanto puedes cancelarlo.</p>
              @if (!confirming()) { <button class="btn danger" (click)="confirming.set(true)">Cancelar pedido</button> }
              @else { <div class="actions"><button class="btn danger" [disabled]="busy()" (click)="cancel(o)">Sí, cancelar el pedido</button><button class="btn" (click)="confirming.set(false)">No, mantenerlo</button></div> }
            </div>
          } @else if (customer(); as c) {
            @if (terms(); as t) {
              <div class="card">
                <h2>Condiciones al aceptar</h2>
                <p class="meta">Ajusta la fecha, el interés, la mora, los días de plazo y el plazo de gracia antes de aceptar. Todo queda guardado en el paquete.</p>
                <div class="grid stats">
                  <div class="stat"><b>S/ {{ c.limiteCredito | number: '1.2-2' }}</b><span>Línea de crédito</span></div>
                  <div class="stat"><b>S/ {{ disponible() | number: '1.2-2' }}</b><span>Línea disponible</span></div>
                </div>
                <div style="margin-top:1rem"><app-plan-terms [customer]="c" [modalidad]="o.modalidad" [autoDias]="ev()?.autoDias ?? 0" [terms]="t" (termsChange)="terms.set($event)" /></div>
              </div>
              @let e = ev();
              @if (e) { @for (m of e.errors; track m) { <div class="alert err">{{ m }}</div> } @for (m of e.warnings; track m) { <div class="alert warn">{{ m }}</div> } }
              @if (e?.plan; as plan) {
                <div class="card"><h2>Plan de pagos</h2>
                  <app-schedule-table [obligaciones]="plan.obligaciones" [capital]="o.capital" [capitalizado]="plan.capitalizado" [diasGracia]="plan.dias" [fechaGracia]="iso(plan.ref)" />
                </div>
              }
              <div class="card">
                @if (!rejecting()) {
                  <div class="actions" style="margin-top:0">
                    <button class="btn primary" [disabled]="!e?.plan || busy()" (click)="accept(o)">Aceptar pedido</button>
                    <button class="btn danger" (click)="rejecting.set(true)">Rechazar…</button>
                    <a class="btn" routerLink="/orders">Volver</a>
                  </div>
                } @else {
                  <app-field label="Motivo del rechazo" help="El cliente verá este mensaje. Explica qué debe corregir o por qué no se puede atender.">
                    <input name="mr" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" maxlength="200" />
                  </app-field>
                  <div class="actions"><button class="btn danger" [disabled]="motivo().trim().length < 5 || busy()" (click)="reject(o)">Rechazar pedido</button><button class="btn" (click)="rejecting.set(false)">Volver</button></div>
                }
              </div>
            }
          }
        }
      } @else if (missing()) {
        <div class="card empty">No encontramos este pedido. <a routerLink="/orders">Volver a pedidos</a></div>
      }
    </div>
  `,
  styles: `.meta { color: var(--muted); font-size: .9rem; margin: .75rem 0 0; } .meta b { color: var(--text); } .big { font-size: .85rem; padding: .3rem .9rem; } .stats { grid-template-columns: repeat(auto-fit, minmax(180px, 220px)); }`,
})
export class OrderDetail implements OnInit {
  private readonly store = inject(OrdersStore);
  private readonly customers = inject(CustomersStore);
  private readonly credit = inject(CreditStore);
  private readonly iam = inject(IamStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly label = ORDER_STATUS_LABEL;
  protected readonly code = orderCode;
  protected readonly iso = toIso;
  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly order = signal<Order | null>(null);
  protected readonly missing = signal(false);
  protected readonly flash = signal<string>(history.state?.flash ?? '');
  protected readonly terms = signal<Terms | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly confirming = signal(false);
  protected readonly motivo = signal('');
  protected readonly busy = signal(false);
  private termsFor: number | null = null;

  protected readonly customer = computed(() => this.customers.customers().find((c) => c.id === this.order()?.customerId));
  protected readonly disponible = computed(() => r2((this.customer()?.limiteCredito ?? 0) - exposure(this.credit.purchases())));
  protected readonly ev = computed(() => {
    const o = this.order(); const c = this.customer(); const t = this.terms();
    return o && c && t ? evaluateTerms({ capital: o.capital, modalidad: o.modalidad, terms: t, customer: c, disponible: this.disponible(), blockOnLimit: true }) : null;
  });

  constructor() {
    effect(() => {
      const o = this.order(); const c = this.customer();
      untracked(() => { if (o && c && o.estado === 'PENDIENTE' && this.termsFor !== o.id) { this.termsFor = o.id!; this.terms.set(defaultTerms(c, o.nroCuotas)); } });
    });
  }

  ngOnInit() { this.load(); }

  private load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.store.get(id).subscribe({
      next: (o) => {
        const own = this.iam.session()?.customerId;
        if (this.isClient() && o.customerId !== own) return this.missing.set(true);
        this.order.set(o);
        if (this.isClient()) this.customers.loadOwn(o.customerId); else this.customers.load();
        this.credit.load(o.customerId);
      },
      error: () => this.missing.set(true),
    });
  }

  protected accept(o: Order) {
    const ev = this.ev(); const c = this.customer(); const t = this.terms();
    if (!ev?.plan || !c || !t) return;
    this.busy.set(true);
    this.store.accept(o, ev, c, t.nroCuotas, this.iam.session()!.name).subscribe({
      next: (pid) => this.router.navigate(['/collections', pid], { state: { flash: 'Pedido aceptado. Este es el paquete de pagos del cliente.' } }),
      error: () => this.busy.set(false),
    });
  }
  protected reject(o: Order) { this.busy.set(true); this.store.reject(o, this.motivo().trim(), this.iam.session()!.name).subscribe(() => { this.busy.set(false); this.rejecting.set(false); this.flash.set('Pedido rechazado. El cliente verá el motivo.'); this.load(); }); }
  protected cancel(o: Order) { this.busy.set(true); this.store.cancel(o).subscribe(() => { this.busy.set(false); this.confirming.set(false); this.flash.set('Pedido cancelado.'); this.load(); }); }
}
