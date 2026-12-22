import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
import { Compra, RegistrarCompraResponse } from '../../core/models/compra-registro.model';
import { SiigoCatalogoItem } from '../../core/models/configuracion-siigo.model';
import { CajaSaldo } from '../../core/models/caja.model';
import { PROVEEDOR_TABS, ProveedorTabConfig, TipoProveedor } from '../../core/models/proveedor.model';
import {
  mapExternoPendiente,
  mapInternoPendiente,
  RetribucionExterno,
  RetribucionInterno,
  RetribucionProveedorPendiente,
} from '../../core/models/retribucion.model';
import { AuthService } from '../../core/services/auth.service';
import { CajaService } from '../../core/services/caja.service';
import { ComprasService } from '../../core/services/compras.service';
import { ConfiguracionSiigoService } from '../../core/services/configuracion-siigo.service';
import { PagoComprobantePrintService } from '../../core/services/pago-comprobante-print.service';
import { ProveedoresInternosService } from '../../core/services/proveedores-internos.service';
import { RetribucionService } from '../../core/services/retribucion.service';
import { esSinEmpaque } from '../../core/utils/empaque-peso.util';
import {
  formatCurrencyCo,
  parseCurrencyCo,
  resolveCurrencyCoCursor,
} from '../../core/utils/currency.util';
import { RpConfirmDialogService } from '../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';

@Component({
  selector: 'app-retribucion',
  standalone: true,
  imports: [DatePipe, RpModalComponent],
  templateUrl: './retribucion.component.html',
  styleUrl: './retribucion.component.scss',
})
export class RetribucionComponent implements OnInit {
  private readonly retribucionService = inject(RetribucionService);
  private readonly comprasService = inject(ComprasService);
  private readonly cajaService = inject(CajaService);
  private readonly confirmDialog = inject(RpConfirmDialogService);
  private readonly auth = inject(AuthService);
  private readonly pagoPrintService = inject(PagoComprobantePrintService);
  private readonly proveedoresInternosService = inject(ProveedoresInternosService);
  private readonly configuracionSiigo = inject(ConfiguracionSiigoService);

  readonly tabs = PROVEEDOR_TABS.map((tab) =>
    tab.id === 'EMPRESA' ? { ...tab, label: 'Empresas' } : tab
  );
  readonly tabActiva = signal<TipoProveedor>('INTERNO');
  readonly internos = signal<RetribucionInterno[]>([]);
  readonly externos = signal<RetribucionExterno[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly proveedorSeleccionado = signal<RetribucionProveedorPendiente | null>(null);
  readonly comprasPendientes = signal<Compra[]>([]);
  readonly loadingCompras = signal(false);
  readonly errorModal = signal<string | null>(null);

  readonly compraDetalleResumen = signal<Compra | null>(null);
  readonly compraDetalle = signal<Compra | null>(null);
  readonly loadingDetalle = signal(false);
  readonly savingPago = signal(false);
  readonly errorDetalle = signal<string | null>(null);

  readonly saldoCaja = signal<number | null>(null);
  readonly cajaAbierta = signal(false);
  readonly loadingCaja = signal(false);
  readonly cajaSaldos = signal<CajaSaldo[]>([]);
  readonly medioPagoId = signal<number | null>(null);
  readonly anticipoInicial = signal(0);
  readonly bonoAmbiental = signal(0);
  readonly bonoTransporte = signal(0);
  readonly bonoAmbientalDisplay = signal(formatCurrencyCo(0));
  readonly bonoTransporteDisplay = signal(formatCurrencyCo(0));
  readonly anticipoManual = signal<number | null>(null);
  readonly modificarAnticipoAbierto = signal(false);
  readonly anticipoModalValor = signal(0);
  readonly anticipoModalDisplay = signal(formatCurrencyCo(0));
  readonly errorAnticipoModal = signal<string | null>(null);

  readonly siigoActivo = signal(false);
  readonly loadingRecibo = signal(false);
  readonly fechaElaboracion = signal('');
  readonly paymentTypeId = signal<number | null>(null);
  readonly mediosSiigo = signal<SiigoCatalogoItem[]>([]);
  readonly tipoEgresoNombre = signal<string | null>(null);
  readonly tipoEgresoConfigurado = signal(false);
  readonly monedaCodigo = signal('COP');
  readonly tasaCambio = signal<number | null>(null);

  readonly tabConfig = computed(
    () => this.tabs.find((tab) => tab.id === this.tabActiva()) ?? this.tabs[0]
  );

  readonly esTabInterna = computed(() => this.tabActiva() === 'INTERNO');
  readonly esTabExterna = computed(() => this.tabActiva() === 'EXTERNO');
  readonly esTabEmpresa = computed(() => this.tabActiva() === 'EMPRESA');

  ngOnInit(): void {
    this.cargarSaldoCaja();
    this.loadTab();
  }

  setTab(tab: ProveedorTabConfig): void {
    if (this.tabActiva() === tab.id) {
      return;
    }
    this.tabActiva.set(tab.id);
    this.cerrarValidacion();
    this.loadTab();
  }

  loadTab(): void {
    this.error.set(null);

    if (this.tabActiva() === 'INTERNO') {
      this.loadInternos();
      return;
    }

    if (this.tabActiva() === 'EXTERNO') {
      this.loadExternos();
      return;
    }

    this.internos.set([]);
    this.externos.set([]);
    this.loading.set(false);
  }

  abrirValidacionInterno(item: RetribucionInterno): void {
    this.abrirValidacion(mapInternoPendiente(item));
  }

  abrirValidacionExterno(item: RetribucionExterno): void {
    this.abrirValidacion(mapExternoPendiente(item));
  }

  abrirValidacion(item: RetribucionProveedorPendiente): void {
    this.cerrarDetalle();
    this.proveedorSeleccionado.set(item);
    this.comprasPendientes.set([]);
    this.errorModal.set(null);
    this.loadingCompras.set(true);
    this.cargarAnticipoInicial(item);

    this.cargarComprasPendientes(item).subscribe({
      next: (data) => {
        this.comprasPendientes.set(data);
        this.loadingCompras.set(false);
      },
      error: (err) => {
        this.loadingCompras.set(false);
        this.errorModal.set(this.extractErrorMessage(err, 'No se pudieron cargar las compras.'));
      },
    });
  }

  cerrarValidacion(): void {
    this.cerrarDetalle();
    this.proveedorSeleccionado.set(null);
    this.anticipoInicial.set(0);
    this.comprasPendientes.set([]);
    this.errorModal.set(null);
    this.loadingCompras.set(false);
  }

  abrirDetalle(compra: Compra): void {
    this.compraDetalleResumen.set(compra);
    this.errorDetalle.set(null);
    this.resetBonos();
    this.syncMedioPagoPorDefecto();
    this.cargarParametrosRecibo();

    const lineas = compra.detalle ?? [];
    if (lineas.length > 0) {
      this.compraDetalle.set({ ...compra, detalle: lineas });
      this.loadingDetalle.set(false);
      return;
    }

    this.compraDetalle.set(null);
    this.loadingDetalle.set(true);

    this.comprasService.obtener(compra.id).subscribe({
      next: (detalle) => {
        this.compraDetalle.set({
          ...detalle,
          detalle: detalle.detalle ?? [],
        });
        this.loadingDetalle.set(false);
      },
      error: (err) => {
        this.loadingDetalle.set(false);
        this.errorDetalle.set(this.extractErrorMessage(err, 'No se pudo cargar el detalle.'));
      },
    });
  }

  cerrarDetalle(): void {
    this.compraDetalleResumen.set(null);
    this.compraDetalle.set(null);
    this.errorDetalle.set(null);
    this.resetBonos();
    this.loadingDetalle.set(false);
    this.savingPago.set(false);
    this.loadingRecibo.set(false);
  }

  cambiarFechaElaboracion(event: Event): void {
    this.fechaElaboracion.set((event.target as HTMLInputElement).value);
    this.errorDetalle.set(null);
  }

  cambiarPagoSiigo(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.paymentTypeId.set(Number.isFinite(value) && value > 0 ? value : null);
    this.errorDetalle.set(null);
  }

  pagoBloqueado(total: number): boolean {
    if (this.savingPago() || this.loadingRecibo() || this.loadingDetalle()) {
      return true;
    }
    if (this.bonosExceden(total)) {
      return true;
    }
    const neto = this.netoAPagar(total, true);
    if (neto > 0 && (!this.cajaAbierta() || this.medioPagoId() == null)) {
      return true;
    }
    if (!this.siigoActivo() || !this.aplicaFacturacionDian()) {
      return false;
    }
    return (
      !this.fechaElaboracion() ||
      !this.tipoEgresoConfigurado() ||
      (this.mediosSiigo().length > 0 && this.paymentTypeId() == null)
    );
  }

  seleccionarMedioPago(id: number): void {
    this.medioPagoId.set(id);
    this.errorDetalle.set(null);
  }

  saldoMedioInsuficiente(saldo: CajaSaldo, total: number): boolean {
    return Number(saldo.saldoActual ?? 0) + 0.009 < this.netoAPagar(total, true);
  }

  onBonoInput(event: Event, tipo: 'ambiental' | 'transporte'): void {
    const input = event.target as HTMLInputElement;
    const selectionStart = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, selectionStart).replace(/\D/g, '').length;
    const parsed = parseCurrencyCo(input.value) ?? 0;
    const formatted = formatCurrencyCo(parsed);
    if (tipo === 'ambiental') {
      this.bonoAmbiental.set(parsed);
      this.bonoAmbientalDisplay.set(formatted);
    } else {
      this.bonoTransporte.set(parsed);
      this.bonoTransporteDisplay.set(formatted);
    }
    input.value = formatted;
    const cursor = resolveCurrencyCoCursor(formatted, digitsBefore);
    requestAnimationFrame(() => input.setSelectionRange(cursor, cursor));
    this.errorDetalle.set(null);
  }

  bonosExceden(total: number): boolean {
    return this.bonos() > (Number(total) || 0) + 0.009;
  }

  aplicaBonos(): boolean {
    return this.proveedorSeleccionado()?.tipo !== 'EXTERNO';
  }

  aplicaFacturacionDian(): boolean {
    const proveedor = this.proveedorSeleccionado();
    if (!proveedor || proveedor.tipo !== 'EXTERNO') {
      return true;
    }
    return !!proveedor.aplicaFacturacionDian || !!proveedor.facturacionDirecta;
  }

  nombreExterno(item: {
    nombre: string;
    aplicaFacturacionDian?: boolean;
    facturacionDirecta?: boolean;
  }): string {
    return item.aplicaFacturacionDian && !item.facturacionDirecta ? '—' : item.nombre;
  }

  tituloValidacion(proveedor: RetribucionProveedorPendiente): string {
    return this.ocultaNombreAleatorio(proveedor) ? 'Validar' : `Validar — ${proveedor.nombre}`;
  }

  nombreProveedorDetalle(nombre?: string | null): string {
    if (this.ocultaNombreAleatorio(this.proveedorSeleccionado())) {
      return '—';
    }
    return nombre?.trim() || '—';
  }

  private ocultaNombreAleatorio(
    proveedor: RetribucionProveedorPendiente | null | undefined
  ): boolean {
    return (
      proveedor?.tipo === 'EXTERNO' &&
      !!proveedor.aplicaFacturacionDian &&
      !proveedor.facturacionDirecta
    );
  }

  anticipoAplicable(total: number, conBonos = false): number {
    const partes = this.liquidarPago(total, conBonos);
    return partes.anticipo;
  }

  netoAPagar(total: number, conBonos = false): number {
    return this.liquidarPago(total, conBonos).neto;
  }

  /**
   * Con anticipo pendiente, el anticipo aplicado y el neto de caja no cambian
   * al definir bono ambiental o de transporte: el anticipo cubre esos bonos.
   * Sin anticipo, los bonos sí reducen el neto.
   */
  private liquidarPago(total: number, conBonos: boolean): { anticipo: number; neto: number } {
    const compra = Math.max(0, Number(total) || 0);
    const saldo = this.saldoAnticipoPendiente();
    const base = Math.min(saldo, compra);
    const manual = conBonos ? this.anticipoManual() : null;
    const anticipo = manual == null ? base : Math.min(Math.max(0, manual), base);
    const bonos = conBonos && anticipo <= 0 ? this.bonos() : 0;
    return { anticipo, neto: Math.max(0, compra - anticipo - bonos) };
  }

  saldoAnticipoPendiente(): number {
    const proveedor = this.proveedorSeleccionado();
    return proveedor?.tipo === 'INTERNO'
      ? Math.max(0, Number(proveedor.totalAnticiposPendientes) || 0)
      : 0;
  }

  hayAnticipoPendiente(): boolean {
    return this.saldoAnticipoPendiente() > 0;
  }

  abrirModificarAnticipo(): void {
    const detalle = this.compraDetalle();
    if (!detalle) {
      return;
    }
    const actual = this.anticipoAplicable(Number(detalle.total) || 0, true);
    this.anticipoModalValor.set(actual);
    this.anticipoModalDisplay.set(formatCurrencyCo(actual));
    this.errorAnticipoModal.set(null);
    this.modificarAnticipoAbierto.set(true);
  }

  cerrarModificarAnticipo(): void {
    this.modificarAnticipoAbierto.set(false);
    this.errorAnticipoModal.set(null);
  }

  onAnticipoModalInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selectionStart = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, selectionStart).replace(/\D/g, '').length;
    const parsed = parseCurrencyCo(input.value) ?? 0;
    const formatted = formatCurrencyCo(parsed);
    this.anticipoModalValor.set(parsed);
    this.anticipoModalDisplay.set(formatted);
    input.value = formatted;
    const cursor = resolveCurrencyCoCursor(formatted, digitsBefore);
    requestAnimationFrame(() => input.setSelectionRange(cursor, cursor));
    this.errorAnticipoModal.set(null);
  }

  aplicarAnticipoManual(): void {
    const detalle = this.compraDetalle();
    if (!detalle) {
      return;
    }
    const compra = Math.max(0, Number(detalle.total) || 0);
    const saldo = this.saldoAnticipoPendiente();
    const valor = Math.max(0, this.anticipoModalValor());
    if (valor > saldo + 0.009) {
      this.errorAnticipoModal.set(
        `El anticipo supera el saldo pendiente (${this.formatCurrency(saldo)}).`,
      );
      return;
    }
    if (valor > compra + 0.009) {
      this.errorAnticipoModal.set(
        `El anticipo supera el total de la compra (${this.formatCurrency(compra)}).`,
      );
      return;
    }
    this.anticipoManual.set(valor);
    this.cerrarModificarAnticipo();
  }

  netoConAnticipo(total: number, anticipo: number): number {
    const compra = Math.max(0, Number(total) || 0);
    const usado = Math.max(0, anticipo);
    if (usado > 0) {
      return Math.max(0, compra - usado);
    }
    return Math.max(0, compra - this.bonos());
  }

  private bonos(): number {
    if (!this.aplicaBonos()) {
      return 0;
    }
    return Math.max(0, this.bonoAmbiental()) + Math.max(0, this.bonoTransporte());
  }

  private resetBonos(): void {
    this.bonoAmbiental.set(0);
    this.bonoTransporte.set(0);
    this.bonoAmbientalDisplay.set(formatCurrencyCo(0));
    this.bonoTransporteDisplay.set(formatCurrencyCo(0));
    this.anticipoManual.set(null);
    this.cerrarModificarAnticipo();
  }

  aceptarPago(): void {
    const compra = this.compraDetalle();
    if (!compra || this.savingPago()) {
      return;
    }

    this.errorDetalle.set(null);
    this.savingPago.set(true);

    this.cajaService.obtenerActual().subscribe({
      next: (caja) => {
        this.savingPago.set(false);

        const totalCompra = Number(compra.total) || 0;
        const anticipo = this.anticipoAplicable(totalCompra, true);
        const netoPago = this.netoAPagar(totalCompra, true);
        const bonoAmbiental = this.aplicaBonos() ? this.bonoAmbiental() : 0;
        const bonoTransporte = this.aplicaBonos() ? this.bonoTransporte() : 0;

        if (this.bonosExceden(totalCompra)) {
          this.errorDetalle.set('Los bonos superan el total de la compra.');
          return;
        }

        if (!caja) {
          this.cajaAbierta.set(false);
          this.saldoCaja.set(0);
          this.cajaSaldos.set([]);
          if (netoPago > 0) {
            this.errorDetalle.set(
              'Debe abrir la caja antes de registrar el pago de la retribución.'
            );
            return;
          }
        } else {
          this.cajaAbierta.set(true);
          this.saldoCaja.set(Number(caja.saldoActual ?? 0));
          this.cajaSaldos.set(caja.saldos ?? []);
          this.syncMedioPagoPorDefecto();
        }

        const saldos = this.cajaSaldos();

        if (netoPago > 0) {
          const medioId = this.medioPagoId();
          if (medioId == null) {
            this.errorDetalle.set('Seleccione el medio de caja desde el que se realizará el pago.');
            return;
          }

          const medio = saldos.find((saldo) => saldo.medioCajaId === medioId);
          const saldoMedio = Number(medio?.saldoActual ?? 0);
          if (saldoMedio < netoPago) {
            this.errorDetalle.set(
              `Saldo insuficiente en ${medio?.medioNombre ?? 'el medio seleccionado'}. Disponible: ${this.formatCurrency(saldoMedio)}. Requerido: ${this.formatCurrency(netoPago)}.`
            );
            return;
          }
        }

        if (this.siigoActivo() && this.aplicaFacturacionDian()) {
          if (!this.tipoEgresoConfigurado()) {
            this.errorDetalle.set(
              'Configure el tipo de comprobante de egreso en Parametrización, Siigo Nube, Egresos.'
            );
            return;
          }
          if (!this.fechaElaboracion()) {
            this.errorDetalle.set('Seleccione la fecha de elaboración del recibo.');
            return;
          }
          if (this.mediosSiigo().length > 0 && this.paymentTypeId() == null) {
            this.errorDetalle.set('Seleccione de dónde sale el dinero.');
            return;
          }
        }

        const medioNombre =
          netoPago > 0
            ? (saldos.find((saldo) => saldo.medioCajaId === this.medioPagoId())?.medioNombre ?? 'caja')
            : null;
        const pagoSiigo = this.mediosSiigo().find((medio) => medio.id === this.paymentTypeId());
        const anticipoTexto =
          anticipo > 0
            ? ` Se descontará ${this.formatCurrency(anticipo)} de anticipos.`
            : '';
        const bonosTexto =
          bonoAmbiental + bonoTransporte > 0
            ? ` Se descontará ${this.formatCurrency(bonoAmbiental)} de bono ambiental y ${this.formatCurrency(bonoTransporte)} de bono transporte.`
            : '';
        const origenTexto =
          netoPago > 0
            ? ` Se pagará ${this.formatCurrency(netoPago)} desde ${medioNombre}.`
            : anticipo > 0 && bonoAmbiental + bonoTransporte === 0
              ? ' El anticipo cubre el total; no se descuenta de caja.'
              : ' Los descuentos cubren el total; no se descuenta de caja.';
        const reciboTexto = this.siigoActivo()
          ? ` Recibo de pago del ${this.fechaElaboracion()}${pagoSiigo ? `, desde ${pagoSiigo.nombre}` : ''}.`
          : '';

        this.confirmDialog
          .confirm({
            title: 'Registrar pago',
            message: this.aplicaFacturacionDian()
              ? `¿Registrar el pago de la compra ${compra.numeroFactura} y enviarlo a Siigo como pago al proveedor? Total ${this.formatCurrency(totalCompra)}.${bonosTexto}${anticipoTexto}${origenTexto}${reciboTexto}`
              : `¿Registrar el pago de la compra ${compra.numeroFactura}? Total ${this.formatCurrency(totalCompra)}.${origenTexto}`,
            confirmLabel: 'Pagar',
            cancelLabel: 'Cancelar',
          })
          .subscribe((confirmed) => {
            if (!confirmed) {
              return;
            }
            this.ejecutarRegistroPago(compra);
          });
      },
      error: (err) => {
        this.savingPago.set(false);
        this.errorDetalle.set(
          this.extractErrorMessage(err, 'No se pudo validar el saldo de caja.')
        );
      },
    });
  }

  private ejecutarRegistroPago(compra: Compra): void {
    const totalCompra = Number(compra.total) || 0;
    const anticipoConfirmado = this.anticipoAplicable(totalCompra, true);
    const netoPago = this.netoAPagar(totalCompra, true);
    const medioCajaId = this.medioPagoId();
    if (netoPago > 0 && medioCajaId == null) {
      this.errorDetalle.set('Seleccione el medio de caja desde el que se realizará el pago.');
      return;
    }

    this.savingPago.set(true);
    this.errorDetalle.set(null);

    const detalle = this.compraDetalle() ?? compra;
    const proveedor = this.proveedorSeleccionado();
    const bonoAmbiental = this.aplicaBonos() ? this.bonoAmbiental() : 0;
    const bonoTransporte = this.aplicaBonos() ? this.bonoTransporte() : 0;

    this.comprasService
      .registrarPago(compra.id, {
        medioCajaId: netoPago > 0 ? medioCajaId : null,
        fechaElaboracion: this.fechaElaboracion() || null,
        paymentTypeId: this.paymentTypeId(),
        bonoAmbiental,
        bonoTransporte,
        anticipoAplicar: proveedor?.tipo === 'INTERNO' ? anticipoConfirmado : null,
      })
      .subscribe({
      next: (respuesta) => {
        this.imprimirComprobantePago(detalle, proveedor, respuesta, {
          anticipoAplicado: anticipoConfirmado,
          montoPagadoCaja: netoPago,
          bonoAmbiental,
          bonoTransporte,
        });
        this.savingPago.set(false);
        this.cerrarDetalle();
        this.cargarSaldoCaja();
        this.refrescarTrasPago();
      },
      error: (err) => {
        this.savingPago.set(false);
        this.errorDetalle.set(this.extractErrorMessage(err, 'No se pudo registrar el pago.'));
      },
    });
  }

  private cargarSaldoCaja(): void {
    this.loadingCaja.set(true);

    this.cajaService.obtenerActual().subscribe({
      next: (caja) => {
        if (caja) {
          this.cajaAbierta.set(true);
          this.saldoCaja.set(Number(caja.saldoActual ?? 0));
          this.cajaSaldos.set(caja.saldos ?? []);
          this.syncMedioPagoPorDefecto();
        } else {
          this.cajaAbierta.set(false);
          this.saldoCaja.set(0);
          this.cajaSaldos.set([]);
        }
        this.loadingCaja.set(false);
      },
      error: () => {
        this.cajaAbierta.set(false);
        this.saldoCaja.set(null);
        this.cajaSaldos.set([]);
        this.loadingCaja.set(false);
      },
    });
  }

  private imprimirComprobantePago(
    compra: Compra,
    proveedor: RetribucionProveedorPendiente | null,
    pago?: RegistrarCompraResponse,
    confirmado?: {
      anticipoAplicado: number;
      montoPagadoCaja: number;
      bonoAmbiental: number;
      bonoTransporte: number;
    }
  ): void {
    const user = this.auth.currentUser();
    const nombreUsuario = [user?.nombre, user?.apellido].filter(Boolean).join(' ').trim();
    const documento =
      proveedor?.documento != null
        ? `${proveedor.tipoDocumento ?? ''} ${proveedor.documento}`.trim()
        : null;

    const fallbackNombre =
      proveedor?.tipo === 'EXTERNO' ? 'Proveedor externo' : 'Proveedor interno';
    const ocultarNombre = this.ocultaNombreAleatorio(proveedor);

    this.pagoPrintService.imprimir({
      factura: compra.numeroFactura,
      fecha: new Date(),
      comercioNombre: user?.comercioNombre ?? 'Comercio',
      usuarioNombre: nombreUsuario || user?.username || 'Usuario',
      usuarioUsername: user?.username ?? '',
      beneficiarioNombre: ocultarNombre
        ? '—'
        : (proveedor?.nombre ?? compra.proveedorNombre ?? fallbackNombre),
      beneficiarioDocumento: documento,
      sucursalNombre: compra.sucursalNombre,
      anticipoInicial: this.anticipoInicial(),
      items: (compra.detalle ?? []).map((linea) => {
        const unidades = linea.unidades && linea.unidades > 0 ? linea.unidades : undefined;
        const subtotal = Number(linea.subtotal) || 0;
        return {
          nombre: linea.productoNombre ?? `Producto ${linea.productoId}`,
          pesoKg: Number(linea.pesoKg) || 0,
          precioKg: unidades ? subtotal / unidades : Number(linea.precioUnitario) || 0,
          total: subtotal,
          unidades,
        };
      }),
      total: confirmado?.montoPagadoCaja ?? Number(pago?.montoPagadoCaja ?? 0),
      totalCompra: Number(pago?.totalCompra ?? compra.total) || 0,
      anticipoAplicado: confirmado?.anticipoAplicado ?? Number(pago?.anticipoAplicado ?? 0),
      bonoAmbiental: confirmado?.bonoAmbiental ?? Number(pago?.bonoAmbiental ?? 0),
      bonoTransporte: confirmado?.bonoTransporte ?? Number(pago?.bonoTransporte ?? 0),
      pesoTotal: Number(compra.pesoTotal) || 0,
    });
  }

  private refrescarTrasPago(): void {
    const proveedor = this.proveedorSeleccionado();
    if (!proveedor) {
      this.loadTab();
      return;
    }

    this.loadingCompras.set(true);
    this.cargarComprasPendientes(proveedor).subscribe({
      next: (data) => {
        this.comprasPendientes.set(data);
        this.loadingCompras.set(false);
        this.loadTab();
        if (data.length === 0) {
          this.cerrarValidacion();
        }
      },
      error: (err) => {
        this.loadingCompras.set(false);
        this.errorModal.set(this.extractErrorMessage(err, 'No se pudieron cargar las compras.'));
        this.loadTab();
      },
    });
  }

  private cargarParametrosRecibo(): void {
    this.fechaElaboracion.set(fechaHoyBogota());
    this.paymentTypeId.set(null);
    this.mediosSiigo.set([]);
    this.tipoEgresoNombre.set(null);
    this.tipoEgresoConfigurado.set(false);
    this.monedaCodigo.set('COP');
    this.tasaCambio.set(null);
    this.siigoActivo.set(false);
    this.loadingRecibo.set(true);

    this.configuracionSiigo.get().subscribe({
      next: (config) => {
        const activo = config.activo && config.accessKeyConfigured;
        this.siigoActivo.set(activo);
        this.monedaCodigo.set(config.currencyCode || 'COP');
        this.tasaCambio.set(config.currencyExchangeRate ?? null);
        if (!activo) {
          this.loadingRecibo.set(false);
          return;
        }

        forkJoin({
          documentos: this.configuracionSiigo.documentos('RP').pipe(catchError(() => of([]))),
          medios: this.configuracionSiigo.mediosPago('RP').pipe(catchError(() => of([]))),
        }).subscribe({
          next: (data) => {
            const tipo = (data.documentos ?? []).find((item) => item.id === config.documentTypeRpId);
            this.tipoEgresoNombre.set(tipo?.nombre ?? null);
            this.tipoEgresoConfigurado.set(config.documentTypeRpId != null && !!tipo);
            this.mediosSiigo.set(data.medios ?? []);
            this.loadingRecibo.set(false);
          },
          error: () => {
            this.loadingRecibo.set(false);
            this.errorDetalle.set('No se pudieron cargar los parámetros del recibo de pago.');
          },
        });
      },
      error: () => {
        this.siigoActivo.set(false);
        this.loadingRecibo.set(false);
      },
    });
  }

  private syncMedioPagoPorDefecto(): void {
    const saldos = this.cajaSaldos();
    const actual = this.medioPagoId();
    if (actual && saldos.some((saldo) => saldo.medioCajaId === actual)) {
      return;
    }
    const efectivo = saldos.find((saldo) => saldo.medioTipo === 'EFECTIVO');
    this.medioPagoId.set(efectivo?.medioCajaId ?? saldos[0]?.medioCajaId ?? null);
  }

  private cargarAnticipoInicial(proveedor: RetribucionProveedorPendiente): void {
    if (proveedor.tipo !== 'INTERNO') {
      this.anticipoInicial.set(0);
      return;
    }

    this.proveedoresInternosService.listarAnticipos(proveedor.proveedorId).subscribe({
      next: (anticipos) => {
        this.anticipoInicial.set(
          (anticipos ?? [])
            .filter((item) => Number(item.saldoPendiente) > 0)
            .reduce((sum, item) => sum + (Number(item.saldoPendiente) || 0), 0)
        );
      },
      error: () => this.anticipoInicial.set(0),
    });
  }

  private cargarComprasPendientes(proveedor: RetribucionProveedorPendiente) {
    if (proveedor.tipo === 'EXTERNO') {
      return this.retribucionService.listarComprasPendientesExterno(proveedor.proveedorId);
    }
    return this.retribucionService.listarComprasPendientesInterno(proveedor.proveedorId);
  }

  empaqueLabel(empaque?: string | null): string {
    if (esSinEmpaque(empaque)) {
      return 'Sin empaque';
    }
    return empaque?.trim() || '—';
  }

  private loadInternos(): void {
    this.loading.set(true);

    this.retribucionService.listarInternosPendientesPago().subscribe({
      next: (data) => {
        this.internos.set(
          data.map((item) => {
            const anticipos = Number(item.totalAnticiposPendientes) || 0;
            const pendiente = Number(item.totalPendiente) || 0;
            return {
              ...item,
              totalAnticiposPendientes: anticipos,
              totalNetoPendiente: Number(item.totalNetoPendiente ?? Math.max(0, pendiente - anticipos)),
            };
          })
        );
        const selected = this.proveedorSeleccionado();
        if (selected?.tipo === 'INTERNO') {
          const actualizado = data.find((item) => item.recicladorId === selected.proveedorId);
          if (actualizado) {
            this.proveedorSeleccionado.set(mapInternoPendiente(actualizado));
          }
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.internos.set([]);
        this.error.set(this.extractErrorMessage(err, 'No se pudieron cargar los recicladores.'));
      },
    });
  }

  private loadExternos(): void {
    this.loading.set(true);

    this.retribucionService.listarExternosPendientesPago().subscribe({
      next: (data) => {
        this.externos.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.externos.set([]);
        this.error.set(
          this.extractErrorMessage(err, 'No se pudieron cargar los proveedores externos.')
        );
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

  private extractErrorMessage(
    err: { error?: { message?: string; errors?: Record<string, string> } },
    fallback: string
  ): string {
    const body = err.error;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first) return first;
    }
    return body?.message ?? fallback;
  }
}

function fechaHoyBogota(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}
