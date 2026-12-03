// Create, column 3: summary, generated search, copy and save.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { RegexState } from './regex.state';
import { VENDOR_CLASSES, VENDOR_GROUPS, VendorGroup, buildVendorRegex, optionAllowed } from './vendor-regex';

@Component({
  selector: 'app-regex-vendor-summary',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-vendor-summary.component.html',
  styleUrls: ['./regex-common.scss', './regex-vendor-summary.component.scss'],
})
export class RegexVendorSummaryComponent {
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);
  protected readonly state = inject(RegexState);

  /** Checked options that still apply to the chosen classes (the ones the class does not have are left out of the search). */
  protected readonly effectiveOptions = computed(() => {
    const cls = this.state.classes();
    return new Set([...this.state.options()].filter((k) => optionAllowed(cls, k.split(':')[0], k.split(':').slice(1).join(':'))));
  });

  protected allowed(group: string, id: string): boolean {
    return optionAllowed(this.state.classes(), group, id);
  }

  protected readonly result = computed(() =>
    buildVendorRegex({
      classes: this.state.classes(),
      options: this.effectiveOptions(),
      modMode: this.state.modMode(),
      moveSpeed: this.state.moveSpeed(),
      minItemLevel: this.state.minItemLevel(),
      maxReqLevel: this.state.maxReqLevel(),
      lang: this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en',
    }),
  );

  protected clearSel(kind: 'c' | 'm', id: string, group?: string): void {
    if (kind === 'c') this.state.toggleClass(id);
    else this.state.toggleOption(group ?? '', id);
  }

  /** Items chosen for the summary (with the name in the chosen language). */
  protected readonly picked = computed(() => {
    const pick = (groups: VendorGroup[], has: (g: string, id: string) => boolean, kind: 'c' | 'm') =>
      groups.flatMap((g) => g.options.filter((o) => has(g.id, o.id)).map((o) => ({ kind, group: g.id, id: o.id, name: this.state.label(o).main })));
    const props = ['rarity', 'defence', 'props'];
    const all = pick(VENDOR_GROUPS, (g, id) => this.state.isOn(g, id) && this.allowed(g, id), 'm');
    return {
      classes: pick(VENDOR_CLASSES, (_g, id) => this.state.classes().has(id), 'c'),
      mods: all.filter((m) => !props.includes(m.group)),
      props: all.filter((m) => props.includes(m.group)),
    };
  });

  protected resetVendor(): void {
    this.state.classes.set(new Set());
    this.state.options.set(new Set());
    this.state.moveSpeed.set(0);
    this.state.minItemLevel.set(0);
    this.state.maxReqLevel.set(0);
  }

  /** Suggested name: equipment and the first modifiers chosen. */
  protected readonly suggestedName = computed(() => {
    const pk = this.picked();
    const eq = pk.classes.map((c) => c.name);
    const mods = [...pk.props, ...pk.mods].map((m) => m.name);
    if (this.state.moveSpeed()) mods.unshift(this.i18n.t('regex.explain.move', { n: this.state.moveSpeed() }));
    const head = eq.length > 2 ? `${eq.slice(0, 2).join(', ')} +${eq.length - 2}` : eq.join(', ');
    const tail = mods.length > 2 ? `${mods.slice(0, 2).join(' + ')} +${mods.length - 2}` : mods.join(' + ');
    return [head, tail].filter(Boolean).join(' — ').slice(0, 80);
  });

  /** Shows the confirmation on the button for a moment (without opening a window). */
  private confirm(which: 'copy' | 'save' | 'star'): void {
    this.state.done.set(which);
    setTimeout(() => this.state.done.update((d) => (d === which ? '' : d)), 1800);
  }

  protected async copyNow(): Promise<void> {
    const text = this.result().text;
    // Over the game limit the search would be cut in the middle of a term and match the wrong items.
    if (!text || this.result().over) return;
    await bridge.clipboard.write(text);
    this.confirm('copy');
  }

  /** Saves the current search in My RegEx (typed or suggested name). Does not clear the selection. */
  protected saveVendor(fav: boolean): void {
    const text = this.result().text;
    const name = (this.state.saveName().trim() || this.suggestedName()).trim();
    if (!text || !name || this.result().over) return;
    this.cfg.update((c) => ({
      ...c,
      regex: { ...c.regex, saved: [{ id: crypto.randomUUID(), name, category: this.i18n.t('regex.vendor.category'), variants: [text], fav }, ...c.regex.saved] },
    }));
    this.confirm(fav ? 'star' : 'save');
  }
}
