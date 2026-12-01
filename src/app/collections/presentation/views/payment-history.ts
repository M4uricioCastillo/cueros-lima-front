import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { packageCode } from '../../../shared/domain/codes';
import { r2 } from '../../../shared/domain/money';
import { CollectionsStore } from '../../application/collections.store';
import { metodoLabel, Payment } from '../../domain/model/payment';

@Component({
  selector: 'app-payment-history',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink, Field],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>Historial de pagos</h1><p>{{ isClient() ? 'Los pagos que ya hiciste, de todos tus paquetes.' : 'Pagos ya registrados. Filtra por cliente, paquete o fechas.' }}</p></div></div>

      <div class="card">
        <div class="grid">
          @if (!isClient()) {
            <app-field label="Cliente" help="Muestra solo los pagos de este cliente.">
              <select name="c" [ngModel]="customerId()" (ngModelChange)="customerId.set($event); packageId.set(null)">
                <option [ngValue]="null">Todos los clientes</option>
                @for (c of customers.customers(); track c.id) { <option [ngValue]="c.id">{{ c.nombres }}</option> }
              </select>
            </app-field>
          }
          <app-field label="Paquete" help="Muestra solo los pagos de un paquete.">
            <select name="p" [ngModel]="packageId()" (ngModelChange)="packageId.set($event)">
              <option [ngValue]="null">Todos los paquetes</option>
              @for (id of packageIds(); track id) { <option [ngValue]="id">{{ code(id) }}</option> }
            </select>
          </app-field>
          <app-field label="Desde" help="Fecha de pago inicial."><input name="d" type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" /></app-field>
          <app-field label="Hasta" help="Fecha de pago final."><input name="h" type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" /></app-field>
          <app-field label="Estado" help="Los pagos anulados se registraron por error y no cuentan.">
            <select name="e" [ngModel]="state()" (ngModelChange)="state.set($event)"><option value="REGISTRADO">Válidos</option><option value="ANULADO">Anulados</option><option value="TODOS">Todos</option></select>
          </app-field>
        </div>
      </div>

      <div class="card grid" style="grid-template-columns: repeat(auto-fit, minmax(160px, 1fr))">
        <div class="stat"><b>{{ totals().n }}</b><span>Pagos válidos</span></div>
        <div class="stat"><b>S/ {{ totals().total | number: '1.2-2' }}</b><span>Total pagado</span></div>
        <div class="stat"><b>S/ {{ totals().capital | number: '1.2-2' }}</b><span>Capital</span></div>
        <div class="stat"><b>S/ {{ totals().interes | number: '1.2-2' }}</b><span>Interés</span></div>
        <div class="stat"><b>S/ {{ totals().mora | number: '1.2-2' }}</b><span>Mora</span></div>
      </div>

      <div class="card table-wrap">
        <table>
          <thead><tr><th>Fecha de pago</th>@if (!isClient()) { <th>Cliente</th> }<th>Paquete</th><th>Concepto</th><th>Medio</th><th class="num">Capital</th><th class="num">Interés</th><th class="num">Mora</th><th class="num">Total</th><th>Estado</th></tr></thead>
          <tbody>
            @for (p of shown(); track p.id) {
              <tr [class.void]="p.estado === 'ANULADO'">
                <td class="nw">{{ p.fechaPago | date: 'dd/MM/yyyy' }}</td>
                @if (!isClient()) { <td>{{ name(p.customerId) }}</td> }
                <td class="nw"><a [routerLink]="['/collections', p.purchaseId]">{{ code(p.purchaseId) }}</a></td>
                <td>{{ p.concepto }}@if (p.diasMora > 0) { <small class="sub">{{ p.diasMora }} días de atraso</small> }</td>
                <td>{{ metodo(p) }}@if (p.nroOperacion) { <small class="sub">Op. {{ p.nroOperacion }}</small> }</td>
                <td class="num">{{ p.montoCapital | number: '1.2-2' }}</td><td class="num">{{ p.montoInteres | number: '1.2-2' }}</td><td class="num">{{ p.montoMora | number: '1.2-2' }}</td><td class="num"><b>{{ p.total | number: '1.2-2' }}</b></td>
                <td><span class="chip" [class.ok]="p.estado === 'REGISTRADO'" [class.muted]="p.estado === 'ANULADO'">{{ p.estado === 'REGISTRADO' ? 'Válido' : 'Anulado' }}</span>@if (p.motivoAnulacion) { <small class="sub">{{ p.motivoAnulacion }}</small> }</td>
              </tr>
            } @empty { <tr><td [attr.colspan]="isClient() ? 9 : 10" class="empty">No hay pagos con estos filtros.</td></tr> }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: `tr.void td { color: var(--muted); text-decoration: line-through; text-decoration-color: var(--muted); } tr.void td:last-child, tr.void .sub { text-decoration: none; }`,
})
export class PaymentHistory implements OnInit {
  private readonly store = inject(CollectionsStore);
  protected readonly customers = inject(CustomersStore);
  private readonly iam = inject(IamStore);
  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly code = packageCode;
  protected readonly payments = signal<Payment[]>([]);
  protected readonly customerId = signal<number | null>(null);
  protected readonly packageId = signal<number | null>(null);
  protected readonly from = signal(''); protected readonly to = signal('');
  protected readonly state = signal<'REGISTRADO' | 'ANULADO' | 'TODOS'>('REGISTRADO');

  private readonly byCustomer = computed(() => this.payments().filter((p) => !this.customerId() || p.customerId === this.customerId()));
  protected readonly packageIds = computed(() => [...new Set(this.byCustomer().map((p) => p.purchaseId))].sort((a, b) => b - a));
  protected readonly shown = computed(() =>
    this.byCustomer()
      .filter((p) => (!this.packageId() || p.purchaseId === this.packageId()) && (!this.from() || p.fechaPago >= this.from()) && (!this.to() || p.fechaPago <= this.to()) && (this.state() === 'TODOS' || p.estado === this.state()))
      .sort((a, b) => b.fechaPago.localeCompare(a.fechaPago) || (b.id ?? 0) - (a.id ?? 0)),
  );
  protected readonly totals = computed(() => {
    const ok = this.shown().filter((p) => p.estado === 'REGISTRADO'); const sum = (f: (p: Payment) => number) => r2(ok.reduce((a, p) => a + f(p), 0));
    return { n: ok.length, total: sum((p) => p.total), capital: sum((p) => p.montoCapital), interes: sum((p) => p.montoInteres), mora: sum((p) => p.montoMora) };
  });

  ngOnInit() {
    const own = this.iam.session()?.customerId;
    if (this.isClient() && own) { this.store.allPayments(own).subscribe((p) => this.payments.set(p)); this.customers.loadOwn(own); }
    else { this.store.allPayments().subscribe((p) => this.payments.set(p)); this.customers.load(); }
  }
  protected name(id: number) { return this.customers.customers().find((c) => c.id === id)?.nombres ?? `Cliente ${id}`; }
  protected metodo(p: Payment) { return metodoLabel(p.metodo); }
}
