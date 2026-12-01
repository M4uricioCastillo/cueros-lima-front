import { Routes } from '@angular/router';

export const customersRoutes: Routes = [
  { path: '', loadComponent: () => import('./views/customer-list').then((m) => m.CustomerList), title: 'Clientes | Cueros Lima' },
];
