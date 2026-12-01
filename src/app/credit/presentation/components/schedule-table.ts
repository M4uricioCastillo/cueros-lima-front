import { Component, computed, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { tea, toIso } from '../../domain/model/credit-math';
import { Obligation } from '../../domain/model/purchase';

interface Row { kind: 'grace' | 'cuota'; label: string; vence: string; saldoInicial: number; interes: number; cuota: number; amort: number; saldoFinal: number; tem: number; estado?: Obligation['estado']; changed: boolean; note?: string }

/**
 * Cronograma de pagos. Same layout as a classroom French schedule: TEA / TEM of every period,
 * grace periods ("T": total grace, interest capitalized, no cuota) and rows tinted when the rate changed.
 */
@Component({
  selector: 'app-schedule-table',
  imports: [DatePipe, DecimalPipe],
  template: `
    <div class="table-wrap">
      <table class="sched">
        <thead><tr>
          <th>N.°</th><th>Vence</th><th class="num">TEA</th><th class="num">TEM</th><th class="num">Saldo inicial</th><th class="num">Interés</th><th class="num">Cuota</th><th class="num">Amortización</th><th class="num">Saldo final</th>@if (showStatus()) { <th>Estado</th> }
        </tr></thead>
        <tbody>
          @for (r of rows(); track $index) {
            <tr [class.grace]="r.kind === 'grace'" [class.chg]="r.changed">
              <td class="nw">{{ r.label }}@if (r.note) { <small class="note">{{ r.note }}</small> }</td>
              <td class="nw">{{ r.vence | date: 'dd/MM/yyyy' }}</td>
              <td class="num">{{ tea(r.tem) * 100 | number: '1.4-4' }} %</td><td class="num">{{ r.tem * 100 | number: '1.4-4' }} %</td>
              <td class="num">{{ r.saldoInicial | number: '1.2-2' }}</td><td class="num">{{ r.interes | number: '1.2-2' }}</td>
              <td class="num">{{ r.cuota | number: '1.2-2' }}</td><td class="num">{{ r.amort | number: '1.2-2' }}</td><td class="num">{{ r.saldoFinal | number: '1.2-2' }}</td>
              @if (showStatus()) {
                <td>@if (r.estado) { <span class="chip" [class.ok]="r.estado === 'PAGADA'" [class.bad]="r.estado === 'PENDIENTE' && r.vence < today" [class.warn]="r.estado === 'PENDIENTE' && r.vence >= today">{{ r.estado === 'PAGADA' ? 'Pagada' : r.vence < today ? 'Vencida' : 'Pendiente' }}</span> }</td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (anyChange()) { <p class="legend"><i class="sw"></i> Filas con una tasa distinta a la inicial.</p> }
  `,
  styles: `
    .sched { font-size: .8rem; } .sched td, .sched th { padding: .5rem .45rem; } .sched th { font-size: .68rem; letter-spacing: .02em; }
    tr.grace td { color: var(--muted); font-style: italic; }
    tr.chg td { background: rgba(227, 179, 90, .09); }
    .note { display: block; font-style: normal; color: var(--gold); font-size: .7rem; font-weight: 600; }
    .legend { margin: .6rem 0 0; color: var(--muted); font-size: .8rem; display: flex; align-items: center; gap: .5rem; }
    .sw { width: 14px; height: 14px; border-radius: 3px; background: rgba(227, 179, 90, .25); border: 1px solid var(--gold-deep); display: inline-block; }
  `,
})
export class ScheduleTable {
  /** Obligations of the package or of a simulated plan. */
  readonly obligaciones = input.required<Obligation[]>();
  /** Sale: initial grace ("plazo") row, shown when there is capitalization before cuota 1. */
  readonly capital = input(0);
  readonly capitalizado = input(0);
  readonly diasGracia = input(0);
  readonly fechaGracia = input('');
  readonly showStatus = input(false);
  protected readonly today = toIso(new Date());
  protected readonly tea = tea;

  protected readonly rows = computed<Row[]>(() => {
    const obs = this.obligaciones();
    const base = obs[0]?.tem;
    const out: Row[] = [];
    if (this.capitalizado() > this.capital() && obs.length > 1) {
      out.push({ kind: 'grace', label: `Plazo inicial · ${this.diasGracia()} días (T)`, vence: this.fechaGracia(), saldoInicial: this.capital(), interes: Math.round((this.capitalizado() - this.capital()) * 100) / 100, cuota: 0, amort: 0, saldoFinal: this.capitalizado(), tem: base ?? 0, changed: false });
    }
    obs.forEach((o) => {
      if (o.graciaMeses) {
        out.push({ kind: 'grace', label: `Gracia · ${o.graciaMeses} ${o.graciaMeses === 1 ? 'mes' : 'meses'} (T)`, vence: o.vence, saldoInicial: Math.round((o.saldoInicial - (o.interesCapitalizado ?? 0)) * 100) / 100, interes: o.interesCapitalizado ?? 0, cuota: 0, amort: 0, saldoFinal: o.saldoInicial, tem: o.tem, changed: o.tem !== base });
      }
      out.push({ kind: 'cuota', label: String(o.nro), vence: o.vence, saldoInicial: o.saldoInicial, interes: o.interes, cuota: o.total, amort: o.capital, saldoFinal: o.saldoFinal, tem: o.tem, estado: o.estado, changed: o.tem !== base });
    });
    return out;
  });
  protected readonly anyChange = computed(() => this.rows().some((r) => r.changed));
}
