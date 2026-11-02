import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login.component').then(m => m.LoginComponent),
  },
  { path: '', redirectTo: 'setup', pathMatch: 'full' },
  {
    path: 'setup',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/setup/setup.component').then(m => m.SetupComponent),
  },
  {
    path: 'session/:id/join',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/join/join.component').then(m => m.JoinComponent),
  },
  {
    path: 'session/:id/lobby',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/lobby/lobby.component').then(m => m.LobbyComponent),
  },
  {
    path: 'session/:id/vote',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/voting/voting.component').then(m => m.VotingComponent),
  },
  {
    path: 'session/:id/summary',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/summary/summary.component').then(m => m.SummaryComponent),
  },
  { path: '**', redirectTo: 'login' },
];
