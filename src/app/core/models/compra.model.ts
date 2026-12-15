import { Producto } from './producto.model';

/** Valor persistido: nombre del tipo de empaque parametrizado. */
export type EmpaqueTipo = string;

export interface CompraDetalleItem {
  /** Identifica la línea en pantalla. El mismo producto puede repetirse. */
  lineaId: number;
  productoId: number;
  producto: Producto;
  pesoKg: number;
  empaque: EmpaqueTipo;
  unidades?: number;
  cantidadEmpaques?: number;
}
