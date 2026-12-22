import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import {
  Compra,
  CompraDetalleLinea,
  compraProveedorFromCompra,
} from '../../core/models/compra-registro.model';
import {
  CompraProveedorSeleccion,
  compraProveedorEtiqueta,
  compraProveedorTipoLabel,
} from '../../core/models/compra-proveedor.model';
import { CompraDetalleItem, EmpaqueTipo } from '../../core/models/compra.model';
import { Producto, productoPrecioKg } from '../../core/models/producto.model';
import { TipoEmpaque } from '../../core/models/tipo-empaque.model';
import {
  permiteIngresoManual,
  permiteLecturaBascula,
  TipoLecturaPeso,
} from '../../core/models/configuracion-lectura-peso.model';
import { BasculaService } from '../../core/services/bascula.service';
import { SiigoCatalogoItem } from '../../core/models/configuracion-siigo.model';
import { AuthService } from '../../core/services/auth.service';
import { CompraFacturaPrintService } from '../../core/services/compra-factura-print.service';
import { ComprasService } from '../../core/services/compras.service';
import { ConfiguracionSiigoService } from '../../core/services/configuracion-siigo.service';
import { ConfiguracionLecturaPesoService } from '../../core/services/configuracion-lectura-peso.service';
import { TiposEmpaqueService } from '../../core/services/tipos-empaque.service';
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
import { RpConfirmDialogService } from '../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';
import { CompraProveedorModalComponent } from '../compras/compra-proveedor-modal/compra-proveedor-modal.component';

type PasoValidacion = 'detalle' | 'historial';

@Component({
  selector: 'app-gestion-compras',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RpModalComponent,
    CompraProveedorModalComponent,
  ],
  templateUrl: './gestion-compras.component.html',
  styleUrl: './gestion-compras.component.scss',
})
export class GestionComprasComponent implements OnInit {
  private readonly comprasService = inject(ComprasService);
  private readonly auth = inject(AuthService);
  private readonly facturaPrintService = inject(CompraFacturaPrintService);
  private readonly configuracionSiigoService = inject(ConfiguracionSiigoService);
  private readonly tiposEmpaqueService = inject(TiposEmpaqueService);
  private readonly configuracionLecturaPesoService = inject(ConfiguracionLecturaPesoService);
  private readonly basculaService = inject(BasculaService);
  private readonly confirmDialog = inject(RpConfirmDialogService);

  readonly compraProveedorEtiqueta = compraProveedorEtiqueta;
  readonly compraProveedorTipoLabel = compraProveedorTipoLabel;
  readonly productoPrecioKg = productoPrecioKg;
  readonly productoEsUnidad = productoEsUnidad;
  readonly precioSufijo = precioSufijo;
  readonly unidadesItem = unidadesItem;
  readonly empaqueSinNombre = EMPAQUE_SIN_NOMBRE;
  readonly esSinEmpaque = esSinEmpaque;

  readonly compras = signal<Compra[]>([]);
  readonly tiposEmpaque = signal<TipoEmpaque[]>([]);
  readonly loading = signal(false);
  readonly loadingEdicion = signal(false);
  readonly saving = signal(false);
  readonly asignandoAleatorio = signal(false);
  readonly avisoProveedor = signal<string | null>(null);
  private readonly parametrizacionEdicionCargada = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly lecturaPeso = signal<TipoLecturaPeso | null>(null);
  readonly leyendoPesoId = signal<number | null>(null);

  readonly permiteManual = computed(() => permiteIngresoManual(this.lecturaPeso()));
  readonly permiteBascula = computed(() =>
    permiteLecturaBascula(this.lecturaPeso(), false)
  );

  readonly vista = signal<'pendientes' | 'historial'>('pendientes');
  readonly historialGeneral = signal<Compra[]>([]);
  readonly loadingHistorialGeneral = signal(false);
  readonly compraSeleccionada = signal<Compra | null>(null);
  readonly paso = signal<PasoValidacion>('detalle');
  readonly historial = signal<Compra[]>([]);
  readonly loadingHistorial = signal(false);
  readonly imprimiendoId = signal<number | null>(null);
  readonly editMode = signal(false);
  readonly proveedorEdit = signal<CompraProveedorSeleccion | null>(null);
  readonly itemsEdit = signal<CompraDetalleItem[]>([]);
  readonly showProveedorModal = signal(false);
  readonly centrosCosto = signal<SiigoCatalogoItem[]>([]);
  readonly loadingCentrosCosto = signal(false);
  readonly costCenterId = signal<number | null>(null);
  readonly receiptPrefix = signal('');
  readonly receiptNumber = signal('');
  private readonly consecutivoComprobanteInicial = signal<number | null>(null);

  readonly subtotalEdit = computed(() =>
    this.itemsEdit().reduce((sum, item) => sum + this.itemTotal(item), 0)
  );

  readonly pesoBrutoTotalEdit = computed(() =>
    this.itemsEdit().reduce((sum, item) => sum + this.pesoBrutoItem(item), 0)
  );

  readonly pesoNetoTotalEdit = computed(() =>
    this.itemsEdit().reduce((sum, item) => sum + this.pesoNetoItem(item), 0)
  );

  ngOnInit(): void {
    this.loadCompras();
  }

  verPendientes(): void {
    this.vista.set('pendientes');
  }

  verHistorial(): void {
    this.vista.set('historial');
    this.cargarHistorialGeneral();
  }

  cargarHistorialGeneral(): void {
    this.loadingHistorialGeneral.set(true);
    this.error.set(null);
    this.comprasService.listar('CONFIRMADA').subscribe({
      next: (data) => {
        this.historialGeneral.set(data ?? []);
        this.loadingHistorialGeneral.set(false);
      },
      error: (err) => {
        this.loadingHistorialGeneral.set(false);
        this.historialGeneral.set([]);
        this.error.set(this.extractErrorMessage(err, 'No se pudo cargar el historial de compras.'));
      },
    });
  }

  loadCompras(): void {
    this.loading.set(true);
    this.error.set(null);
    this.comprasService.listar('PENDIENTE').subscribe({
      next: (data) => {
        this.compras.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
  }

  abrirDetalle(compra: Compra): void {
    this.error.set(null);
    this.mensaje.set(null);
    this.avisoProveedor.set(null);
    this.paso.set('detalle');
    this.historial.set([]);
    this.imprimiendoId.set(null);
    this.editMode.set(false);
    this.costCenterId.set(null);
    this.receiptPrefix.set('');
    this.receiptNumber.set('');
    this.centrosCosto.set([]);
    this.loadingCentrosCosto.set(true);
    forkJoin({
      detalle: this.comprasService.obtener(compra.id),
      config: this.configuracionSiigoService.get().pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ detalle, config }) => {
        this.compraSeleccionada.set(detalle);
        this.syncEditState(detalle);
        this.consecutivoComprobanteInicial.set(config?.consecutivoComprobanteInicial ?? null);
        this.sugerirComprobanteProveedor(detalle.numeroFactura);
        if (!config?.activo) {
          this.centrosCosto.set([]);
          this.loadingCentrosCosto.set(false);
          return;
        }
        this.configuracionSiigoService.centrosCosto().pipe(catchError(() => of([]))).subscribe({
          next: (centros) => {
            this.centrosCosto.set(centros ?? []);
            this.loadingCentrosCosto.set(false);
            if (centros?.length === 1) {
              this.costCenterId.set(centros[0].id);
            }
          },
          error: () => this.loadingCentrosCosto.set(false),
        });
      },
      error: (err) => {
        this.loadingCentrosCosto.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
  }

  cerrarDetalle(): void {
    this.compraSeleccionada.set(null);
    this.avisoProveedor.set(null);
    this.paso.set('detalle');
    this.historial.set([]);
    this.imprimiendoId.set(null);
    this.editMode.set(false);
    this.showProveedorModal.set(false);
    this.costCenterId.set(null);
    this.receiptPrefix.set('');
    this.receiptNumber.set('');
    this.centrosCosto.set([]);
  }

  activarEdicion(): void {
    const compra = this.compraSeleccionada();
    if (!compra || this.loadingEdicion()) {
      return;
    }

    if (this.parametrizacionEdicionCargada()) {
      this.entrarEdicion(compra);
      return;
    }

    this.loadingEdicion.set(true);
    this.error.set(null);
    forkJoin({
      tipos: this.tiposEmpaqueService.getAll(),
      lectura: this.configuracionLecturaPesoService.get(),
    }).subscribe({
      next: ({ tipos, lectura }) => {
        this.tiposEmpaque.set(tipos);
        this.lecturaPeso.set(lectura.preCompra);
        this.parametrizacionEdicionCargada.set(true);
        this.loadingEdicion.set(false);
        this.entrarEdicion(compra);
      },
      error: (err) => {
        this.loadingEdicion.set(false);
        this.error.set(
          this.extractErrorMessage(err, 'No se pudo cargar la parametrización para editar.')
        );
      },
    });
  }

  cancelarEdicion(): void {
    const compra = this.compraSeleccionada();
    if (compra) {
      this.syncEditState(compra);
    }
    this.editMode.set(false);
  }

  private entrarEdicion(compra: Compra): void {
    this.syncEditState(compra);
    this.editMode.set(true);
  }

  abrirModalProveedor(): void {
    this.showProveedorModal.set(true);
  }

  cerrarModalProveedor(): void {
    this.showProveedorModal.set(false);
  }

  asignarProveedorAleatorio(): void {
    const compra = this.compraSeleccionada();
    if (!compra || this.proveedorEdit()?.tipo !== 'EXTERNO' || this.asignandoAleatorio()) {
      return;
    }

    this.asignandoAleatorio.set(true);
    this.error.set(null);
    this.avisoProveedor.set(null);
    this.comprasService.asignarProveedorAleatorio(compra.id).subscribe({
      next: (actualizada) => {
        this.asignandoAleatorio.set(false);
        this.compraSeleccionada.set(actualizada);
        this.syncEditState(actualizada);
        this.avisoProveedor.set(
          `Proveedor asignado: ${actualizada.proveedorNombre}. Se equilibra el número de compras del mes.`
        );
        if (this.paso() === 'historial') {
          this.cargarHistorial();
        }
        this.loadCompras();
      },
      error: (err) => {
        this.asignandoAleatorio.set(false);
        this.error.set(this.extractErrorMessage(err, 'No se pudo asignar un proveedor externo.'));
      },
    });
  }

  seleccionarProveedor(proveedor: CompraProveedorSeleccion): void {
    this.proveedorEdit.set(proveedor);
    this.showProveedorModal.set(false);
    if (this.paso() === 'historial') {
      this.cargarHistorial();
    }
  }

  irAPaso(paso: PasoValidacion): void {
    this.paso.set(paso);
    if (paso === 'historial') {
      this.cargarHistorial();
    }
  }

  cargarHistorial(): void {
    const proveedor = this.proveedorEdit();
    if (!proveedor?.proveedorId) {
      this.historial.set([]);
      return;
    }

    this.loadingHistorial.set(true);
    this.comprasService.listar('CONFIRMADA').subscribe({
      next: (data) => {
        this.historial.set(
          (data ?? []).filter(
            (compra) =>
              compra.proveedorTipo === proveedor.tipo && compra.proveedorId === proveedor.proveedorId
          )
        );
        this.loadingHistorial.set(false);
      },
      error: (err) => {
        this.loadingHistorial.set(false);
        this.historial.set([]);
        this.error.set(this.extractErrorMessage(err, 'No se pudo cargar el historial de compras.'));
      },
    });
  }

  imprimirComprobanteActual(): void {
    const compra = this.compraSeleccionada();
    const proveedor = this.proveedorEdit();
    if (!compra || !proveedor) {
      return;
    }

    const user = this.auth.currentUser();
    const nombreUsuario = [user?.nombre, user?.apellido].filter(Boolean).join(' ').trim();
    this.facturaPrintService.imprimir({
      factura: compra.numeroFactura,
      fecha: new Date(compra.createdAt),
      comercioNombre: user?.comercioNombre ?? 'Comercio',
      usuarioNombre: nombreUsuario || user?.username || compra.usuarioRegistroNombre || 'Usuario',
      usuarioUsername: user?.username ?? compra.usuarioRegistroNombre ?? '',
      proveedor,
      items: this.itemsEdit().map((item) => ({
        nombre: item.producto.nombreInterno,
        pesoKg: this.pesoNetoItem(item),
        precioKg: productoPrecioKg(item.producto),
        total: this.itemTotal(item),
        empaque: this.empaqueLabel(item.empaque),
        unidades: productoEsUnidad(item.producto) ? unidadesItem(item.unidades) : undefined,
      })),
      total: this.subtotalEdit(),
      pesoTotal: this.pesoNetoTotalEdit(),
    });
  }

  imprimirComprobanteHistorial(compra: Compra): void {
    if (this.imprimiendoId() != null) {
      return;
    }

    this.imprimiendoId.set(compra.id);
    this.error.set(null);
    this.comprasService.obtener(compra.id).subscribe({
      next: (detalle) => {
        this.imprimiendoId.set(null);
        this.imprimirCompraGuardada(detalle);
      },
      error: (err) => {
        this.imprimiendoId.set(null);
        this.error.set(this.extractErrorMessage(err, 'No se pudo imprimir el comprobante.'));
      },
    });
  }

  private imprimirCompraGuardada(compra: Compra): void {
    const user = this.auth.currentUser();
    const nombreUsuario = [user?.nombre, user?.apellido].filter(Boolean).join(' ').trim();
    const fecha = compra.confirmedAt ?? compra.createdAt;

    this.facturaPrintService.imprimir({
      factura: compra.numeroFactura,
      fecha: new Date(fecha),
      comercioNombre: user?.comercioNombre ?? 'Comercio',
      usuarioNombre: compra.usuarioRegistroNombre || nombreUsuario || user?.username || 'Usuario',
      usuarioUsername: compra.usuarioRegistroNombre || user?.username || '',
      proveedor: compraProveedorFromCompra(compra),
      items: (compra.detalle ?? []).map((linea) => ({
        nombre: linea.productoNombre ?? `Producto ${linea.productoId}`,
        pesoKg: Number(linea.pesoKg) || 0,
        precioKg: Number(linea.precioUnitario) || 0,
        total: Number(linea.subtotal) || 0,
        empaque: this.empaqueLabel(linea.empaque),
        unidades: linea.unidades && linea.unidades > 0 ? Number(linea.unidades) : undefined,
      })),
      total: Number(compra.total) || 0,
      pesoTotal: Number(compra.pesoTotal) || 0,
    });
  }

  ajustarUnidades(lineaId: number | undefined, delta: number): void {
    if (lineaId == null) return;
    this.itemsEdit.update((list) =>
      list.map((item) => {
        if (item.lineaId !== lineaId || !productoEsUnidad(item.producto)) {
          return item;
        }
        return { ...item, unidades: Math.max(1, unidadesItem(item.unidades) + delta) };
      })
    );
  }

  onUnidadesInput(lineaId: number | undefined, value: string): void {
    if (lineaId == null) return;
    const parsed = parseInt(value.replace(/\D/g, ''), 10);
    if (Number.isNaN(parsed)) return;
    this.itemsEdit.update((list) =>
      list.map((item) => {
        if (item.lineaId !== lineaId || !productoEsUnidad(item.producto)) {
          return item;
        }
        return { ...item, unidades: Math.max(1, parsed) };
      })
    );
  }

  ajustarPeso(lineaId: number | undefined, delta: number): void {
    if (lineaId == null || !this.permiteManual()) {
      return;
    }
    this.itemsEdit.update((list) =>
      list.map((item) => {
        if (item.lineaId !== lineaId) return item;
        const peso = Math.max(0.5, Math.round((item.pesoKg + delta) * 2) / 2);
        return { ...item, pesoKg: peso };
      })
    );
  }

  onPesoInput(lineaId: number | undefined, value: string): void {
    if (lineaId == null || !this.permiteManual()) {
      return;
    }
    const parsed = parseFloat(value.replace(',', '.'));
    if (Number.isNaN(parsed)) return;
    this.itemsEdit.update((list) =>
      list.map((item) => {
        if (item.lineaId !== lineaId) return item;
        return { ...item, pesoKg: Math.max(0.001, parsed) };
      })
    );
  }

  detectarPeso(lineaId: number | undefined): void {
    if (lineaId == null || !this.permiteBascula() || this.leyendoPesoId() != null) {
      return;
    }

    this.leyendoPesoId.set(lineaId);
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
        const actual = this.itemsEdit().find((i) => i.lineaId === lineaId);
        if (!actual) return;
        const neto = Math.max(0.001, Math.round(kg * 1000) / 1000);
        this.itemsEdit.update((list) =>
          list.map((item) => (item.lineaId === lineaId ? { ...item, pesoKg: neto } : item))
        );
        this.mensaje.set(
          `Peso detectado: ${this.formatPeso(kg)} KG (${lectura.gramos} g)`
        );
      },
      error: (err) => {
        this.leyendoPesoId.set(null);
        this.error.set(this.extractErrorMessage(err, 'No se pudo leer la báscula.'));
      },
    });
  }

  setEmpaque(lineaId: number | undefined, empaque: EmpaqueTipo): void {
    if (lineaId == null) return;
    this.itemsEdit.update((list) =>
      list.map((item) => {
        if (item.lineaId !== lineaId) return item;
        const sin = esSinEmpaque(empaque);
        return {
          ...item,
          empaque,
          cantidadEmpaques: sin ? 0 : Math.max(1, item.cantidadEmpaques || 1),
        };
      })
    );
  }

  setCantidadEmpaques(lineaId: number | undefined, value: string | number): void {
    if (lineaId == null) return;
    const parsed = parseInt(String(value).replace(/\D/g, ''), 10);
    if (Number.isNaN(parsed)) return;
    this.itemsEdit.update((list) =>
      list.map((item) =>
        item.lineaId === lineaId ? { ...item, cantidadEmpaques: Math.max(0, parsed) } : item
      )
    );
  }

  guardarCambios(): void {
    const compra = this.compraSeleccionada();
    const proveedor = this.proveedorEdit();
    if (!compra || !proveedor) {
      this.error.set('Seleccione un proveedor válido.');
      return;
    }
    if (this.itemsEdit().length === 0) {
      this.error.set('La pre-compra debe tener al menos un producto.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    const payload = this.buildPayload(proveedor);

    this.comprasService.actualizar(compra.id, payload).subscribe({
      next: (actualizada) => {
        this.saving.set(false);
        this.compraSeleccionada.set(actualizada);
        this.syncEditState(actualizada);
        this.editMode.set(false);
        this.mensaje.set('Pre-compra actualizada correctamente.');
        this.loadCompras();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
  }

  confirmarCompra(): void {
    const compra = this.compraSeleccionada();
    const proveedor = this.proveedorEdit();
    if (!compra || !proveedor) {
      this.error.set('Seleccione un proveedor válido.');
      return;
    }
    if (this.itemsEdit().length === 0) {
      this.error.set('La pre-compra debe tener al menos un producto.');
      return;
    }
    if (this.requiereDocumentoSoporte()) {
      if (this.centrosCosto().length > 0 && this.costCenterId() == null) {
        this.error.set('Seleccione el centro de costo para el documento soporte.');
        return;
      }
      if (!this.receiptPrefix().trim()) {
        this.error.set('Ingrese el prefijo del comprobante del proveedor.');
        return;
      }
      if (!this.receiptNumber().trim()) {
        this.error.set('Ingrese el consecutivo del comprobante del proveedor.');
        return;
      }
    }

    this.confirmDialog
      .confirm({
        title: 'Confirmar pre-compra',
        message: '¿Confirmar esta pre-compra? Se actualizará el inventario.',
        confirmLabel: 'Confirmar',
        cancelLabel: 'Cancelar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.ejecutarConfirmacionCompra(compra, proveedor);
      });
  }

  anularCompra(): void {
    const compra = this.compraSeleccionada();
    if (!compra) return;

    this.confirmDialog
      .confirm({
        title: 'Anular pre-compra',
        message: `¿Anular la pre-compra ${compra.numeroFactura}? El estado pasará a cancelada.`,
        confirmLabel: 'Anular',
        cancelLabel: 'Volver',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.ejecutarAnulacionCompra(compra);
      });
  }

  private ejecutarAnulacionCompra(compra: Compra): void {
    this.saving.set(true);
    this.error.set(null);

    this.comprasService.anular(compra.id).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.mensaje.set(res.mensaje);
        this.cerrarDetalle();
        this.loadCompras();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
  }

  private ejecutarConfirmacionCompra(
    compra: Compra,
    proveedor: CompraProveedorSeleccion
  ): void {
    this.saving.set(true);
    this.error.set(null);
    const payload = this.buildPayload(proveedor);
    const request$ = this.comprasService.confirmar(compra.id, payload);

    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.mensaje.set(res.mensaje);
        this.cerrarDetalle();
        this.loadCompras();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.extractErrorMessage(err));
      },
    });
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
    return this.redondearMoneda(
      totalLineaMedida(item.producto, this.pesoNetoItem(item), item.unidades, 'compra')
    );
  }

  empaqueLabel(empaque?: EmpaqueTipo | string | null): string {
    if (esSinEmpaque(empaque)) {
      return 'Sin empaque';
    }
    if (!empaque) return '—';
    const tipo = this.tiposEmpaque().find((t) => t.nombre === empaque);
    if (!tipo) {
      return empaque;
    }
    return `${tipo.nombre} (${this.formatPeso(tipo.peso)} KG)`;
  }

  esEmpaqueFueraDeCatalogo(empaque?: string | null): boolean {
    if (esSinEmpaque(empaque)) {
      return false;
    }
    if (!empaque?.trim()) {
      return false;
    }
    return !this.tiposEmpaque().some((t) => t.nombre === empaque);
  }

  private empaquePorDefecto(): string {
    return EMPAQUE_SIN_NOMBRE;
  }

  requiereDocumentoSoporte(): boolean {
    const proveedor = this.proveedorEdit();
    if (!proveedor || proveedor.tipo !== 'EXTERNO') {
      return true;
    }
    return !!proveedor.aplicaFacturacionDian || !!proveedor.facturacionDirecta;
  }

  documentoSoportePendiente(): boolean {
    if (!this.requiereDocumentoSoporte()) {
      return false;
    }
    return (
      this.loadingCentrosCosto() ||
      (this.centrosCosto().length > 0 && this.costCenterId() == null) ||
      !this.receiptPrefix().trim() ||
      !this.receiptNumber().trim()
    );
  }

  private syncEditState(compra: Compra): void {
    this.proveedorEdit.set(compraProveedorFromCompra(compra));
    this.itemsEdit.set(this.mapDetalleToItems(compra));
  }

  private redondearMoneda(value: number): number {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  private productoDesdeLinea(linea: CompraDetalleLinea): Producto {
    const porUnidad = !!linea.unidades && linea.unidades > 0;
    return {
      id: linea.productoId,
      comercioId: 0,
      nombreInterno: linea.productoNombre ?? `Producto ${linea.productoId}`,
      activo: true,
      estado: 'ACTIVO',
      fechaEstado: new Date(0).toISOString(),
      precioCompra: porUnidad
        ? (Number(linea.subtotal) || 0) / linea.unidades!
        : linea.precioUnitario ?? null,
      precioVenta: null,
      tipoMedida: porUnidad ? 'UNIDAD' : 'PESO',
    };
  }

  private mapDetalleToItems(compra: Compra): CompraDetalleItem[] {
    return compra.detalle.map((linea, index) => {
      const producto = this.productoDesdeLinea(linea);
      const raw = linea.empaque?.trim() ?? '';
      const empaque = esSinEmpaque(raw) ? EMPAQUE_SIN_NOMBRE : raw;

      return {
        lineaId: linea.id ?? index + 1,
        productoId: linea.productoId,
        producto,
        pesoKg: Number(linea.pesoKg) || 0,
        empaque,
        unidades: productoEsUnidad(producto) ? unidadesItem(linea.unidades) : undefined,
        cantidadEmpaques: esSinEmpaque(empaque)
          ? 0
          : linea.cantidadEmpaques != null
            ? Number(linea.cantidadEmpaques)
            : 1,
      };
    });
  }

  private buildPayload(proveedor: CompraProveedorSeleccion) {
    return {
      proveedor,
      items: this.itemsEdit(),
      total: this.redondearMoneda(this.subtotalEdit()),
      pesoTotal: this.pesoNetoTotalEdit(),
      costCenterId: this.costCenterId(),
      supplierReceiptPrefix: this.receiptPrefix().trim(),
      supplierReceiptNumber: this.receiptNumber().trim(),
    };
  }

  onReceiptPrefix(value: string): void {
    this.receiptPrefix.set((value ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 6));
  }

  onReceiptNumber(value: string): void {
    this.receiptNumber.set((value ?? '').replace(/\D+/g, '').slice(0, 11));
  }

  private sugerirComprobanteProveedor(numeroFactura: string | null | undefined): void {
    this.receiptPrefix.set('DEM');
    const secuencia = Number((numeroFactura ?? '').replace(/\D+/g, ''));
    const inicial = this.consecutivoComprobanteInicial();
    if (inicial != null && inicial > 1 && Number.isFinite(secuencia) && secuencia > 0) {
      this.onReceiptNumber(String(inicial + secuencia - 1));
      return;
    }
    this.onReceiptNumber(numeroFactura ?? '');
  }

  private extractErrorMessage(
    err: { error?: { message?: string; errors?: Record<string, string> } },
    fallback = 'Ocurrió un error al procesar la solicitud.'
  ): string {
    const body = err.error;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first) return first;
    }
    return body?.message ?? fallback;
  }
}
