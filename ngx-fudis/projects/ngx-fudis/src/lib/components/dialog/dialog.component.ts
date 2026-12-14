import {
  Component,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  ChangeDetectionStrategy,
  signal,
  OnChanges,
  AfterViewInit,
  WritableSignal,
  ElementRef,
  Inject,
  PLATFORM_ID,
} from '@angular/core';
import { FudisDialogService } from '../../services/dialog/dialog.service';
import { FudisIdService } from '../../services/id/id.service';
import { FudisTranslationService } from '../../services/translation/translation.service';
import { FudisComponentChanges, FudisDialogSize } from '../../types/miscellaneous';
import { throttle } from '../../utilities/resizeThrottle';
import { debounceTime, fromEvent } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IconButtonComponent } from '../icon-button/icon-button.component';
import { DialogCloseDirective } from './dialog-directives';
import { AlertGroupComponent } from '../alert/alert-group/alert-group.component';
import { isPlatformBrowser } from '@angular/common';

/**
 * Displays content in a modal overlay.
 *
 * Must be opened via `FudisDialogService.open(Component)` or `FudisDialogService.open(TemplateRef)`
 * — not used as inline HTML. Use content directive `fudisDialogTitle` as inline attribute for the
 * dialog heading. Use `<fudis-dialog-content>` and `<fudis-dialog-actions>` directives as HTML
 * elements inside the dialog template. Add `fudisDialogClose` directive on a button to close it.
 *
 * Use this component for focused interactions that require user attention or confirmation before
 * continuing.
 *
 * @example
 *   ```html
 *   <fudis-dialog>
 *     <fudis-heading fudisDialogTitle [level]="2">Confirm action</fudis-heading>
 *     <fudis-dialog-content>
 *       <fudis-body-text>Are you sure you want to delete this item?</fudis-body-text>
 *     </fudis-dialog-content>
 *     <fudis-dialog-actions>
 *       <fudis-button fudisDialogClose [label]="'Cancel'"></fudis-button>
 *       <fudis-button [label]="'Confirm'" (handleClick)="confirm()"></fudis-button>
 *     </fudis-dialog-actions>
 *   </fudis-dialog>
 *   ```;
 */
@Component({
  selector: 'fudis-dialog',
  templateUrl: './dialog.component.html',
  styleUrls: ['./dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconButtonComponent, DialogCloseDirective, AlertGroupComponent],
})
export class DialogComponent implements OnDestroy, OnInit, OnChanges, AfterViewInit {
  constructor(
    @Inject(PLATFORM_ID) private _platformId: object,
    protected _translateService: FudisTranslationService,
    private _dialogService: FudisDialogService,
    private _idService: FudisIdService,
    private _elementRef: ElementRef,
  ) {
    this._id = _idService.getNewId('dialog');

    _dialogService.setDialogOpenStatus(true);

    // Skip ResizeObserver and window resize listener during server-side rendering
    if (isPlatformBrowser(this._platformId)) {
      this._resizeObserver = new ResizeObserver(
        throttle(() => {
          if (this._dialogScrollable() !== null) {
            this._isDialogScrollable();
          }
        }, 10),
      );

      fromEvent(window, 'resize')
        .pipe(takeUntilDestroyed(), debounceTime(10))
        .subscribe(() => {
          if (this._dialogScrollable() !== null) {
            this._isDialogScrollable();
          }
        });
    }
  }

  /**
   * Dialog size: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
   */
  @Input() size: FudisDialogSize = 'md';

  /**
   * Dialog's close button has to have absolute positioning when used inside fudis-form
   */
  public closeButtonPositionAbsolute = signal<boolean>(false);

  /**
   * Id generated from FudisIdService
   */
  protected _id: string;

  /**
   * To track "order number" of this dialog, if multiple dialogs are open
   */
  private _orderNumber: number;

  /**
   * Does Dialog have scrollable content
   */
  protected _dialogScrollable: WritableSignal<boolean | null> = signal(null);

  /**
   * To observe size changes of this Label and trigger height calculation as needed
   */
  private _resizeObserver: ResizeObserver;

  ngOnChanges(changes: FudisComponentChanges<DialogComponent>): void {
    if (changes.size?.currentValue !== changes.size?.previousValue) {
      this._isDialogScrollable();
    }
  }

  ngOnInit(): void {
    this._orderNumber = this._dialogService.dialogsOpen().length;
  }

  ngAfterViewInit(): void {
    this._isDialogScrollable();
  }

  ngOnDestroy(): void {
    if (this._orderNumber === 1 || this._orderNumber === 0) {
      this._dialogService.setDialogOpenStatus(false);
    }

    this._resizeObserver?.disconnect();
  }

  /**
   * From: https://phuoc.ng/collection/html-dom/check-if-an-element-is-scrollable/
   */
  private _isDialogScrollable(): void {
    // Skip window access during server-side rendering
    if (!isPlatformBrowser(this._platformId)) return;

    const dialogContentElement = (this._elementRef?.nativeElement as HTMLDivElement)?.querySelector(
      '.fudis-dialog-content',
    );

    const dialogContentVisible = dialogContentElement?.clientHeight;
    const dialogContentScrollable = dialogContentElement?.scrollHeight;

    const formContent = (this._elementRef?.nativeElement as HTMLDivElement)?.querySelector(
      '.fudis-form-content',
    )?.clientHeight;

    const formScrollableContent = (
      this._elementRef?.nativeElement as HTMLDivElement
    )?.querySelector('.fudis-form__content-wrapper')?.clientHeight;

    // Compare the height to see if the element has scrollable content
    const hasScrollableContent =
      (formScrollableContent && formContent && formContent > formScrollableContent) ||
      (dialogContentScrollable &&
        dialogContentVisible &&
        dialogContentScrollable > dialogContentVisible);
    // It's not enough because the element's `overflow-y` style can be set as
    // * `hidden`
    // * `hidden !important`
    // In those cases, the scrollbar isn't shown
    const overflowYStyle = window.getComputedStyle(this._elementRef.nativeElement).overflowY;
    const isOverflowHidden = overflowYStyle.indexOf('hidden') !== -1;

    if (hasScrollableContent && !isOverflowHidden) {
      this._dialogScrollable.set(true);
    } else {
      this._dialogScrollable.set(false);
    }
  }

  @HostListener('window:keyup', ['$event'])
  protected _handleEscapePress(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (this._dialogService.hasJustClosedDropdownWithEscape()) {
        return; // Do not close the dialog with the same Escape key press
      }
      if (this._dialogService.dialogsOpen().length === this._orderNumber) {
        this._dialogService.close();
      }
    }
  }
}
