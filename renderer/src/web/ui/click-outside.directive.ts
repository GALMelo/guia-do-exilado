import { Directive, ElementRef, HostListener, inject, output } from '@angular/core';

/**
 * Reports when the user clicks outside the element (or presses Esc). Use on any menu, list or tooltip that opens on top:
 * put the directive on the container that has the button AND the panel and close the panel on the event. App rule: clicking outside always closes.
 */
@Directive({ selector: '[appClickOutside]' })
export class ClickOutsideDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly appClickOutside = output<void>();

  @HostListener('document:mousedown', ['$event'])
  protected onDown(ev: MouseEvent): void {
    if (!this.host.nativeElement.contains(ev.target as Node)) this.appClickOutside.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEsc(): void {
    this.appClickOutside.emit();
  }
}
