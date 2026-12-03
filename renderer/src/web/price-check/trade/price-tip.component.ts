import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal } from '@angular/core';
import { bridge } from '../../background/bridge';
import type { TipItem } from './price-tip';

/**
 * Item preview of a listing, beside the price window (own window, without receiving the mouse).
 * Shows the item as the game does: name, properties, modifiers and states.
 */
@Component({
  selector: 'app-price-tip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (tip(); as t) {
      <div class="tip" [class]="'r-' + t.rarity">
        <div class="head">
          @for (line of t.title; track $index) {
            <div>{{ line }}</div>
          }
        </div>
        <div class="main">
          @if (t.icon) {
            <img class="icon" [src]="t.icon" alt="" />
          }
          <div class="body">
            @for (sec of t.sections; track $index; let last = $last) {
              <div class="sec">
                @for (l of sec; track $index) {
                  <div class="ln" [class]="'k-' + l.kind">
                    @if (l.label) {
                      <span class="lb">{{ l.label }}</span>
                    }
                    <span [class]="l.tone ? 'tone-' + l.tone : ''">{{ l.text }}</span>
                    @if (l.tier) {
                      <span class="tier" [class.s]="l.tier.startsWith('S')">{{ l.tier }}</span>
                    }
                  </div>
                }
              </div>
              @if (!last) {
                <hr />
              }
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 4px;
      user-select: none;
    }
    .tip {
      background: #000;
      border: 1px solid #5c4a35;
      border-radius: 6px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.7);
      color: #d6cdbf;
      font-family: var(--font-body);
      font-size: 15px;
      overflow: hidden;
    }
    .head {
      padding: 6px 10px;
      text-align: center;
      font-family: var(--font-title);
      font-size: 15px;
      letter-spacing: 0.04em;
      background: linear-gradient(180deg, #2a2118, #120e0a);
      border-bottom: 1px solid #3a2f23;
    }
    .r-normal .head {
      color: #e8e2d6;
    }
    .r-magic .head {
      color: #8888ff;
    }
    .r-rare .head {
      color: #ffff77;
    }
    .r-unique .head {
      color: #ff8a32;
    }
    .r-gem .head {
      color: #1ba29b;
    }
    .r-currency .head {
      color: #aa9e82;
    }
    .main {
      display: flex;
      align-items: flex-start;
    }
    .icon {
      flex: none;
      max-width: 96px;
      max-height: 190px;
      margin: 8px 0 8px 8px;
      object-fit: contain;
    }
    .body {
      flex: 1;
      min-width: 0;
      padding: 6px 8px;
      text-align: center;
    }
    .ln {
      line-height: 1.35;
    }
    .lb {
      color: #8a8275;
    }
    .k-implicit,
    .k-enchant,
    .k-rune {
      color: #8f8fff;
    }
    .k-enchant {
      color: #b8b8ff;
    }
    .k-rune {
      color: #d6cdbf;
    }
    .k-explicit,
    .k-crafted {
      color: #8f8fff;
    }
    .k-fractured {
      color: #b59a58;
    }
    .k-desecrated {
      color: #9fd3c2;
    }
    .k-desc,
    .k-flavour {
      color: #af6025;
      font-style: italic;
    }
    .k-req {
      color: #8a8275;
    }
    .k-state {
      color: #d20000;
    }
    .tone-1 {
      color: #8888ff;
    }
    .tone-4 {
      color: #e0643c;
    }
    .tone-5 {
      color: #6a9ee0;
    }
    .tone-6 {
      color: #f0d050;
    }
    .tone-7 {
      color: #d02090;
    }
    .tone-9 {
      color: #d20000;
    }
    .tier {
      margin-left: 6px;
      font-size: 12px;
      color: #ff9a9a;
      &.s {
        color: #8fc4ff;
      }
    }
    hr {
      border: 0;
      height: 2px;
      margin: 5px 0;
      background: linear-gradient(90deg, transparent, #6b5d4a, transparent);
    }
  `,
})
export class PriceTipComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  protected readonly tip = signal<TipItem | null>(null);
  private unsub: (() => void) | null = null;
  private ro: ResizeObserver | null = null;

  constructor() {
    document.body.classList.add('hud-mode');
    this.unsub = bridge.price.onTip((t) => this.tip.set(t as TipItem));
  }

  ngAfterViewInit(): void {
    this.ro = new ResizeObserver(() => {
      const el = (this.host.nativeElement as HTMLElement).querySelector('.tip') as HTMLElement | null;
      if (el) bridge.price.tipSize(Math.ceil(el.getBoundingClientRect().height) + 8);
    });
    this.ro.observe(this.host.nativeElement);
  }

  ngOnDestroy(): void {
    this.unsub?.();
    this.ro?.disconnect();
  }
}
