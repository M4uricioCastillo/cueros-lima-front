import { Routes } from '@angular/router';
import { Layout } from './shared/presentation/components/layout';
import { iamGuard } from './iam/infrastructure/iam-guard';

const ADMIN = ['ADMIN_TIENDA'] as const;

/** Each bounded context exposes its own routes and is lazy loaded under its own prefix. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./shared/presentation/views/home').then((m) => m.Home), title: 'Cueros Lima | Cueros por pie' },
  { path: 'iam', loadChildren: () => import('./iam/presentation/iam.routes').then((m) => m.iamRoutes) },
  {
    path: '',
    component: Layout,
    canActivate: [iamGuard()],
    children: [
      { path: 'dashboard', canActivate: [iamGuard([...ADMIN])], loadComponent: () => import('./shared/presentation/views/dashboard').then((m) => m.Dashboard), title: 'Resumen | Cueros Lima' },
      { path: 'orders', loadChildren: () => import('./orders/presentation/orders.routes').then((m) => m.ordersRoutes) },
      { path: 'collections', loadChildren: () => import('./collections/presentation/collections.routes').then((m) => m.collectionsRoutes) },
      { path: 'payments', loadChildren: () => import('./collections/presentation/payments.routes').then((m) => m.paymentsRoutes) },
      { path: 'customers', canActivate: [iamGuard([...ADMIN])], loadChildren: () => import('./customers/presentation/customers.routes').then((m) => m.customersRoutes) },
      { path: 'catalog', canActivate: [iamGuard([...ADMIN])], loadChildren: () => import('./catalog/presentation/catalog.routes').then((m) => m.catalogRoutes) },
    ],
  },
  { path: 'home', redirectTo: '', pathMatch: 'full' },
  { path: '**', loadComponent: () => import('./shared/presentation/views/page-not-found').then((m) => m.PageNotFound) },
];
