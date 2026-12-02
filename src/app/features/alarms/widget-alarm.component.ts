import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TPipe } from '../../core/i18n/i18n';
import type { WidgetKind } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { WidgetBase } from '../tools/widget-base';

/** Alarm overlay: name, time left and buttons (pause, dismiss, repeat). Drag by the handle; the X closes. */
@Component({
  selector: 'app-widget-alarm',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (snap(); as s) {
      @if (s.alarms.length) {
        <div class="card" [class.dragging]="dragging()" [class.ringing]="ringing()">
          <div class="head">
            <app-icon name="timer" [size]="17" [stroke]="2" />
            <span class="title">{{ 'widget.alarms' | t }}</span>
            <button class="grip" [title]="'widget.drag' | t" (pointerdown)="dragStart($event)" (pointerup)="dragEnd($event)" (pointercancel)="dragEnd($event)">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                @for (p of dots; track $index) {
                  <circle [attr.cx]="p[0]" [attr.cy]="p[1]" r="1.1" />
                }
              </svg>
            </button>
            <button class="x close" [title]="'widget.close' | t" (click)="cmd({ type: 'alarm-close' })">×</button>
          </div>
          @for (a of s.alarms; track a.id) {
            @if (a.state === 'ringing') {
              <div class="row done">
                <app-icon name="bell" [size]="30" [stroke]="1.7" class="bell" />
                <b class="finished">{{ 'widget.finished' | t }}</b>
                <span class="who">{{ a.label }}</span>
                <div class="links">
                  <button (click)="cmd({ type: 'alarm-silence' })">{{ 'widget.dismiss' | t }}</button>
                  <i>·</i>
                  <button (click)="cmd({ type: 'alarm-restart', id: a.id })">{{ 'widget.repeat' | t }}</button>
                </div>
              </div>
            } @else {
              <div class="row" [class.paused]="a.state === 'paused'">
                <div class="who-line">
                  <app-icon name="hourglass" [size]="16" [stroke]="1.8" />
                  <span>{{ a.label }}</span>
                </div>
                <strong class="big-time">{{ a.time }}</strong>
                <div class="bar"><i [style.width.%]="a.pct"></i></div>
                <div class="btns">
                  @if (a.state === 'running') {
                    <button (click)="cmd({ type: 'alarm-pause', id: a.id })" [title]="'tools.pause' | t"><app-icon name="pause" [size]="16" [stroke]="2" /></button>
                  } @else {
                    <button (click)="cmd({ type: 'alarm-resume', id: a.id })" [title]="'tools.resume' | t"><app-icon name="play" [size]="16" [stroke]="2" /></button>
                  }
                  <button (click)="cmd({ type: 'alarm-restart', id: a.id })" [title]="'tools.restart' | t"><app-icon name="reset" [size]="16" [stroke]="2" /></button>
                  <button (click)="cmd({ type: 'alarm-remove', id: a.id })" [title]="'tools.remove' | t"><app-icon name="trash" [size]="16" [stroke]="2" /></button>
                </div>
              </div>
            }
          }
        </div>
      }
    }
  `,
  styleUrl: '../tools/widgets.scss',
})
export class WidgetAlarmComponent extends WidgetBase {
  protected readonly dots = [[2, 2], [6, 2], [10, 2], [2, 6], [6, 6], [10, 6], [2, 10], [6, 10], [10, 10]];
  protected readonly kind: WidgetKind = 'alarm';

  protected ringing(): boolean {
    return !!this.snap()?.alarms.some((a) => a.state === 'ringing');
  }
}
