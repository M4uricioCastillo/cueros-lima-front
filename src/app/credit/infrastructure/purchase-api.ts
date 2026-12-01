import { Injectable } from '@angular/core';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { Purchase } from '../domain/model/purchase';

@Injectable({ providedIn: 'root' })
export class PurchaseApi extends BaseApi<Purchase> { constructor() { super('purchases'); } }
