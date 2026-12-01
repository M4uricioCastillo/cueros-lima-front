import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomersStore } from '../../application/customers.store';
import { Customer, DEFAULT_TERMS, normalizeDoc, rateWarnings, validateCustomer } from '../../domain/model/customer';
import { Field } from '../../../shared/presentation/components/field';
import { environment } from '../../../../environments/environment';

type Form = Customer & { temPct: number; temMoraPct: number };
const blank = (): Form => ({ tipoDoc: 'DNI', nroDoc: '', nombres: '', telefono: '', email: '', tipoNegocio: '', ...DEFAULT_TERMS, estado: 'A', origen: 'TIENDA', temPct: 5, temMoraPct: 1 });

@Component({
  selector: 'app-customer-list',
  imports: [FormsModule, DecimalPipe, Field],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1>Clientes</h1><p>Emprendedores y sus condiciones. Cada persona o negocio se registra una sola vez.</p></div>
        <button class="btn primary" (click)="errors.set([]); form.set(blank())">Nuevo cliente</button>
      </div>

      @if (form(); as f) {
        <form class="card" (ngSubmit)="save()">
          <h2>{{ f.id ? 'Editar cliente' : 'Nuevo cliente' }}</h2>
          <div class="grid">
            <app-field label="Tipo de documento" help="DNI (8 dígitos), RUC (11) o carné de extranjería. Un RUC que empieza con 10 contiene el DNI: la misma persona no se puede registrar dos veces."><select name="td" [(ngModel)]="f.tipoDoc"><option>DNI</option><option>RUC</option><option>CE</option></select></app-field>
            <app-field label="N.° de documento" help="Es único: no se acepta un documento que ya tenga otro cliente."><input name="nd" [(ngModel)]="f.nroDoc" required maxlength="12" /></app-field>
            <app-field label="Nombres / razón social" help="Ej.: Taller de Calzado Rivera."><input name="nm" [(ngModel)]="f.nombres" required /></app-field>
            <app-field label="Teléfono" help="9 dígitos, inicia con 9."><input name="tf" [(ngModel)]="f.telefono" maxlength="9" /></app-field>
            <app-field label="Correo" help="Opcional."><input name="em" type="email" [(ngModel)]="f.email" /></app-field>
            <app-field label="Tipo de negocio" help="Ej.: taller de calzado, marroquinería, tapicería."><input name="tn" [(ngModel)]="f.tipoNegocio" /></app-field>
            <app-field label="Límite de crédito (S/)" help="Deuda máxima de capital. 0 significa sin línea asignada: el cliente puede pedir, pero no podrás aceptar hasta darle una."><input name="lc" type="number" min="0" [(ngModel)]="f.limiteCredito" required /></app-field>
            <app-field label="Máx. de cuotas (meses)" help="Número máximo de cuotas que podrá elegir (2 a 60)."><input name="mc" type="number" min="2" max="60" [(ngModel)]="f.maxCuotas" required /></app-field>
            <app-field label="Interés mensual (%)" help="Tasa efectiva mensual por defecto. Solo afecta pedidos nuevos; los paquetes ya aceptados se ajustan desde Cobranza."><input name="te" type="number" step="0.01" min="0.01" [(ngModel)]="f.temPct" required /></app-field>
            <app-field label="Tasa moratoria mensual (%)" help="Tasa por defecto para pedidos nuevos. Siempre menor que el interés mensual. Cada paquete puede tener la suya."><input name="tm" type="number" step="0.01" min="0.01" [(ngModel)]="f.temMoraPct" required /></app-field>
            <app-field label="Día de corte" help="Las compras hasta este día (23:59:59) se pagan el mismo mes."><input name="dc" type="number" min="1" max="30" [(ngModel)]="f.diaCorte" required /></app-field>
            <app-field label="Día de pago" help="Día del mes en que el cliente cancela. Debe ser mayor al día de corte."><input name="dp" type="number" min="1" max="30" [(ngModel)]="f.diaPago" required /></app-field>
          </div>
          @for (w of warnings(f); track w) { <div class="alert warn">{{ w }}</div> }
          @for (m of errors(); track m) { <div class="alert err">{{ m }}</div> }
          <div class="actions"><button class="btn primary">Guardar cliente</button><button type="button" class="btn" (click)="form.set(null)">Cancelar</button></div>
        </form>
      }

      <div class="toolbar"><app-field label="Buscar" help="Por nombre o número de documento."><input name="q" placeholder="Nombre o documento" [ngModel]="query()" (ngModelChange)="query.set($event)" /></app-field></div>
      <div class="card table-wrap">
        <table>
          <thead><tr><th>Cliente</th><th>Documento</th><th class="num">Límite</th><th class="num">Interés</th><th class="num">Mora</th><th class="nw">Corte / Pago</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            @for (c of filtered(); track c.id) {
              <tr>
                <td>{{ c.nombres }}<small class="sub">{{ c.tipoNegocio }}{{ c.origen === 'AUTOREGISTRO' ? ' · se registró solo' : '' }}</small></td><td>{{ c.tipoDoc }} {{ c.nroDoc }}</td>
                <td class="num">@if (c.limiteCredito > 0) { S/ {{ c.limiteCredito | number: '1.2-2' }} } @else { <span class="chip warn">Sin línea</span> }</td><td class="num">{{ c.tem * 100 | number: '1.2-2' }} %</td><td class="num">{{ c.temMora * 100 | number: '1.2-2' }} %</td>
                <td>{{ c.diaCorte }} / {{ c.diaPago }}</td>
                <td><span class="chip" [class.ok]="c.estado === 'A'">{{ c.estado === 'A' ? 'Activo' : 'De baja' }}</span></td>
                <td class="acts"><button class="btn sm" (click)="edit(c)">Editar</button> <button class="btn sm" (click)="store.toggle(c)">{{ c.estado === 'A' ? 'Dar de baja' : 'Reactivar' }}</button></td>
              </tr>
            } @empty { <tr><td colspan="8" class="empty">Aún no hay clientes. Registra el primero con “Nuevo cliente”.</td></tr> }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class CustomerList implements OnInit {
  protected readonly store = inject(CustomersStore);
  protected readonly form = signal<Form | null>(null);
  protected readonly errors = signal<string[]>([]);
  protected readonly blank = blank;
  protected readonly query = signal('');
  protected readonly filtered = computed(() => { const q = this.query().trim().toLowerCase(); return this.store.customers().filter((c) => !q || c.nombres.toLowerCase().includes(q) || c.nroDoc.includes(q)); });

  ngOnInit() { this.store.load(); }
  protected edit(c: Customer) { this.errors.set([]); this.form.set({ ...c, temPct: +(c.tem * 100).toFixed(4), temMoraPct: +(c.temMora * 100).toFixed(4) }); }
  protected warnings(f: Form) { return rateWarnings({ tem: f.temPct / 100, temMora: f.temMoraPct / 100 }, environment.tasaMaxRef); }

  protected save() {
    const { temPct, temMoraPct, ...c } = this.form()!;
    c.nroDoc = normalizeDoc(c.tipoDoc, c.nroDoc);
    const errors = validateCustomer(c, temPct, temMoraPct, this.store.customers());
    if (errors.length) return this.errors.set(errors);
    this.errors.set([]);
    this.store.save({ ...c, email: c.email?.trim() || undefined, nombres: c.nombres.trim(), tem: temPct / 100, temMora: temMoraPct / 100, ...(c.id ? {} : { fechaRegistro: new Date().toISOString() }) }, () => this.form.set(null));
  }
}
