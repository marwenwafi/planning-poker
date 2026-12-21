import { Injectable } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
  HttpErrorResponse,
} from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private auth: AuthService, private router: Router) {}

  intercept(
    request: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    const token = this.auth.getToken();
    const isOptionalDevelopersCall = request.url.includes('/api/jira/developers');

    // Add token to request if it exists and request is to our API
    if (token && request.url.startsWith('/api')) {
      request = request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
    }

    return next.handle(request).pipe(
      catchError((err: unknown) => {
        // Expired app token or Jira rejected the credentials (e.g. backend restarted):
        // send the user back to login, then return them to where they were.
        // Auth endpoints handle their own 401s (e.g. wrong password on the login form).
        if (
          err instanceof HttpErrorResponse &&
          err.status === 401 &&
          request.url.startsWith('/api') &&
          !request.url.startsWith('/api/auth/') &&
          !isOptionalDevelopersCall
        ) {
          this.auth.logout(this.router.url);
        }
        return throwError(() => err);
      })
    );
  }
}
