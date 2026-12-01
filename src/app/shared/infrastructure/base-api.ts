import { HttpClient } from "@angular/common/http";
import { inject } from "@angular/core";
import { environment } from "../../../environments/environment";

/** Minimal REST client shared by every bounded context. Swap the base URL when the real backend exists. */
export abstract class BaseApi<T extends { id?: number }> {
  protected readonly http = inject(HttpClient);
  private readonly url: string;
  protected constructor(resource: string) { this.url = `${environment.apiBase}/${resource}`; }

  list(params: Record<string, string | number> = {}) { return this.http.get<T[]>(this.url, { params }); }
  get(id: number) { return this.http.get<T>(`${this.url}/${id}`); }
  create(body: Omit<T, "id">) { return this.http.post<T>(this.url, body); }
  update(id: number, body: Partial<T>) { return this.http.patch<T>(`${this.url}/${id}`, body); }
}
