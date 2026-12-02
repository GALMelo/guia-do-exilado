import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'macros', loadComponent: () => import('./features/macros/macro-menu.component').then((m) => m.MacroMenuComponent) },
  { path: 'regex-quick', loadComponent: () => import('./features/regex/quick-regex.component').then((m) => m.QuickRegexComponent) },
  { path: 'price', loadComponent: () => import('./features/price/price-check.component').then((m) => m.PriceCheckComponent) },
  { path: 'price-tip', loadComponent: () => import('./features/price/price-tip.component').then((m) => m.PriceTipComponent) },
  { path: 'item', loadComponent: () => import('./features/item/item-info.component').then((m) => m.ItemInfoComponent) },
  { path: 'widget/alarm', loadComponent: () => import('./features/alarms/widget-alarm.component').then((m) => m.WidgetAlarmComponent) },
  { path: 'widget/note', loadComponent: () => import('./features/notes/widget-note.component').then((m) => m.WidgetNoteComponent) },
  { path: 'hud', loadComponent: () => import('./features/campaign/hud.component').then((m) => m.HudComponent) },
  {
    path: '',
    loadComponent: () => import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'campanha' },
      { path: 'campanha', loadComponent: () => import('./features/campaign/campaign.component').then((m) => m.CampaignComponent) },
      { path: 'atos', redirectTo: 'campanha' },
      // Maps live inside Regex (they are searches too).
      { path: 'mapas', redirectTo: () => inject(Router).parseUrl('/regex?type=maps') },
      { path: 'guias', loadComponent: () => import('./features/guides/guides.component').then((m) => m.GuidesComponent) },
      { path: 'builds', loadComponent: () => import('./features/builds/builds.component').then((m) => m.BuildsComponent) },
      { path: 'economia', loadComponent: () => import('./features/economy/economy.component').then((m) => m.EconomyComponent) },
      // Profit Calculator, Craft and Macros now live inside Tools.
      { path: 'profit', redirectTo: () => inject(Router).parseUrl('/ferramentas?tab=profit') },
      { path: 'craft', redirectTo: () => inject(Router).parseUrl('/ferramentas?tab=craft') },
      { path: 'macros-chat', redirectTo: () => inject(Router).parseUrl('/ferramentas?tab=macros') },
      { path: 'ferramentas', loadComponent: () => import('./features/tools/tools.component').then((m) => m.ToolsComponent) },
      { path: 'regex', loadComponent: () => import('./features/regex/regex.component').then((m) => m.RegexComponent) },
      { path: 'configuracoes', loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent) },
    ],
  },
  { path: '**', redirectTo: 'campanha' },
];
