import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { CompraDetalleItem, EmpaqueTipo } from '../../core/models/compra.model';
import { CodigoCiiu } from '../../core/models/codigo-ciiu.model';
import {
  Producto,
  productoImagenUrl,
} from '../../core/models/producto.model';
import { tipoClienteLabel } from '../../core/models/cliente.model';
import { EmpaqueBodega } from '../../core/models/empaque.model';
import { ExistenciaProducto } from '../../core/models/inventario.model';
import { TipoEmpaque } from '../../core/models/tipo-empaque.model';
import {
  RegistrarVentaResponse,
  VentaClienteSeleccion,
  ventaClienteEtiqueta,
} from '../../core/models/venta.model';
import { CodigosCiiuService } from '../../core/services/codigos-ciiu.service';
import { InventarioService } from '../../core/services/inventario.service';
import { ProductosService } from '../../core/services/productos.service';
import { EmpaquesService } from '../../core/services/empaques.service';
import { TiposEmpaqueService } from '../../core/services/tipos-empaque.service';
import { AuthService } from '../../core/services/auth.service';
import { ClientesService } from '../../core/services/clientes.service';
import { VentasService } from '../../core/services/ventas.service';
import { VentaFacturaPrintService } from '../../core/services/venta-factura-print.service';
import { BasculaService } from '../../core/services/bascula.service';
import { ConfiguracionIvaService } from '../../core/services/configuracion-iva.service';
import { ConfiguracionLecturaPesoService } from '../../core/services/configuracion-lectura-peso.service';
import {
  permiteIngresoManual,
  permiteLecturaBascula,
  TipoLecturaPeso,
} from '../../core/models/configuracion-lectura-peso.model';
import {
  EMPAQUE_SIN_NOMBRE,
  esSinEmpaque,
  pesoBrutoFromNetoKg,
  pesoEmpaqueKg,
} from '../../core/utils/empaque-peso.util';
import {
  precioSufijo,
  productoEsUnidad,
  totalLineaMedida,
  unidadesItem,
} from '../../core/utils/tipo-medida.util';
import { VentaClienteModalComponent } from './venta-cliente-modal/venta-cliente-modal.component';
import { CajaSaldo } from '../../core/models/caja.model';
import { MedioCaja, medioCajaDetalle } from '../../core/models/medio-caja.model';
import { CajaService } from '../../core/services/caja.service';
import { MediosCajaService } from '../../core/services/medios-caja.service';
import { ConfiguracionSiigoService } from '../../core/services/configuracion-siigo.service';
import { SiigoCatalogoItem } from '../../core/models/configuracion-siigo.model';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';

interface MedioPagoOpcion {
  id: number;
  nombre: string;
  detalle: string;
}

@Component({
  selector: 'app-venta',
  standalone: true,
  imports: [FormsModule, VentaClienteModalComponent, RpModalComponent],
  templateUrl: './venta.component.html',
  styleUrls: ['../compras/compras.component.scss', './venta.component.scss'],
})
export class VentaComponent implements OnInit {
  private readonly productosService = inject(ProductosService);
  private readonly inventarioService = inject(InventarioService);
  private readonly codigosCiiuService = inject(CodigosCiiuService);
  private readonly tiposEmpaqueService = inject(TiposEmpaqueService);
  private readonly empaquesService = inject(EmpaquesService);
  private readonly ventasService = inject(VentasService);
  private readonly clientesService = inject(ClientesService);
  private readonly ventaPrintService = inject(VentaFacturaPrintService);
  private readonly auth = inject(AuthService);
  private readonly basculaService = inject(BasculaService);
  private readonly configuracionLecturaPesoService = inject(ConfiguracionLecturaPesoService);
  private readonly configuracionIvaService = inject(ConfiguracionIvaService);
  private readonly cajaService = inject(CajaService);
  private readonly mediosCajaService = inject(MediosCajaService);
  private readonly configuracionSiigoService = inject(ConfiguracionSiigoService);

  readonly ventaClienteEtiqueta = ventaClienteEtiqueta;
  readonly tipoClienteLabel = tipoClienteLabel;
  readonly productoImagenUrl = productoImagenUrl;
  readonly productoEsUnidad = productoEsUnidad;
  readonly precioSufijo = precioSufijo;
  readonly unidadesItem = unidadesItem;
  readonly empaqueSinNombre = EMPAQUE_SIN_NOMBRE;
  readonly esSinEmpaque = esSinEmpaque;

  readonly productos = signal<Producto[]>([]);
  readonly existencias = signal<Map<number, number>>(new Map());
  readonly existenciasUnidades = signal<Map<number, number>>(new Map());
  readonly codigosCiiu = signal<CodigoCiiu[]>([]);
  readonly tiposEmpaque = signal<TipoEmpaque[]>([]);
  readonly empaqueDisponible = signal<Map<number, number>>(new Map());
  readonly items = signal<CompraDetalleItem[]>([]);
  readonly clienteSeleccionado = signal<VentaClienteSeleccion | null>(null);
  readonly busqueda = signal('');
  readonly codigoCiiuFiltro = signal<number | null>(null);
  readonly loading = signal(false);
  readonly showClienteModal = signal(false);
  readonly detalleMovilAbierto = signal(false);
  readonly showPagoModal = signal(false);
  readonly procesando = signal(false);
  readonly loadingMediosPago = signal(false);
  readonly mensaje = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly factura = signal('—');
  readonly mediosPago = signal<MedioPagoOpcion[]>([]);
  readonly medioPagoId = signal<number | null>(null);
  readonly pagoCredito = signal(false);
  readonly fechaProyectadaPago = signal('');
  readonly resolucionesFv = signal<SiigoCatalogoItem[]>([]);
  readonly documentTypeId = signal<number | null>(null);
  readonly invoiceNumber = signal('');
  readonly loadingSiigoVenta = signal(false);
  readonly leyendoPesoId = signal<number | null>(null);
  readonly lecturaPeso = signal<TipoLecturaPeso | null>(null);
  readonly porcentajeIva = signal(0);

  readonly permiteManual = computed(() => permiteIngresoManual(this.lecturaPeso()));
  readonly permiteBascula = computed(() =>
    permiteLecturaBascula(this.lecturaPeso(), true)
  );
  readonly resolucionSeleccionada = computed(
    () => this.resolucionesFv().find((item) => item.id === this.documentTypeId()) ?? null
  );
  readonly numeracionAutomatica = computed(
    () => !!this.resolucionSeleccionada()?.automaticNumber
  );

  readonly productosFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const ciiuId = this.codigoCiiuFiltro();
    const stock = this.existencias();

    return this.productos().filter((p) => {
      const disponible = stock.get(p.id) ?? 0;
      if (disponible <= 0) {
        return false;
      }
      if (productoEsUnidad(p) && (this.existenciasUnidades().get(p.id) ?? 0) <= 0) {
        return false;
      }
      const matchCiiu = ciiuId == null || p.codigoCiiuId === ciiuId;
      if (!matchCiiu) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        p.nombreInterno.toLowerCase().includes(q) ||
        (p.nombreCiiu?.toLowerCase().includes(q) ?? false) ||
        (p.codigoCiiu?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  readonly cantidadItems = computed(() => this.items().length);

  readonly subtotal = computed(() =>
    this.items().reduce((sum, item) => sum + this.itemTotal(item), 0)
  );

  readonly valorIva = computed(() =>
    this.items().reduce((sum, item) => sum + this.ivaItem(item), 0)
  );

  readonly totalCobrar = computed(() => this.subtotal() + this.valorIva());
  readonly anticipoSaldo = signal(0);
  readonly anticipoAplicable = computed(() =>
    Math.min(Math.max(0, this.anticipoSaldo()), Math.max(0, this.totalCobrar()))
  );
  readonly netoCobrar = computed(() =>
    Math.max(0, this.totalCobrar() - this.anticipoAplicable())
  );

  readonly pesoBrutoTotal = computed(() =>
    this.items().reduce((sum, item) => sum + this.pesoBrutoItem(item), 0)
  );

  readonly pesoNetoTotal = computed(() =>
    this.items().reduce((sum, item) => sum + this.pesoNetoItem(item), 0)
  );

  readonly puedeRegistrarVenta = computed(
    () => !!this.clienteSeleccionado() && this.items().length > 0
  );

  ngOnInit(): void {
    this.loading.set(true);

    forkJoin({
      productos: this.productosService.getActivos(),
      existencias: this.inventarioService.getResumen(),
    }).subscribe({
      next: ({ productos, existencias }) => {
        this.setExistencias(existencias);
        this.productos.set(productos);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los productos con inventario.');
        this.loading.set(false);
      },
    });

    this.configuracionIvaService.get().subscribe({
      next: (data) => this.porcentajeIva.set(Number(data.porcentaje) || 0),
      error: () => this.porcentajeIva.set(0),
    });

    this.codigosCiiuService.getAll().subscribe({
      next: (data) => this.codigosCiiu.set(data),
      error: () => this.codigosCiiu.set([]),
    });

    this.tiposEmpaqueService.getAll().subscribe({
      next: (data) => this.tiposEmpaque.set(data),
      error: () => this.tiposEmpaque.set([]),
    });
    this.cargarEmpaquesDisponibles();

    this.configuracionLecturaPesoService.get().subscribe({
      next: (data) => this.lecturaPeso.set(data.venta),
      error: () => this.lecturaPeso.set('AMBOS'),
    });
  }

  onBusqueda(value: string): void {
    this.busqueda.set(value);
  }

  onCodigoCiiuFiltro(value: number | null): void {
    this.codigoCiiuFiltro.set(value);
  }

  disponibleEmpaque(tipoId: number): number {
    return this.empaqueDisponible().get(tipoId) ?? 0;
  }

  stockProducto(productoId: number): number {
    return this.existencias().get(productoId) ?? 0;
  }

  stockUnidades(productoId: number): number {
    return this.existenciasUnidades().get(productoId) ?? 0;
  }

  precioVentaKg(producto: Producto): number {
    const actual = this.productos().find((p) => p.id === producto.id) ?? producto;
    return Number(actual.precioVenta) || 0;
  }

  agregarProducto(producto: Producto): void {
    const catalogo = this.productos().find((p) => p.id === producto.id) ?? producto;
    const stock = this.stockProducto(catalogo.id);
    if (stock <= 0) {
      this.error.set(`Sin stock disponible para ${catalogo.nombreInterno}.`);
      return;
    }
    if (productoEsUnidad(catalogo) && this.stockUnidades(catalogo.id) <= 0) {
      this.error.set(`Sin unidades disponibles para ${catalogo.nombreInterno}.`);
      return;
    }

    const existente = this.items().find((i) => i.productoId === catalogo.id);
    if (existente) {
      this.items.update((list) =>
        list.map((item) =>
          item.productoId === catalogo.id ? { ...item, producto: catalogo } : item
        )
      );
      if (productoEsUnidad(catalogo)) {
        this.ajustarUnidades(catalogo.id, 1);
        return;
      }
      if (this.pesoNetoItem({ ...existente, producto: catalogo }) >= stock) {
        this.error.set(
          `No puede vender más de ${this.formatPeso(stock)} KG de ${catalogo.nombreInterno}.`
        );
        return;
      }
      if (this.permiteManual()) {
        this.ajustarPeso(catalogo.id, 0.5);
      }
      return;
    }

    const empaque = EMPAQUE_SIN_NOMBRE;
    const netoInicial = 0.5;
    if (netoInicial > stock) {
      this.error.set(
        `Stock insuficiente para ${catalogo.nombreInterno}. Disponible: ${this.formatPeso(stock)} KG`
      );
      return;
    }

    const nuevo: CompraDetalleItem = {
      lineaId: catalogo.id,
      productoId: catalogo.id,
      producto: catalogo,
      // pesoKg en venta = peso del producto (neto), sin tara.
      pesoKg: netoInicial,
      empaque,
      unidades: productoEsUnidad(catalogo) ? 1 : undefined,
      cantidadEmpaques: esSinEmpaque(empaque) ? 0 : 1,
    };
    this.items.update((list) => [...list, nuevo]);
    this.mensaje.set(null);
    this.error.set(null);
  }

  ajustarUnidades(productoId: number, delta: number): void {
    const actual = this.items().find((i) => i.productoId === productoId);
    if (!actual || !productoEsUnidad(actual.producto)) {
      return;
    }
    const stockUnd = this.stockUnidades(productoId);
    const deseado = Math.max(1, unidadesItem(actual.unidades) + delta);
    if (deseado > stockUnd) {
      this.error.set(
        `No puede vender más de ${stockUnd} UND de ${actual.producto.nombreInterno}.`
      );
      return;
    }
    this.error.set(null);
    this.items.update((list) =>
      list.map((item) =>
        item.productoId === productoId ? { ...item, unidades: deseado } : item
      )
    );
  }

  onUnidadesInput(productoId: number, value: string): void {
    const parsed = parseInt(String(value ?? '').replace(/\D/g, ''), 10);
    if (Number.isNaN(parsed)) return;
    const actual = this.items().find((i) => i.productoId === productoId);
    if (!actual || !productoEsUnidad(actual.producto)) {
      return;
    }
    const stockUnd = this.stockUnidades(productoId);
    const deseado = Math.max(1, parsed);
    if (deseado > stockUnd) {
      this.error.set(
        `No puede vender más de ${stockUnd} UND de ${actual.producto.nombreInterno}.`
      );
      this.items.update((list) =>
        list.map((item) =>
          item.productoId === productoId ? { ...item, unidades: stockUnd || 1 } : item
        )
      );
      return;
    }
    this.error.set(null);
    this.items.update((list) =>
      list.map((item) =>
        item.productoId === productoId ? { ...item, unidades: deseado } : item
      )
    );
  }

  puedeAumentarUnidades(productoId: number, unidadesActuales: number | null | undefined): boolean {
    return unidadesItem(unidadesActuales) + 1 <= this.stockUnidades(productoId);
  }

  ajustarPeso(productoId: number, delta: number): void {
    if (!this.permiteManual()) {
      return;
    }
    const stock = this.stockProducto(productoId);
    const actual = this.items().find((i) => i.productoId === productoId);
    if (!actual) return;

    const netoDeseado = Math.max(0.5, Math.round((actual.pesoKg + delta) * 2) / 2);
    if (netoDeseado > stock) {
      this.error.set(
        `Stock insuficiente para ${actual.producto.nombreInterno}. Disponible: ${this.formatPeso(stock)} KG`
      );
      return;
    }

    this.error.set(null);
    this.items.update((list) =>
      list.map((item) =>
        item.productoId === productoId ? { ...item, pesoKg: netoDeseado } : item
      )
    );
  }

  onPesoInput(productoId: number, value: string): void {
    if (!this.permiteManual()) {
      return;
    }
    const parsed = parseFloat(String(value ?? '').replace(',', '.'));
    if (Number.isNaN(parsed)) return;
    this.aplicarPesoKg(productoId, parsed, 0.001);
  }

  detectarPeso(productoId: number): void {
    if (!this.permiteBascula() || this.leyendoPesoId() != null) {
      return;
    }

    this.leyendoPesoId.set(productoId);
    this.error.set(null);
    this.mensaje.set(null);

    this.basculaService.leerPeso().subscribe({
      next: (lectura) => {
        const kg = Number(lectura.pesoKg ?? lectura.gramos / 1000);
        this.leyendoPesoId.set(null);
        if (!Number.isFinite(kg) || kg <= 0) {
          this.error.set('La báscula devolvió un peso inválido.');
          return;
        }
        const aplicado = this.aplicarPesoKg(productoId, kg, 0.001);
        if (aplicado) {
          this.mensaje.set(
            `Peso detectado: ${this.formatPeso(kg)} KG (${lectura.gramos} g)`
          );
        }
      },
      error: (err) => {
        this.leyendoPesoId.set(null);
        this.error.set(this.extractErrorMessage(err, 'No se pudo leer la báscula.'));
      },
    });
  }

  private aplicarPesoKg(productoId: number, kg: number, minimo: number): boolean {
    const stock = this.stockProducto(productoId);
    const actual = this.items().find((i) => i.productoId === productoId);
    if (!actual) return false;

    const neto = Math.max(minimo, Math.round(kg * 1000) / 1000);
    if (neto > stock) {
      this.error.set(
        `Stock insuficiente para ${actual.producto.nombreInterno}. Disponible: ${this.formatPeso(stock)} KG`
      );
      this.items.update((list) => [...list]);
      return false;
    }

    this.error.set(null);
    this.items.update((list) =>
      list.map((item) =>
        item.productoId === productoId ? { ...item, pesoKg: neto } : item
      )
    );
    return true;
  }

  puedeAumentarPeso(productoId: number, pesoActual: number): boolean {
    const siguiente = Math.round((pesoActual + 0.5) * 2) / 2;
    return siguiente <= this.stockProducto(productoId);
  }

  setEmpaque(productoId: number, empaque: EmpaqueTipo): void {
    this.items.update((list) =>
      list.map((item) => {
        if (item.productoId !== productoId) return item;
        const sin = esSinEmpaque(empaque);
        this.error.set(null);
        return {
          ...item,
          empaque,
          cantidadEmpaques: sin ? 0 : Math.max(1, item.cantidadEmpaques || 1),
        };
      })
    );
  }

  setCantidadEmpaques(productoId: number, value: string | number): void {
    const parsed = parseInt(String(value).replace(/\D/g, ''), 10);
    if (Number.isNaN(parsed)) return;
    this.items.update((list) =>
      list.map((item) => {
        if (item.productoId !== productoId) return item;
        return { ...item, cantidadEmpaques: Math.max(0, parsed) };
      })
    );
  }

  eliminarItem(productoId: number): void {
    this.items.update((list) => list.filter((i) => i.productoId !== productoId));
  }

  abrirDetalleMovil(): void {
    this.detalleMovilAbierto.set(true);
  }

  cerrarDetalleMovil(): void {
    this.detalleMovilAbierto.set(false);
  }

  abrirModalCliente(): void {
    this.showClienteModal.set(true);
  }

  cerrarModalCliente(): void {
    this.showClienteModal.set(false);
  }

  seleccionarCliente(cliente: VentaClienteSeleccion): void {
    this.clienteSeleccionado.set(cliente);
    this.showClienteModal.set(false);
    this.error.set(null);
    this.cargarAnticipoCliente(cliente.clienteId);
  }

  /** Peso del producto (sin tara). */
  pesoNetoItem(item: CompraDetalleItem): number {
    return Math.max(0, Number(item.pesoKg) || 0);
  }

  /** Peso bruto = producto + tara. Cero tara si es Sin empaque. */
  pesoBrutoItem(item: CompraDetalleItem): number {
    return pesoBrutoFromNetoKg(
      this.pesoNetoItem(item),
      pesoEmpaqueKg(this.tiposEmpaque(), item.empaque)
    );
  }

  itemTotal(item: CompraDetalleItem): number {
    return totalLineaMedida(item.producto, this.pesoNetoItem(item), item.unidades, 'venta');
  }

  ivaItem(item: CompraDetalleItem): number {
    if (!this.clienteSeleccionado()?.aplicaIva || this.porcentajeIva() <= 0) {
      return 0;
    }
    return Math.round(this.itemTotal(item) * this.porcentajeIva()) / 100;
  }

  formatPrecioKg(value: number): string {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(value);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(value);
  }

  formatPeso(value: number): string {
    return value.toLocaleString('es-CL', {
      minimumFractionDigits: value % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 1,
    });
  }

  productoIcono(): string {
    return '📦';
  }

  registrarVenta(): void {
    const cliente = this.clienteSeleccionado();
    if (!cliente) {
      this.error.set('Seleccione un cliente para continuar.');
      this.abrirModalCliente();
      return;
    }
    if (this.items().length === 0) {
      this.error.set('Agregue al menos un producto a la venta.');
      return;
    }

    this.error.set(null);
    this.mensaje.set(null);
    this.pagoCredito.set(false);
    this.fechaProyectadaPago.set('');
    this.medioPagoId.set(null);
    this.documentTypeId.set(null);
    this.invoiceNumber.set('');
    this.resolucionesFv.set([]);
    this.showPagoModal.set(true);
    this.loadingMediosPago.set(true);
    this.cargarCatalogoSiigoVenta();

    this.cajaService.obtenerActual().subscribe({
      next: (caja) => {
        if (!caja) {
          this.loadingMediosPago.set(false);
          this.error.set('Debe abrir la caja antes de registrar una venta.');
          return;
        }
        const saldos = caja.saldos ?? [];
        if (saldos.length) {
          this.setMediosDesdeSaldos(saldos);
          this.loadingMediosPago.set(false);
          return;
        }
        this.cargarMediosActivos();
      },
      error: (err) => {
        this.loadingMediosPago.set(false);
        this.error.set(this.extractErrorMessage(err) || 'Debe abrir la caja antes de registrar una venta.');
      },
    });
  }

  cancelarPagoModal(): void {
    this.showPagoModal.set(false);
    this.pagoCredito.set(false);
    this.fechaProyectadaPago.set('');
    this.documentTypeId.set(null);
    this.invoiceNumber.set('');
  }

  seleccionarResolucion(id: number | null): void {
    this.documentTypeId.set(id);
    this.sugerirNumeroFactura(id);
  }

  onInvoiceNumber(value: string): void {
    this.invoiceNumber.set((value ?? '').replace(/\D+/g, '').slice(0, 11));
  }

  private sugerirNumeroFactura(id: number | null): void {
    const item = this.resolucionesFv().find((resolucion) => resolucion.id === id);
    if (!item) {
      this.invoiceNumber.set('');
      return;
    }
    const actual = item.consecutive;
    const siguiente = actual != null && actual > 0 ? actual + 1 : 1;
    this.invoiceNumber.set(String(siguiente));
  }

  private numeroFacturaConfirmado(): number | null {
    const digits = this.invoiceNumber().trim();
    if (!digits) {
      return null;
    }
    const value = Number(digits);
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  seleccionarMedioPago(id: number): void {
    this.pagoCredito.set(false);
    this.fechaProyectadaPago.set('');
    this.medioPagoId.set(id);
  }

  seleccionarPagoCredito(): void {
    this.pagoCredito.set(true);
    this.medioPagoId.set(null);
    if (!this.fechaProyectadaPago().trim()) {
      this.fechaProyectadaPago.set(this.fechaMasDias(30));
    }
  }

  onFechaProyectadaPago(value: string): void {
    this.fechaProyectadaPago.set(value);
  }

  hoyIso(): string {
    return this.fechaMasDias(0);
  }

  private fechaMasDias(dias: number): string {
    const now = new Date();
    now.setDate(now.getDate() + dias);
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  confirmarPagoYRegistrar(): void {
    if (this.resolucionesFv().length > 0 && this.documentTypeId() == null) {
      this.error.set('Seleccione la resolución de factura.');
      return;
    }
    if (
      this.resolucionesFv().length > 0
      && !this.numeracionAutomatica()
      && !this.invoiceNumber().trim()
    ) {
      this.error.set('Confirme el número de factura.');
      return;
    }
    if (!this.pagoCredito() && this.netoCobrar() === 0) {
      this.ejecutarRegistroVenta(null, false);
      return;
    }
    if (this.pagoCredito()) {
      const fecha = this.fechaProyectadaPago().trim();
      if (!fecha) {
        this.error.set('Indique la fecha proyectada de pago.');
        return;
      }
      if (fecha < this.hoyIso()) {
        this.error.set('La fecha proyectada de pago no puede ser anterior a hoy.');
        return;
      }
      this.ejecutarRegistroVenta(null, true);
      return;
    }
    const medioId = this.medioPagoId();
    if (medioId == null) {
      this.error.set('Seleccione el medio de pago o pago a crédito.');
      return;
    }
    this.ejecutarRegistroVenta(medioId, false);
  }

  private setMediosDesdeSaldos(saldos: CajaSaldo[]): void {
    const opciones = saldos.map((saldo) => ({
      id: saldo.medioCajaId,
      nombre: saldo.medioNombre,
      detalle: saldo.detalle?.trim() || '',
    }));
    this.mediosPago.set(opciones);
    this.seleccionarMedioPorDefecto(opciones, saldos.find((s) => s.medioTipo === 'EFECTIVO')?.medioCajaId);
  }

  private cargarMediosActivos(): void {
    this.mediosCajaService.getAll(true).subscribe({
      next: (medios) => {
        const opciones = (medios ?? []).map((medio) => this.toOpcion(medio));
        this.mediosPago.set(opciones);
        this.seleccionarMedioPorDefecto(
          opciones,
          medios?.find((medio) => medio.tipo === 'EFECTIVO')?.id
        );
        this.loadingMediosPago.set(false);
      },
      error: (err) => {
        this.loadingMediosPago.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
  }

  private cargarCatalogoSiigoVenta(): void {
    this.loadingSiigoVenta.set(true);
    const empty = of([] as SiigoCatalogoItem[]);
    this.configuracionSiigoService.get().pipe(catchError(() => of(null))).subscribe({
      next: (config) => {
        if (!config?.activo) {
          this.resolucionesFv.set([]);
          this.documentTypeId.set(null);
          this.loadingSiigoVenta.set(false);
          return;
        }
        this.configuracionSiigoService.documentos('FV').pipe(catchError(() => empty)).subscribe({
          next: (documentos) => {
            this.aplicarResolucionesVenta(config, documentos ?? []);
            this.loadingSiigoVenta.set(false);
          },
          error: () => this.loadingSiigoVenta.set(false),
        });
      },
      error: () => this.loadingSiigoVenta.set(false),
    });
  }

  private aplicarResolucionesVenta(
    config: { documentTypeId?: number | null },
    documentos: SiigoCatalogoItem[]
  ): void {
        const resoluciones = documentos ?? [];
        this.resolucionesFv.set(resoluciones);
        const preseleccion = resoluciones.find((item) => item.id === config?.documentTypeId);
        if (preseleccion) {
          this.documentTypeId.set(preseleccion.id);
          this.sugerirNumeroFactura(preseleccion.id);
        } else if (resoluciones.length === 1) {
          this.documentTypeId.set(resoluciones[0].id);
          this.sugerirNumeroFactura(resoluciones[0].id);
        }
  }

  private toOpcion(medio: MedioCaja): MedioPagoOpcion {
    return {
      id: medio.id,
      nombre: medio.nombre,
      detalle: medioCajaDetalle(medio),
    };
  }

  private seleccionarMedioPorDefecto(opciones: MedioPagoOpcion[], efectivoId?: number): void {
    const actual = this.medioPagoId();
    if (actual && opciones.some((opcion) => opcion.id === actual)) {
      return;
    }
    this.medioPagoId.set(efectivoId ?? opciones[0]?.id ?? null);
  }

  private ejecutarRegistroVenta(medioCajaId: number | null, pagoCredito = false): void {
    const cliente = this.clienteSeleccionado();
    if (!cliente) return;

    this.procesando.set(true);
    this.error.set(null);

    this.productosService.getActivos().subscribe({
      next: (productos) => {
        this.productos.set(productos);
        this.items.update((list) =>
          list.map((item) => {
            const actual = productos.find((p) => p.id === item.productoId);
            return actual ? { ...item, producto: actual } : item;
          })
        );

        for (const item of this.items()) {
          if (this.precioVentaKg(item.producto) <= 0) {
            this.procesando.set(false);
            this.error.set(
              `El producto '${item.producto.nombreInterno}' no tiene precio de venta configurado.`
            );
            return;
          }
          const stock = this.stockProducto(item.productoId);
          if (this.pesoNetoItem(item) > stock) {
            this.procesando.set(false);
            this.error.set(
              `Stock insuficiente para ${item.producto.nombreInterno}. Disponible: ${this.formatPeso(stock)} KG`
            );
            return;
          }
          if (productoEsUnidad(item.producto)) {
            const stockUnd = this.stockUnidades(item.productoId);
            if (unidadesItem(item.unidades) > stockUnd) {
              this.procesando.set(false);
              this.error.set(
                `Unidades insuficientes para ${item.producto.nombreInterno}. Disponible: ${stockUnd} UND`
              );
              return;
            }
          }
        }

        this.ventasService
          .registrar({
            cliente,
            items: this.items(),
            total: this.totalCobrar(),
            pesoTotal: this.pesoNetoTotal(),
            medioCajaId,
            pagoCredito,
            fechaProyectadaPago: pagoCredito ? this.fechaProyectadaPago().trim() : null,
            documentTypeId: this.documentTypeId(),
            invoiceNumber: this.numeracionAutomatica() ? null : this.numeroFacturaConfirmado(),
          })
          .subscribe({
            next: (res) => {
              this.imprimirFactura(res);
              this.procesando.set(false);
              this.showPagoModal.set(false);
              this.factura.set(res.factura);
              this.mensaje.set(res.mensaje);
              this.anticipoSaldo.set(0);
              this.items.set([]);
              this.clienteSeleccionado.set(null);
              this.detalleMovilAbierto.set(false);
              this.medioPagoId.set(null);
              this.pagoCredito.set(false);
              this.fechaProyectadaPago.set('');
              this.documentTypeId.set(null);
              this.invoiceNumber.set('');
              this.recargarExistencias();
              this.cargarEmpaquesDisponibles();
            },
            error: (err) => {
              this.procesando.set(false);
              this.error.set(this.extractErrorMessage(err));
            },
          });
      },
      error: () => {
        this.procesando.set(false);
        this.error.set('No se pudieron actualizar los precios de los productos.');
      },
    });
  }

  private cargarEmpaquesDisponibles(): void {
    this.empaquesService
      .bodega()
      .pipe(catchError(() => of([] as EmpaqueBodega[])))
      .subscribe((bodega) => {
        const disponibles = new Map<number, number>();
        for (const item of bodega) {
          const enBodega = Math.max(0, Number(item.enBodega) || 0);
          const entregarProveedores = Math.max(0, Number(item.deProveedores) || 0);
          disponibles.set(item.tipoEmpaqueId, enBodega + entregarProveedores);
        }
        this.empaqueDisponible.set(disponibles);
      });
  }

  private cargarAnticipoCliente(clienteId: number): void {
    this.anticipoSaldo.set(0);
    this.clientesService.saldoAnticipos(clienteId).subscribe({
      next: (saldo) => this.anticipoSaldo.set(Number(saldo.saldoPendiente) || 0),
      error: () => this.anticipoSaldo.set(0),
    });
  }

  private imprimirFactura(res: RegistrarVentaResponse): void {
    const anticipo = Number(res.anticipoAplicado) || 0;
    if (anticipo <= 0) {
      return;
    }
    const cliente = this.clienteSeleccionado();
    const user = this.auth.currentUser();
    const nombreUsuario = [user?.nombre, user?.apellido].filter(Boolean).join(' ').trim();
    this.ventaPrintService.imprimir({
      factura: res.factura,
      fecha: new Date(),
      comercioNombre: user?.comercioNombre ?? 'Comercio',
      usuarioNombre: nombreUsuario || user?.username || 'Usuario',
      clienteNombre: cliente?.nombre ?? 'Cliente',
      clienteDocumento: cliente?.documento ?? '',
      items: this.items().map((item) => ({
        nombre: item.producto.nombreInterno,
        detalle: productoEsUnidad(item.producto)
          ? `${unidadesItem(item.unidades)} und`
          : `${this.formatPeso(this.pesoNetoItem(item))} kg`,
        total: this.itemTotal(item) + this.ivaItem(item),
      })),
      subtotal: this.subtotal(),
      valorIva: this.valorIva(),
      porcentajeIva: this.porcentajeIva(),
      total: Number(res.total) || this.totalCobrar(),
      anticipoAplicado: anticipo,
      montoCobrado: Number(res.montoCobrado) || this.netoCobrar(),
      pagoCredito: !!res.pagoCredito,
      saldoPendiente: Number(res.saldoPendiente) || 0,
    });
  }

  private recargarExistencias(): void {
    this.inventarioService.getResumen().subscribe({
      next: (existencias) => this.setExistencias(existencias),
    });
  }

  private setExistencias(existencias: ExistenciaProducto[]): void {
    const kg = new Map<number, number>();
    const und = new Map<number, number>();
    for (const item of existencias) {
      kg.set(item.codigoProducto, Number(item.cantidadDisponible) || 0);
      und.set(item.codigoProducto, Number(item.unidadesDisponibles) || 0);
    }
    this.existencias.set(kg);
    this.existenciasUnidades.set(und);
  }

  private extractErrorMessage(
    err: { error?: { message?: string; errors?: Record<string, string> } },
    fallback = 'No se pudo registrar la venta.'
  ): string {
    const body = err.error;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first) return first;
    }
    return body?.message ?? fallback;
  }
}
