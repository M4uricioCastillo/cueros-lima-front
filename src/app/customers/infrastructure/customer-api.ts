import { Injectable } from '@angular/core';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { Customer } from '../domain/model/customer';

@Injectable({ providedIn: 'root' })
export class CustomerApi extends BaseApi<Customer> { constructor() { super('customers'); } }
