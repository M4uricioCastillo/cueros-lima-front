import { Routes } from '@angular/router';

export const catalogRoutes: Routes = [
  { path: '', loadComponent: () => import('./views/product-list').then((m) => m.ProductList), title: 'Productos | Cueros Lima' },
];
