import { Injectable } from '@angular/core';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { Order } from '../domain/model/order';

@Injectable({ providedIn: 'root' })
export class OrderApi extends BaseApi<Order> { constructor() { super('orders'); } }
