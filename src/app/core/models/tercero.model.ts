export interface TipoTercero {
  id: number;
  comercioId: number;
  nombre: string;
  activo: boolean;
}

export interface TipoTerceroRequest {
  nombre: string;
}

export interface Tercero {
  id: number;
  comercioId: number;
  tipoTerceroId?: number | null;
  tipoTerceroNombre?: string | null;
  nit: string;
  razonSocial: string;
  direccion?: string | null;
  departamentoId?: number | null;
  departamentoNombre?: string | null;
  municipioId?: number | null;
  municipioNombre?: string | null;
  observacion?: string | null;
  activo: boolean;
  usuarioCreacionId: number;
  usuarioCreacionNombre?: string | null;
  createdAt: string;
}

export interface TerceroRequest {
  tipoTerceroId?: number | null;
  nit: string;
  razonSocial: string;
  direccion?: string | null;
  departamentoId?: number | null;
  municipioId?: number | null;
  observacion?: string | null;
}
