// Build and farm profiles.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, SelectOption } from '../ui/select.component';
import { FARM_PRESETS, MapInfoService } from './map-info.service';
import { MapsState } from './maps.state';

@Component({
  selector: 'app-maps-profiles',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-profiles.component.html',
  styleUrls: ['./shared.scss', './maps-profiles.component.scss'],
})
export class MapsProfilesComponent {
  protected maps = inject(MapInfoService);
  protected cfg = inject(ConfigService);
  private i18n = inject(I18n);
  protected readonly state = inject(MapsState);

  protected readonly presetOptions = computed<SelectOption[]>(() => [
    ...FARM_PRESETS.map((p) => ({ value: p.id, label: this.i18n.t('map.preset.' + p.id) })),
    { value: 'copy', label: this.i18n.t('map.preset.copy') },
  ]);

  protected openForm(kind: 'build' | 'farm', action: 'new' | 'import'): void {
    this.state.form.set({ kind, action, text: '', preset: 'currency' });
  }

  protected patchForm(p: Partial<{ text: string; preset: string }>): void {
    const f = this.state.form();
    if (f) this.state.form.set({ ...f, ...p });
  }

  protected submitForm(): void {
    const f = this.state.form();
    if (!f) return;
    if (f.action === 'new') {
      if (!f.text.trim()) return;
      if (f.kind === 'build') this.maps.createProfile(f.text);
      else this.maps.createFarm(f.text, f.preset);
      this.state.form.set(null);
      return;
    }
    const name = f.kind === 'build' ? this.maps.importProfile(f.text) : this.maps.importFarm(f.text);
    this.state.flash(name ? this.i18n.t('map.profile.imported', { name }) : this.i18n.t('map.profile.importBad'));
    if (name) this.state.form.set(null);
  }

  protected names(kind: 'build' | 'farm'): string[] {
    return kind === 'build' ? this.maps.profileNames() : this.maps.farmNames();
  }

  protected active(kind: 'build' | 'farm'): string {
    const mi = this.cfg.config().mapInfo;
    return kind === 'build' ? mi.profile || 'Padrão' : mi.farmProfile || 'Currency';
  }

  protected choose(kind: 'build' | 'farm', name: string): void {
    if (kind === 'build') this.maps.switchProfile(name);
    else this.maps.switchFarm(name);
  }

  protected toggleManage(kind: 'build' | 'farm'): void {
    this.state.manage.set(this.state.manage() === kind ? null : kind);
    this.state.renaming.set(null);
  }

  protected commitRename(ev: Event): void {
    const r = this.state.renaming();
    if (!r) return;
    const to = (ev.target as HTMLInputElement).value;
    if (r.kind === 'build') this.maps.renameProfile(r.from, to);
    else this.maps.renameFarm(r.from, to);
    this.state.renaming.set(null);
  }

  protected removeNamed(kind: 'build' | 'farm', name: string): void {
    if (!confirm(this.i18n.t('map.profile.deleteConfirm', { name: this.state.profileLabel(name) }))) return;
    if (kind === 'build') this.maps.deleteProfileNamed(name);
    else this.maps.deleteFarmNamed(name);
  }

  protected async exportProfile(kind: 'build' | 'farm'): Promise<void> {
    await bridge.clipboard.write(kind === 'build' ? this.maps.exportProfile() : this.maps.exportFarm());
    this.state.flash(this.i18n.t('map.profile.exported'));
  }
}
