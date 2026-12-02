import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import {
  CierreMesCategoria,
  CierreMesPreview,
  CierreMesProducto,
  CierreMesResumen,
} from '../../../core/models/cierre-mes.model';
import { SiigoProductoStock } from '../../../core/models/configuracion-siigo.model';
import { CierreMesService } from '../../../core/services/cierre-mes.service';
import { ConfiguracionSiigoService } from '../../../core/services/configuracion-siigo.service';
import { formatCurrencyCo } from '../../../core/utils/currency.util';
import { RpConfirmDialogService } from '../../../shared/components/rp-confirm-dialog/rp-confirm-dialog.service';
import { RpModalComponent } from '../../../shared/components/rp-modal/rp-modal.component';

@Component({
  selector: 'app-inventario-cierre-mes',
  standalone: true,
  imports: [DatePipe, RouterLink, RpModalComponent],
  templateUrl: './inventario-cierre-mes.component.html',
  styleUrl: './inventario-cierre-mes.component.scss',
})
export class InventarioCierreMesComponent {
  private readonly cierreMesService = inject(CierreMesService);
  private readonly configuracionSiigoService = inject(ConfiguracionSiigoService);
  private readonly confirmDialog = inject(RpConfirmDialogService);

  readonly refreshToken = input(0);

  readonly preview = signal<CierreMesPreview | null>(null);
  readonly historial = signal<CierreMesResumen[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly observacion = signal('');
  readonly validados = signal<Set<number>>(new Set());
  readonly cierreHistorial = signal<CierreMesPreview | null>(null);
  readonly stockSiigo = signal<Map<string, SiigoProductoStock>>(new Map());
  readonly loadingStockSiigo = signal(false);

  readonly productos = computed(() => {
    const preview = this.preview();
    if (!preview) {
      return [];
    }
    return preview.categorias.flatMap((categoria) => categoria.items);
  });

  readonly categoriasFiltradas = computed(() => {
    const preview = this.preview();
    if (!preview) {
      return [];
    }
    const q = this.busqueda().trim().toLowerCase();
    if (!q) {
      return preview.categorias;
    }
    return preview.categorias
      .map((categoria) => ({
        ...categoria,
        items: categoria.items.filter((item) => this.matchesProducto(item, q)),
      }))
      .filter((categoria) => categoria.items.length > 0);
  });

  readonly totalProductos = computed(() => this.productos().length);

  readonly totalValidados = computed(() => this.validados().size);

  readonly todosValidados = computed(() => {
    const total = this.totalProductos();
    return total > 0 && this.totalValidados() === total;
  });

  readonly comprasPendientes = computed(() => this.preview()?.comprasPendientes ?? 0);

  readonly puedeEjecutar = computed(
    () => this.todosValidados() && this.comprasPendientes() === 0 && !this.saving()
  );

  constructor() {
    effect(
      () => {
        this.refreshToken();
        untracked(() => this.load());
      },
      { allowSignalWrites: true }
    );
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      preview: this.cierreMesService.previsualizar(),
      historial: this.cierreMesService.historial(),
    }).subscribe({
      next: ({ preview, historial }) => {
        this.preview.set(preview);
        this.historial.set(historial ?? []);
        this.syncValidados(preview);
        this.loading.set(false);
        this.cargarStockSiigo(preview);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(this.extractErrorMessage(err, 'No se pudo cargar el cierre.'));
      },
    });
  }

  onBusquedaChange(value: string): void {
    this.busqueda.set(value);
  }

  onObservacionChange(value: string): void {
    this.observacion.set(value);
  }

  productoValidado(productoId: number): boolean {
    return this.validados().has(productoId);
  }

  toggleProducto(productoId: number, checked: boolean): void {
    const next = new Set(this.validados());
    if (checked) {
      next.add(productoId);
    } else {
      next.delete(productoId);
    }
    this.validados.set(next);
  }

  categoriaCompleta(categoria: CierreMesCategoria): boolean {
    return categoria.items.every((item) => this.productoValidado(item.productoId));
  }

  categoriaParcial(categoria: CierreMesCategoria): boolean {
    const marcados = categoria.items.filter((item) => this.productoValidado(item.productoId)).length;
    return marcados > 0 && marcados < categoria.items.length;
  }

  toggleCategoria(categoria: CierreMesCategoria, checked: boolean): void {
    const next = new Set(this.validados());
    for (const item of categoria.items) {
      if (checked) {
        next.add(item.productoId);
      } else {
        next.delete(item.productoId);
      }
    }
    this.validados.set(next);
  }

  toggleTodos(checked: boolean): void {
    if (!checked) {
      this.validados.set(new Set());
      return;
    }
    this.validados.set(new Set(this.productos().map((item) => item.productoId)));
  }

  ejecutar(): void {
    const preview = this.preview();
    if (!preview || this.saving()) {
      return;
    }
    if ((preview.comprasPendientes ?? 0) > 0) {
      this.error.set('Hay compras pendientes. Confírmelas o anúlelas antes del cierre.');
      return;
    }
    if (!this.todosValidados()) {
      this.error.set('Marque todos los productos para validar el cierre.');
      return;
    }

    this.confirmDialog
      .confirm({
        title: 'Ejecutar cierre',
        message: `Se registrará el cierre de ${preview.periodoLabel} con ${this.totalProductos()} productos. Esta acción no se puede deshacer.`,
        confirmLabel: 'Ejecutar cierre',
      })
      .subscribe((accepted) => {
        if (!accepted) {
          return;
        }
        this.guardar();
      });
  }

  verCierre(item: CierreMesResumen): void {
    this.cierreMesService.getById(item.id).subscribe({
      next: (detalle) => {
        this.cierreHistorial.set(detalle);
      },
      error: (err) => {
        this.error.set(this.extractErrorMessage(err, 'No se pudo cargar el cierre seleccionado.'));
      },
    });
  }

  cerrarHistorialDetalle(): void {
    this.cierreHistorial.set(null);
  }

  formatPeso(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return '0';
    }
    const n = Number(value);
    return n.toLocaleString('es-CO', {
      minimumFractionDigits: n % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 3,
    });
  }

  formatUnidades(value: number | null | undefined): string {
    const unidades = Number(value);
    return Number.isFinite(unidades) && unidades > 0 ? String(Math.trunc(unidades)) : '—';
  }

  stockSiigoLabel(codigoSui: string | null | undefined): string {
    if (this.loadingStockSiigo()) {
      return 'Consultando...';
    }
    const codigo = (codigoSui ?? '').trim();
    if (!codigo) {
      return '—';
    }
    const item = this.stockSiigo().get(codigo.toLowerCase());
    if (!item) {
      return '—';
    }
    if (!item.existe) {
      return 'No está en Siigo';
    }
    if (item.disponible == null || !Number.isFinite(Number(item.disponible))) {
      return 'Sin control de inventario';
    }
    return `${this.formatPeso(item.disponible)}`;
  }

  formatMoneda(value: number | null | undefined): string {
    return formatCurrencyCo(Number(value) || 0) || '$ 0';
  }

  private guardar(): void {
    this.saving.set(true);
    this.error.set(null);
    this.mensaje.set(null);

    this.cierreMesService
      .ejecutar({
        productoIds: this.productos().map((item) => item.productoId),
        observacion: this.observacion().trim() || null,
      })
      .subscribe({
        next: (preview) => {
          this.validados.set(new Set());
          this.observacion.set('');
          this.mensaje.set(`Cierre de ${preview.periodoLabel} registrado.`);
          this.saving.set(false);
          this.load();
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(this.extractErrorMessage(err, 'No se pudo ejecutar el cierre.'));
        },
      });
  }

  private cargarStockSiigo(preview: CierreMesPreview): void {
    const codes = [
      ...new Set(
        (preview.categorias ?? [])
          .map((categoria) => (categoria.codigoSui ?? '').trim())
          .filter((codigo) => !!codigo)
      ),
    ];
    if (codes.length === 0) {
      this.stockSiigo.set(new Map());
      return;
    }
    this.loadingStockSiigo.set(true);
    this.configuracionSiigoService.get().pipe(catchError(() => of(null))).subscribe({
      next: (config) => {
        if (!config?.activo) {
          this.stockSiigo.set(new Map());
          this.loadingStockSiigo.set(false);
          return;
        }
        this.consultarStockSiigo(codes);
      },
      error: () => {
        this.stockSiigo.set(new Map());
        this.loadingStockSiigo.set(false);
      },
    });
  }

  private consultarStockSiigo(codes: string[]): void {
    this.configuracionSiigoService
      .stockProductos(codes)
      .pipe(catchError(() => of([] as SiigoProductoStock[])))
      .subscribe({
        next: (items) => {
          const map = new Map<string, SiigoProductoStock>();
          for (const item of items ?? []) {
            if (item?.codigo) {
              map.set(item.codigo.trim().toLowerCase(), item);
            }
          }
          this.stockSiigo.set(map);
          this.loadingStockSiigo.set(false);
        },
        error: () => {
          this.stockSiigo.set(new Map());
          this.loadingStockSiigo.set(false);
        },
      });
  }

  private syncValidados(_preview: CierreMesPreview): void {
    this.validados.set(new Set());
  }

  private matchesProducto(item: CierreMesProducto, q: string): boolean {
    return (
      item.idVisible.toLowerCase().includes(q) ||
      item.idInterno.toLowerCase().includes(q) ||
      item.nombreProducto.toLowerCase().includes(q) ||
      item.codigoSui.toLowerCase().includes(q) ||
      item.nombreSui.toLowerCase().includes(q)
    );
  }

  private extractErrorMessage(
    err: { error?: { message?: string; errors?: Record<string, string> } },
    fallback: string
  ): string {
    const body = err.error;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first) {
        return first;
      }
    }
    return body?.message ?? fallback;
  }
}
