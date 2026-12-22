import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CAJA_CONCEPTO_LABEL,
  Caja,
  CajaMovimientoConcepto,
  CajaSaldo,
} from '../../core/models/caja.model';
import { MedioCaja, medioCajaDetalle } from '../../core/models/medio-caja.model';
import { AuthService } from '../../core/services/auth.service';
import { CajaCierrePrintService } from '../../core/services/caja-cierre-print.service';
import { CajaService } from '../../core/services/caja.service';
import { MediosCajaService } from '../../core/services/medios-caja.service';
import { TiposAbonoService } from '../../core/services/tipos-abono.service';
import { TipoAbono } from '../../core/models/tipo-abono.model';
import {
  formatCurrencyCo,
  parseCurrencyCo,
  resolveCurrencyCoCursor,
} from '../../core/utils/currency.util';
import { RpConfirmDialogService } from '../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';

interface SaldoAperturaFila {
  medio: MedioCaja;
  valor: number;
  display: string;
}

interface SaldoCierreFila {
  saldo: CajaSaldo;
  valor: number;
  display: string;
}

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [DatePipe, FormsModule, RpModalComponent],
  templateUrl: './caja.component.html',
  styleUrl: './caja.component.scss',
})
export class CajaComponent implements OnInit {
  private readonly cajaService = inject(CajaService);
  private readonly mediosCajaService = inject(MediosCajaService);
  private readonly tiposAbonoService = inject(TiposAbonoService);
  private readonly confirmDialog = inject(RpConfirmDialogService);
  private readonly auth = inject(AuthService);
  private readonly cierrePrintService = inject(CajaCierrePrintService);

  readonly tabs = [
    { id: 'movimientos' as const, label: 'Movimientos' },
    { id: 'traslados' as const, label: 'Traslados' },
    { id: 'historial' as const, label: 'Historial de cajas' },
  ];
  readonly tabActiva = signal<'movimientos' | 'traslados' | 'historial'>('movimientos');

  readonly caja = signal<Caja | null>(null);
  readonly historial = signal<Caja[]>([]);
  readonly loading = signal(false);
  readonly loadingHistorial = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly showCierreModal = signal(false);
  readonly showAperturaModal = signal(false);
  readonly loadingMediosApertura = signal(false);
  readonly filasApertura = signal<SaldoAperturaFila[]>([]);
  readonly filasCierre = signal<SaldoCierreFila[]>([]);

  readonly esTabMovimientos = computed(() => this.tabActiva() === 'movimientos');
  readonly esTabTraslados = computed(() => this.tabActiva() === 'traslados');
  readonly esTabHistorial = computed(() => this.tabActiva() === 'historial');
  readonly saldosCaja = computed(() => this.caja()?.saldos ?? []);

  readonly observacionCierre = signal('');

  readonly montoAbono = signal(0);
  readonly montoAbonoDisplay = signal(formatCurrencyCo(0));
  readonly observacionAbono = signal('');
  readonly mediosTraslado = signal<MedioCaja[]>([]);
  readonly medioOrigenId = signal<number | null>(null);
  readonly medioDestinoId = signal<number | null>(null);
  readonly montoTraslado = signal(0);
  readonly montoTrasladoDisplay = signal(formatCurrencyCo(0));
  readonly observacionTraslado = signal('');
  readonly medioAbonoId = signal<number | null>(null);
  readonly tipoAbonoId = signal<number | null>(null);
  readonly tiposAbono = signal<TipoAbono[]>([]);

  observacionApertura = '';

  readonly saldoTeorico = computed(() =>
    Number(this.caja()?.saldoTeorico ?? this.caja()?.saldoActual ?? 0)
  );
  readonly saldoCierreTotal = computed(() =>
    this.filasCierre().reduce((sum, fila) => sum + fila.valor, 0)
  );
  readonly diferencia = computed(() =>
    this.filasCierre().reduce((sum, fila) => {
      const teorico = Number(fila.saldo.saldoActual ?? 0);
      return sum + (fila.valor - teorico);
    }, 0)
  );
  readonly tieneDiferencia = computed(() =>
    this.filasCierre().some(
      (fila) => Math.abs(fila.valor - Number(fila.saldo.saldoActual ?? 0)) > 0.009
    )
  );

  ngOnInit(): void {
    this.cargarCaja();
    this.cargarHistorial();
    this.cargarTiposAbono();
    this.cargarMediosTraslado();
  }

  setTab(tabId: 'movimientos' | 'traslados' | 'historial'): void {
    this.tabActiva.set(tabId);
  }

  cargarCaja(): void {
    this.loading.set(true);
    this.error.set(null);

    this.cajaService.obtenerActual().subscribe({
      next: (data) => {
        this.caja.set(data);
        if (data) {
          this.syncMedioAbono(data);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (err?.status === 204) {
          this.caja.set(null);
          return;
        }
        this.error.set(this.extractErrorMessage(err, 'No se pudo cargar la caja.'));
      },
    });
  }

  cargarHistorial(): void {
    this.loadingHistorial.set(true);

    this.cajaService.historial().subscribe({
      next: (data) => {
        this.historial.set(data ?? []);
        this.loadingHistorial.set(false);
      },
      error: () => {
        this.historial.set([]);
        this.loadingHistorial.set(false);
      },
    });
  }

  cargarMediosTraslado(): void {
    this.mediosCajaService.getAll(true).subscribe({
      next: (medios) => {
        const vigentes = (medios ?? []).filter((medio) => medio.activo);
        this.mediosTraslado.set(vigentes);
        this.syncMediosTraslado(vigentes);
      },
      error: () => {
        this.mediosTraslado.set([]);
        this.medioOrigenId.set(null);
        this.medioDestinoId.set(null);
      },
    });
  }

  cargarTiposAbono(): void {
    this.tiposAbonoService.getAll(true).subscribe({
      next: (data) => {
        const vigentes = (data ?? []).filter((tipo) => tipo.activo);
        this.tiposAbono.set(vigentes);
        this.syncTipoAbono(vigentes);
      },
      error: () => {
        this.tiposAbono.set([]);
        this.tipoAbonoId.set(null);
      },
    });
  }

  abrirAperturaModal(): void {
    this.error.set(null);
    this.mensaje.set(null);
    this.observacionApertura = '';
    this.showAperturaModal.set(true);
    this.loadingMediosApertura.set(true);

    this.mediosCajaService.getAll(true).subscribe({
      next: (medios) => {
        this.filasApertura.set(
          (medios ?? []).map((medio) => ({
            medio,
            valor: 0,
            display: formatCurrencyCo(0),
          }))
        );
        this.loadingMediosApertura.set(false);
      },
      error: (err) => {
        this.loadingMediosApertura.set(false);
        this.error.set(this.extractErrorMessage(err, 'No se pudieron cargar los medios de pago.'));
      },
    });
  }

  cancelarAperturaModal(): void {
    this.showAperturaModal.set(false);
    this.filasApertura.set([]);
    this.observacionApertura = '';
  }

  abrirCaja(): void {
    const filas = this.filasApertura();
    if (filas.some((fila) => fila.valor < 0)) {
      this.error.set('Ningún saldo inicial puede ser negativo.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.mensaje.set(null);

    this.cajaService
      .abrir({
        saldos: filas.map((fila) => ({
          medioCajaId: fila.medio.id,
          saldoInicial: fila.valor,
        })),
        observacion: this.observacionApertura.trim() || undefined,
      })
      .subscribe({
        next: (data) => {
          this.saving.set(false);
          this.showAperturaModal.set(false);
          this.caja.set(data);
          this.syncMedioAbono(data);
          this.filasApertura.set([]);
          this.observacionApertura = '';
          this.mensaje.set('Caja abierta correctamente.');
          this.cargarHistorial();
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(this.extractErrorMessage(err, 'No se pudo abrir la caja.'));
        },
      });
  }

  registrarAbono(): void {
    if (!this.caja()) return;

    if (this.montoAbono() <= 0) {
      this.error.set('El monto del abono debe ser mayor a cero.');
      return;
    }

    const tipoAbonoId = this.tipoAbonoId();
    if (!tipoAbonoId) {
      this.error.set('Seleccione el tipo de abono.');
      return;
    }

    const observacion = this.observacionAbono().trim();
    if (!observacion) {
      this.error.set('La observación del ingreso es obligatoria.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.mensaje.set(null);

    this.cajaService
      .abono({
        monto: this.montoAbono(),
        tipoAbonoId,
        medioCajaId: this.medioAbonoId() ?? undefined,
        observacion,
      })
      .subscribe({
        next: (data) => {
          this.saving.set(false);
          this.caja.set(data);
          this.syncMedioAbono(data);
          this.setMontoAbono(0);
          this.observacionAbono.set('');
          this.mensaje.set('Abono registrado correctamente.');
          this.tabActiva.set('movimientos');
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(this.extractErrorMessage(err, 'No se pudo registrar el abono.'));
        },
      });
  }

  abrirCierreModal(): void {
    const actual = this.caja();
    if (!actual) return;

    this.error.set(null);
    this.filasCierre.set(
      (actual.saldos ?? []).map((saldo) => {
        const valor = Number(saldo.saldoActual ?? 0);
        return {
          saldo,
          valor,
          display: formatCurrencyCo(valor),
        };
      })
    );
    this.observacionCierre.set('');
    this.showCierreModal.set(true);
  }

  cancelarCierreModal(): void {
    this.showCierreModal.set(false);
    this.filasCierre.set([]);
  }

  confirmarCierreDesdeModal(): void {
    const actual = this.caja();
    if (!actual) return;

    const filas = this.filasCierre();
    if (!filas.length) {
      this.error.set('No hay medios de pago abiertos para cerrar.');
      return;
    }

    if (filas.some((fila) => fila.valor < 0)) {
      this.error.set('El saldo contado no puede ser negativo.');
      return;
    }

    if (this.tieneDiferencia() && !this.observacionCierre().trim()) {
      this.error.set(
        'Debe indicar una observación cuando el saldo contado de algún medio difiere del teórico.'
      );
      return;
    }

    const diferencia = this.diferencia();
    const diferenciaTexto =
      diferencia === 0
        ? 'sin diferencia'
        : diferencia > 0
          ? `sobrante de ${this.formatCurrency(diferencia)}`
          : `faltante de ${this.formatCurrency(Math.abs(diferencia))}`;

    this.confirmDialog
      .confirm({
        title: 'Cerrar caja',
        message: `¿Cerrar la caja con ${filas.length} medios de pago (${diferenciaTexto})? No podrá registrar más movimientos en este turno.`,
        confirmLabel: 'Cerrar caja',
        cancelLabel: 'Cancelar',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.saving.set(true);
        this.error.set(null);
        this.mensaje.set(null);

        this.cajaService
          .cerrar({
            saldos: filas.map((fila) => ({
              medioCajaId: fila.saldo.medioCajaId,
              saldoCierre: fila.valor,
            })),
            observacion: this.observacionCierre().trim() || undefined,
          })
          .subscribe({
            next: (cerrada) => {
              this.imprimirCierre(cerrada);
              this.saving.set(false);
              this.showCierreModal.set(false);
              this.caja.set(null);
              this.filasCierre.set([]);
              this.observacionCierre.set('');
              this.medioAbonoId.set(null);
              this.tipoAbonoId.set(null);
              this.mensaje.set('Caja cerrada correctamente. Se generó el comprobante de cierre.');
              this.cargarHistorial();
            },
            error: (err) => {
              this.saving.set(false);
              this.error.set(this.extractErrorMessage(err, 'No se pudo cerrar la caja.'));
            },
          });
      });
  }

  onSaldoAperturaInput(medioId: number, event: Event): void {
    this.applyCurrencyInput(event, (value) => {
      this.filasApertura.update((filas) =>
        filas.map((fila) =>
          fila.medio.id === medioId
            ? { ...fila, valor: value, display: formatCurrencyCo(value) }
            : fila
        )
      );
    });
  }

  onSaldoCierreInput(medioId: number, event: Event): void {
    this.applyCurrencyInput(event, (value) => {
      this.filasCierre.update((filas) =>
        filas.map((fila) =>
          fila.saldo.medioCajaId === medioId
            ? { ...fila, valor: value, display: formatCurrencyCo(value) }
            : fila
        )
      );
    });
  }

  onMontoAbonoInput(event: Event): void {
    this.applyCurrencyInput(event, (value) => this.setMontoAbono(value));
  }

  onMontoTrasladoInput(event: Event): void {
    this.applyCurrencyInput(event, (value) => this.setMontoTraslado(value));
  }

  onObservacionTrasladoChange(value: string): void {
    this.observacionTraslado.set(value ?? '');
  }

  onMedioOrigenChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const origenId = value ? Number(value) : null;
    this.medioOrigenId.set(origenId);
    if (origenId != null && origenId === this.medioDestinoId()) {
      const otro = this.mediosTraslado().find((medio) => medio.id !== origenId);
      this.medioDestinoId.set(otro?.id ?? null);
    }
  }

  onMedioDestinoChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.medioDestinoId.set(value ? Number(value) : null);
  }

  saldoMedio(medioId: number | null): number {
    if (medioId == null) return 0;
    const saldo = (this.caja()?.saldos ?? []).find((item) => item.medioCajaId === medioId);
    return Number(saldo?.saldoActual ?? 0);
  }

  etiquetaMedio(medio: MedioCaja): string {
    return `${medio.nombre} · ${this.formatCurrency(this.saldoMedio(medio.id))}`;
  }

  registrarTraslado(): void {
    const origenId = this.medioOrigenId();
    const destinoId = this.medioDestinoId();
    const monto = this.montoTraslado();
    if (!this.caja()) {
      this.error.set('Abra la caja antes de trasladar dinero.');
      return;
    }
    if (origenId == null || destinoId == null) {
      this.error.set('Seleccione el medio de origen y el de destino.');
      return;
    }
    if (origenId === destinoId) {
      this.error.set('El medio de origen y el de destino deben ser distintos.');
      return;
    }
    if (monto <= 0) {
      this.error.set('El monto del traslado debe ser mayor a cero.');
      return;
    }
    if (monto - this.saldoMedio(origenId) > 0.009) {
      this.error.set('El medio de origen no tiene saldo suficiente.');
      return;
    }

    const origen = this.mediosTraslado().find((medio) => medio.id === origenId);
    const destino = this.mediosTraslado().find((medio) => medio.id === destinoId);
    const observacion = this.observacionTraslado().trim();

    this.confirmDialog
      .confirm({
        title: 'Trasladar dinero',
        message: `¿Trasladar ${this.formatCurrency(monto)} de ${origen?.nombre ?? 'origen'} a ${destino?.nombre ?? 'destino'}? Sale del primero y entra al segundo.`,
        confirmLabel: 'Trasladar',
        cancelLabel: 'Cancelar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.saving.set(true);
        this.error.set(null);
        this.mensaje.set(null);

        this.cajaService
          .traslado({
            monto,
            medioOrigenId: origenId,
            medioDestinoId: destinoId,
            observacion: observacion || undefined,
          })
          .subscribe({
            next: (data) => {
              this.saving.set(false);
              this.caja.set(data);
              this.syncMedioAbono(data);
              this.setMontoTraslado(0);
              this.observacionTraslado.set('');
              this.mensaje.set(
                `Traslado registrado: ${this.formatCurrency(monto)} de ${origen?.nombre ?? 'origen'} a ${destino?.nombre ?? 'destino'}.`
              );
            },
            error: (err) => {
              this.saving.set(false);
              this.error.set(this.extractErrorMessage(err, 'No se pudo registrar el traslado.'));
            },
          });
      });
  }

  onObservacionCierreChange(value: string): void {
    this.observacionCierre.set(value ?? '');
  }

  onObservacionAbonoChange(value: string): void {
    this.observacionAbono.set(value ?? '');
  }

  onMedioAbonoChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.medioAbonoId.set(value ? Number(value) : null);
  }

  onTipoAbonoChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.tipoAbonoId.set(value ? Number(value) : null);
  }

  conceptoLabel(concepto: CajaMovimientoConcepto): string {
    return CAJA_CONCEPTO_LABEL[concepto] ?? concepto;
  }

  conceptoDisplay(concepto: CajaMovimientoConcepto, tipoAbonoNombre?: string | null): string {
    const label = this.conceptoLabel(concepto);
    return tipoAbonoNombre?.trim() ? `${label} · ${tipoAbonoNombre}` : label;
  }

  formatCurrency(value: number | null | undefined): string {
    return formatCurrencyCo(value ?? 0);
  }

  detalleMedio(medio: MedioCaja): string {
    return medioCajaDetalle(medio);
  }

  detalleSaldo(saldo: CajaSaldo): string {
    return saldo.detalle?.trim() || '';
  }

  private applyCurrencyInput(event: Event, apply: (value: number) => void): void {
    const input = event.target as HTMLInputElement;
    const selectionStart = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, selectionStart).replace(/\D/g, '').length;

    const parsed = parseCurrencyCo(input.value) ?? 0;
    const formatted = formatCurrencyCo(parsed);
    apply(parsed);
    input.value = formatted;

    const cursor = resolveCurrencyCoCursor(formatted, digitsBefore);
    requestAnimationFrame(() => input.setSelectionRange(cursor, cursor));
  }

  private setMontoAbono(value: number): void {
    this.montoAbono.set(value);
    this.montoAbonoDisplay.set(formatCurrencyCo(value));
  }

  private setMontoTraslado(value: number): void {
    this.montoTraslado.set(value);
    this.montoTrasladoDisplay.set(formatCurrencyCo(value));
  }

  private syncMediosTraslado(medios: MedioCaja[] = this.mediosTraslado()): void {
    const origenActual = this.medioOrigenId();
    const origen = medios.some((medio) => medio.id === origenActual)
      ? origenActual
      : (medios.find((medio) => medio.tipo === 'EFECTIVO')?.id ?? medios[0]?.id ?? null);
    this.medioOrigenId.set(origen);
    const destinoActual = this.medioDestinoId();
    if (destinoActual && destinoActual !== origen && medios.some((medio) => medio.id === destinoActual)) {
      return;
    }
    const destino = medios.find((medio) => medio.id !== origen);
    this.medioDestinoId.set(destino?.id ?? null);
  }

  private syncMedioAbono(caja: Caja): void {
    const saldos = caja.saldos ?? [];
    const actual = this.medioAbonoId();
    if (actual && saldos.some((saldo) => saldo.medioCajaId === actual)) {
      return;
    }
    const efectivo = saldos.find((saldo) => saldo.medioTipo === 'EFECTIVO');
    this.medioAbonoId.set(efectivo?.medioCajaId ?? saldos[0]?.medioCajaId ?? null);
  }

  private syncTipoAbono(tipos: TipoAbono[] = this.tiposAbono()): void {
    const actual = this.tipoAbonoId();
    if (actual && tipos.some((tipo) => tipo.id === actual)) {
      return;
    }
    this.tipoAbonoId.set(tipos[0]?.id ?? null);
  }

  diferenciaLabel(value: number | null | undefined): string {
    const diferencia = Number(value) || 0;
    if (!this.tieneDiferenciaValor(diferencia)) {
      return 'Cuadra';
    }
    if (diferencia > 0) {
      return `Sobrante ${this.formatCurrency(diferencia)}`;
    }
    return `Faltante ${this.formatCurrency(Math.abs(diferencia))}`;
  }

  tieneDiferenciaValor(value: number | null | undefined): boolean {
    return Math.abs(Number(value) || 0) >= 0.009;
  }

  private imprimirCierre(caja: Caja): void {
    const user = this.auth.currentUser();
    const nombreUsuario = [user?.nombre, user?.apellido].filter(Boolean).join(' ').trim();
    const usuarioCierre =
      caja.usuarioCierreNombre ?? (nombreUsuario || user?.username || 'Usuario');

    this.cierrePrintService.imprimir({
      cajaId: caja.id,
      comercioNombre: user?.comercioNombre ?? 'Comercio',
      usuarioApertura: caja.usuarioAperturaNombre ?? '—',
      usuarioCierre,
      openedAt: new Date(caja.openedAt),
      closedAt: caja.closedAt ? new Date(caja.closedAt) : new Date(),
      saldoInicial: Number(caja.saldoInicial) || 0,
      totalVentas: Number(caja.totalVentas) || 0,
      totalPagosProveedor: Number(caja.totalPagosProveedor) || 0,
      totalIngresos: Number(caja.totalIngresos) || 0,
      totalEgresos: Number(caja.totalEgresos) || 0,
      saldoTeorico: Number(caja.saldoTeorico ?? caja.saldoActual) || 0,
      saldoCierre: Number(caja.saldoCierre) || 0,
      diferencia: Number(caja.diferencia) || 0,
      observacion: caja.observacion,
      medios: (caja.saldos ?? []).map((saldo) => ({
        nombre: saldo.medioNombre,
        detalle: saldo.detalle,
        saldoTeorico: Number(saldo.saldoTeorico ?? saldo.saldoActual) || 0,
        saldoCierre: Number(saldo.saldoCierre ?? saldo.saldoActual) || 0,
        diferencia: Number(saldo.diferencia) || 0,
      })),
    });
  }

  private extractErrorMessage(
    err: { error?: { message?: string; errors?: Record<string, string> }; status?: number },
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
