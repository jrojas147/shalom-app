import { TipoDocumento } from './administrador-conjunto.model';

export type Sexo = 'M' | 'F';

export type Rh = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type Escolaridad =
  | 'NINGUNA'
  | 'PRIMARIA'
  | 'SECUNDARIA'
  | 'TECNICO'
  | 'TECNOLOGO'
  | 'UNIVERSITARIO'
  | 'POSGRADO';

export const SEXOS: { value: Sexo; label: string }[] = [
  { value: 'M', label: 'Masculino' },
  { value: 'F', label: 'Femenino' },
];

export const ESCOLARIDADES: { value: Escolaridad; label: string }[] = [
  { value: 'NINGUNA', label: 'Ninguna' },
  { value: 'PRIMARIA', label: 'Primaria' },
  { value: 'SECUNDARIA', label: 'Secundaria' },
  { value: 'TECNICO', label: 'Técnico' },
  { value: 'TECNOLOGO', label: 'Tecnólogo' },
  { value: 'UNIVERSITARIO', label: 'Universitario' },
  { value: 'POSGRADO', label: 'Posgrado' },
];

export const RH_VALUES: { value: Rh; label: string }[] = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
];

export interface ProveedorInternoSucursal {
  id: number;
  sucursalId: number;
  idSucursal?: number;
  siigoId?: string | null;
  nombre: string;
  nit: string;
  municipio?: string;
  activo: boolean;
  fechaInicio?: string;
}

export interface ProveedorInternoHijo {
  id?: number;
  recicladorId?: number;
  documento: string;
  sexo?: Sexo;
  nombre: string;
  fechaNacimiento?: string;
}

export interface ProveedorInterno {
  id: number;
  comercioId: number;
  nombre: string;
  tipoDocumento: TipoDocumento;
  documento: string;
  fechaNacimiento?: string;
  sexo?: Sexo;
  email?: string;
  fechaIngreso?: string;
  escolaridad?: Escolaridad;
  arl?: string;
  eps?: string;
  telefono?: string;
  rh?: Rh;
  direccion?: string;
  departamento?: string;
  municipio?: string;
  nombreContacto?: string;
  telefonoContacto?: string;
  siigoId?: string | null;
  activo: boolean;
  hijos: ProveedorInternoHijo[];
  sucursalesAsociadas: ProveedorInternoSucursal[];
}

export interface ProveedorInternoHijoRequest {
  documento: string;
  sexo?: Sexo;
  nombre: string;
  fechaNacimiento?: string;
}

export interface ProveedorInternoRequest {
  nombre: string;
  tipoDocumento: TipoDocumento;
  documento: string;
  fechaNacimiento?: string;
  sexo?: Sexo;
  email?: string;
  fechaIngreso?: string;
  escolaridad?: Escolaridad;
  arl?: string;
  eps?: string;
  telefono?: string;
  rh?: Rh;
  direccion?: string;
  departamento?: string;
  municipio?: string;
  nombreContacto?: string;
  telefonoContacto?: string;
  activo?: boolean;
  hijos?: ProveedorInternoHijoRequest[];
  sucursalIds?: number[];
}
