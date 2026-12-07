import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CORE_URL } from '../config/api.config';
import { CompraDetalleItem } from '../models/compra.model';
import { esSinEmpaque } from '../utils/empaque-peso.util';
import { unidadesParaEnvio } from '../utils/tipo-medida.util';
import { CompraProveedorSeleccion } from '../models/compra-proveedor.model';
import {
  Compra,
  CompraEstado,
  CompraResumen,
  RegistrarCompraRequest,
  RegistrarCompraResponse,
  RegistrarPagoCompraPayload,
} from '../models/compra-registro.model';

export interface RegistrarPreCompraPayload {
  proveedor: CompraProveedorSeleccion;
  items: CompraDetalleItem[];
  total: number;
  pesoTotal: number;
  costCenterId?: number | null;
  supplierReceiptPrefix?: string | null;
  supplierReceiptNumber?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ComprasService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_CORE_URL}/api/compras`;

  listar(
    estado: CompraEstado = 'PENDIENTE',
    proveedorTipo?: CompraProveedorSeleccion['tipo']
  ): Observable<Compra[]> {
    let params = new HttpParams().set('estado', estado);
    if (proveedorTipo) {
      params = params.set('proveedorTipo', proveedorTipo);
    }
    return this.http.get<Compra[]>(this.baseUrl, { params });
  }

  getResumen(): Observable<CompraResumen> {
    return this.http.get<CompraResumen>(`${this.baseUrl}/resumen`);
  }

  obtener(id: number): Observable<Compra> {
    return this.http.get<Compra>(`${this.baseUrl}/${id}`);
  }

  listarHistorial(
    proveedorTipo: CompraProveedorSeleccion['tipo'],
    proveedorId: number
  ): Observable<Compra[]> {
    const params = new HttpParams()
      .set('proveedorTipo', proveedorTipo)
      .set('proveedorId', proveedorId);
    return this.http.get<Compra[]>(`${this.baseUrl}/historial`, { params });
  }

  registrarPreCompra(payload: RegistrarPreCompraPayload): Observable<RegistrarCompraResponse> {
    return this.http.post<RegistrarCompraResponse>(
      `${this.baseUrl}/pre-compra`,
      this.toRequest(payload)
    );
  }

  actualizar(id: number, payload: RegistrarPreCompraPayload): Observable<Compra> {
    return this.http.put<Compra>(`${this.baseUrl}/${id}`, this.toRequest(payload));
  }

  asignarProveedorAleatorio(id: number): Observable<Compra> {
    return this.http.post<Compra>(`${this.baseUrl}/${id}/proveedor-aleatorio`, null);
  }

  confirmar(id: number, payload?: RegistrarPreCompraPayload): Observable<RegistrarCompraResponse> {
    const url = `${this.baseUrl}/${id}/confirmar`;
    if (payload) {
      return this.http.post<RegistrarCompraResponse>(url, this.toRequest(payload));
    }
    return this.http.post<RegistrarCompraResponse>(url, null);
  }

  anular(id: number): Observable<RegistrarCompraResponse> {
    return this.http.post<RegistrarCompraResponse>(`${this.baseUrl}/${id}/anular`, null);
  }

  registrarPago(id: number, payload: RegistrarPagoCompraPayload): Observable<RegistrarCompraResponse> {
    return this.http.post<RegistrarCompraResponse>(`${this.baseUrl}/${id}/pagar`, {
      medioCajaId: payload.medioCajaId ?? null,
      fechaElaboracion: payload.fechaElaboracion ?? null,
      paymentTypeId: payload.paymentTypeId ?? null,
      bonoAmbiental: payload.bonoAmbiental ?? 0,
      bonoTransporte: payload.bonoTransporte ?? 0,
      anticipoAplicar: payload.anticipoAplicar ?? null,
    });
  }

  private toRequest(payload: RegistrarPreCompraPayload): RegistrarCompraRequest {
    return {
      proveedor: {
        tipo: payload.proveedor.tipo,
        proveedorId: payload.proveedor.proveedorId,
        sucursalId: payload.proveedor.sucursalId,
      },
      items: payload.items.map((item) => ({
        productoId: item.productoId,
        pesoKg: item.pesoKg,
        empaque: item.empaque,
        unidades: unidadesParaEnvio(item.producto, item.unidades),
        cantidadEmpaques: esSinEmpaque(item.empaque) ? 0 : (item.cantidadEmpaques ?? 1),
      })),
      total: payload.total,
      pesoTotal: payload.pesoTotal,
      costCenterId: payload.costCenterId ?? null,
      supplierReceiptPrefix: payload.supplierReceiptPrefix ?? null,
      supplierReceiptNumber: payload.supplierReceiptNumber ?? null,
    };
  }
}
