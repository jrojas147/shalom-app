export interface ConfiguracionSiigo {
  id: number;
  comercioId: number;
  activo: boolean;
  username?: string | null;
  accessKeyConfigured: boolean;
  documentTypeId?: number | null;
  documentTypeFv2Id?: number | null;
  paymentTypeId?: number | null;
  documentTypeDsId?: number | null;
  consecutivoComprobanteInicial?: number | null;
  paymentTypeDsId?: number | null;
  costCenterDsId?: number | null;
  costCenterFvId?: number | null;
  warehouseDsId?: number | null;
  sellerId?: number | null;
  documentTypeRpId?: number | null;
  currencyCode?: string | null;
  currencyExchangeRate?: number | null;
  gastoIdentification?: string | null;
  gastoAccountCode?: string | null;
  gastoCajaAccountCode?: string | null;
  tokenExpiresAt?: string | null;
  partnerId: string;
}

export interface ConfiguracionSiigoRequest {
  activo: boolean;
  documentTypeId?: number | null;
  documentTypeFv2Id?: number | null;
  paymentTypeId?: number | null;
  documentTypeDsId?: number | null;
  consecutivoComprobanteInicial?: number | null;
  paymentTypeDsId?: number | null;
  costCenterDsId?: number | null;
  costCenterFvId?: number | null;
  warehouseDsId?: number | null;
  sellerId?: number | null;
  documentTypeRpId?: number | null;
  currencyCode?: string | null;
  currencyExchangeRate?: number | null;
  gastoIdentification?: string | null;
  gastoAccountCode?: string | null;
  gastoCajaAccountCode?: string | null;
}

export interface SiigoPrueba {
  ok: boolean;
  mensaje: string;
  tokenExpiresAt?: string | null;
}

export interface SiigoCatalogoItem {
  id: number;
  codigo?: string | null;
  nombre: string;
  activo: boolean;
  costCenter?: boolean;
  automaticNumber?: boolean;
  consecutive?: number | null;
}

export interface SiigoProductoStock {
  codigo: string;
  existe: boolean;
  disponible?: number | null;
  nombre?: string | null;
}

export interface SiigoProveedor {
  identificacion: string;
  nombre: string;
  sucursal: number;
}

export interface SiigoTerceroIdentificacion {
  existe: boolean;
  identificacion?: string | null;
  nombre?: string | null;
  siigoId?: string | null;
  tipo?: string | null;
}
