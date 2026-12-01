import { Routes } from '@angular/router';

export const paymentsRoutes: Routes = [
  { path: '', loadComponent: () => import('./views/payment-history').then((m) => m.PaymentHistory), title: 'Historial de pagos | Cueros Lima' },
];
