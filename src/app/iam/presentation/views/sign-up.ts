import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IamStore } from '../../application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { TipoDoc, validateDocument, validEmail, validPhone } from '../../../customers/domain/model/customer';
import { validatePassword, validateUsername } from '../../domain/model/credentials';
import { landingPath } from '../../domain/model/session';

@Component({
  selector: 'app-sign-up',
  imports: [FormsModule, Field, RouterLink],
  template: `
    <div class="wrap">
      <form class="card" (ngSubmit)="submit()" novalidate>
        <a routerLink="/" class="brand" aria-label="Cueros Lima, inicio"><img src="mark-transparent.png" alt="" /><b>CUEROS <em>LIMA</em></b></a>
        <h1>Crea tu cuenta</h1>
        <p class="sub">Con tu cuenta puedes pedir cueros y seguir tus pedidos.</p>

        <h2>Tus datos</h2>
        <div class="two">
          <app-field label="Tipo de documento" help="DNI si compras como persona. RUC si compras con tu negocio. Una misma persona solo puede tener una cuenta, aunque use DNI y RUC.">
            <select name="td" [ngModel]="tipoDoc()" (ngModelChange)="tipoDoc.set($event)"><option>DNI</option><option>RUC</option><option>CE</option></select>
          </app-field>
          <app-field label="N.° de documento" help="DNI: 8 dígitos. RUC: 11 dígitos. Carné de extranjería: 9 a 12 caracteres.">
            <input name="nd" [ngModel]="nroDoc()" (ngModelChange)="nroDoc.set($event)" inputmode="numeric" maxlength="12" autocomplete="off" />
          </app-field>
        </div>
        @if (touched() && errs().doc) { <div class="fe">{{ errs().doc }}</div> }
        <app-field label="Nombres o razón social" help="Como aparece en tu documento. Ej.: Taller de Calzado Rivera.">
          <input name="nm" [ngModel]="nombres()" (ngModelChange)="nombres.set($event)" maxlength="100" autocomplete="name" />
        </app-field>
        @if (touched() && errs().nombres) { <div class="fe">{{ errs().nombres }}</div> }
        <div class="two">
          <app-field label="Celular" help="9 dígitos, empieza con 9. La tienda lo usa para coordinar tu pedido.">
            <input name="tf" [ngModel]="telefono()" (ngModelChange)="telefono.set($event)" inputmode="tel" maxlength="9" autocomplete="tel" />
          </app-field>
          <app-field label="Correo (opcional)" help="Para avisos de tu cuenta.">
            <input name="em" type="email" [ngModel]="email()" (ngModelChange)="email.set($event)" autocomplete="email" />
          </app-field>
        </div>
        @if (touched() && (errs().tel || errs().email)) { <div class="fe">{{ errs().tel || errs().email }}</div> }
        <app-field label="Tipo de negocio" help="Ej.: taller de calzado, marroquinería, tapicería.">
          <input name="tn" [ngModel]="tipoNegocio()" (ngModelChange)="tipoNegocio.set($event)" maxlength="60" />
        </app-field>

        <h2>Tu acceso</h2>
        <app-field label="Usuario" help="Entre 4 y 30 caracteres, sin espacios. Letras, números, punto, guion o guion bajo.">
          <input name="u" [ngModel]="username()" (ngModelChange)="username.set($event)" autocomplete="username" maxlength="30" />
        </app-field>
        @if (touched() && errs().user) { <div class="fe">{{ errs().user }}</div> }
        <div class="two">
          <app-field label="Contraseña" help="Mínimo 8 caracteres con mayúscula, minúscula y número.">
            <input name="p" type="password" [ngModel]="password()" (ngModelChange)="password.set($event)" autocomplete="new-password" />
          </app-field>
          <app-field label="Repite la contraseña" help="Escríbela otra vez para evitar errores.">
            <input name="p2" type="password" [ngModel]="password2()" (ngModelChange)="password2.set($event)" autocomplete="new-password" />
          </app-field>
        </div>
        @if (touched() && (errs().pass || errs().pass2)) { <div class="fe">{{ errs().pass || errs().pass2 }}</div> }

        <label class="check"><input type="checkbox" name="ok" [ngModel]="accepted()" (ngModelChange)="accepted.set($event)" /> <span>Acepto que Cueros Lima use mis datos para atender mis pedidos.</span></label>
        @if (touched() && errs().accept) { <div class="fe">{{ errs().accept }}</div> }

        @if (error()) { <div class="alert err">{{ error() }}</div> }
        <button class="btn primary" [disabled]="loading()">{{ loading() ? 'Creando cuenta…' : 'Crear cuenta' }}</button>
        <p class="alt">¿Ya tienes cuenta? <a routerLink="/iam/sign-in">Ingresar</a></p>
      </form>
    </div>
  `,
  styles: `
    .wrap { min-height: 100vh; display: grid; place-items: center; padding: 1rem; }
    form { width: min(520px, 100%); display: grid; gap: 1rem; margin: 0; padding: clamp(1rem, 6vw, 2rem); }
    .brand { justify-self: center; display: flex; align-items: center; gap: .75rem; text-decoration: none; color: var(--text); }
    .brand img { height: 40px; } .brand b { font-size: 1.1rem; letter-spacing: .14em; font-weight: 700; } .brand em { font-style: normal; color: var(--gold); }
    h1 { margin: 0; text-align: center; font-size: 2.4rem; } .sub { margin: -.6rem 0 0; text-align: center; color: var(--muted); font-size: .9rem; }
    h2 { margin: .5rem 0 -.25rem; font-size: .95rem; color: var(--gold); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; } @media (max-width: 520px) { .two { grid-template-columns: 1fr; } }
    .fe { color: var(--danger); font-size: .8rem; margin-top: -.5rem; }
    .check { display: flex; gap: .6rem; align-items: flex-start; font-size: .85rem; color: var(--muted); cursor: pointer; } .check input { width: auto; margin-top: .2rem; }
    .btn.primary { padding: .75rem; } .alt { margin: 0; text-align: center; color: var(--muted); font-size: .88rem; }
  `,
})
export class SignUp {
  private readonly iam = inject(IamStore);
  private readonly router = inject(Router);
  protected readonly tipoDoc = signal<TipoDoc>('DNI');
  protected readonly nroDoc = signal(''); protected readonly nombres = signal(''); protected readonly telefono = signal('');
  protected readonly email = signal(''); protected readonly tipoNegocio = signal('');
  protected readonly username = signal(''); protected readonly password = signal(''); protected readonly password2 = signal('');
  protected readonly accepted = signal(false);
  protected readonly touched = signal(false);
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  protected readonly errs = computed(() => ({
    doc: validateDocument(this.tipoDoc(), this.nroDoc()),
    nombres: this.nombres().trim().length < 3 ? 'Ingresa tus nombres o la razón social.' : '',
    tel: validPhone(this.telefono()) ? '' : 'El celular tiene 9 dígitos y empieza con 9.',
    email: this.email().trim() && !validEmail(this.email()) ? 'El correo no es válido.' : '',
    user: validateUsername(this.username()),
    pass: validatePassword(this.password()),
    pass2: this.password() !== this.password2() ? 'Las contraseñas no coinciden.' : '',
    accept: this.accepted() ? '' : 'Debes aceptar para crear tu cuenta.',
  }));

  submit() {
    this.touched.set(true); this.error.set('');
    if (Object.values(this.errs()).some(Boolean)) return;
    this.loading.set(true);
    this.iam.signUp({ tipoDoc: this.tipoDoc(), nroDoc: this.nroDoc(), nombres: this.nombres(), telefono: this.telefono(), email: this.email(), tipoNegocio: this.tipoNegocio(), username: this.username(), password: this.password() }).subscribe({
      next: (s) => this.router.navigateByUrl(landingPath(s.role)),
      error: (e) => { this.loading.set(false); this.error.set(e instanceof Error ? e.message : 'No se pudo conectar con el servidor. ¿Está corriendo la API (npm run api)?'); },
    });
  }
}
