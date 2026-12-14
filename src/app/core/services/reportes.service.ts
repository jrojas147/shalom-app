import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CORE_URL } from '../config/api.config';
import { TipoProveedor } from '../models/proveedor.model';
import {
  ReporteAnticipo,
  ReporteCaja,
  ReporteCliente,
  ReporteCompra,
  ReporteCompraEstado,
  ReporteGasto,
  ReporteMovimientoCaja,
  ReporteMovimientoProducto,
  ReportePagoRetribucion,
  ReporteProveedor,
  ReporteRangoFechas,
  ReporteRecicladorHijo,
  ReporteSucursal,
  ReporteStockBodega,
  ReporteVenta,
} from '../models/reporte.model';

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_CORE_URL}/api/reportes`;

  getCompras(rango: ReporteRangoFechas, estado: ReporteCompraEstado | null): Observable<ReporteCompra[]> {
    return this.http.get<ReporteCompra[]>(`${this.baseUrl}/compras`, {
      params: this.comprasParams(rango, estado),
    });
  }

  exportarCompras(rango: ReporteRangoFechas, estado: ReporteCompraEstado | null): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/compras/excel`, {
      params: this.comprasParams(rango, estado),
      responseType: 'blob',
    });
  }

  getRetribuciones(rango: ReporteRangoFechas): Observable<ReportePagoRetribucion[]> {
    return this.http.get<ReportePagoRetribucion[]>(`${this.baseUrl}/retribuciones`, {
      params: this.rangoParams(rango),
    });
  }

  exportarRetribuciones(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/retribuciones/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getVentas(rango: ReporteRangoFechas): Observable<ReporteVenta[]> {
    return this.http.get<ReporteVenta[]>(`${this.baseUrl}/ventas`, {
      params: this.rangoParams(rango),
    });
  }

  exportarVentas(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/ventas/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getClientes(soloActivos: boolean): Observable<ReporteCliente[]> {
    return this.http.get<ReporteCliente[]>(`${this.baseUrl}/clientes`, {
      params: new HttpParams().set('soloActivos', soloActivos),
    });
  }

  exportarClientes(soloActivos: boolean): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/clientes/excel`, {
      params: new HttpParams().set('soloActivos', soloActivos),
      responseType: 'blob',
    });
  }

  getProveedores(tipo: TipoProveedor | null, soloActivos: boolean): Observable<ReporteProveedor[]> {
    return this.http.get<ReporteProveedor[]>(`${this.baseUrl}/proveedores`, {
      params: this.proveedoresParams(tipo, soloActivos),
    });
  }

  exportarProveedores(tipo: TipoProveedor | null, soloActivos: boolean): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/proveedores/excel`, {
      params: this.proveedoresParams(tipo, soloActivos),
      responseType: 'blob',
    });
  }

  getHijosRecicladores(soloActivos: boolean): Observable<ReporteRecicladorHijo[]> {
    return this.http.get<ReporteRecicladorHijo[]>(`${this.baseUrl}/recicladores/hijos`, {
      params: new HttpParams().set('soloActivos', soloActivos),
    });
  }

  getSucursales(soloActivos: boolean): Observable<ReporteSucursal[]> {
    return this.http.get<ReporteSucursal[]>(`${this.baseUrl}/sucursales`, {
      params: new HttpParams().set('soloActivos', soloActivos),
    });
  }

  exportarSucursales(soloActivos: boolean): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/sucursales/excel`, {
      params: new HttpParams().set('soloActivos', soloActivos),
      responseType: 'blob',
    });
  }

  exportarHijosRecicladores(soloActivos: boolean): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/recicladores/hijos/excel`, {
      params: new HttpParams().set('soloActivos', soloActivos),
      responseType: 'blob',
    });
  }

  getCajas(rango: ReporteRangoFechas): Observable<ReporteCaja[]> {
    return this.http.get<ReporteCaja[]>(`${this.baseUrl}/cajas`, {
      params: this.rangoParams(rango),
    });
  }

  exportarCajas(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/cajas/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getMovimientosCaja(rango: ReporteRangoFechas): Observable<ReporteMovimientoCaja[]> {
    return this.http.get<ReporteMovimientoCaja[]>(`${this.baseUrl}/cajas/movimientos`, {
      params: this.rangoParams(rango),
    });
  }

  exportarMovimientosCaja(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/cajas/movimientos/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getGastos(rango: ReporteRangoFechas): Observable<ReporteGasto[]> {
    return this.http.get<ReporteGasto[]>(`${this.baseUrl}/gastos`, {
      params: this.rangoParams(rango),
    });
  }

  exportarGastos(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/gastos/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getAnticipos(
    incluirAplicados: boolean,
    rango?: ReporteRangoFechas | null
  ): Observable<ReporteAnticipo[]> {
    return this.http.get<ReporteAnticipo[]>(`${this.baseUrl}/anticipos`, {
      params: this.anticiposParams(incluirAplicados, rango),
    });
  }

  exportarAnticipos(incluirAplicados: boolean, rango?: ReporteRangoFechas | null): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/anticipos/excel`, {
      params: this.anticiposParams(incluirAplicados, rango),
      responseType: 'blob',
    });
  }

  getMovimientosProductos(rango: ReporteRangoFechas): Observable<ReporteMovimientoProducto[]> {
    return this.http.get<ReporteMovimientoProducto[]>(`${this.baseUrl}/inventario/movimientos-productos`, {
      params: this.rangoParams(rango),
    });
  }

  exportarMovimientosProductos(rango: ReporteRangoFechas): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/inventario/movimientos-productos/excel`, {
      params: this.rangoParams(rango),
      responseType: 'blob',
    });
  }

  getStockBodega(): Observable<ReporteStockBodega[]> {
    return this.http.get<ReporteStockBodega[]>(`${this.baseUrl}/inventario/stock-bodega`);
  }

  exportarStockBodega(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/inventario/stock-bodega/excel`, {
      responseType: 'blob',
    });
  }

  private anticiposParams(incluirAplicados: boolean, rango?: ReporteRangoFechas | null): HttpParams {
    let params = new HttpParams().set('incluirAplicados', incluirAplicados);
    if (rango) {
      params = params.set('desde', rango.desde).set('hasta', rango.hasta);
    }
    return params;
  }

  private rangoParams(rango: ReporteRangoFechas): HttpParams {
    return new HttpParams().set('desde', rango.desde).set('hasta', rango.hasta);
  }

  private comprasParams(rango: ReporteRangoFechas, estado: ReporteCompraEstado | null): HttpParams {
    const params = this.rangoParams(rango);
    return estado ? params.set('estado', estado) : params;
  }

  private proveedoresParams(tipo: TipoProveedor | null, soloActivos: boolean): HttpParams {
    const params = new HttpParams().set('soloActivos', soloActivos);
    return tipo ? params.set('tipo', tipo) : params;
  }
}
