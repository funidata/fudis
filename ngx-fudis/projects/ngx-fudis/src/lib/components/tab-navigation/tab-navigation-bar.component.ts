import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  signal,
  ViewChild,
  ViewEncapsulation,
  Inject,
  PLATFORM_ID,
} from '@angular/core';

import { auditTime, fromEvent, Subscription } from 'rxjs';
import { TabNavigationPanelComponent } from './tab-navigation-panel.component';
import { IconComponent } from '../icon/icon.component';
import { isPlatformBrowser } from '@angular/common';

/**
 * Organizes content into selectable tabs.
 *
 * Use this component to switch between related views within the same context.
 *
 * @example
 *   ```html
 *   <fudis-tab-navigation-bar [id]="'tabs-1'" [panel]="tabPanel">
 *     <button fudis-tab-navigation-tab [id]="'tab-1'" [active]="true">Overview</button>
 *     <button fudis-tab-navigation-tab [id]="'tab-2'" [active]="false">Details</button>
 *   </fudis-tab-navigation-bar>
 *   <fudis-tab-navigation-panel [id]="'panel-1'" #tabPanel>
 *     <fudis-body-text>Tab content goes here.</fudis-body-text>
 *   </fudis-tab-navigation-panel>
 *   ```;
 */
@Component({
  selector: 'fudis-tab-navigation-bar',
  imports: [IconComponent],
  encapsulation: ViewEncapsulation.None,
  templateUrl: './tab-navigation-bar.component.html',
  styleUrl: './tab-navigation-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[id]': 'id',
    role: 'tablist',
  },
})
export class TabNavigationBarComponent implements AfterViewInit, OnDestroy {
  constructor(@Inject(PLATFORM_ID) private _platformId: object) {}

  /**
   * Unique identifier for the component
   */
  @Input() id: string;

  /**
   * Reference to the TabNavigationPanelComponent
   */
  @Input()
  get panel(): TabNavigationPanelComponent {
    return this._tabPanel;
  }

  set panel(value: TabNavigationPanelComponent) {
    this._tabPanel = value;
    this._updatePanel();
  }

  /**
   * If panel is not defined you can define the element id where the tab content is projected
   */
  @Input() ariaControls?: string;

  /**
   * Variant option
   */
  @Input() variant?: 'primary' | 'secondary' = 'primary';

  @ViewChild('tabNavigation') tabNavigation: ElementRef;
  @ViewChild('scrollContainer') scrollContainer: ElementRef;

  protected _leftContentHidden = signal<boolean>(false);
  protected _rightContentHidden = signal<boolean>(false);

  private _ariaControls = signal<string | undefined>(undefined);

  private _tabPanel: TabNavigationPanelComponent;
  private _currentActiveTabId: string;

  private _scrollSubscription: Subscription;
  private _resizeObserver: ResizeObserver;
  private readonly _scrollAmount: number = 150;

  ngAfterViewInit() {
    // Skip ResizeObserver and scroll listener during server-side rendering
    if (isPlatformBrowser(this._platformId)) {
      this._resizeObserver = new ResizeObserver((): void => {
        this.assertScroll();
      });

      if (this.tabNavigation) this._resizeObserver.observe(this.tabNavigation.nativeElement);

      if (this.scrollContainer) {
        this._scrollSubscription = fromEvent(this.scrollContainer.nativeElement, 'scroll')
          .pipe(auditTime(300))
          .subscribe(() => this.assertScroll());
      }
    }

    if (this.ariaControls && !this._ariaControls()) this._ariaControls.set(this.ariaControls);
  }

  getAriaControls = () => this._ariaControls;

  isScrollable = () => {
    return this._leftContentHidden() || this._rightContentHidden();
  };

  assertScroll() {
    const scrollContainer = this.scrollContainer?.nativeElement;

    if (scrollContainer) {
      const isLeftHidden = scrollContainer.scrollLeft > 0;
      const isRightHidden =
        Math.round(scrollContainer.scrollLeft + scrollContainer.clientWidth) <
        scrollContainer.scrollWidth;

      this._rightContentHidden.set(isRightHidden);
      this._leftContentHidden.set(isLeftHidden);
    }
  }

  scrollLeft(scrollToStart?: boolean): void {
    const scrollContainer = this.scrollContainer?.nativeElement;

    if (scrollContainer) {
      if (scrollToStart) {
        this._scrollTo(scrollContainer, 0, 'instant');
      } else {
        const targetScrollLeft = Math.max(0, scrollContainer.scrollLeft - this._scrollAmount);
        this._scrollTo(scrollContainer, targetScrollLeft);
      }
    }
  }

  scrollRight(scrollToEnd?: boolean): void {
    const scrollContainer = this.scrollContainer.nativeElement;

    if (scrollContainer) {
      const maxScrollLeft = scrollContainer.scrollWidth - scrollContainer.clientWidth;

      if (scrollToEnd) {
        this._scrollTo(scrollContainer, maxScrollLeft, 'instant');
      } else {
        const targetScrollLeft = Math.min(
          maxScrollLeft,
          scrollContainer.scrollLeft + this._scrollAmount,
        );
        this._scrollTo(scrollContainer, targetScrollLeft);
      }
    }
  }

  private _scrollTo = (
    element: HTMLElement,
    scrollAmount: number,
    behavior: 'smooth' | 'instant' = 'smooth',
  ): void => {
    element.scrollTo({
      left: scrollAmount,
      behavior: behavior,
    });
  };

  private _updatePanel = () => {
    if (this._tabPanel) {
      if (this._currentActiveTabId) this._tabPanel.setActiveTabId(this._currentActiveTabId);
      if (!this._ariaControls()) this._ariaControls.set(this._tabPanel.id);
    }
  };

  updateActiveLink(id: string) {
    this._currentActiveTabId = id;
    this._updatePanel();
  }

  ngOnDestroy() {
    this._resizeObserver?.disconnect();
    this._scrollSubscription?.unsubscribe();
  }
}
