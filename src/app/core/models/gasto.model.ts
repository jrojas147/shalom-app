export interface GastoPago {
  medioCajaId: number;
  medioCajaNombre: string;
  monto: number;
}

export interface Gasto {
  id: number;
  cajaId: number;
  tipoGastoId: number;
  tipoGastoNombre: string;
  medioCajaId: number;
  medioCajaNombre: string;
  pagos?: GastoPago[] | null;
  monto: number;
  observacion?: string | null;
  terceroId?: number | null;
  terceroIdentificacion?: string | null;
  terceroNombre?: string | null;
  usuarioRegistroId: number;
  usuarioRegistroNombre?: string;
  siigoId?: string | null;
  mensaje?: string | null;
  createdAt: string;
}

export interface RegistrarGastoPagoRequest {
  medioCajaId: number;
  monto: number;
}

export interface RegistrarGastoRequest {
  tipoGastoId: number;
  medioCajaId?: number | null;
  monto: number;
  observacion?: string;
  pagos?: RegistrarGastoPagoRequest[];
  terceroId: number;
  terceroIdentificacion?: string;
  terceroNombre?: string;
  terceroSucursal?: number;
}
