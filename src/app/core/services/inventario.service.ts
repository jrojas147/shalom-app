import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CORE_URL } from '../config/api.config';
import {
  AjusteInventario,
  ExistenciaProducto,
  InventarioConsolidadoSui,
  InventarioEntrada,
  InventarioProductoVendido,
  InventarioResumenSui,
  RegistrarAjusteInventario,
} from '../models/inventario.model';

@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_CORE_URL}/api/inventario`;

  getResumen(): Observable<ExistenciaProducto[]> {
    return this.http.get<ExistenciaProducto[]>(`${this.baseUrl}/resumen`);
  }

  getResumenPorSui(): Observable<InventarioResumenSui[]> {
    return this.http.get<InventarioResumenSui[]>(`${this.baseUrl}/resumen-sui`);
  }

  getConsolidadoSui(): Observable<InventarioConsolidadoSui> {
    return this.http.get<InventarioConsolidadoSui>(`${this.baseUrl}/consolidado-sui`);
  }

  exportarConsolidadoProductos(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/consolidado-sui/excel`, { responseType: 'blob' });
  }

  getResumenVendidosSemana(): Observable<InventarioProductoVendido[]> {
    return this.http.get<InventarioProductoVendido[]>(`${this.baseUrl}/resumen-vendidos-semana`);
  }

  getAll(): Observable<InventarioEntrada[]> {
    return this.http.get<InventarioEntrada[]>(this.baseUrl);
  }

  getById(id: number): Observable<InventarioEntrada> {
    return this.http.get<InventarioEntrada>(`${this.baseUrl}/${id}`);
  }

  getByProducto(productoId: number): Observable<InventarioEntrada[]> {
    return this.http.get<InventarioEntrada[]>(`${this.baseUrl}/productos/${productoId}`);
  }

  getExistenciaProducto(productoId: number): Observable<ExistenciaProducto> {
    return this.http.get<ExistenciaProducto>(`${this.baseUrl}/productos/${productoId}/existencia`);
  }

  getAjustes(productoId: number): Observable<AjusteInventario[]> {
    return this.http.get<AjusteInventario[]>(`${this.baseUrl}/ajustes`, {
      params: { productoId },
    });
  }

  registrarAjuste(payload: RegistrarAjusteInventario): Observable<AjusteInventario> {
    return this.http.post<AjusteInventario>(`${this.baseUrl}/ajustes`, payload);
  }
}
