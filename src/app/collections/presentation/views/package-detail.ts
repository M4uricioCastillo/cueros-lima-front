import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { tea, toIso } from '../../../credit/domain/model/credit-math';
import { graceUsed, hasPaid, MAX_DIAS_PLAZO, MAX_GRACIA_MESES, MOD_LABEL, nextDue, packageStatus, pendingCapital, Purchase } from '../../../credit/domain/model/purchase';
import { Change, canChangePlazo, changeMora, changePlazo, changeRate, graceLeft, grantGrace, hasOverdue, rateChangeWarnings } from '../../../credit/domain/model/purchase-changes';
import { ScheduleTable } from '../../../credit/presentation/components/schedule-table';
import { CustomersStore } from '../../../customers/application/customers.store';
import { IamStore } from '../../../iam/application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { packageCode } from '../../../shared/domain/codes';
import { CollectionsStore } from '../../application/collections.store';
import { METODOS, MetodoPago, metodoLabel, Payment } from '../../domain/model/payment';
import { paymentErrors, settle } from '../../domain/model/settlement';

type Tab = 'TASA' | 'MORA' | 'PLAZO' | 'GRACIA';

@Component({
  selector: 'app-package-detail',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink, Field, ScheduleTable],
  template: `
    <div class="page">
      @if (p(); as p) {
        <div class="page-head">
          <div><h1>{{ code(p.id) }}</h1><p>{{ customer()?.nombres }} · venta del {{ p.fecha | date: 'dd/MM/yyyy' }} · pedido <a [routerLink]="['/orders', p.orderId]">#{{ p.orderId }}</a></p></div>
          <div class="head-acts"><span class="chip big" [class.ok]="status() !== 'VENCIDO'" [class.bad]="status() === 'VENCIDO'">{{ status() === 'CANCELADO' ? 'Cancelado' : status() === 'VENCIDO' ? 'Con atraso' : 'Al día' }}</span><a class="btn sm" routerLink="/collections">Volver</a></div>
        </div>
        @if (flash()) { <div class="alert ok">{{ flash() }}</div> }

        <div class="card grid">
          <div class="stat"><b>S/ {{ p.capital | number: '1.2-2' }}</b><span>Capital · {{ pies() }} pies</span></div>
          <div class="stat"><b>S/ {{ pending() | number: '1.2-2' }}</b><span>Capital pendiente</span></div>
          <div class="stat"><b>{{ paid() }} de {{ p.obligaciones.length }}</b><span>{{ p.modalidad === 'CUOTAS' ? 'cuotas pagadas' : 'pago realizado' }}</span></div>
          <div class="stat"><b>{{ p.tem * 100 | number: '1.2-4' }} %</b><span>Interés mensual · TEA {{ tea(p.tem) * 100 | number: '1.2-2' }} %</span></div>
          <div class="stat"><b>{{ p.temMora * 100 | number: '1.2-4' }} %</b><span>Mora mensual</span></div>
          <div class="stat"><b>{{ p.diasGracia }} días</b><span>de plazo inicial</span></div>
        </div>

        @if (!isClient() && p.solicitudGracia?.estado === 'PENDIENTE') {
          <div class="card ask">
            <h2>El cliente pidió un plazo de gracia</h2>
            <p class="meta"><b>{{ p.solicitudGracia!.meses }} {{ p.solicitudGracia!.meses === 1 ? 'mes' : 'meses' }}</b> · “{{ p.solicitudGracia!.motivo }}” · {{ p.solicitudGracia!.fecha | date: 'dd/MM/yyyy' }}</p>
            @if (!rejectingAsk()) {
              <div class="actions"><button class="btn primary" (click)="grantAsked(p.solicitudGracia!.meses)">Revisar y conceder</button><button class="btn danger" (click)="rejectingAsk.set(true)">Rechazar…</button></div>
            } @else {
              <app-field label="Motivo del rechazo" help="El cliente verá este mensaje."><input name="ra" [ngModel]="askReject()" (ngModelChange)="askReject.set($event)" maxlength="200" /></app-field>
              <div class="actions"><button class="btn danger" [disabled]="askReject().trim().length < 5 || busy()" (click)="rejectAsk(p)">Rechazar solicitud</button><button class="btn" (click)="rejectingAsk.set(false)">Volver</button></div>
            }
          </div>
        }

        @if (next(); as n) {
          <div class="card">
            <h2>Próximo pago · {{ n.concepto }}</h2>
            <div class="grid">
              <div class="stat"><b>{{ n.vence | date: 'dd/MM/yyyy' }}</b><span>{{ n.vence < today ? 'Venció hace ' + lateDays() + ' días' : 'Fecha de vencimiento' }}</span></div>
              <div class="stat"><b>S/ {{ n.total | number: '1.2-2' }}</b><span>Cuota (capital {{ n.capital | number: '1.2-2' }} + interés {{ n.interes | number: '1.2-2' }})</span></div>
              @if (isClient()) { <div class="stat"><b>S/ {{ sToday()!.total | number: '1.2-2' }}</b><span>Total si pagas hoy{{ sToday()!.mora > 0 ? ' (incluye mora S/ ' + (sToday()!.mora | number: '1.2-2') + ')' : '' }}</span></div> }
            </div>

            @if (isClient()) {
              <p class="meta">Para pagar, acércate a la tienda o coordina con ella. El dueño registra tu pago y aparecerá aquí.</p>
            } @else {
              <h2 style="margin-top:1.25rem">Registrar pago</h2>
              <div class="grid">
                <app-field label="Fecha real de pago" help="Día en que el cliente pagó. Si es posterior al vencimiento, la mora se calcula sola."><input name="fp" type="date" [max]="today" [ngModel]="payDate()" (ngModelChange)="payDate.set($event)" /></app-field>
                <app-field label="Medio de pago" help="Cómo pagó el cliente.">
                  <select name="mp" [ngModel]="metodo()" (ngModelChange)="metodo.set($event)">@for (m of metodos; track m.key) { <option [value]="m.key">{{ m.label }}</option> }</select>
                </app-field>
                <app-field label="N.° de operación" [help]="metodo() === 'EFECTIVO' ? 'No hace falta en efectivo.' : 'Código del voucher o de la transferencia. Obligatorio si no es efectivo.'">
                  <input name="no" [ngModel]="nroOp()" (ngModelChange)="nroOp.set($event)" [disabled]="metodo() === 'EFECTIVO'" maxlength="30" />
                </app-field>
                <app-field label="Nota (opcional)" help="Algo que quieras recordar de este pago."><input name="nt" [ngModel]="nota()" (ngModelChange)="nota.set($event)" maxlength="150" /></app-field>
              </div>
              @let s = sPay()!;
              <div class="breakdown">
                <span>Cuota <b>S/ {{ n.total | number: '1.2-2' }}</b></span>
                <span>Mora ({{ s.dm }} días) <b>S/ {{ s.mora | number: '1.2-2' }}</b></span>
                <span class="tot">Total a cobrar <b>S/ {{ s.total | number: '1.2-2' }}</b></span>
              </div>
              @if (s.dm > 0) { <div class="alert warn">Pago con {{ s.dm }} días de atraso. Se imputa a mora S/ {{ s.mora | number: '1.2-2' }}, interés S/ {{ s.interes | number: '1.2-2' }} y capital S/ {{ s.capital | number: '1.2-2' }}. No se aceptan pagos parciales.</div> }
              @for (e of payErrors(); track e) { <div class="alert err">{{ e }}</div> }
              <div class="actions"><button class="btn primary" [disabled]="payErrors().length > 0 || busy()" (click)="pay(p, n)">Registrar pago de S/ {{ s.total | number: '1.2-2' }}</button></div>
            }
          </div>
        } @else {
          <div class="card empty">Este paquete está cancelado. {{ isClient() ? '¡Gracias por tu pago!' : 'Todas sus cuotas fueron pagadas.' }}</div>
        }

        <div class="card">
          <h2>Cronograma de pagos</h2>
          <app-schedule-table [obligaciones]="p.obligaciones" [capital]="p.capital" [capitalizado]="p.capitalizado" [diasGracia]="p.diasGracia" [fechaGracia]="p.fechaGracia" [showStatus]="true" />
        </div>

        @if (isClient() && p.modalidad === 'CUOTAS' && next()) {
          <div class="card">
            <h2>Plazo de gracia</h2>
            @if (p.solicitudGracia?.estado === 'PENDIENTE') {
              <p class="meta">Pediste <b>{{ p.solicitudGracia!.meses }} {{ p.solicitudGracia!.meses === 1 ? 'mes' : 'meses' }}</b> de gracia. La tienda aún no responde.</p>
            } @else if (left() === 0) {
              <p class="meta">Este paquete ya usó los {{ maxFac }} meses de gracia permitidos.</p>
            } @else if (overdue()) {
              <p class="meta">Tienes cuotas vencidas. El plazo de gracia se acuerda antes del vencimiento, así que primero hay que ponerse al día.</p>
            } @else {
              @if (p.solicitudGracia?.estado === 'RECHAZADA') { <div class="alert err">Tu última solicitud fue rechazada: {{ p.solicitudGracia!.motivoRechazo }}</div> }
              <p class="meta">Si necesitas más tiempo, puedes pedir de 1 a {{ left() }} {{ left() === 1 ? 'mes' : 'meses' }} de gracia antes de tu próxima cuota. No pagas cuota en ese tiempo, pero la deuda sigue generando interés: se suma al saldo y las cuotas siguientes se recalculan y se mueven de fecha.</p>
              <div class="grid" style="margin-top:1rem">
                <app-field label="Meses de gracia" [help]="'De 1 a ' + left() + ' meses. En total un paquete puede tener hasta ' + maxFac + ' meses de gracia.'"><select name="rm" [ngModel]="reqMeses()" (ngModelChange)="reqMeses.set(+$event)">@for (m of monthsOptions(); track m) { <option [value]="m">{{ m }} {{ m === 1 ? 'mes' : 'meses' }}</option> }</select></app-field>
                <app-field label="Motivo" help="Cuéntale a la tienda por qué necesitas más tiempo."><input name="rmo" [ngModel]="reqMotivo()" (ngModelChange)="reqMotivo.set($event)" maxlength="200" /></app-field>
              </div>
              @if (formError()) { <div class="alert err">{{ formError() }}</div> }
              <div class="actions"><button class="btn primary" [disabled]="reqMotivo().trim().length < 5 || busy()" (click)="request(p)">Pedir plazo de gracia</button></div>
            }
          </div>
        }

        @if (!isClient() && next()) {
          <div class="card">
            <h2>Ajustes del paquete</h2>
            <p class="meta">Cualquier cambio queda en el historial del paquete, con su motivo, y el cliente puede verlo.</p>
            <div class="tabs" role="tablist" style="margin-top:.9rem">
              @for (t of adjustTabs; track t.key) { <button type="button" role="tab" [attr.aria-selected]="tab() === t.key" [class.on]="tab() === t.key" (click)="openTab(t.key)">{{ t.label }}</button> }
            </div>

            @if (tab() === 'TASA') {
              @if (p.modalidad !== 'CUOTAS') { <p class="meta">Solo los paquetes en cuotas pueden cambiar de tasa.</p> } @else {
                <p class="meta">La nueva tasa se aplica desde la cuota que elijas. El saldo que queda se vuelve a repartir en las cuotas restantes.</p>
                <div class="grid">
                  <app-field label="Desde la cuota" help="Primera cuota pendiente que usará la nueva tasa."><select name="rf" [ngModel]="rateFrom()" (ngModelChange)="rateFrom.set(+$event)">@for (o of pendingList(); track o.nro) { <option [value]="o.nro">{{ o.nro }} · vence {{ o.vence | date: 'dd/MM/yyyy' }}</option> }</select></app-field>
                  <app-field label="Nueva tasa mensual (%)" [help]="'Tasa efectiva mensual. Hoy: ' + (p.tem * 100).toFixed(2) + ' %.'"><input name="rp" type="number" step="0.01" min="0.01" max="20" [ngModel]="ratePct()" (ngModelChange)="ratePct.set($event)" /></app-field>
                  <app-field label="Motivo" help="Por qué cambia la tasa. Queda en el historial."><input name="rmot" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" maxlength="200" /></app-field>
                </div>
              }
            }
            @if (tab() === 'MORA') {
              <p class="meta">La nueva tasa moratoria se usa para todo atraso que se calcule desde ahora. No cambia el cronograma. Siempre debe ser menor que el interés mensual.</p>
              <div class="grid">
                <app-field label="Nueva tasa moratoria mensual (%)" [help]="'Hoy: ' + (p.temMora * 100).toFixed(2) + ' %.'"><input name="mo" type="number" step="0.01" min="0.01" max="20" [ngModel]="moraPct()" (ngModelChange)="moraPct.set($event)" /></app-field>
                <app-field label="Motivo" help="Por qué cambia la mora. Queda en el historial."><input name="mmot" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" maxlength="200" /></app-field>
              </div>
            }
            @if (tab() === 'PLAZO') {
              @if (!plazoOk()) { <p class="meta">El plazo solo se puede cambiar antes del primer pago y mientras el paquete no tenga cambios de tasa ni plazo de gracia. Para mover fechas después, usa un plazo de gracia.</p> } @else {
                <p class="meta">Los días de plazo van desde la venta hasta el primer vencimiento. El cronograma se arma de nuevo.</p>
                <div class="grid">
                  <app-field label="Días de plazo" [help]="'De 0 a ' + maxDias + ' días. Hoy: ' + p.diasGracia + ' días.'"><input name="pz" type="number" min="0" [max]="maxDias" [ngModel]="plazoDias()" (ngModelChange)="plazoDias.set($event)" /></app-field>
                  <app-field label="Motivo" help="Por qué cambia el plazo. Queda en el historial."><input name="pmot" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" maxlength="200" /></app-field>
                </div>
              }
            }
            @if (tab() === 'GRACIA') {
              @if (p.modalidad !== 'CUOTAS') { <p class="meta">El plazo de gracia aplica a paquetes en cuotas.</p> }
              @else if (left() === 0) { <p class="meta">Este paquete ya usó los {{ maxFac }} meses de gracia permitidos.</p> }
              @else if (overdue()) { <p class="meta">El paquete tiene cuotas vencidas. Cobra primero lo vencido: el plazo de gracia se acuerda antes del vencimiento.</p> } @else {
                <p class="meta">Durante la gracia el cliente no paga cuota, pero la deuda sigue generando interés: ese interés se suma al saldo, las cuotas siguientes se recalculan y se mueven de fecha. Máximo {{ maxFac }} meses por paquete; quedan {{ left() }}.</p>
                <div class="grid">
                  <app-field label="Antes de la cuota" help="El plazo de gracia se aplica antes de esta cuota."><select name="ff" [ngModel]="facFrom()" (ngModelChange)="facFrom.set(+$event)">@for (o of pendingList(); track o.nro) { <option [value]="o.nro">{{ o.nro }} · vence {{ o.vence | date: 'dd/MM/yyyy' }}</option> }</select></app-field>
                  <app-field label="Meses de gracia" [help]="'De 1 a ' + left() + ' meses.'"><select name="fm" [ngModel]="facMeses()" (ngModelChange)="facMeses.set(+$event)">@for (m of monthsOptions(); track m) { <option [value]="m">{{ m }} {{ m === 1 ? 'mes' : 'meses' }}</option> }</select></app-field>
                  <app-field label="Motivo" help="Por qué se concede. Queda en el historial."><input name="fmot" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" maxlength="200" /></app-field>
                </div>
              }
            }

            @if (preview(); as pv) {
              @if ('error' in pv) { <div class="alert err">{{ pv.error }}</div> } @else {
                @for (w of warnings(); track w) { <div class="alert warn">{{ w }}</div> }
                <h2 style="margin-top:1rem">Así quedaría el cronograma</h2>
                <app-schedule-table [obligaciones]="pv.preview" [capital]="p.capital" [capitalizado]="p.capitalizado" [diasGracia]="p.diasGracia" [fechaGracia]="p.fechaGracia" [showStatus]="true" />
              }
            }
            @if (formError()) { <div class="alert err">{{ formError() }}</div> }
            @if (tab() !== 'TASA' || p.modalidad === 'CUOTAS') { @if (tab() !== 'PLAZO' || plazoOk()) { @if ((tab() !== 'GRACIA') || (p.modalidad === 'CUOTAS' && left() > 0)) {
              <div class="actions"><button class="btn primary" [disabled]="busy()" (click)="applyChange(p)">{{ applyLabel() }}</button></div>
            } } }
          </div>
        }

        <div class="card">
          <h2>Pagos de este paquete</h2>
          <div class="table-wrap"><table>
            <thead><tr><th>Fecha de pago</th><th>Concepto</th><th>Medio</th><th class="num">Mora</th><th class="num">Total</th><th>Estado</th>@if (!isClient()) { <th></th> }</tr></thead>
            <tbody>
              @for (x of payments(); track x.id) {
                <tr [class.void]="x.estado === 'ANULADO'">
                  <td class="nw">{{ x.fechaPago | date: 'dd/MM/yyyy' }}</td><td>{{ x.concepto }}</td><td>{{ metodoOf(x) }}@if (x.nroOperacion) { <small class="sub">Op. {{ x.nroOperacion }}</small> }</td>
                  <td class="num">{{ x.montoMora | number: '1.2-2' }}</td><td class="num"><b>{{ x.total | number: '1.2-2' }}</b></td>
                  <td><span class="chip" [class.ok]="x.estado === 'REGISTRADO'" [class.muted]="x.estado === 'ANULADO'">{{ x.estado === 'REGISTRADO' ? 'Válido' : 'Anulado' }}</span>@if (x.motivoAnulacion) { <small class="sub">{{ x.motivoAnulacion }}</small> }</td>
                  @if (!isClient()) { <td class="acts">@if (x.id === lastPaymentId()) {
                    @if (voiding() !== x.id) { <button class="btn sm danger" (click)="voiding.set(x.id!)">Anular</button> }
                    @else { <input class="inl" [ngModel]="voidMotivo()" (ngModelChange)="voidMotivo.set($event)" placeholder="Motivo de la anulación" maxlength="150" aria-label="Motivo de la anulación" /> <button class="btn sm danger" [disabled]="voidMotivo().trim().length < 5 || busy()" (click)="annul(p, x)">Confirmar</button> <button class="btn sm" (click)="voiding.set(null)">Volver</button> }
                  }</td> }
                </tr>
              } @empty { <tr><td [attr.colspan]="isClient() ? 6 : 7" class="empty">Todavía no hay pagos registrados.</td></tr> }
            </tbody>
          </table></div>
        </div>

        <div class="card">
          <h2>Historial de cambios</h2>
          @for (m of mods(); track m.fecha) {
            <div class="mod"><div><b>{{ modLabel[m.tipo] }}</b> <small class="sub inline">{{ m.fecha | date: 'dd/MM/yyyy HH:mm' }} · {{ m.registradoPor }}</small></div><p>{{ m.detalle }}</p><p class="why">Motivo: {{ m.motivo }}</p></div>
          } @empty { <div class="empty">Este paquete no tiene cambios. Está tal como se aceptó.</div> }
        </div>

        <div class="card">
          <h2>Cueros del paquete</h2>
          <div class="table-wrap"><table>
            <thead><tr><th>Producto</th><th class="num">Pies</th><th class="num">Precio por pie</th><th class="num">Subtotal</th></tr></thead>
            <tbody>@for (l of p.lines; track l.productId) { <tr><td>{{ l.nombre }}</td><td class="num">{{ l.pies }}</td><td class="num">S/ {{ l.precioCredito | number: '1.2-2' }}</td><td class="num">S/ {{ l.subtotal | number: '1.2-2' }}</td></tr> }</tbody>
          </table></div>
        </div>
      } @else if (missing()) {
        <div class="card empty">No encontramos este paquete. <a routerLink="/collections">Volver</a></div>
      }
    </div>
  `,
  styles: `
    .meta { color: var(--muted); font-size: .9rem; margin: .6rem 0 0; } .meta b { color: var(--text); } .big { font-size: .85rem; padding: .3rem .9rem; }
    .head-acts { display: flex; gap: .75rem; align-items: center; } .ask { border-color: var(--gold-deep); }
    .breakdown { display: flex; flex-wrap: wrap; gap: .5rem 2rem; margin-top: 1rem; padding: .9rem 1rem; background: var(--bg); border-radius: 8px; font-size: .9rem; color: var(--muted); } .breakdown b { color: var(--text); margin-left: .35rem; font-variant-numeric: tabular-nums; } .breakdown .tot b { color: var(--gold); font-size: 1.05rem; }
    .mod { padding: .8rem 0; border-bottom: 1px solid var(--line); } .mod:last-child { border-bottom: 0; } .mod p { margin: .25rem 0 0; font-size: .88rem; } .mod .why { color: var(--muted); }
    .inline { display: inline; margin-left: .5rem; } tr.void td { color: var(--muted); text-decoration: line-through; text-decoration-color: var(--muted); } tr.void td:nth-child(6), tr.void .sub { text-decoration: none; }
    .inl { width: 200px; padding: .35rem .6rem; font-size: .82rem; }
  `,
})
export class PackageDetail implements OnInit {
  private readonly store = inject(CollectionsStore);
  protected readonly customers = inject(CustomersStore);
  private readonly iam = inject(IamStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly tea = tea; protected readonly code = packageCode; protected readonly metodos = METODOS; protected readonly modLabel = MOD_LABEL;
  protected readonly maxFac = MAX_GRACIA_MESES; protected readonly maxDias = MAX_DIAS_PLAZO;
  protected readonly today = toIso(new Date());
  protected readonly isClient = computed(() => this.iam.role() === 'CLIENTE');
  protected readonly p = signal<Purchase | null>(null);
  protected readonly payments = signal<Payment[]>([]);
  protected readonly missing = signal(false);
  protected readonly flash = signal<string>(history.state?.flash ?? '');
  protected readonly busy = signal(false);
  protected readonly touched = signal(false);
  protected readonly formError = signal('');

  // payment form
  protected readonly payDate = signal(this.today); protected readonly metodo = signal<MetodoPago>('EFECTIVO'); protected readonly nroOp = signal(''); protected readonly nota = signal('');
  protected readonly voiding = signal<number | null>(null); protected readonly voidMotivo = signal('');
  // adjustments
  protected readonly adjustTabs: { key: Tab; label: string }[] = [{ key: 'TASA', label: 'Tasa de interés' }, { key: 'MORA', label: 'Tasa moratoria' }, { key: 'PLAZO', label: 'Días de plazo' }, { key: 'GRACIA', label: 'Plazo de gracia' }];
  protected readonly tab = signal<Tab>('TASA');
  protected readonly motivo = signal('');
  protected readonly rateFrom = signal<number | null>(null); protected readonly ratePct = signal<number | null>(null);
  protected readonly moraPct = signal<number | null>(null); protected readonly plazoDias = signal<number | null>(null);
  protected readonly facFrom = signal<number | null>(null); protected readonly facMeses = signal(1);
  // customer request
  protected readonly reqMeses = signal(1); protected readonly reqMotivo = signal('');
  protected readonly rejectingAsk = signal(false); protected readonly askReject = signal('');

  protected readonly customer = computed(() => this.customers.customers().find((c) => c.id === this.p()?.customerId));
  protected readonly next = computed(() => (this.p() ? nextDue(this.p()!) : undefined));
  protected readonly status = computed(() => (this.p() ? packageStatus(this.p()!, this.today) : 'AL_DIA'));
  protected readonly pies = computed(() => this.p()?.lines.reduce((a, l) => a + l.pies, 0) ?? 0);
  protected readonly pending = computed(() => Math.round((this.p() ? pendingCapital(this.p()!) : 0) * 100) / 100);
  protected readonly paid = computed(() => this.p()?.obligaciones.filter((o) => o.estado === 'PAGADA').length ?? 0);
  protected readonly pendingList = computed(() => this.p()?.obligaciones.filter((o) => o.estado === 'PENDIENTE') ?? []);
  protected readonly left = computed(() => (this.p() ? graceLeft(this.p()!) : 0));
  protected readonly monthsOptions = computed(() => Array.from({ length: this.left() }, (_, i) => i + 1));
  protected readonly plazoOk = computed(() => (this.p() ? canChangePlazo(this.p()!) : false));
  protected readonly mods = computed(() => [...(this.p()?.modificaciones ?? [])].reverse());
  protected readonly lastPaymentId = computed(() => this.payments().filter((x) => x.estado === 'REGISTRADO').sort((a, b) => b.nro - a.nro)[0]?.id);
  protected readonly overdue = computed(() => (this.p() ? hasOverdue(this.p()!, this.today) : false));

  protected readonly sPay = computed(() => (this.next() && this.p() ? settle(this.next()!, this.p()!.temMora, this.payDate() || this.today) : null));
  protected readonly sToday = computed(() => (this.next() && this.p() ? settle(this.next()!, this.p()!.temMora, this.today) : null));
  protected lateDays() { return this.sToday()?.dm ?? 0; }
  protected readonly payErrors = computed(() => (this.p() ? paymentErrors({ payDate: this.payDate(), saleDate: this.p()!.fecha, today: this.today, metodo: this.metodo(), nroOperacion: this.nroOp() }) : []));

  /** Live preview of the change being edited (the motivo is checked only when applying). */
  protected readonly preview = computed<Change | null>(() => {
    const p = this.p(); if (!p || this.isClient()) return null;
    switch (this.tab()) {
      case 'TASA': return this.rateFrom() && this.ratePct() ? changeRate(p, this.rateFrom()!, +this.ratePct()!, 'preview', '') : null;
      case 'MORA': return this.moraPct() ? changeMora(p, +this.moraPct()!, 'preview', '') : null;
      case 'PLAZO': return this.plazoOk() && this.plazoDias() !== null && `${this.plazoDias()}` !== '' ? changePlazo(p, +this.plazoDias()!, 'preview', '') : null;
      case 'GRACIA': return this.facFrom() && this.left() > 0 ? grantGrace(p, this.facFrom()!, this.facMeses(), 'preview', '') : null;
    }
  });
  protected readonly warnings = computed(() => {
    const p = this.p(); if (!p) return [];
    if (this.tab() === 'TASA' && this.ratePct()) return rateChangeWarnings(+this.ratePct()! / 100, p.temMora).filter((w) => w.includes('interés'));
    if (this.tab() === 'MORA' && this.moraPct()) return rateChangeWarnings(p.tem, +this.moraPct()! / 100).filter((w) => w.includes('moratoria'));
    return [];
  });
  protected readonly applyLabel = computed(() => ({ TASA: 'Aplicar nueva tasa', MORA: 'Aplicar nueva mora', PLAZO: 'Aplicar nuevo plazo', GRACIA: 'Aplicar plazo de gracia' })[this.tab()]);

  constructor() {
    effect(() => {
      const p = this.p();
      untracked(() => {
        if (!p) return;
        const f = nextDue(p)?.nro ?? null;
        if (this.rateFrom() === null || !this.pendingList().some((o) => o.nro === this.rateFrom())) this.rateFrom.set(f);
        if (this.facFrom() === null || !this.pendingList().some((o) => o.nro === this.facFrom())) this.facFrom.set(f);
        this.moraPct.set(+(p.temMora * 100).toFixed(4)); this.plazoDias.set(p.diasGracia); this.ratePct.set(null);
        if (this.facMeses() > graceLeft(p)) this.facMeses.set(Math.max(1, graceLeft(p)));
      });
    });
  }

  ngOnInit() { this.load(); }

  private load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.store.getPurchase(id).subscribe({
      next: (p) => {
        if (this.isClient() && p.customerId !== this.iam.session()?.customerId) return this.missing.set(true);
        this.p.set(p);
        if (this.isClient()) this.customers.loadOwn(p.customerId); else this.customers.load();
        this.store.paymentsOf(id).subscribe((x) => this.payments.set(x));
      },
      error: () => this.missing.set(true),
    });
  }
  private done(msg: string) { this.busy.set(false); this.flash.set(msg); this.formError.set(''); this.touched.set(false); this.motivo.set(''); this.reqMotivo.set(''); this.voiding.set(null); this.voidMotivo.set(''); this.rejectingAsk.set(false); this.load(); }
  private by() { return this.iam.session()!.name; }

  protected metodoOf(x: Payment) { return metodoLabel(x.metodo); }
  protected openTab(t: Tab) { this.tab.set(t); this.motivo.set(''); this.formError.set(''); this.touched.set(false); }
  protected grantAsked(meses: number) { this.facMeses.set(Math.min(meses, this.left())); this.openTab('GRACIA'); this.motivo.set('Solicitud del cliente'); }

  protected pay(p: Purchase, ob: NonNullable<ReturnType<typeof nextDue>>) {
    const s = this.sPay(); if (!s || this.payErrors().length) return;
    this.busy.set(true);
    this.store.pay(p, ob, s, { payDate: this.payDate(), metodo: this.metodo(), nroOperacion: this.metodo() === 'EFECTIVO' ? '' : this.nroOp(), nota: this.nota() }, this.by()).subscribe({
      next: () => { this.nroOp.set(''); this.nota.set(''); this.done(`Pago registrado: ${ob.concepto}.`); }, error: () => this.busy.set(false),
    });
  }
  protected annul(p: Purchase, x: Payment) { this.busy.set(true); this.store.voidPayment(p, x, this.voidMotivo(), this.by()).subscribe({ next: () => this.done('Pago anulado. La cuota volvió a quedar pendiente.'), error: () => this.busy.set(false) }); }

  protected applyChange(p: Purchase) {
    this.touched.set(true); this.formError.set('');
    const m = this.motivo(); const by = this.by();
    let c: Change;
    switch (this.tab()) {
      case 'TASA': c = changeRate(p, this.rateFrom() ?? 0, +(this.ratePct() ?? 0), m, by); break;
      case 'MORA': c = changeMora(p, +(this.moraPct() ?? 0), m, by); break;
      case 'PLAZO': c = changePlazo(p, +(this.plazoDias() ?? -1), m, by); break;
      case 'GRACIA': c = grantGrace(p, this.facFrom() ?? 0, this.facMeses(), m, by); break;
    }
    if ('error' in c) return this.formError.set(c.error);
    this.busy.set(true);
    this.store.apply(p, c)!.subscribe({ next: () => this.done('Cambio aplicado y guardado en el historial.'), error: () => this.busy.set(false) });
  }

  protected request(p: Purchase) {
    this.formError.set('');
    const chk = grantGrace(p, nextDue(p)?.nro ?? 0, this.reqMeses(), 'solicitud', 'cliente');
    if ('error' in chk) return this.formError.set(chk.error);
    this.busy.set(true); this.store.requestGrace(p, this.reqMeses(), this.reqMotivo()).subscribe({ next: () => this.done('Solicitud enviada. La tienda te responderá aquí.'), error: () => this.busy.set(false) });
  }
  protected rejectAsk(p: Purchase) { this.busy.set(true); this.store.rejectGrace(p, this.askReject()).subscribe({ next: () => { this.askReject.set(''); this.done('Solicitud rechazada. El cliente verá el motivo.'); }, error: () => this.busy.set(false) }); }
}
