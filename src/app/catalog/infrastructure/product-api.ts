import { Injectable } from '@angular/core';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { Product } from '../domain/model/product';

@Injectable({ providedIn: 'root' })
export class ProductApi extends BaseApi<Product> { constructor() { super('products'); } }
