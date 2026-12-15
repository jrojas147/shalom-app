import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Departamento, Municipio } from '../../../core/models/ubicacion.model';
import { Tercero, TerceroRequest, TipoTercero } from '../../../core/models/tercero.model';
import { TercerosService } from '../../../core/services/terceros.service';
import { UbicacionesService } from '../../../core/services/ubicaciones.service';
import { RpConfirmDialogService } from '../../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../../shared/components/rp-modal/rp-modal.component';

@Component({
  selector: 'app-terceros-config',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RpModalComponent],
  templateUrl: './terceros-config.component.html',
  styleUrl: './terceros-config.component.scss',
})
export class TercerosConfigComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tercerosService = inject(TercerosService);
  private readonly ubicacionesService = inject(UbicacionesService);
  private readonly confirmDialog = inject(RpConfirmDialogService);

  readonly tipos = signal<TipoTercero[]>([]);
  readonly terceros = signal<Tercero[]>([]);
  readonly departamentos = signal<Departamento[]>([]);
  readonly municipios = signal<Municipio[]>([]);
  readonly loading = signal(false);
  readonly savingTipo = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly modalError = signal<string | null>(null);
  readonly modalAbierto = signal(false);
  readonly editingTipoId = signal<number | null>(null);
  readonly editingId = signal<number | null>(null);
  readonly paso = signal<'tercero' | 'tipo'>('tercero');

  readonly tipoForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
  });

  readonly form = this.fb.nonNullable.group({
    tipoTerceroId: [null as number | null],
    nit: ['', Validators.required],
    razonSocial: ['', Validators.required],
    direccion: [''],
    departamentoId: [null as number | null],
    municipioId: [null as number | null],
    observacion: [''],
  });

  setPaso(paso: 'tercero' | 'tipo'): void {
    this.paso.set(paso);
  }

  ngOnInit(): void {
    this.form.controls.municipioId.disable({ emitEvent: false });
    this.ubicacionesService.getDepartamentos().subscribe({
      next: (data) => this.departamentos.set(data ?? []),
      error: () => this.departamentos.set([]),
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.error.set(null);
    this.tercerosService.getTipos(true).subscribe({
      next: (data) => this.tipos.set((data ?? []).filter((tipo) => tipo.activo)),
      error: (err) => this.error.set(err.error?.message ?? 'No se pudieron cargar los tipos de tercero.'),
    });
    this.tercerosService.getAll(true).subscribe({
      next: (data) => {
        this.terceros.set((data ?? []).filter((tercero) => tercero.activo));
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.message ?? 'No se pudieron cargar los terceros.');
      },
    });
  }

  saveTipo(): void {
    if (this.tipoForm.invalid) {
      this.tipoForm.markAllAsTouched();
      return;
    }
    const nombre = this.tipoForm.controls.nombre.value.trim();
    if (!nombre) {
      return;
    }
    this.savingTipo.set(true);
    this.error.set(null);
    const id = this.editingTipoId();
    const op$ = id
      ? this.tercerosService.updateTipo(id, { nombre })
      : this.tercerosService.createTipo({ nombre });
    op$.subscribe({
      next: () => {
        this.savingTipo.set(false);
        this.cancelTipo();
        this.cargar();
      },
      error: (err) => {
        this.savingTipo.set(false);
        this.error.set(err.error?.message ?? 'No se pudo guardar el tipo de tercero.');
      },
    });
  }

  startEditTipo(tipo: TipoTercero): void {
    this.editingTipoId.set(tipo.id);
    this.tipoForm.reset({ nombre: tipo.nombre });
    this.error.set(null);
  }

  cancelTipo(): void {
    this.editingTipoId.set(null);
    this.tipoForm.reset({ nombre: '' });
  }

  deleteTipo(tipo: TipoTercero): void {
    this.confirmDialog
      .confirm({
        title: 'Eliminar tipo de tercero',
        message: `¿Eliminar el tipo "${tipo.nombre}"? Dejará de estar disponible para nuevos terceros.`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.tercerosService.deleteTipo(tipo.id).subscribe({
          next: () => {
            if (this.editingTipoId() === tipo.id) {
              this.cancelTipo();
            }
            this.cargar();
          },
          error: (err) =>
            this.error.set(err.error?.message ?? 'No se pudo eliminar el tipo de tercero.'),
        });
      });
  }

  onDepartamentoChange(): void {
    this.form.controls.municipioId.setValue(null);
    this.cargarMunicipios(this.form.controls.departamentoId.value, null);
  }

  openNuevo(): void {
    this.editingId.set(null);
    this.resetForm();
    this.modalError.set(null);
    this.modalAbierto.set(true);
  }

  startEdit(tercero: Tercero): void {
    this.editingId.set(tercero.id);
    this.form.reset({
      tipoTerceroId: tercero.tipoTerceroId ?? null,
      nit: tercero.nit,
      razonSocial: tercero.razonSocial,
      direccion: tercero.direccion ?? '',
      departamentoId: tercero.departamentoId ?? null,
      municipioId: tercero.municipioId ?? null,
      observacion: tercero.observacion ?? '',
    });
    this.cargarMunicipios(tercero.departamentoId ?? null, tercero.municipioId ?? null);
    this.modalError.set(null);
    this.modalAbierto.set(true);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.resetForm();
    this.modalError.set(null);
    this.modalAbierto.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const request: TerceroRequest = {
      tipoTerceroId: raw.tipoTerceroId,
      nit: raw.nit.trim(),
      razonSocial: raw.razonSocial.trim(),
      direccion: raw.direccion.trim() || null,
      departamentoId: raw.departamentoId,
      municipioId: raw.municipioId,
      observacion: raw.observacion.trim() || null,
    };
    this.saving.set(true);
    this.modalError.set(null);
    const id = this.editingId();
    const op$ = id ? this.tercerosService.update(id, request) : this.tercerosService.create(request);
    op$.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.cargar();
      },
      error: (err) => {
        this.saving.set(false);
        this.modalError.set(err.error?.message ?? 'No se pudo guardar el tercero.');
      },
    });
  }

  deleteTercero(tercero: Tercero): void {
    this.confirmDialog
      .confirm({
        title: 'Eliminar tercero',
        message: `¿Eliminar a "${tercero.razonSocial}"? Dejará de aparecer al registrar gastos. El historial conserva el registro.`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.tercerosService.delete(tercero.id).subscribe({
          next: () => {
            if (this.editingId() === tercero.id) {
              this.cancelEdit();
            }
            this.cargar();
          },
          error: (err) => this.error.set(err.error?.message ?? 'No se pudo eliminar el tercero.'),
        });
      });
  }

  private resetForm(): void {
    this.form.reset({
      tipoTerceroId: null,
      nit: '',
      razonSocial: '',
      direccion: '',
      departamentoId: null,
      municipioId: null,
      observacion: '',
    });
    this.municipios.set([]);
    this.form.controls.municipioId.disable({ emitEvent: false });
  }

  private cargarMunicipios(departamentoId: number | null, municipioId: number | null): void {
    this.municipios.set([]);
    if (!departamentoId) {
      this.form.controls.municipioId.setValue(null);
      this.form.controls.municipioId.disable({ emitEvent: false });
      return;
    }
    this.form.controls.municipioId.enable({ emitEvent: false });
    this.ubicacionesService.getMunicipiosByDepartamento(departamentoId).subscribe({
      next: (data) => {
        this.municipios.set(data ?? []);
        this.form.controls.municipioId.setValue(municipioId);
      },
      error: () => this.municipios.set([]),
    });
  }
}
