import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Customer } from '../../customers/domain/model/customer';
import { Session } from '../domain/model/session';

export interface UserRecord extends Session { password: string; email?: string }

@Injectable({ providedIn: 'root' })
export class IamApi {
  private readonly http = inject(HttpClient);
  private readonly users = `${environment.apiBase}/users`;

  /** Mock auth against json-server. Replace with POST /auth/sign-in (JWT) when the backend exists. */
  signIn(username: string, password: string): Observable<Session> {
    return this.http.get<UserRecord[]>(this.users, { params: { username, password } }).pipe(
      map((users) => {
        if (!users.length) throw new Error('Usuario o contraseña incorrectos.');
        const { password: _omit, email: _e, ...session } = users[0];
        return session as Session;
      }),
      switchMap((s) =>
        s.role !== 'CLIENTE' || !s.customerId
          ? of(s)
          : this.http.get<Customer>(`${environment.apiBase}/customers/${s.customerId}`).pipe(
              map((c) => {
                if (c.estado !== 'A') throw new Error('Tu cuenta está dada de baja. Comunícate con la tienda.');
                return s;
              }),
            ),
      ),
    );
  }

  usernameTaken(username: string) { return this.http.get<UserRecord[]>(this.users, { params: { username } }).pipe(map((u) => u.length > 0)); }
  hasAccount(customerId: number) { return this.http.get<UserRecord[]>(this.users, { params: { customerId } }).pipe(map((u) => u.length > 0)); }
  createUser(u: Omit<UserRecord, 'id'>): Observable<Session> {
    return this.http.post<UserRecord>(this.users, u).pipe(map(({ password: _p, email: _e, ...s }) => s as Session));
  }
}
