import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CajaSaldo } from '../../core/models/caja.model';
import { Gasto } from '../../core/models/gasto.model';
import { Tercero } from '../../core/models/tercero.model';
import { TipoGasto } from '../../core/models/tipo-gasto.model';
import { CajaService } from '../../core/services/caja.service';
import { GastosService } from '../../core/services/gastos.service';
import { TercerosService } from '../../core/services/terceros.service';
import { TiposGastoService } from '../../core/services/tipos-gasto.service';
import {
  formatCurrencyCo,
  parseCurrencyCo,
  resolveCurrencyCoCursor,
} from '../../core/utils/currency.util';
import { RpConfirmDialogService } from '../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';

interface LineaPagoGasto {
  medioCajaId: number;
  monto: number;
  display: string;
}

@Component({
  selector: 'app-gastos',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RpModalComponent],
  templateUrl: './gastos.component.html',
  styleUrl: './gastos.component.scss',
})
export class GastosComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly gastosService = inject(GastosService);
  private readonly tiposGastoService = inject(TiposGastoService);
  private readonly tercerosService = inject(TercerosService);
  private readonly cajaService = inject(CajaService);
  private readonly confirmDialog = inject(RpConfirmDialogService);

  readonly tiposGasto = signal<TipoGasto[]>([]);
  readonly terceros = signal<Tercero[]>([]);
  readonly saldosCaja = signal<CajaSaldo[]>([]);
  readonly gastos = signal<Gasto[]>([]);
  readonly cajaAbierta = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly modalError = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly montoDisplay = signal(formatCurrencyCo(0));
  readonly modalAbierto = signal(false);
  readonly variosMedios = signal(false);
  readonly lineasPago = signal<LineaPagoGasto[]>([]);

  readonly form = this.fb.nonNullable.group({
    tipoGastoId: [null as number | null, Validators.required],
    terceroId: [null as number | null, Validators.required],
    medioCajaId: [null as number | null, Validators.required],
    monto: [0, [Validators.required, Validators.min(1)]],
    observacion: ['', Validators.maxLength(500)],
  });

  readonly formValue = signal(this.form.getRawValue());

  readonly gastosFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) {
      return this.gastos();
    }
    return this.gastos().filter((gasto) => {
      const haystack = [
        gasto.tipoGastoNombre,
        gasto.medioCajaNombre,
        ...(gasto.pagos ?? []).map((pago) => pago.medioCajaNombre),
        gasto.terceroNombre,
        gasto.terceroIdentificacion,
        gasto.observacion,
        gasto.usuarioRegistroNombre,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  readonly medioSeleccionado = computed(() => {
    const id = this.formValue().medioCajaId;
    return this.saldosCaja().find((saldo) => saldo.medioCajaId === id) ?? null;
  });

  readonly totalAsignado = computed(() =>
    this.lineasPago().reduce((suma, linea) => suma + linea.monto, 0)
  );

  readonly repartoListo = computed(() => {
    if (!this.variosMedios()) {
      return true;
    }
    const positivas = this.lineasPago().filter((linea) => linea.monto > 0);
    return positivas.length >= 2 && this.totalAsignado() === this.formValue().monto;
  });

  ngOnInit(): void {
    this.form.valueChanges.subscribe(() => this.formValue.set(this.form.getRawValue()));
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.error.set(null);

    this.tiposGastoService.getAll(true).subscribe({
      next: (data) => {
        const vigentes = (data ?? []).filter((tipo) => tipo.activo);
        this.tiposGasto.set(vigentes);
        const actual = this.form.controls.tipoGastoId.value;
        if (!actual || !vigentes.some((tipo) => tipo.id === actual)) {
          const general = vigentes.find((tipo) => tipo.sistema) ?? vigentes[0];
          this.form.controls.tipoGastoId.setValue(general?.id ?? null);
        }
      },
      error: (err) =>
        this.error.set(err.error?.message ?? 'No se pudieron cargar los tipos de gasto.'),
    });

    this.tercerosService.getAll(true).subscribe({
      next: (data) => {
        const vigentes = (data ?? []).filter((tercero) => tercero.activo);
        this.terceros.set(vigentes);
        const actual = this.form.controls.terceroId.value;
        if (actual && !vigentes.some((tercero) => tercero.id === actual)) {
          this.form.controls.terceroId.setValue(null);
        }
      },
      error: (err) =>
        this.error.set(err.error?.message ?? 'No se pudieron cargar los terceros.'),
    });

    this.cargarCajaYGastos();
  }

  abrirModal(): void {
    if (!this.cajaAbierta()) {
      this.error.set('Debe abrir la caja antes de registrar un gasto.');
      return;
    }
    this.modalError.set(null);
    this.mensaje.set(null);
    this.variosMedios.set(false);
    this.lineasPago.set([]);
    this.form.controls.medioCajaId.setValidators(Validators.required);
    this.seleccionarMedioPorDefecto(this.saldosCaja());
    this.form.controls.medioCajaId.updateValueAndValidity({ emitEvent: false });
    this.form.patchValue({ monto: 0, observacion: '' });
    this.montoDisplay.set(formatCurrencyCo(0));
    this.formValue.set(this.form.getRawValue());
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    if (this.saving()) {
      return;
    }
    this.modalAbierto.set(false);
    this.modalError.set(null);
  }

  onVariosMediosChange(checked: boolean): void {
    this.variosMedios.set(checked);
    const control = this.form.controls.medioCajaId;
    if (checked) {
      control.clearValidators();
      control.setValue(null);
      this.lineasPago.set(
        this.saldosCaja().map((saldo) => ({
          medioCajaId: saldo.medioCajaId,
          monto: 0,
          display: formatCurrencyCo(0),
        }))
      );
    } else {
      control.setValidators(Validators.required);
      this.seleccionarMedioPorDefecto(this.saldosCaja());
      this.lineasPago.set([]);
    }
    control.updateValueAndValidity();
  }

  private cargarCajaYGastos(): void {
    this.cajaService.obtenerActual().subscribe({
      next: (caja) => {
        if (caja) {
          this.cajaAbierta.set(true);
          const saldos = caja.saldos ?? [];
          this.saldosCaja.set(saldos);
          this.form.controls.medioCajaId.enable({ emitEvent: false });
          if (this.variosMedios()) {
            if (saldos.length < 2) {
              this.onVariosMediosChange(false);
            } else {
              this.sincronizarLineas(saldos);
            }
          } else {
            const actual = this.form.controls.medioCajaId.value;
            if (!actual || !saldos.some((saldo) => saldo.medioCajaId === actual)) {
              this.seleccionarMedioPorDefecto(saldos);
            }
          }
        } else {
          this.cajaAbierta.set(false);
          this.saldosCaja.set([]);
          this.form.controls.medioCajaId.setValue(null);
          this.form.controls.medioCajaId.disable({ emitEvent: false });
          if (this.modalAbierto()) {
            this.modalAbierto.set(false);
          }
        }
      },
      error: () => {
        this.cajaAbierta.set(false);
        this.saldosCaja.set([]);
      },
    });

    this.gastosService.listar().subscribe({
      next: (data) => {
        this.gastos.set(data ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.message ?? 'No se pudieron cargar los gastos.');
      },
    });
  }

  onBusquedaChange(value: string): void {
    this.busqueda.set(value);
  }

  onMontoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const parsed = this.aplicarMoneda(input);
    this.form.controls.monto.setValue(parsed);
    this.montoDisplay.set(formatCurrencyCo(parsed));
  }

  onLineaMontoInput(medioCajaId: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const parsed = this.aplicarMoneda(input);
    const formatted = formatCurrencyCo(parsed);
    this.lineasPago.update((lineas) =>
      lineas.map((linea) =>
        linea.medioCajaId === medioCajaId ? { ...linea, monto: parsed, display: formatted } : linea
      )
    );
  }

  registrar(): void {
    if (!this.cajaAbierta()) {
      this.modalError.set('Debe abrir la caja antes de registrar un gasto.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const varios = this.variosMedios();
    const positivas = this.lineasPago().filter((linea) => linea.monto > 0);

    if (varios) {
      if (positivas.length < 2) {
        this.modalError.set('Asigne monto en al menos dos medios, o desactive el pago múltiple.');
        return;
      }
      if (this.totalAsignado() !== raw.monto) {
        this.modalError.set(
          `La suma de los medios (${this.formatCurrency(this.totalAsignado())}) debe ser igual al monto (${this.formatCurrency(raw.monto)}).`
        );
        return;
      }
      for (const linea of positivas) {
        const medio = this.saldosCaja().find((saldo) => saldo.medioCajaId === linea.medioCajaId);
        if (medio && Number(medio.saldoActual ?? 0) < linea.monto) {
          this.modalError.set(
            `Saldo insuficiente en ${medio.medioNombre}. Disponible: ${this.formatCurrency(medio.saldoActual)}.`
          );
          return;
        }
      }
    } else {
      const medio = this.saldosCaja().find((saldo) => saldo.medioCajaId === raw.medioCajaId);
      if (medio && Number(medio.saldoActual ?? 0) < raw.monto) {
        this.modalError.set(
          `Saldo insuficiente en ${medio.medioNombre}. Disponible: ${this.formatCurrency(medio.saldoActual)}.`
        );
        return;
      }
    }

    this.modalError.set(null);
    const tipo = this.tiposGasto().find((item) => item.id === raw.tipoGastoId);
    const tercero = this.terceros().find((item) => item.id === raw.terceroId);
    const detalleMedio = varios
      ? `${positivas.length} medios`
      : (this.saldosCaja().find((saldo) => saldo.medioCajaId === raw.medioCajaId)?.medioNombre ??
        'caja');

    this.confirmDialog
      .confirm({
        title: 'Registrar gasto',
        message: `¿Registrar ${this.formatCurrency(raw.monto)} en ${tipo?.nombre ?? 'gasto'} para ${tercero?.razonSocial ?? 'el tercero'} desde ${detalleMedio}?`,
        confirmLabel: 'Registrar',
        cancelLabel: 'Cancelar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.saving.set(true);
        this.modalError.set(null);
        this.mensaje.set(null);

        this.gastosService
          .registrar({
            tipoGastoId: raw.tipoGastoId!,
            terceroId: raw.terceroId!,
            medioCajaId: varios ? positivas[0].medioCajaId : raw.medioCajaId!,
            monto: raw.monto,
            observacion: raw.observacion.trim() || undefined,
            pagos: varios
              ? positivas.map((linea) => ({
                  medioCajaId: linea.medioCajaId,
                  monto: linea.monto,
                }))
              : undefined,
          })
          .subscribe({
            next: (gasto) => {
              this.saving.set(false);
              this.modalAbierto.set(false);
              this.mensaje.set(gasto.mensaje || 'Gasto registrado y descontado de caja.');
              this.form.patchValue({ monto: 0, observacion: '' });
              this.montoDisplay.set(formatCurrencyCo(0));
              this.variosMedios.set(false);
              this.lineasPago.set([]);
              this.loadAll();
            },
            error: (err) => {
              this.saving.set(false);
              this.modalError.set(this.extractErrorMessage(err, 'No se pudo registrar el gasto.'));
            },
          });
      });
  }

  formatCurrency(value: number | null | undefined): string {
    return formatCurrencyCo(value ?? 0);
  }

  saldoDe(medioCajaId: number): CajaSaldo | null {
    return this.saldosCaja().find((saldo) => saldo.medioCajaId === medioCajaId) ?? null;
  }

  private seleccionarMedioPorDefecto(saldos: CajaSaldo[]): void {
    const efectivo = saldos.find((saldo) => saldo.medioTipo === 'EFECTIVO');
    this.form.controls.medioCajaId.setValue(efectivo?.medioCajaId ?? saldos[0]?.medioCajaId ?? null);
  }

  private sincronizarLineas(saldos: CajaSaldo[]): void {
    const actuales = new Map(this.lineasPago().map((linea) => [linea.medioCajaId, linea]));
    this.lineasPago.set(
      saldos.map((saldo) => {
        const previa = actuales.get(saldo.medioCajaId);
        return (
          previa ?? {
            medioCajaId: saldo.medioCajaId,
            monto: 0,
            display: formatCurrencyCo(0),
          }
        );
      })
    );
  }

  private aplicarMoneda(input: HTMLInputElement): number {
    const selectionStart = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, selectionStart).replace(/\D/g, '').length;
    const parsed = parseCurrencyCo(input.value) ?? 0;
    const formatted = formatCurrencyCo(parsed);
    input.value = formatted;
    const cursor = resolveCurrencyCoCursor(formatted, digitsBefore);
    requestAnimationFrame(() => input.setSelectionRange(cursor, cursor));
    return parsed;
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
