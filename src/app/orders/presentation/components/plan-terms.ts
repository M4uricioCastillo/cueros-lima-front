import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Field } from '../../../shared/presentation/components/field';
import { Modalidad } from '../../../credit/domain/model/purchase';
import { Customer } from '../../../customers/domain/model/customer';
import { Terms } from '../../domain/model/terms';

/** The conditions the owner can negotiate for one sale: date, cuotas, interest rate, late rate and "días de plazo". */
@Component({
  selector: 'app-plan-terms',
  imports: [FormsModule, Field],
  template: `
    <div class="grid">
      <app-field label="Fecha y hora de la venta" help="No puede ser futura. Define si la venta entra antes o después del día de corte.">
        <input name="tf" type="datetime-local" [ngModel]="terms().fecha" (ngModelChange)="set({ fecha: $event })" />
      </app-field>
      @if (modalidad() === 'CUOTAS') {
        <app-field label="N.° de cuotas" [help]="'Meses de financiamiento. Máximo pactado con el cliente: ' + customer().maxCuotas + '.'">
          <input name="tc" type="number" min="2" [max]="customer().maxCuotas" [ngModel]="terms().nroCuotas" (ngModelChange)="set({ nroCuotas: $event })" />
        </app-field>
      }
      @if (modalidad() === 'CUOTAS') {
        <app-field label="Plazo de gracia" help="Meses en que el cliente no paga cuota. La deuda sigue generando interés: se suma al saldo y las cuotas se recalculan. De 0 a 3 meses.">
          <select name="tg" [ngModel]="terms().graciaMeses" (ngModelChange)="set({ graciaMeses: +$event })">
            <option [ngValue]="0">Sin gracia</option><option [ngValue]="1">1 mes</option><option [ngValue]="2">2 meses</option><option [ngValue]="3">3 meses</option>
          </select>
        </app-field>
      }
      <app-field label="Interés mensual (%)" help="Tasa efectiva mensual de esta venta. Entre 0.01 % y 20 %. Parte de la pactada con el cliente, pero puedes cambiarla para este pedido.">
        <input name="tt" type="number" step="0.01" min="0.01" [ngModel]="terms().temPct" (ngModelChange)="set({ temPct: $event })" />
      </app-field>
      <app-field label="Tasa moratoria mensual (%)" help="Se cobra sobre la cuota por los días de atraso. Siempre menor que el interés mensual.">
        <input name="tm" type="number" step="0.01" min="0.01" [ngModel]="terms().moraPct" (ngModelChange)="set({ moraPct: $event })" />
      </app-field>
      <app-field label="Días de plazo" [help]="'Días entre la venta y el primer vencimiento, con interés capitalizado. Automático según el corte: ' + autoDias() + ' días. Máximo 90.'">
        <input name="td" type="number" min="0" max="90" [ngModel]="terms().dias ?? autoDias()" (ngModelChange)="set({ dias: $event === null || $event === '' ? null : $event })" />
      </app-field>
    </div>
    @if (terms().dias !== null) { <button type="button" class="btn sm" style="margin-top:.75rem" (click)="set({ dias: null })">Volver al plazo automático ({{ autoDias() }} días)</button> }
  `,
})
export class PlanTerms {
  readonly customer = input.required<Customer>();
  readonly modalidad = input.required<Modalidad>();
  readonly autoDias = input(0);
  readonly terms = model.required<Terms>();
  protected readonly maxCuotas = computed(() => this.customer().maxCuotas);
  protected set(patch: Partial<Terms>) { this.terms.update((t) => ({ ...t, ...patch })); }
}
