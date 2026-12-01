import { Component, computed, ElementRef, inject } from "@angular/core";
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { IamStore } from "../../../iam/application/iam.store";
import { landingPath } from "../../../iam/domain/model/session";

/** Owner: sidebar with the work areas. Customer: a slim top bar with their three places. */
@Component({
  selector: "app-layout",
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#contenido" (click)="focusMain($event)">Saltar al contenido</a>
    @if (isClient()) {
      <header class="top">
        <a [routerLink]="home()" class="brand"><img src="mark-transparent.png" alt="" /><span>Cueros <em>Lima</em></span></a>
        <nav aria-label="Secciones de trabajo">
          @for (n of nav(); track n.path) { <a [routerLink]="n.path" routerLinkActive="on" ariaCurrentWhenActive="page">{{ n.label }}</a> }
        </nav>
        <div class="who"><span>{{ iam.session()?.name }}</span><button class="btn sm" (click)="logout()">Salir</button></div>
      </header>
      <main class="solo" id="contenido" tabindex="-1"><router-outlet /></main>
    } @else {
      <aside>
        <a [routerLink]="home()" class="brand"><img src="mark-transparent.png" alt="" /><span>Cueros <em>Lima</em></span></a>
        <nav aria-label="Secciones de trabajo">
          @for (n of nav(); track n.path) { <a [routerLink]="n.path" routerLinkActive="on" ariaCurrentWhenActive="page">{{ n.label }}</a> }
        </nav>
        <div class="user">
          <b>{{ iam.session()?.name }}</b>
          <small>Administrador del negocio</small>
          <button class="btn sm" (click)="logout()">Salir</button>
        </div>
      </aside>
      <main id="contenido" tabindex="-1"><router-outlet /></main>
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: 238px minmax(0, 1fr); min-height: 100vh; }
    :host(.client) { display: block; }
    main { min-width: 0; }
    .skip { position: fixed; z-index: 10; top: .5rem; left: .5rem; transform: translateY(-180%); padding: .65rem 1rem; background: var(--surface); border-radius: 8px; }
    .skip:focus { transform: none; }
    .brand { display: inline-flex; align-items: center; gap: .7rem; width: fit-content; text-decoration: none; color: var(--cream); font-weight: 700; font-size: 1.08rem; white-space: nowrap; }
    .brand img { height: 40px; width: 40px; object-fit: contain; }
    .brand em { font-style: normal; color: var(--sand); }
    aside, .top { background: var(--espresso); color: var(--cream); }
    nav { display: flex; gap: .35rem; min-width: 0; }
    nav a { color: var(--cream); text-decoration: none; padding: .65rem .8rem; border-radius: 8px; font-weight: 600; font-size: .88rem; }
    nav a:hover { background: #483329; }
    nav a.on { color: var(--espresso); background: var(--sand); }
    aside :focus-visible, .top :focus-visible { outline-color: var(--sand); }
    aside { position: sticky; top: 0; height: 100dvh; overflow-y: auto; display: flex; flex-direction: column; gap: 1.6rem; padding: 1.25rem 1rem; }
    aside nav { flex: 1; flex-direction: column; border-top: 1px solid #634b3c; padding-top: 1rem; }
    .user { display: grid; gap: .25rem; border-top: 1px solid #634b3c; padding-top: 1rem; overflow-wrap: anywhere; }
    .user small, .who { color: #e3cdbc; }
    .user .btn { justify-self: start; margin-top: .4rem; }
    .top { display: flex; align-items: center; gap: 1.25rem; padding: .75rem clamp(1rem, 3vw, 2.5rem); }
    .top nav { flex: 1; flex-wrap: wrap; }
    .who { display: flex; align-items: center; gap: .75rem; font-size: .88rem; overflow-wrap: anywhere; }
    @media (max-width: 850px) {
      :host { display: block; }
      aside, .top { position: static; height: auto; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: .7rem; padding: .65rem .85rem; }
      aside nav, .top nav { grid-row: 2; grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); border-top: 1px solid #634b3c; padding-top: .6rem; }
      nav a { padding: .55rem .65rem; }
      .user { display: flex; align-items: center; gap: .5rem; padding: 0; border: 0; font-size: .8rem; }
      .user small { display: none; }
      .user .btn { margin: 0; }
    }
    @media (max-width: 440px) {
      .user b, .who span { display: none; }
      .brand img { width: 32px; height: 32px; }
    }
  `,
  host: { "[class.client]": "isClient()" },
})
export class Layout {
  protected readonly iam = inject(IamStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);

  protected readonly isClient = computed(() => this.iam.role() === "CLIENTE");
  protected readonly home = computed(() => landingPath(this.iam.role() ?? "ADMIN_TIENDA"));
  protected readonly nav = computed(() =>
    this.isClient()
      ? [
          { path: "/collections", label: "Mi cuenta" },
          { path: "/orders", label: "Mis pedidos" },
          { path: "/payments", label: "Pagos realizados" },
        ]
      : [
          { path: "/dashboard", label: "Resumen" },
          { path: "/orders", label: "Pedidos" },
          { path: "/collections", label: "Cobranza" },
          { path: "/payments", label: "Historial de pagos" },
          { path: "/customers", label: "Clientes" },
          { path: "/catalog", label: "Productos" },
        ],
  );

  protected focusMain(event: Event) {
    event.preventDefault();
    this.host.nativeElement.querySelector('main')?.focus();
  }

  protected logout() { this.iam.signOut(); this.router.navigate(["/"]); }
}
