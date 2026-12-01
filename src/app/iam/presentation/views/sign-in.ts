import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IamStore } from '../../application/iam.store';
import { Field } from '../../../shared/presentation/components/field';
import { landingPath } from '../../domain/model/session';

@Component({
  selector: 'app-sign-in',
  imports: [FormsModule, Field, RouterLink],
  template: `
    <div class="wrap auth-wrap">
      <form class="card" (ngSubmit)="submit()">
        <a routerLink="/" class="brand" aria-label="Cueros Lima, inicio"><img src="mark-transparent.png" alt="" /><b>CUEROS <em>LIMA</em></b></a>
        <h1>Bienvenido</h1>
        <p class="sub">Ingresa para ver tus pedidos y tu cuenta.</p>
        <app-field label="Usuario" help="Entre 4 y 30 caracteres, sin espacios.">
          <input name="u" [(ngModel)]="username" autocomplete="username" required minlength="4" maxlength="30" />
        </app-field>
        <app-field label="Contraseña" help="Mínimo 8 caracteres con mayúscula, minúscula y número.">
          <input name="p" type="password" [(ngModel)]="password" autocomplete="current-password" required minlength="8" />
        </app-field>
        @if (error()) { <div class="alert err">{{ error() }}</div> }
        <button class="btn primary" [disabled]="loading()">{{ loading() ? 'Ingresando…' : 'Ingresar' }}</button>
        <p class="alt">¿Aún no tienes cuenta? <a routerLink="/iam/sign-up">Crear cuenta</a></p>
      </form>
    </div>
  `,
  styles: `
    .wrap { min-height: 100vh; display: grid; place-items: center; padding: 1rem; }
    form { width: min(380px, 100%); display: grid; gap: 1.1rem; margin: 0; padding: clamp(1rem, 6vw, 2rem); }
    .brand { justify-self: center; display: flex; align-items: center; gap: .75rem; text-decoration: none; color: var(--text); margin-bottom: .5rem; }
    .brand img { height: 44px; } .brand b { font-size: 1.15rem; letter-spacing: .14em; font-weight: 700; } .brand em { font-style: normal; color: var(--gold); }
    h1 { margin: 0; text-align: center; font-size: 2.5rem; } .sub { margin: -.6rem 0 .25rem; text-align: center; color: var(--muted); font-size: .9rem; }
    .btn.primary { padding: .75rem; margin-top: .25rem; } .alt { margin: 0; text-align: center; color: var(--muted); font-size: .88rem; }
  `,
})
export class SignIn {
  private readonly iam = inject(IamStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected username = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  submit() {
    this.error.set(''); this.loading.set(true);
    this.iam.signIn(this.username.trim(), this.password).subscribe({
      next: (s) => {
        const back = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(back ?? landingPath(s.role));
      },
      error: (e) => { this.loading.set(false); this.error.set(e instanceof Error ? e.message : 'No se pudo conectar con el servidor. ¿Está corriendo la API (npm run api)?'); },
    });
  }
}
