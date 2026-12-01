import { Routes } from '@angular/router';

export const collectionsRoutes: Routes = [
  { path: '', loadComponent: () => import('./views/package-list').then((m) => m.PackageList), title: 'Cobranza | Cueros Lima' },
  { path: ':id', loadComponent: () => import('./views/package-detail').then((m) => m.PackageDetail), title: 'Paquete | Cueros Lima' },
];
