import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { SiigoCatalogoItem } from '../../../core/models/configuracion-siigo.model';
import { ConfiguracionSiigoService } from '../../../core/services/configuracion-siigo.service';

@Component({
  selector: 'app-siigo-config',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './siigo-config.component.html',
  styleUrl: './siigo-config.component.scss',
})
export class SiigoConfigComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly configuracionService = inject(ConfiguracionSiigoService);

  readonly monedas = [
    { code: 'COP', label: 'Peso colombiano (COP)' },
    { code: 'USD', label: 'Dólar (USD)' },
  ];

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly testing = signal(false);
  readonly loadingCatalogos = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly partnerId = signal('ShalomApp');
  readonly username = signal<string | null>(null);
  readonly credentialsConfigured = signal(false);
  readonly documentos = signal<SiigoCatalogoItem[]>([]);
  readonly mediosPago = signal<SiigoCatalogoItem[]>([]);
  readonly documentosDs = signal<SiigoCatalogoItem[]>([]);
  readonly mediosPagoDs = signal<SiigoCatalogoItem[]>([]);
  readonly vendedores = signal<SiigoCatalogoItem[]>([]);
  readonly centrosCosto = signal<SiigoCatalogoItem[]>([]);
  readonly documentosRp = signal<SiigoCatalogoItem[]>([]);
  readonly bodegas = signal<SiigoCatalogoItem[]>([]);
  readonly loadingBodegas = signal(false);

  readonly form = this.fb.nonNullable.group({
    activo: [false],
    documentTypeId: [null as number | null],
    paymentTypeId: [null as number | null],
    documentTypeDsId: [null as number | null],
    consecutivoComprobanteInicial: [null as number | null],
    paymentTypeDsId: [null as number | null],
    costCenterDsId: [null as number | null],
    costCenterFvId: [null as number | null],
    warehouseDsId: [null as number | null],
    documentTypeFv2Id: [null as number | null],
    sellerId: [null as number | null],
    documentTypeRpId: [null as number | null],
    currencyCode: ['COP'],
    currencyExchangeRate: [null as number | null],
    gastoAccountCode: [''],
    gastoCajaAccountCode: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  monedaExtranjera(): boolean {
    return this.form.controls.currencyCode.value !== 'COP';
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.configuracionService.get().subscribe({
      next: (data) => {
        this.partnerId.set(data.partnerId || 'ShalomApp');
        this.username.set(data.username ?? null);
        this.credentialsConfigured.set(data.accessKeyConfigured);
        this.form.reset({
          activo: data.activo,
          documentTypeId: data.documentTypeId ?? null,
          paymentTypeId: data.paymentTypeId ?? null,
          documentTypeDsId: data.documentTypeDsId ?? null,
          consecutivoComprobanteInicial: data.consecutivoComprobanteInicial ?? null,
          paymentTypeDsId: data.paymentTypeDsId ?? null,
          costCenterDsId: data.costCenterDsId ?? null,
          costCenterFvId: data.costCenterFvId ?? null,
          warehouseDsId: data.warehouseDsId ?? null,
          documentTypeFv2Id: data.documentTypeFv2Id ?? null,
          sellerId: data.sellerId ?? null,
          documentTypeRpId: data.documentTypeRpId ?? null,
          currencyCode: data.currencyCode || 'COP',
          currencyExchangeRate: data.currencyExchangeRate ?? null,
          gastoAccountCode: data.gastoAccountCode ?? '',
          gastoCajaAccountCode: data.gastoCajaAccountCode ?? '',
        });
        this.loading.set(false);
        if (data.activo && data.accessKeyConfigured) {
          this.cargarCatalogos();
        }
      },
      error: (err) => {
        this.error.set(err.error?.message ?? 'No se pudo cargar la configuración de Siigo.');
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.activo && !this.credentialsConfigured()) {
      this.error.set(
        'No se puede activar Siigo: defina SIIGO_USERNAME y SIIGO_ACCESS_KEY en el .env del servidor.'
      );
      return;
    }

    if (this.monedaExtranjera()) {
      const tasa = Number(raw.currencyExchangeRate);
      if (!Number.isFinite(tasa) || tasa <= 0) {
        this.error.set('Indique la tasa de cambio de la moneda extranjera para egresos.');
        return;
      }
    }

    this.saving.set(true);
    this.error.set(null);
    this.mensaje.set(null);

    this.configuracionService
      .update({
        activo: raw.activo,
        documentTypeId: raw.documentTypeId,
        paymentTypeId: raw.paymentTypeId,
        documentTypeDsId: raw.documentTypeDsId,
        consecutivoComprobanteInicial: this.consecutivoInicial(raw.consecutivoComprobanteInicial),
        paymentTypeDsId: raw.paymentTypeDsId,
        costCenterDsId: raw.costCenterDsId,
        costCenterFvId: raw.costCenterFvId,
        warehouseDsId: raw.warehouseDsId,
        documentTypeFv2Id: raw.documentTypeFv2Id,
        sellerId: raw.sellerId,
        documentTypeRpId: raw.documentTypeRpId,
        currencyCode: raw.currencyCode,
        currencyExchangeRate: raw.currencyCode === 'COP' ? null : raw.currencyExchangeRate,
        gastoAccountCode: raw.gastoAccountCode.trim() || null,
        gastoCajaAccountCode: raw.gastoCajaAccountCode.trim() || null,
      })
      .subscribe({
        next: (data) => {
          this.saving.set(false);
          this.credentialsConfigured.set(data.accessKeyConfigured);
          this.username.set(data.username ?? null);
          this.form.markAsPristine();
          this.mensaje.set('Configuración de Siigo guardada.');
          if (data.activo && data.accessKeyConfigured) {
            this.cargarCatalogos();
          }
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err.error?.message ?? 'No se pudo guardar la configuración de Siigo.');
        },
      });
  }

  probar(): void {
    this.testing.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    this.configuracionService.probar().subscribe({
      next: (data) => {
        this.testing.set(false);
        this.mensaje.set(data.mensaje);
        this.cargarCatalogos();
      },
      error: (err) => {
        this.testing.set(false);
        this.error.set(err.error?.message ?? 'No se pudo probar la conexión con Siigo.');
      },
    });
  }

  consultarBodegas(): void {
    this.loadingBodegas.set(true);
    this.error.set(null);
    this.configuracionService.bodegas().subscribe({
      next: (data) => {
        this.bodegas.set(data ?? []);
        this.loadingBodegas.set(false);
      },
      error: (err) => {
        this.loadingBodegas.set(false);
        this.error.set(err.error?.message ?? 'No se pudieron consultar las bodegas de Siigo.');
      },
    });
  }

  bodegaConfiguradaNoVigente(): boolean {
    const id = this.form.controls.warehouseDsId.value;
    return id != null && !this.bodegas().some((item) => item.id === id);
  }

  private consecutivoInicial(value: number | null): number | null {
    if (value == null || !Number.isFinite(Number(value))) {
      return null;
    }
    const consecutivo = Math.trunc(Number(value));
    return consecutivo > 0 ? consecutivo : null;
  }

  private cargarCatalogos(): void {
    this.loadingCatalogos.set(true);
    const empty = of([] as SiigoCatalogoItem[]);
    forkJoin({
      documentos: this.configuracionService.documentos('FV').pipe(catchError(() => empty)),
      mediosPago: this.configuracionService.mediosPago('FV').pipe(catchError(() => empty)),
      documentosDs: this.configuracionService.documentos('DS').pipe(catchError(() => empty)),
      mediosPagoDs: this.configuracionService.mediosPago('DS').pipe(catchError(() => empty)),
      vendedores: this.configuracionService.vendedores().pipe(catchError(() => empty)),
      centrosCosto: this.configuracionService.centrosCosto('FV').pipe(catchError(() => empty)),
      documentosRp: this.configuracionService.documentos('RP').pipe(catchError(() => empty)),
      bodegas: this.configuracionService.bodegas().pipe(catchError(() => empty)),
    }).subscribe({
      next: (data) => {
        this.documentos.set(data.documentos ?? []);
        this.mediosPago.set(data.mediosPago ?? []);
        this.documentosDs.set(data.documentosDs ?? []);
        this.mediosPagoDs.set(data.mediosPagoDs ?? []);
        this.vendedores.set(data.vendedores ?? []);
        this.centrosCosto.set(data.centrosCosto ?? []);
        this.documentosRp.set(data.documentosRp ?? []);
        this.bodegas.set(data.bodegas ?? []);
        this.aplicarCreditoPorDefecto(this.form.controls.paymentTypeId, data.mediosPago ?? []);
        this.aplicarCreditoPorDefecto(this.form.controls.paymentTypeDsId, data.mediosPagoDs ?? []);
        this.loadingCatalogos.set(false);
      },
      error: () => {
        this.loadingCatalogos.set(false);
      },
    });
  }

  private aplicarCreditoPorDefecto(
    control: { value: number | null; setValue: (id: number) => void },
    medios: SiigoCatalogoItem[]
  ): void {
    const credito = medios.find((item) => this.esCredito(item.nombre));
    if (!credito) {
      return;
    }
    const actual = control.value;
    const vigente = medios.some((item) => item.id === actual && this.esCredito(item.nombre));
    if (!vigente) {
      control.setValue(credito.id);
    }
  }

  private esCredito(nombre: string | null | undefined): boolean {
    const n = (nombre ?? '')
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
      .trim()
      .toLowerCase();
    return (n === 'credito' || n.startsWith('credito ')) && !n.includes('proveedor');
  }
}
