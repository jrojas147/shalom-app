import { MetodoPagoPreferido, TipoCliente } from './cliente.model';
import { TipoProveedor } from './proveedor.model';

export type ReporteCompraEstado = 'PENDIENTE' | 'CONFIRMADA' | 'CANCELADA';
export type ReporteCompraEstadoPago = 'PENDIENTE' | 'PAGADO';

export interface ReporteLinea {
  productoId: number;
  productoCodigo: string | null;
  productoNombre: string;
  pesoKg: number;
  unidades: number | null;
  empaque: string | null;
  cantidadEmpaques: number | null;
  precioUnitario: number;
  subtotal: number;
}

export interface ReporteCompra {
  id: number;
  numeroFactura: string;
  createdAt: string;
  confirmedAt: string | null;
  estado: ReporteCompraEstado;
  estadoPago: ReporteCompraEstadoPago;
  proveedorTipo: TipoProveedor;
  proveedorDocumento: string | null;
  proveedorNombre: string;
  sucursalNombre: string | null;
  pesoTotal: number;
  total: number;
  usuarioRegistro: string | null;
  detalle: ReporteLinea[];
}

export interface ReportePagoRetribucion {
  compraId: number;
  numeroFactura: string;
  fechaPago: string;
  proveedorTipo: TipoProveedor;
  proveedorDocumento: string | null;
  proveedorNombre: string;
  sucursalNombre: string | null;
  total: number;
  bonoAmbiental: number;
  bonoTransporte: number;
  anticipoAplicado: number;
  pagadoCaja: number;
  medioNombre: string | null;
  usuarioRegistro: string | null;
}

export interface ReporteVenta {
  id: number;
  numeroFactura: string;
  createdAt: string;
  clienteDocumento: string | null;
  clienteNombre: string;
  pagoCredito: boolean;
  pesoTotal: number;
  total: number;
  porcentajeIva: number;
  valorIva: number;
  anticipoAplicado: number;
  saldoPendiente: number;
  fechaProyectadaPago: string | null;
  usuarioRegistro: string | null;
  detalle: ReporteLinea[];
}

export interface ReporteCliente {
  id: number;
  tipoCliente: TipoCliente;
  tipoDocumento: string;
  documento: string;
  nombre: string;
  telefonoCelular: string | null;
  telefonoFijo: string | null;
  email: string | null;
  direccion: string | null;
  municipio: string | null;
  departamento: string | null;
  metodoPagoPreferido: MetodoPagoPreferido | null;
  activo: boolean;
  createdAt: string;
}

export interface ReporteProveedor {
  id: number;
  tipo: TipoProveedor;
  tipoDocumento: string | null;
  documento: string | null;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  municipio: string | null;
  departamento: string | null;
  activo: boolean;
  createdAt: string;
}

export interface ReporteSucursal {
  sucursalId: number;
  idSucursal: number;
  nombre: string;
  nit: string;
  numApartamentos: number;
  email: string | null;
  departamento: string;
  municipio: string;
  direccion: string;
  banco: string | null;
  numeroCuenta: string | null;
  tipoCuenta: string | null;
  cuentaContable: string | null;
  fechaAlta: string;
  activo: boolean;
  administradorNombre: string | null;
  administradorDocumento: string | null;
  administradorTelefono: string | null;
  recicladorId: number | null;
  proveedorNombre: string | null;
  proveedorTipoDocumento: string | null;
  proveedorDocumento: string | null;
  proveedorTelefono: string | null;
  proveedorEmail: string | null;
  proveedorActivo: boolean;
  fechaInicio: string | null;
  asociacionActiva: boolean;
}

export interface ReporteRecicladorHijo {
  id: number;
  recicladorId: number;
  recicladorTipoDocumento: string | null;
  recicladorDocumento: string | null;
  recicladorNombre: string;
  recicladorActivo: boolean;
  documento: string;
  sexo: string | null;
  nombre: string;
  fechaNacimiento: string | null;
  activo: boolean;
}

export type ReporteCajaEstado = 'ABIERTA' | 'CERRADA';
export type ReporteCajaMovimientoTipo = 'INGRESO' | 'EGRESO';
export type ReporteCajaConcepto =
  | 'APERTURA'
  | 'VENTA'
  | 'COMPRA'
  | 'PAGO_PROVEEDOR'
  | 'AJUSTE'
  | 'CIERRE'
  | 'ABONO_CAJA'
  | 'GASTO'
  | 'ANTICIPO_PROVEEDOR'
  | 'ANTICIPO_CLIENTE';

export interface ReporteCajaMovimiento {
  id: number;
  createdAt: string;
  tipo: ReporteCajaMovimientoTipo;
  concepto: ReporteCajaConcepto;
  monto: number;
  medioCajaNombre: string | null;
  tipoAbonoNombre: string | null;
  referenciaTipo: string | null;
  referenciaId: number | null;
  usuarioRegistro: string | null;
  observacion: string | null;
}

export interface ReporteMovimientoCaja {
  id: number;
  cajaId: number;
  cajaOpenedAt: string | null;
  cajaClosedAt: string | null;
  cajaEstado: ReporteCajaEstado | null;
  createdAt: string;
  tipo: ReporteCajaMovimientoTipo;
  concepto: ReporteCajaConcepto;
  monto: number;
  terceroIdentificacion: string | null;
  terceroNombre: string | null;
  medioCajaNombre: string | null;
  tipoAbonoNombre: string | null;
  referenciaTipo: string | null;
  referenciaId: number | null;
  usuarioRegistro: string | null;
  observacion: string | null;
}

export type ReporteAnticipoTipo = 'PROVEEDOR' | 'CLIENTE';
export type ReporteAnticipoEstado = 'PENDIENTE' | 'APLICADO';

export interface ReporteAnticipo {
  id: number;
  tipo: ReporteAnticipoTipo;
  cajaId: number;
  createdAt: string;
  terceroNombre: string | null;
  terceroDocumento: string | null;
  medioCajaNombre: string | null;
  monto: number;
  montoAplicado: number;
  saldoPendiente: number;
  estado: ReporteAnticipoEstado;
  usuarioRegistro: string | null;
  observacion: string | null;
}

export interface ReporteGasto {
  id: number;
  cajaId: number;
  createdAt: string;
  tipoGastoNombre: string | null;
  terceroIdentificacion: string | null;
  terceroNombre: string | null;
  medioCajaNombre: string | null;
  monto: number;
  usuarioRegistro: string | null;
  observacion: string | null;
}

export interface ReporteMovimientoProducto {
  id: number;
  createdAt: string;
  codigoOrigen: string | null;
  productoOrigen: string;
  codigoDestino: string | null;
  productoDestino: string;
  cantidadKg: number;
  sucursalNombre: string | null;
  usuarioRegistro: string | null;
  observacion: string | null;
}

export interface ReporteStockBodega {
  productoId: number;
  codigoProducto: string | null;
  nombreProducto: string;
  codigoSui: string | null;
  nombreSui: string | null;
  stockKg: number;
  unidades: number | null;
}

export interface ReporteCaja {
  id: number;
  openedAt: string;
  closedAt: string | null;
  estado: ReporteCajaEstado;
  usuarioApertura: string | null;
  usuarioCierre: string | null;
  saldoInicial: number;
  totalIngresos: number;
  totalEgresos: number;
  totalVentas: number;
  totalPagosProveedor: number;
  totalGastos: number;
  totalAbonos: number;
  saldoTeorico: number;
  saldoCierre: number | null;
  diferencia: number | null;
  observacion: string | null;
  movimientos: ReporteCajaMovimiento[];
}

export interface ReporteRangoFechas {
  desde: string;
  hasta: string;
}

export function reporteCajaEstadoLabel(estado: ReporteCajaEstado): string {
  return estado === 'ABIERTA' ? 'Abierta' : 'Cerrada';
}

export const ESTADOS_COMPRA_REPORTE: { value: ReporteCompraEstado; label: string }[] = [
  { value: 'CONFIRMADA', label: 'Confirmadas' },
  { value: 'PENDIENTE', label: 'Pendientes' },
  { value: 'CANCELADA', label: 'Anuladas' },
];

export function reporteCompraEstadoLabel(estado: ReporteCompraEstado): string {
  switch (estado) {
    case 'PENDIENTE':
      return 'Pendiente';
    case 'CONFIRMADA':
      return 'Confirmada';
    case 'CANCELADA':
      return 'Anulada';
  }
}
