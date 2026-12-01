import { Routes } from '@angular/router';

export const ordersRoutes: Routes = [
  { path: '', loadComponent: () => import('./views/order-list').then((m) => m.OrderList), title: 'Pedidos | Cueros Lima' },
  { path: 'new', loadComponent: () => import('./views/order-form').then((m) => m.OrderForm), title: 'Nuevo pedido | Cueros Lima' },
  { path: ':id', loadComponent: () => import('./views/order-detail').then((m) => m.OrderDetail), title: 'Pedido | Cueros Lima' },
];
