import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogStore } from '../../../catalog/application/catalog.store';
import { CreditStore, exposure } from '../../../credit/application/credit.store';
import { Modalidad, PEDIDO_RANGOS, TipoPedido } from '../../../credit/domain/model/purchase';
import { ScheduleTable } from '../../../credit/presentation/components/schedule-table';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { r2 } from '../../../shared/domain/money';
import { OrdersStore } from '../../application/orders.store';
import { DraftLine, Order, toLines, validateOrder } from '../../domain/model/order';
import { defaultTerms, evaluateTerms, nowLocal, Terms } from '../../domain/model/terms';
import { PlanTerms } from '../components/plan-terms';

/** Customer: asks for cueros and waits for the store. Owner: registers a sale for a customer (born accepted). */
@Component({
  selector: 'app-order-form',
  imports: [FormsModule, DecimalPipe, Field, PlanTerms, ScheduleTable, RouterLink],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ isClient() ? 'Nuevo pedido' : 'Registrar pedido' }}</h1>
          <p>{{ isClient() ? 'Elige tus cueros y envía tu pedido. La tienda lo revisa y te responde.' : 'Registra un pedido a nombre de un cliente. Queda aceptado y se crea su paquete de pagos.' }}</p>
        </div>
        <a class="btn" routerLink="/orders">Volver a pedidos</a>
      </div>

      <div class="card">
        <div class="grid">
          @if (!isClient()) {
            <app-field label="Cliente" help="Cliente con cuenta activa. Se muestra su línea disponible.">
              <select name="cli" [ngModel]="customerId()" (ngModelChange)="pick($event)">
                <option [ngValue]="null">Selecciona un cliente</option>
                @for (c of customers.active(); track c.id) { <option [ngValue]="c.id">{{ c.nombres }} · {{ c.tipoDoc }} {{ c.nroDoc }}</option> }
              </select>
            </app-field>
          }
          <app-field label="Tipo de pedido" help="En tienda: 3 a 600 pies. Personalizado: 500 a 3,000 pies.">
            <select name="tp" [ngModel]="tipo()" (ngModelChange)="tipo.set($event)">@for (t of tipos; track t.key) { <option [ngValue]="t.key">{{ t.label }}</option> }</select>
          </app-field>
          <app-field label="Forma de pago" help="Pago único con vencimiento en el corte, o cuotas mensuales.">
            <select name="mo" [ngModel]="modalidad()" (ngModelChange)="modalidad.set($event)"><option value="CUOTAS">En cuotas</option><option value="PAGO_UNICO">Pago único</option></select>
          </app-field>
          @if (isClient() && modalidad() === 'CUOTAS' && terms(); as t) {
            <app-field label="N.° de cuotas" [help]="'Meses para pagar. Máximo para ti: ' + (customer()?.maxCuotas ?? 12) + '.'">
              <input name="nc" type="number" min="2" [max]="customer()?.maxCuotas ?? 12" [ngModel]="t.nroCuotas" (ngModelChange)="terms.set({ ...t, nroCuotas: $event })" />
            </app-field>
          }
        </div>

        <h2 style="margin-top:1.25rem">Cueros</h2>
        @for (l of draft(); track $index) {
          <div class="grid line">
            <app-field label="Producto" help="Cuero que quieres llevar. Se muestra el precio por pie.">
              <select [name]="'p' + $index" [ngModel]="l.productId" (ngModelChange)="setLine($index, { productId: $event })">
                <option [ngValue]="null">Selecciona un producto</option>
                @for (p of catalog.active(); track p.id) { <option [ngValue]="p.id">{{ p.nombre }} · S/ {{ p.precioCredito | number: '1.2-2' }} por pie</option> }
              </select>
            </app-field>
            <app-field label="Pies" help="Cantidad entera de pies. Cada pie mide 30 × 30 cm.">
              <input [name]="'q' + $index" type="number" min="1" [ngModel]="l.pies || null" (ngModelChange)="setLine($index, { pies: $event || 0 })" />
            </app-field>
            @if (draft().length > 1) { <button type="button" class="btn danger sm" (click)="removeLine($index)">Quitar</button> }
          </div>
        }
        <button type="button" class="btn" (click)="addLine()">Agregar otro cuero</button>

        @if (isClient()) {
          <div style="margin-top:1.25rem"><app-field label="Nota para la tienda (opcional)" help="Color, acabado, fecha en que lo necesitas u otra indicación.">
            <input name="nota" [ngModel]="nota()" (ngModelChange)="nota.set($event)" maxlength="250" />
          </app-field></div>
        }
      </div>

      @if (customer(); as c) {
        @if (!isClient() && terms(); as t) {
          <div class="card">
            <h2>Condiciones de la venta</h2>
            <app-plan-terms [customer]="c" [modalidad]="modalidad()" [autoDias]="ev()?.autoDias ?? 0" [terms]="t" (termsChange)="terms.set($event)" />
          </div>
        }
        @let e = ev();
        @for (m of problems(); track m) { <div class="alert err">{{ m }}</div> }
        @if (e) { @for (m of e.errors; track m) { <div class="alert err">{{ m }}</div> } @for (m of e.warnings; track m) { <div class="alert warn">{{ m }}</div> } }

        @if (e?.plan; as plan) {
          <div class="card">
            <h2>{{ isClient() ? 'Así quedaría tu plan de pagos' : 'Plan de pagos' }}</h2>
            @if (isClient()) { <p class="hint">Cálculo referencial con tus condiciones actuales. La tienda confirma tasas y fechas al aceptar el pedido.</p> }
            <div class="grid">
              <div class="stat"><b>S/ {{ capital() | number: '1.2-2' }}</b><span>Total en cueros · {{ pies() }} pies</span></div>
              <div class="stat"><b>{{ plan.dias }} días</b><span>de plazo hasta el primer vencimiento</span></div>
              <div class="stat"><b>S/ {{ plan.obligaciones[0].total | number: '1.2-2' }}</b><span>{{ modalidad() === 'CUOTAS' ? 'primera cuota' : 'a pagar en una sola vez' }}</span></div>
            </div>
            <div style="margin-top:1rem"><app-schedule-table [obligaciones]="plan.obligaciones" [capital]="capital()" [capitalizado]="plan.capitalizado" [diasGracia]="plan.dias" [fechaGracia]="plan.obligaciones.length ? graciaIso(plan.ref) : ''" /></div>
          </div>
        }
        <div class="actions">
          <button class="btn primary" [disabled]="!canSubmit() || saving()" (click)="submit()">{{ saving() ? 'Guardando…' : isClient() ? 'Enviar pedido' : 'Registrar pedido' }}</button>
          <a class="btn" routerLink="/orders">Cancelar</a>
        </div>
      } @else if (!isClient()) {
        <div class="card empty">Elige un cliente para armar el pedido.</div>
      }
    </div>
  `,
  styles: `.line { align-items: end; grid-template-columns: 2fr 1fr auto; margin-bottom: .75rem; } @media (max-width: 600px) { .line { grid-template-columns: 1fr; } } .hint { color: var(--muted); font-size: .85rem; margin: -.3rem 0 1rem; }`,
})
export class OrderForm implements OnInit {
  protected readonly catalog = inject(CatalogStore);
  protected readonly customers = inject(CustomersStore);
  private readonly credit = inject(CreditStore);
  private readonly orders = inject(OrdersStore);
  private readonly iam = inject(IamStore);
  private readonly router = inject(Router);

  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly tipos = (Object.keys(PEDIDO_RANGOS) as TipoPedido[]).map((key) => ({ key, label: PEDIDO_RANGOS[key].label }));
  protected readonly customerId = signal<number | null>(null);
  protected readonly tipo = signal<TipoPedido>('TIENDA');
  protected readonly modalidad = signal<Modalidad>('CUOTAS');
  protected readonly nota = signal('');
  protected readonly draft = signal<DraftLine[]>([{ productId: null, pies: 0 }]);
  protected readonly terms = signal<Terms | null>(null);
  protected readonly saving = signal(false);
  private termsFor: number | null = null;

  protected readonly customer = computed(() => this.customers.customers().find((c) => c.id === this.customerId()));
  protected readonly lines = computed(() => toLines(this.draft(), this.catalog.products()));
  protected readonly pies = computed(() => this.lines().reduce((a, l) => a + l.pies, 0));
  protected readonly capital = computed(() => r2(this.lines().reduce((a, l) => a + l.subtotal, 0)));
  protected readonly disponible = computed(() => r2((this.customer()?.limiteCredito ?? 0) - exposure(this.credit.purchases())));

  protected readonly problems = computed(() => {
    const c = this.customer(); const t = this.terms();
    if (!c || !t) return [];
    return validateOrder({ tipo: this.tipo(), modalidad: this.modalidad(), draft: this.draft(), lines: this.lines(), products: this.catalog.products() });
  });
  protected readonly ev = computed(() => {
    const c = this.customer(); const t = this.terms();
    if (!c || !t || !this.lines().length) return null;
    return evaluateTerms({ capital: this.capital(), modalidad: this.modalidad(), terms: this.isClient() ? { ...t, fecha: nowLocal() } : t, customer: c, disponible: this.disponible(), blockOnLimit: !this.isClient() });
  });
  protected readonly canSubmit = computed(() => !!this.ev()?.plan && !this.problems().length && !this.ev()!.errors.length && this.lines().length > 0);

  constructor() {
    effect(() => {
      const c = this.customer();
      untracked(() => { if (c && c.id !== this.termsFor) { this.termsFor = c.id!; this.terms.set(defaultTerms(c, Math.min(3, c.maxCuotas))); } });
    });
  }

  ngOnInit() {
    this.catalog.load();
    const own = this.iam.session()?.customerId;
    if (this.isClient() && own) { this.customers.loadOwn(own); this.customerId.set(own); this.credit.load(own); } else this.customers.load();
  }

  protected pick(id: number | null) { this.customerId.set(id); if (id) this.credit.load(id); }
  protected setLine(i: number, patch: Partial<DraftLine>) { this.draft.update((d) => d.map((l, k) => (k === i ? { ...l, ...patch } : l))); }
  protected addLine() { this.draft.update((d) => [...d, { productId: null, pies: 0 }]); }
  protected removeLine(i: number) { this.draft.update((d) => d.filter((_, k) => k !== i)); }
  protected graciaIso(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

  protected submit() {
    const c = this.customer()!; const t = this.terms()!; const ev = this.ev()!;
    const order: Omit<Order, 'id'> = {
      customerId: c.id!, creadoEn: new Date().toISOString(), origen: this.isClient() ? 'CLIENTE' : 'TIENDA', tipoPedido: this.tipo(), lines: this.lines(), pies: this.pies(), capital: this.capital(),
      modalidad: this.modalidad(), nroCuotas: this.modalidad() === 'CUOTAS' ? t.nroCuotas : 1, nota: this.nota().trim() || undefined, estado: 'PENDIENTE',
    };
    this.saving.set(true);
    if (this.isClient()) {
      this.orders.request(order).subscribe({ next: () => this.router.navigate(['/orders'], { state: { flash: 'Pedido enviado. La tienda lo revisará y verás aquí su respuesta.' } }), error: () => this.saving.set(false) });
    } else {
      this.orders.registerAccepted(order, ev, c, this.iam.session()!.name).subscribe({ next: (pid) => this.router.navigate(['/collections', pid], { state: { flash: 'Pedido registrado. Este es el paquete de pagos del cliente.' } }), error: () => this.saving.set(false) });
    }
  }
}
