// Create, column 1: equipment classes.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { RegexState } from './regex.state';
import { VENDOR_CLASSES } from './vendor-regex';

@Component({
  selector: 'app-regex-vendor-equip',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-vendor-equip.component.html',
  styleUrls: ['./regex-common.scss', './regex-vendor-equip.component.scss'],
})
export class RegexVendorEquipComponent {
  protected readonly state = inject(RegexState);
  protected readonly classGroups = VENDOR_CLASSES;
}
