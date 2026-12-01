import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { IamStore } from '../application/iam.store';
import { landingPath, Role } from '../domain/model/session';

/** Requires a session and, optionally, one of the given roles. */
export const iamGuard = (roles?: Role[]): CanActivateFn => (_route, state) => {
  const store = inject(IamStore);
  const router = inject(Router);
  if (!store.isSignedIn()) return router.createUrlTree(['/iam/sign-in'], { queryParams: state.url === '/' ? {} : { returnUrl: state.url } });
  if (roles && !roles.includes(store.role()!)) return router.createUrlTree([landingPath(store.role()!)]);
  return true;
};

/** Sign-in page: someone already signed in skips it. */
export const guestGuard: CanActivateFn = () => {
  const store = inject(IamStore);
  return store.isSignedIn() ? inject(Router).createUrlTree([landingPath(store.role()!)]) : true;
};
