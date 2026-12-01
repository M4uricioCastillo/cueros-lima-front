import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

@Component({
  selector: "app-page-not-found",
  imports: [RouterLink],
  template: `<div class="notfound"><h1>No encontramos esa página</h1><p>Revisa la dirección o vuelve al inicio.</p><a class="btn primary" routerLink="/">Ir al inicio</a></div>`,
  styles: `.notfound { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: .75rem; text-align: center; padding: 1rem; } p { margin: 0 0 .5rem; color: var(--muted); }`,
})
export class PageNotFound {}
