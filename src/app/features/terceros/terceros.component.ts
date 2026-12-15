import { Component } from '@angular/core';
import { TercerosConfigComponent } from '../parametrizacion/terceros-config/terceros-config.component';

@Component({
  selector: 'app-terceros',
  standalone: true,
  imports: [TercerosConfigComponent],
  templateUrl: './terceros.component.html',
  styleUrl: './terceros.component.scss',
})
export class TercerosComponent {}
