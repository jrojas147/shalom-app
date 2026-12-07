import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AdministradorConjunto,
  AdministradorConjuntoRequest,
  formatAdministradorLabel,
  TIPOS_DOCUMENTO,
  TipoDocumento,
} from '../../core/models/administrador-conjunto.model';
import {
  Sucursal,
  SucursalRequest,
  TIPOS_CUENTA,
  TipoCuenta,
} from '../../core/models/sucursal.model';
import { Departamento, Municipio } from '../../core/models/ubicacion.model';
import { EntidadBancaria } from '../../core/models/entidad-bancaria.model';
import { AdministradoresConjuntoService } from '../../core/services/administradores-conjunto.service';
import { EntidadesBancariasService } from '../../core/services/entidades-bancarias.service';
import { SucursalesService } from '../../core/services/sucursales.service';
import { UbicacionesService } from '../../core/services/ubicaciones.service';
import { RpConfirmDialogService } from '../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../shared/components/rp-modal/rp-modal.component';

type SucursalesTab = 'conjuntos' | 'administradores';

function fechaLimiteMayorDeEdad(): string {
  const hoy = new Date();
  const y = hoy.getFullYear() - 18;
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fechaCumpleanosAdministradorValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value as string)?.trim();

    if (!value) {
      return { required: true };
    }

    if (value > fechaLimiteMayorDeEdad()) {
      return { menorDeEdad: true };
    }

    return null;
  };
}

@Component({
  selector: 'app-sucursales',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RpModalComponent],
  templateUrl: './sucursales.component.html',
  styleUrl: './sucursales.component.scss',
})
export class SucursalesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly sucursalesService = inject(SucursalesService);
  private readonly administradoresService = inject(AdministradoresConjuntoService);
  private readonly ubicacionesService = inject(UbicacionesService);
  private readonly entidadesBancariasService = inject(EntidadesBancariasService);
  private readonly confirmDialog = inject(RpConfirmDialogService);

  readonly tiposDocumento = TIPOS_DOCUMENTO;
  readonly tiposCuenta = TIPOS_CUENTA;

  readonly tabActiva = signal<SucursalesTab>('conjuntos');
  readonly sucursales = signal<Sucursal[]>([]);
  readonly administradores = signal<AdministradorConjunto[]>([]);
  readonly busqueda = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly showForm = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly departamentos = signal<Departamento[]>([]);
  readonly municipios = signal<Municipio[]>([]);
  readonly entidadesBancarias = signal<EntidadBancaria[]>([]);
  readonly fechaAltaEdicion = signal<string | null>(null);

  private bancoPendienteEdicion?: string;
  private readonly idsSucursalOcupados = signal<Set<number>>(new Set());

  readonly filtroAdministrador = signal('');
  readonly administradorPickerAbierto = signal(false);
  readonly administradorResaltado = signal(0);

  readonly administradoresActivos = computed(() =>
    this.administradores().filter((a) => a.activo)
  );

  readonly administradoresPicker = computed(() => {
    const q = this.filtroAdministrador().trim().toLowerCase();
    const activos = this.administradoresActivos();
    if (!q) {
      return activos;
    }
    return activos.filter((admin) => this.matchesAdministradorSearch(admin, q));
  });

  readonly conjuntoModalTitle = computed(() =>
    this.editingId() ? 'Editar conjunto' : 'Nuevo conjunto'
  );

  readonly administradorModalTitle = computed(() =>
    this.editingId() ? 'Editar administrador' : 'Nuevo administrador'
  );

  readonly sucursalesFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) {
      return this.sucursales();
    }
    return this.sucursales().filter((s) => this.matchesConjuntoSearch(s, q));
  });

  readonly administradoresFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) {
      return this.administradores();
    }
    return this.administradores().filter((a) => this.matchesAdministradorSearch(a, q));
  });

  readonly conjuntoForm = this.fb.nonNullable.group({
    administradorId: [null as number | null, Validators.required],
    nit: ['', Validators.required],
    idSucursal: [
      null as number | null,
      [
        Validators.required,
        Validators.min(0),
        Validators.max(999999999),
        (control: AbstractControl) => this.idSucursalDuplicadoError(control),
      ],
    ],
    nombre: ['', [Validators.required, Validators.maxLength(50)]],
    numApartamentos: [
      null as number | null,
      [Validators.required, Validators.min(1), Validators.max(9999)],
    ],
    email: ['', Validators.email],
    departamentoId: [null as number | null, Validators.required],
    municipioId: [null as number | null, Validators.required],
    direccion: ['', Validators.required],
    entidadBancariaId: [null as number | null],
    numeroCuenta: [''],
    tipoCuenta: ['' as TipoCuenta | ''],
    cuentaContable: [null as number | null, [Validators.min(0)]],
    activo: [true],
  });

  readonly administradorForm = this.fb.nonNullable.group({
    tipoDocumento: ['CC' as TipoDocumento, Validators.required],
    documento: [
      '',
      [Validators.required, Validators.maxLength(10), Validators.pattern(/^\d+$/)],
    ],
    nombre: ['', [Validators.required, Validators.maxLength(50)]],
    telefono: ['', [Validators.maxLength(10), Validators.pattern(/^$|^3\d{0,9}$/)]],
    email: ['', Validators.email],
    fechaCumpleanos: ['', fechaCumpleanosAdministradorValidator()],
    activo: [true],
  });

  ngOnInit(): void {
    this.conjuntoForm.controls.nit.valueChanges.subscribe(() => this.limpiarNitDuplicado());
    this.loadData();
    this.loadDepartamentos();
    this.loadEntidadesBancarias();
  }

  setTab(tab: SucursalesTab): void {
    if (this.tabActiva() === tab) {
      return;
    }
    this.tabActiva.set(tab);
    this.busqueda.set('');
    this.cancelForm();
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      sucursales: this.sucursalesService.getAll(true),
      administradores: this.administradoresService.getAll(true),
    }).subscribe({
      next: ({ sucursales, administradores }) => {
        this.sucursales.set(sucursales);
        this.administradores.set(administradores);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.message ?? 'No se pudieron cargar los datos.');
        this.loading.set(false);
      },
    });
  }

  onBusquedaChange(value: string): void {
    this.busqueda.set(value);
  }

  loadDepartamentos(): void {
    this.ubicacionesService.getDepartamentos().subscribe({
      next: (departamentos) => this.departamentos.set(departamentos),
      error: () => this.departamentos.set([]),
    });
  }

  loadEntidadesBancarias(): void {
    this.entidadesBancariasService.getAll().subscribe({
      next: (entidades) => {
        this.entidadesBancarias.set(entidades);
        if (this.bancoPendienteEdicion) {
          this.patchConjuntoBanco(this.bancoPendienteEdicion);
          this.bancoPendienteEdicion = undefined;
        }
      },
      error: () => this.entidadesBancarias.set([]),
    });
  }

  onDepartamentoChange(resetMunicipio = true): void {
    const departamentoId = this.conjuntoForm.controls.departamentoId.value;
    if (resetMunicipio) {
      this.conjuntoForm.patchValue({ municipioId: null });
    }
    this.municipios.set([]);
    if (!departamentoId) {
      this.conjuntoForm.controls.municipioId.disable();
      return;
    }
    this.conjuntoForm.controls.municipioId.enable();
    this.ubicacionesService.getMunicipiosByDepartamento(departamentoId).subscribe({
      next: (municipios) => this.municipios.set(municipios),
      error: () => this.municipios.set([]),
    });
  }

  openCreateConjunto(): void {
    this.editingId.set(null);
    this.fechaAltaEdicion.set(null);
    this.bancoPendienteEdicion = undefined;
    this.municipios.set([]);
    this.idsSucursalOcupados.set(new Set());
    this.error.set(null);

    forkJoin({
      siguiente: this.sucursalesService.getSiguienteId(),
      todas: this.sucursalesService.getAll(false),
    }).subscribe({
      next: ({ siguiente, todas }) => {
        this.actualizarIdsOcupados(todas, null);
        this.resetConjuntoForm(this.idSucursalSugerido(siguiente.idSucursal, todas));
        this.showForm.set(true);
      },
      error: (err) => {
        this.actualizarIdsOcupados(this.sucursales(), null);
        this.resetConjuntoForm(this.idSucursalSugerido(null, this.sucursales()));
        this.showForm.set(true);
        this.error.set(err.error?.message ?? 'No se pudo consultar el siguiente id sucursal.');
      },
    });
  }

  openEditConjunto(sucursal: Sucursal): void {
    this.editingId.set(sucursal.id);
    this.fechaAltaEdicion.set(sucursal.fechaAlta);
    this.bancoPendienteEdicion = sucursal.banco;
    this.municipios.set([]);
    this.conjuntoForm.reset({
      administradorId: sucursal.administradorId,
      nit: sucursal.nit,
      idSucursal: sucursal.idSucursal,
      nombre: sucursal.nombre,
      numApartamentos: sucursal.numApartamentos,
      email: sucursal.email ?? '',
      departamentoId: null,
      municipioId: null,
      direccion: sucursal.direccion,
      entidadBancariaId: null,
      numeroCuenta: sucursal.numeroCuenta ?? '',
      tipoCuenta: sucursal.tipoCuenta ?? '',
      cuentaContable: sucursal.cuentaContable ? Number(sucursal.cuentaContable) : null,
      activo: sucursal.activo,
    });
    this.conjuntoForm.controls.municipioId.disable();
    this.patchConjuntoUbicacion(sucursal.departamento, sucursal.municipio);
    this.patchConjuntoBanco(sucursal.banco);
    this.showForm.set(true);
    this.error.set(null);
    this.sucursalesService.getAll(false).subscribe({
      next: (todas) => this.actualizarIdsOcupados(todas, sucursal.id),
      error: () => this.actualizarIdsOcupados(this.sucursales(), sucursal.id),
    });
  }

  irACrearAdministrador(): void {
    this.editingId.set(null);
    this.tabActiva.set('administradores');
    this.busqueda.set('');
    this.openCreateAdministrador();
  }

  openCreateAdministrador(): void {
    this.editingId.set(null);
    this.administradorForm.reset({
      tipoDocumento: 'CC',
      documento: '',
      nombre: '',
      telefono: '',
      email: '',
      fechaCumpleanos: '',
      activo: true,
    });
    this.showForm.set(true);
    this.error.set(null);
  }

  openEditAdministrador(admin: AdministradorConjunto): void {
    this.editingId.set(admin.id);
    this.administradorForm.reset({
      tipoDocumento: admin.tipoDocumento,
      documento: admin.documento,
      nombre: admin.nombre,
      telefono: admin.telefono ?? '',
      email: admin.email ?? '',
      fechaCumpleanos: admin.fechaCumpleanos ?? '',
      activo: admin.activo,
    });
    this.showForm.set(true);
    this.error.set(null);
  }

  cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
    this.fechaAltaEdicion.set(null);
    this.bancoPendienteEdicion = undefined;
    this.error.set(null);
    this.cerrarPickerAdministrador();
  }

  saveConjunto(): void {
    if (this.conjuntoForm.invalid) {
      this.conjuntoForm.markAllAsTouched();
      return;
    }

    const raw = this.conjuntoForm.getRawValue();
    const departamento = this.departamentos().find((d) => d.id === raw.departamentoId);
    const municipio = this.municipios().find((m) => m.id === raw.municipioId);
    const entidadBancaria = this.entidadesBancarias().find(
      (e) => e.id === raw.entidadBancariaId
    );
    if (!departamento || !municipio) {
      this.error.set('Seleccione un departamento y un municipio válidos.');
      return;
    }

    const request: SucursalRequest = {
      administradorId: raw.administradorId!,
      nit: raw.nit.trim(),
      idSucursal: raw.idSucursal!,
      nombre: raw.nombre.trim().toUpperCase(),
      numApartamentos: raw.numApartamentos!,
      email: raw.email.trim() || undefined,
      departamento: departamento.nombre,
      municipio: municipio.nombre,
      direccion: raw.direccion.trim(),
      banco: entidadBancaria?.nombre,
      numeroCuenta: raw.numeroCuenta.trim() || undefined,
      tipoCuenta: raw.tipoCuenta || undefined,
      cuentaContable:
        raw.cuentaContable == null ? undefined : String(Math.trunc(Number(raw.cuentaContable))),
      activo: raw.activo,
    };

    this.saving.set(true);
    this.error.set(null);

    this.sucursalesService.getAll(false).subscribe({
      next: (todas) => {
        this.actualizarIdsOcupados(todas, this.editingId());
        if (this.nitYaExiste(todas, request.nit, this.editingId())) {
          this.saving.set(false);
          this.marcarNitDuplicado();
          return;
        }
        if (this.conjuntoForm.controls.idSucursal.hasError('idSucursalDuplicado')) {
          this.saving.set(false);
          this.conjuntoForm.controls.idSucursal.markAsTouched();
          this.error.set('Ya existe un conjunto con ese id sucursal');
          return;
        }
        this.persistirConjunto(request);
      },
      error: () => this.persistirConjunto(request),
    });
  }

  private persistirConjunto(request: SucursalRequest): void {
    const id = this.editingId();
    const op$ = id
      ? this.sucursalesService.update(id, request)
      : this.sucursalesService.create(request);

    op$.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelForm();
        this.loadData();
      },
      error: (err) => {
        this.saving.set(false);
        const message = err.error?.message ?? 'No se pudo guardar el conjunto.';
        if (typeof message === 'string' && /nit/i.test(message)) {
          this.marcarNitDuplicado();
          return;
        }
        this.error.set(message);
      },
    });
  }

  saveAdministrador(): void {
    if (this.administradorForm.invalid) {
      this.administradorForm.markAllAsTouched();
      return;
    }

    const raw = this.administradorForm.getRawValue();
    const request: AdministradorConjuntoRequest = {
      tipoDocumento: raw.tipoDocumento,
      documento: raw.documento.trim(),
      nombre: raw.nombre.trim().toUpperCase(),
      telefono: raw.telefono.trim() || undefined,
      email: raw.email.trim() || undefined,
      fechaCumpleanos: raw.fechaCumpleanos || undefined,
      activo: raw.activo,
    };

    this.saving.set(true);
    this.error.set(null);

    const id = this.editingId();
    const op$ = id
      ? this.administradoresService.update(id, request)
      : this.administradoresService.create(request);

    op$.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelForm();
        this.loadData();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message ?? 'No se pudo guardar el administrador.');
      },
    });
  }

  onFechaCumpleanosAdministradorChange(): void {
    const control = this.administradorForm.controls.fechaCumpleanos;
    control.markAsTouched();
    control.updateValueAndValidity();
  }

  normalizarNombreConjunto(): void {
    const control = this.conjuntoForm.controls.nombre;
    const normalizado = control.value.trim().toUpperCase();
    if (normalizado !== control.value) {
      control.setValue(normalizado);
    }
  }

  normalizarNombreAdministrador(): void {
    const control = this.administradorForm.controls.nombre;
    const normalizado = control.value.trim().toUpperCase();
    if (normalizado !== control.value) {
      control.setValue(normalizado);
    }
  }

  limitarIdSucursal(event: Event): void {
    const input = event.target as HTMLInputElement;
    const soloDigitos = input.value.replace(/\D/g, '').slice(0, 9);
    if (soloDigitos !== input.value) {
      input.value = soloDigitos;
    }
    this.conjuntoForm.controls.idSucursal.setValue(
      soloDigitos === '' ? null : Number(soloDigitos)
    );
  }

  textoAdministradorPicker(): string {
    if (this.administradorPickerAbierto()) {
      return this.filtroAdministrador();
    }
    return this.etiquetaAdministradorSeleccionado();
  }

  administradorOpcionActivaId(): string | null {
    if (!this.administradorPickerAbierto()) {
      return null;
    }
    const admin = this.administradoresPicker()[this.administradorResaltado()];
    return admin ? `administrador-opcion-${admin.id}` : null;
  }

  abrirPickerAdministrador(): void {
    this.filtroAdministrador.set('');
    const id = this.conjuntoForm.controls.administradorId.value;
    const index = this.administradoresActivos().findIndex((admin) => admin.id === id);
    this.administradorResaltado.set(index >= 0 ? index : 0);
    this.administradorPickerAbierto.set(true);
    this.scrollOpcionAdministrador(this.administradorResaltado());
  }

  onBusquedaAdministrador(value: string): void {
    this.filtroAdministrador.set(value);
    this.administradorPickerAbierto.set(true);
    this.administradorResaltado.set(0);
    this.scrollOpcionAdministrador(0);
  }

  seleccionarAdministrador(admin: AdministradorConjunto): void {
    this.conjuntoForm.controls.administradorId.setValue(admin.id);
    this.conjuntoForm.controls.administradorId.markAsTouched();
    this.filtroAdministrador.set('');
    this.administradorPickerAbierto.set(false);
    document.getElementById('administradorId')?.blur();
  }

  cerrarPickerAdministrador(): void {
    this.administradorPickerAbierto.set(false);
    this.filtroAdministrador.set('');
    this.conjuntoForm.controls.administradorId.markAsTouched();
  }

  onPickerAdministradorKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.administradorPickerAbierto()) {
        this.abrirPickerAdministrador();
        return;
      }
      const total = this.administradoresPicker().length;
      if (total === 0) {
        return;
      }
      const actual = this.administradorResaltado();
      const siguiente =
        event.key === 'ArrowDown' ? Math.min(actual + 1, total - 1) : Math.max(actual - 1, 0);
      this.administradorResaltado.set(siguiente);
      this.scrollOpcionAdministrador(siguiente);
      return;
    }

    if (event.key === 'Enter' && this.administradorPickerAbierto()) {
      event.preventDefault();
      const admin = this.administradoresPicker()[this.administradorResaltado()];
      if (admin) {
        this.seleccionarAdministrador(admin);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.cerrarPickerAdministrador();
      document.getElementById('administradorId')?.blur();
    }
  }

  limitarNumApartamentos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const soloDigitos = input.value.replace(/\D/g, '').slice(0, 4);
    if (soloDigitos !== input.value) {
      input.value = soloDigitos;
    }
    this.conjuntoForm.controls.numApartamentos.setValue(
      soloDigitos === '' ? null : Number(soloDigitos)
    );
  }

  limitarDocumentoAdministrador(event: Event): void {
    const input = event.target as HTMLInputElement;
    const soloDigitos = input.value.replace(/\D/g, '').slice(0, 10);
    if (soloDigitos !== input.value) {
      this.administradorForm.controls.documento.setValue(soloDigitos);
    }
  }

  limitarTelefonoAdministrador(event: Event): void {
    const input = event.target as HTMLInputElement;
    let soloDigitos = input.value.replace(/\D/g, '').slice(0, 10);
    if (soloDigitos.length > 0 && soloDigitos[0] !== '3') {
      soloDigitos = '';
    }
    if (soloDigitos !== input.value) {
      this.administradorForm.controls.telefono.setValue(soloDigitos);
    }
  }

  deleteConjunto(sucursal: Sucursal): void {
    this.confirmDialog
      .confirm({
        title: 'Eliminar conjunto',
        message: `¿Eliminar el conjunto "${sucursal.nombre}"?`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.sucursalesService.delete(sucursal.id).subscribe({
          next: () => {
            if (this.editingId() === sucursal.id) {
              this.cancelForm();
            }
            this.loadData();
          },
          error: (err) =>
            this.error.set(err.error?.message ?? 'No se pudo eliminar el conjunto.'),
        });
      });
  }

  deleteAdministrador(admin: AdministradorConjunto): void {
    this.confirmDialog
      .confirm({
        title: 'Eliminar administrador',
        message: `¿Eliminar el administrador "${admin.nombre}"?`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        confirmVariant: 'danger',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.administradoresService.delete(admin.id).subscribe({
          next: () => {
            if (this.editingId() === admin.id) {
              this.cancelForm();
            }
            this.loadData();
          },
          error: (err) =>
            this.error.set(
              err.error?.message ?? 'No se pudo eliminar el administrador.'
            ),
        });
      });
  }

  formatFecha(fecha?: string): string {
    if (!fecha) {
      return '—';
    }
    const [year, month, day] = fecha.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('es-CO');
  }

  fechaMaximaCumpleanosAdministrador(): string {
    return fechaLimiteMayorDeEdad();
  }

  administradorNombre(sucursal: Sucursal): string {
    return sucursal.administrador?.nombre ?? '—';
  }

  private patchConjuntoUbicacion(departamentoNombre: string, municipioNombre: string): void {
    const departamento = this.departamentos().find(
      (d) => d.nombre.toLowerCase() === departamentoNombre.toLowerCase()
    );
    if (!departamento) {
      return;
    }

    this.conjuntoForm.patchValue({ departamentoId: departamento.id });
    this.conjuntoForm.controls.municipioId.enable();
    this.ubicacionesService.getMunicipiosByDepartamento(departamento.id).subscribe({
      next: (municipios) => {
        this.municipios.set(municipios);
        const municipio = municipios.find(
          (m) => m.nombre.toLowerCase() === municipioNombre.toLowerCase()
        );
        this.conjuntoForm.patchValue({ municipioId: municipio?.id ?? null });
      },
    });
  }

  private patchConjuntoBanco(banco?: string): void {
    if (!banco?.trim()) {
      return;
    }

    const valor = banco.trim();
    const valorLower = valor.toLowerCase();
    const entidad = this.entidadesBancarias().find(
      (e) =>
        e.nombre.toLowerCase() === valorLower ||
        e.codigo === valor ||
        String(e.id) === valor ||
        e.nombre.toLowerCase().includes(valorLower) ||
        valorLower.includes(e.nombre.toLowerCase())
    );

    if (entidad) {
      this.conjuntoForm.patchValue({ entidadBancariaId: entidad.id });
    }
  }

  private matchesConjuntoSearch(s: Sucursal, q: string): boolean {
    return (
      s.nombre.toLowerCase().includes(q) ||
      String(s.idSucursal ?? '').includes(q) ||
      s.nit.toLowerCase().includes(q) ||
      s.municipio.toLowerCase().includes(q) ||
      s.departamento.toLowerCase().includes(q) ||
      s.direccion.toLowerCase().includes(q) ||
      s.administrador?.nombre.toLowerCase().includes(q) ||
      s.administrador?.documento.toLowerCase().includes(q) ||
      (s.cuentaContable ?? '').toLowerCase().includes(q) ||
      false
    );
  }

  private etiquetaAdministradorSeleccionado(): string {
    const id = this.conjuntoForm.controls.administradorId.value;
    if (id == null) {
      return '';
    }
    const admin = this.administradores().find((item) => item.id === id);
    return admin ? formatAdministradorLabel(admin) : '';
  }

  private scrollOpcionAdministrador(index: number): void {
    queueMicrotask(() => {
      const list = document.getElementById('administrador-picker-list');
      const option = list?.querySelectorAll<HTMLElement>('[role="option"]')[index];
      if (!list || !option) {
        return;
      }
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < list.scrollTop) {
        list.scrollTop = top;
      } else if (bottom > list.scrollTop + list.clientHeight) {
        list.scrollTop = bottom - list.clientHeight;
      }
    });
  }

  private matchesAdministradorSearch(a: AdministradorConjunto, q: string): boolean {
    return (
      a.nombre.toLowerCase().includes(q) ||
      a.documento.toLowerCase().includes(q) ||
      a.email?.toLowerCase().includes(q) ||
      a.telefono?.toLowerCase().includes(q) ||
      false
    );
  }

  private resetConjuntoForm(idSucursal: number | null): void {
    this.conjuntoForm.reset({
      administradorId: this.administradoresActivos()[0]?.id ?? null,
      nit: '',
      idSucursal,
      nombre: '',
      numApartamentos: null,
      email: '',
      departamentoId: null,
      municipioId: null,
      direccion: '',
      entidadBancariaId: null,
      numeroCuenta: '',
      tipoCuenta: '',
      cuentaContable: null,
      activo: true,
    });
    this.conjuntoForm.controls.municipioId.disable();
    this.conjuntoForm.controls.idSucursal.updateValueAndValidity();
  }

  private nitYaExiste(sucursales: Sucursal[], nit: string, excludeId: number | null): boolean {
    const normalizado = nit.trim().toLowerCase();
    if (!normalizado) {
      return false;
    }
    return sucursales.some(
      (sucursal) =>
        sucursal.id !== excludeId && sucursal.nit.trim().toLowerCase() === normalizado
    );
  }

  private marcarNitDuplicado(): void {
    this.error.set('Ya existe una sucursal con ese NIT');
    this.conjuntoForm.controls.nit.setErrors({ nitDuplicado: true });
    this.conjuntoForm.controls.nit.markAsTouched();
  }

  private limpiarNitDuplicado(): void {
    const control = this.conjuntoForm.controls.nit;
    if (!control.hasError('nitDuplicado')) {
      return;
    }
    const resto = { ...(control.errors ?? {}) };
    delete resto['nitDuplicado'];
    control.setErrors(Object.keys(resto).length > 0 ? resto : null);
    if (this.error() === 'Ya existe una sucursal con ese NIT') {
      this.error.set(null);
    }
  }

  private actualizarIdsOcupados(sucursales: Sucursal[], excludeId: number | null): void {
    this.idsSucursalOcupados.set(
      new Set(
        sucursales
          .filter((s) => s.id !== excludeId && s.idSucursal != null)
          .map((s) => s.idSucursal)
      )
    );
    this.conjuntoForm.controls.idSucursal.updateValueAndValidity();
  }

  private idSucursalSugerido(siguienteApi: number | null | undefined, sucursales: Sucursal[]): number {
    const desdeLista = sucursales.reduce((max, sucursal) => {
      const actual = Number(sucursal.idSucursal);
      return Number.isFinite(actual) ? Math.max(max, actual) : max;
    }, 0);
    const candidato = Number(siguienteApi);
    const siguiente = Number.isFinite(candidato) && candidato > 0 ? candidato : desdeLista + 1;
    return Math.min(999999999, Math.max(1, siguiente));
  }

  private idSucursalDuplicadoError(control: AbstractControl): ValidationErrors | null {
    const value = control.value;
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const id = Number(value);
    if (!Number.isFinite(id)) {
      return null;
    }
    return this.idsSucursalOcupados().has(id) ? { idSucursalDuplicado: true } : null;
  }
}
