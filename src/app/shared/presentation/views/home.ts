import { Component, computed, inject, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { CatalogStore } from '../../../catalog/application/catalog.store';
import { IamStore } from '../../../iam/application/iam.store';
import { landingPath } from '../../../iam/domain/model/session';

const textureOf = (tipo: string) => {
  const t = tipo.toLowerCase();
  return t.includes('liso') ? 'liso' : t.includes('grabado') ? 'grabado' : t.includes('gamuza') ? 'gamuza' : t.includes('folia') ? 'folia' : t.includes('cabritilla') ? 'cabritilla' : 'otro';
};

@Component({
  selector: 'app-home',
  imports: [RouterLink, DecimalPipe],
  template: `
    <header class="bar">
      <span class="brand"><img src="mark-transparent.png" alt="" /><b>CUEROS <em>LIMA</em></b></span>
      <nav aria-label="Navegación principal">
        @if (iam.isSignedIn()) { <a class="btn sm primary" [routerLink]="target()">Ir a mi panel</a> }
        @else { <a class="link" routerLink="/iam/sign-in">Ingresar</a><a class="btn sm primary" routerLink="/iam/sign-up">Crear cuenta</a> }
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="copy">
          <h1>Cuero por pie para tu taller</h1>
          <p class="lead">Liso, res grabado, gamuza, folia y cabritilla para talleres de calzado, marroquinería y tapicería. Pides lo que necesitas, sin comprar de más.</p>
          <div class="cta">
            @if (iam.isSignedIn()) { <a class="btn primary" [routerLink]="target()">Ir a mi panel</a> }
            @else { <a class="btn primary" routerLink="/iam/sign-up">Crear cuenta y pedir</a><button type="button" class="btn" (click)="showCatalog(catalogHeading)">Ver los cueros</button> }
          </div>
        </div>
        <figure class="hero-image">
          <img src="cuero-editorial.webp" alt="Capas de cuero marrón y gamuza color camel" width="1200" height="800" fetchpriority="high" />
          <figcaption>Imagen referencial</figcaption>
        </figure>
      </section>

      <section id="cueros" class="block">
        <h2 #catalogHeading tabindex="-1">Los cueros que tenemos</h2>
        <p class="sub">Cada pie mide 30 × 30 cm. Pagas solo los pies que te llevas.</p>
        @if (catalog.active().length) {
          <div class="products">
            @for (p of catalog.active(); track p.id) {
              <article class="product">
                <div class="swatch {{ tex(p.tipoCuero) }}" aria-hidden="true"></div>
                <div class="body"><h3>{{ p.nombre }}</h3><p>{{ p.descripcion }}</p><span class="price"><b>S/ {{ p.precioContado | number: '1.2-2' }}</b> por pie</span></div>
              </article>
            }
          </div>
        } @else if (catalog.loaded()) {
          <p class="empty">{{ catalog.failed() ? 'No pudimos cargar el catálogo. Intenta de nuevo en unos minutos.' : 'Pronto publicaremos nuestro catálogo.' }}</p>
        } @else {
          <p class="empty" role="status">Cargando catálogo…</p>
        }
      </section>

      <section class="block how">
        <h2>Cómo pedir</h2>
        <ol>
          <li><b>Crea tu cuenta</b><span>Con tu DNI o tu RUC, en un minuto.</span></li>
          <li><b>Arma tu pedido</b><span>Elige los cueros y cuántos pies necesitas.</span></li>
          <li><b>Te confirmamos</b><span>Revisamos tu pedido y te respondemos en la misma página.</span></li>
        </ol>
        <p class="sizes">Pedidos en tienda: de 3 a 600 pies. Pedidos personalizados: de 500 a 3,000 pies.</p>
      </section>
    </main>

    <footer>
      <b>Cueros Lima</b>
      <span>{{ neg.ciudad }}</span>
      @if (neg.direccion) { <span>{{ neg.direccion }}</span> }
      @if (neg.horario) { <span>{{ neg.horario }}</span> }
      @if (neg.telefono) { <span>Tel. {{ neg.telefono }}</span> }
      @if (neg.whatsapp) { <span>WhatsApp {{ neg.whatsapp }}</span> }
    </footer>
  `,
  styles: `
    :host { display: block; min-height: 100vh; }
    .bar { display: flex; justify-content: space-between; align-items: center; gap: .75rem; flex-wrap: wrap; min-height: 4.8rem; padding: .85rem clamp(1rem, 5vw, 3.5rem); border-bottom: 1px solid var(--line); background: var(--surface); }
    .brand { display: flex; align-items: center; gap: .7rem; } .brand img { height: 36px; }
    .brand b { font-size: .95rem; letter-spacing: .14em; font-weight: 700; } .brand em { font-style: normal; color: var(--gold); }
    .bar nav { display: flex; align-items: center; gap: .9rem; flex-wrap: wrap; } .bar .link { color: var(--text); text-decoration: none; font-weight: 600; font-size: .9rem; } .bar .link:hover { color: var(--gold); }
    main { max-width: 1250px; margin: 0 auto; padding: 0 1.25rem; }

    .hero { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); gap: clamp(1.5rem, 5vw, 4rem); align-items: center; padding: clamp(2.5rem, 8vh, 5rem) 0 clamp(3rem, 8vh, 5rem); }
    h1 { margin: 0 0 1.1rem; font-size: clamp(2.85rem, 6vw, 5.5rem); line-height: .99; font-weight: 400; letter-spacing: -.035em; max-width: 12ch; }
    .lead { margin: 0 0 1.75rem; max-width: 46ch; color: var(--muted); font-size: 1.05rem; line-height: 1.65; }
    .cta { display: flex; gap: .75rem; flex-wrap: wrap; } .cta .btn { padding: .8rem 1.6rem; }

    .hero-image { position: relative; margin: 0; min-width: 0; }
    .hero-image img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 1.25rem; box-shadow: var(--shadow); }
    .hero-image figcaption { position: absolute; bottom: .9rem; right: .9rem; padding: .25rem .55rem; border-radius: .35rem; background: var(--espresso); color: var(--cream); font-size: .72rem; }

    .liso { background: linear-gradient(160deg, #c48a52 0%, #a8693a 60%, #8e5629 100%); }
    .grabado { background: radial-gradient(circle at 30% 30%, rgba(0,0,0,.22) 0 3px, transparent 4px) 0 0 / 14px 14px, radial-gradient(circle at 80% 70%, rgba(255,255,255,.08) 0 3px, transparent 4px) 7px 7px / 14px 14px, #6b3f22; }
    .gamuza { background: radial-gradient(rgba(255,255,255,.12) 0 1px, transparent 1.5px) 0 0 / 5px 5px, radial-gradient(rgba(0,0,0,.14) 0 1px, transparent 1.5px) 2px 3px / 5px 5px, #a68a64; }
    .folia { background: repeating-linear-gradient(100deg, rgba(0,0,0,.05) 0 2px, transparent 2px 9px), linear-gradient(170deg, #dcc7a3, #c3a97c); }
    .cabritilla { background: radial-gradient(rgba(0,0,0,.18) 0 1px, transparent 1.5px) 0 0 / 6px 6px, linear-gradient(160deg, #9a4332, #7a2f22); }
    .otro { background: linear-gradient(160deg, #7a4a2a, #4f2f1a); }

    .block { padding: 3rem 0; border-top: 1px solid var(--line); }
    .block h2 { font: 400 clamp(1.9rem, 4vw, 3rem)/1.1 var(--display); letter-spacing: -.02em; margin-bottom: .35rem; } .sub { margin: 0 0 1.75rem; color: var(--muted); }
    .products { display: grid; gap: 1.1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 225px), 1fr)); }
    .product { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; box-shadow: var(--shadow); display: flex; flex-direction: column; }
    .swatch { height: 112px; } .body { padding: 1rem 1.1rem 1.2rem; display: flex; flex-direction: column; gap: .4rem; flex: 1; }
    .body h3 { margin: 0; font-size: 1rem; } .body p { margin: 0; color: var(--muted); font-size: .88rem; line-height: 1.5; flex: 1; }
    .price { color: var(--muted); font-size: .85rem; } .price b { color: var(--gold); font-size: 1.1rem; }
    .empty { color: var(--muted); }

    .how ol { list-style: none; counter-reset: s; margin: 1.5rem 0 1.5rem; padding: 0; display: grid; gap: 1.5rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 225px), 1fr)); }
    .how li { counter-increment: s; display: grid; gap: .3rem; padding-left: 2.6rem; position: relative; }
    .how li::before { content: counter(s); position: absolute; left: 0; top: 0; width: 1.9rem; height: 1.9rem; border-radius: 50%; border: 1px solid var(--gold-deep); color: var(--gold); display: grid; place-items: center; font-weight: 700; font-size: .85rem; }
    .how li span { color: var(--muted); font-size: .92rem; line-height: 1.55; } .sizes { margin: 0; color: var(--muted); font-size: .9rem; }

    footer { display: flex; flex-wrap: wrap; gap: .4rem 1.75rem; padding: 2rem clamp(1.25rem, 5vw, 3.5rem) 3rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .88rem; } footer b { color: var(--text); } footer { background: var(--surface); }

    @media (max-width: 760px) { .hero { grid-template-columns: 1fr; } .hero-image img { aspect-ratio: 16 / 10; } h1 { max-width: none; } }
  `,
})
export class Home implements OnInit {
  protected readonly iam = inject(IamStore);
  protected readonly catalog = inject(CatalogStore);
  protected readonly neg = environment.negocio;
  protected readonly tex = textureOf;
  protected readonly target = computed(() => (this.iam.role() ? landingPath(this.iam.role()!) : '/iam/sign-in'));
  ngOnInit() { this.catalog.load(); }

  protected showCatalog(heading: HTMLElement) {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
  }
}
