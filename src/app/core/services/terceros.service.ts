import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CORE_URL } from '../config/api.config';
import { Tercero, TerceroRequest, TipoTercero, TipoTerceroRequest } from '../models/tercero.model';

@Injectable({ providedIn: 'root' })
export class TercerosService {
  private readonly http = inject(HttpClient);
  private readonly tiposUrl = `${API_CORE_URL}/api/parametrizacion/tipos-tercero`;
  private readonly tercerosUrl = `${API_CORE_URL}/api/parametrizacion/terceros`;

  getTipos(soloActivos = false): Observable<TipoTercero[]> {
    const params = new HttpParams().set('soloActivos', String(soloActivos));
    return this.http.get<TipoTercero[]>(this.tiposUrl, { params });
  }

  createTipo(request: TipoTerceroRequest): Observable<TipoTercero> {
    return this.http.post<TipoTercero>(this.tiposUrl, request);
  }

  updateTipo(id: number, request: TipoTerceroRequest): Observable<TipoTercero> {
    return this.http.put<TipoTercero>(`${this.tiposUrl}/${id}`, request);
  }

  deleteTipo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.tiposUrl}/${id}`);
  }

  getAll(soloActivos = false): Observable<Tercero[]> {
    const params = new HttpParams().set('soloActivos', String(soloActivos));
    return this.http.get<Tercero[]>(this.tercerosUrl, { params });
  }

  create(request: TerceroRequest): Observable<Tercero> {
    return this.http.post<Tercero>(this.tercerosUrl, request);
  }

  update(id: number, request: TerceroRequest): Observable<Tercero> {
    return this.http.put<Tercero>(`${this.tercerosUrl}/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.tercerosUrl}/${id}`);
  }
}
