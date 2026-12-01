import { Routes } from '@angular/router';
import { guestGuard } from '../infrastructure/iam-guard';

export const iamRoutes: Routes = [
  { path: 'sign-in', canActivate: [guestGuard], loadComponent: () => import('./views/sign-in').then((m) => m.SignIn), title: 'Ingresar | Cueros Lima' },
  { path: 'sign-up', canActivate: [guestGuard], loadComponent: () => import('./views/sign-up').then((m) => m.SignUp), title: 'Crear cuenta | Cueros Lima' },
];
