import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { getDefaultAppRoute } from '../../../core/config/role-access';
import { AuthService } from '../../../core/services/auth.service';
import packageInfo from '../../../../../../shalom-app/package.json';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly mostrarPassword = signal(false);
  readonly appVersion = packageInfo.version;

  togglePassword(): void {
    this.mostrarPassword.update((visible) => !visible);
  }

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const { username, password } = this.form.getRawValue();
    this.auth.login({ username, password }).subscribe({
      next: () => {
        this.loading.set(false);
        if (!this.auth.isLoggedIn()) {
          this.error.set('No se pudo guardar la sesión. Intente nuevamente.');
          return;
        }
        const user = this.auth.currentUser();
        void this.router.navigateByUrl(getDefaultAppRoute(user?.rol));
      },
      error: (err: HttpErrorResponse) => this.handleError(err),
    });
  }

  private handleError(err: HttpErrorResponse): void {
    this.loading.set(false);
    if (err.status === 423) {
      this.error.set('La cuenta está inactiva.');
    } else if (err.status === 401) {
      this.error.set('Credenciales inválidas.');
    } else if (err.status === 0) {
      this.error.set('No se pudo conectar con el servicio de autenticación.');
    } else {
      this.error.set('No se pudo iniciar sesión. Intente nuevamente.');
    }
  }
}
