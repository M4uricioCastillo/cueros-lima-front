import { computed, inject, Injectable, signal } from '@angular/core';
import { forkJoin, Observable, switchMap, tap } from 'rxjs';
import { Customer, DEFAULT_TERMS, findDuplicate, TipoDoc, normalizeDoc } from '../../customers/domain/model/customer';
import { CustomerApi } from '../../customers/infrastructure/customer-api';
import { Session } from '../domain/model/session';
import { normalizeUsername } from '../domain/model/credentials';
import { IamApi } from '../infrastructure/iam-api';

const KEY = 'cueros-lima.session';

export interface SignUpData {
  tipoDoc: TipoDoc; nroDoc: string; nombres: string; telefono: string; email: string; tipoNegocio: string;
  username: string; password: string;
}

@Injectable({ providedIn: 'root' })
export class IamStore {
  private readonly api = inject(IamApi);
  private readonly customersApi = inject(CustomerApi);
  readonly session = signal<Session | null>(this.restore());
  readonly isSignedIn = computed(() => !!this.session());
  readonly role = computed(() => this.session()?.role);

  signIn(username: string, password: string) {
    return this.api.signIn(normalizeUsername(username), password).pipe(tap((s) => this.start(s)));
  }

  /**
   * Self-registration. One person = one customer: the document (DNI, or RUC 10 that embeds the DNI) must be new.
   * A customer the store registered earlier can claim access only if the phone matches the one on file.
   * The real backend must enforce these same rules (unique constraints), this is the mock version.
   */
  signUp(d: SignUpData): Observable<Session> {
    const username = normalizeUsername(d.username);
    return forkJoin({ taken: this.api.usernameTaken(username), customers: this.customersApi.list() }).pipe(
      switchMap(({ taken, customers }) => {
        if (taken) throw new Error('Ese usuario ya está en uso. Elige otro.');
        const dup = findDuplicate(customers, d.tipoDoc, d.nroDoc);
        const user = (customerId: number) => this.api.createUser({ username, password: d.password, name: d.nombres.trim(), role: 'CLIENTE', customerId, email: d.email.trim() || undefined } as never);
        if (!dup) {
          const c: Omit<Customer, 'id'> = {
            tipoDoc: d.tipoDoc, nroDoc: normalizeDoc(d.tipoDoc, d.nroDoc), nombres: d.nombres.trim(), telefono: d.telefono.trim(), email: d.email.trim() || undefined,
            tipoNegocio: d.tipoNegocio.trim(), ...DEFAULT_TERMS, estado: 'A', origen: 'AUTOREGISTRO', fechaRegistro: new Date().toISOString(),
          };
          return this.customersApi.create(c).pipe(switchMap((created) => user(created.id!)));
        }
        return this.api.hasAccount(dup.id!).pipe(
          switchMap((has) => {
            if (has) throw new Error('Ya existe una cuenta con este documento. Ingresa con tu usuario o pide ayuda a la tienda.');
            if (dup.estado !== 'A') throw new Error('Este documento está dado de baja. Comunícate con la tienda.');
            if (!dup.telefono || dup.telefono !== d.telefono.trim()) throw new Error('Este documento ya está registrado en la tienda. Para activar tu acceso, comunícate con Cueros Lima.');
            return this.customersApi.update(dup.id!, d.email.trim() && !dup.email ? { email: d.email.trim() } : {}).pipe(switchMap(() => user(dup.id!)));
          }),
        );
      }),
      tap((s) => this.start(s)),
    );
  }

  signOut() { this.session.set(null); sessionStorage.removeItem(KEY); }

  private start(s: Session) { this.session.set(s); sessionStorage.setItem(KEY, JSON.stringify(s)); }

  private restore(): Session | null {
    try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  }
}
