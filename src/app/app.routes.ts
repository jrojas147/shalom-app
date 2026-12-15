import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';

const loadInicio = () =>
  import('./features/inicio/inicio.component').then((m) => m.InicioComponent);

const adminDireccion = roleGuard(['ADMIN', 'DIRECCION', 'GERENCIA']);
const preCompraAccess = roleGuard(['ADMIN', 'OPERADOR', 'DIRECCION', 'GERENCIA']);
const operadorModules = roleGuard(['ADMIN', 'DIRECCION', 'OPERADOR', 'GERENCIA']);

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/layout/main-layout/main-layout.component').then(
        (m) => m.MainLayoutComponent
      ),
    children: [
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      { path: 'inicio', canActivate: [adminDireccion], loadComponent: loadInicio },
      {
        path: 'pre-compra',
        canActivate: [preCompraAccess],
        loadComponent: () =>
          import('./features/compras/compras.component').then((m) => m.ComprasComponent),
      },
      {
        path: 'compras',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/gestion-compras/gestion-compras.component').then(
            (m) => m.GestionComprasComponent
          ),
      },
      {
        path: 'caja',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/caja/caja.component').then((m) => m.CajaComponent),
      },
      {
        path: 'venta',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/venta/venta.component').then((m) => m.VentaComponent),
      },
      {
        path: 'cartera',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/cartera/cartera.component').then((m) => m.CarteraComponent),
      },
      {
        path: 'liquidacion',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/retribucion/retribucion.component').then(
            (m) => m.RetribucionComponent
          ),
      },
      {
        path: 'gastos',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/gastos/gastos.component').then((m) => m.GastosComponent),
      },
      {
        path: 'productos',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/productos/productos.component').then((m) => m.ProductosComponent),
      },
      {
        path: 'inventario',
        canActivate: [operadorModules],
        loadComponent: () =>
          import('./features/inventario/inventario.component').then((m) => m.InventarioComponent),
      },
      {
        path: 'empaques',
        canActivate: [operadorModules],
        loadComponent: () =>
          import('./features/empaques/empaques.component').then((m) => m.EmpaquesComponent),
      },
      {
        path: 'movimientos',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/movimientos/movimientos.component').then(
            (m) => m.MovimientosComponent
          ),
      },
      {
        path: 'proveedores',
        canActivate: [operadorModules],
        loadComponent: () =>
          import('./features/proveedores/proveedores.component').then((m) => m.ProveedoresComponent),
      },
      {
        path: 'clientes',
        canActivate: [operadorModules],
        loadComponent: () =>
          import('./features/clientes/clientes.component').then((m) => m.ClientesComponent),
      },
      {
        path: 'reportes',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/reportes/reportes.component').then((m) => m.ReportesComponent),
      },
      { path: 'aliados', canActivate: [adminDireccion], loadComponent: loadInicio },
      { path: 'perfil', canActivate: [adminDireccion], loadComponent: loadInicio },
      {
        path: 'terceros',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/terceros/terceros.component').then((m) => m.TercerosComponent),
      },
      {
        path: 'usuarios',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/usuarios/usuarios.component').then((m) => m.UsuariosComponent),
      },
      {
        path: 'sucursales',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/sucursales/sucursales.component').then((m) => m.SucursalesComponent),
      },
      {
        path: 'parametrizacion',
        canActivate: [adminDireccion],
        loadComponent: () =>
          import('./features/parametrizacion/parametrizacion.component').then(
            (m) => m.ParametrizacionComponent
          ),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
