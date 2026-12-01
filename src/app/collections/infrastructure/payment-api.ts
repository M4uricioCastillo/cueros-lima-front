import { Injectable } from '@angular/core';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { Payment } from '../domain/model/payment';

@Injectable({ providedIn: 'root' })
export class PaymentApi extends BaseApi<Payment> { constructor() { super('payments'); } }
