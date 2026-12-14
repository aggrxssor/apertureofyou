import { ChangeDetectorRef, Component, EventEmitter, HostListener, Input, Output, OnChanges, SimpleChanges, OnDestroy } from '@angular/core';
import { SiteImage } from '../../services/image.service';

@Component({
  selector: 'app-image-modal',
  standalone: false,
  templateUrl: './image-modal.html',
  styleUrl: './image-modal.css',
})
export class ImageModal implements OnChanges, OnDestroy {
  @Input() image: SiteImage | null = null;
  @Input() images: SiteImage[] = [];
  @Input() aspectRatio: number | null = null;
  @Output() closeModal = new EventEmitter<void>();
  @Output() imageChange = new EventEmitter<{ image: SiteImage; aspectRatio: number }>();

  private pushedState = false;
  private scrollPosition = 0;
  private viewportWidth = typeof window === 'undefined' ? 0 : window.innerWidth;
  private viewportHeight = typeof window === 'undefined' ? 0 : window.innerHeight;
  isClosing = false;
  isOpening = false;
  isImageLoaded = false;
  isNavigating = false;
  navigationError = false;
  swipeDirection = 0;
  private placeholderAspectRatio: number | null = null;
  private loadedAspectRatio: number | null = null;
  private readonly preloadedImages = new Map<string, Promise<HTMLImageElement>>();
  private navigationRequest = 0;
  private lockInterval: any;
  private bodyOverflow = '';
  private documentOverflow = '';
  private isScrollLocked = false;
  private controlsActivityTimer: ReturnType<typeof setTimeout> | null = null;
  isNavigationControlsActive = false;
  private imageTouchStart: { identifier: number; x: number; y: number } | null = null;

  constructor(private readonly changeDetector: ChangeDetectorRef) {}

  get imageDisplaySize(): { width: number; height: number } | null {
    const aspectRatio = this.loadedAspectRatio ?? this.placeholderAspectRatio ?? this.aspectRatio;
    if (!aspectRatio || !this.viewportWidth || !this.viewportHeight) {
      return null;
    }

    const gutter = this.viewportWidth <= 767 ? 16 : 32;
    const frameSpace = this.image?.title ? 56 : 24;
    const maxWidth = Math.max(0, this.viewportWidth - 2 * gutter - frameSpace);
    const maxHeight = Math.max(0, this.viewportHeight - 2 * gutter - frameSpace);
    const width = Math.min(maxWidth, maxHeight * aspectRatio);

    return { width, height: width / aspectRatio };
  }

  @HostListener('window:resize')
  onViewportResize(): void {
    if (typeof window === 'undefined') {
      return;
    }

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['image']) {
      this.imageTouchStart = null;
      this.isImageLoaded = false;
      this.placeholderAspectRatio = null;
      this.loadedAspectRatio = null;
      if (!this.image) {
        this.isOpening = false;
        this.swipeDirection = 0;
        this.navigationRequest++;
        this.isNavigating = false;
      }
    }

    if (changes['image'] && this.image) {
      this.isClosing = false;
      this.isOpening = changes['image'].previousValue === null;
      this.navigationError = false;
      if (this.isOpening) {
        this.showNavigationControls();
      }
      this.lockPageScroll();
      if (typeof window !== 'undefined' && !this.pushedState) {
        this.scrollPosition = window.scrollY;

        window.history.pushState(window.history.state, '', window.location.href);
        this.pushedState = true;
      }
    }

    if ((changes['image'] || changes['images']) && this.image) {
      this.preloadAdjacentImages();
    }
  }

  onImageLoad(event?: Event): void {
    const imageElement = event?.currentTarget as HTMLImageElement | null;
    if (imageElement?.naturalWidth && imageElement.naturalHeight) {
      this.loadedAspectRatio = imageElement.naturalWidth / imageElement.naturalHeight;
    }
    this.isImageLoaded = true;
  }

  onPlaceholderLoad(event: Event): void {
    const imageElement = event.currentTarget as HTMLImageElement;
    if (imageElement.naturalWidth && imageElement.naturalHeight) {
      this.placeholderAspectRatio = imageElement.naturalWidth / imageElement.naturalHeight;
    }
  }

  onImageTouchStart(event: TouchEvent): void {
    this.imageTouchStart = null;
    if (!this.image || this.images.length < 2 || event.touches.length !== 1 || !this.isFullyZoomedOut()) {
      return;
    }

    const touch = event.touches[0];
    this.imageTouchStart = {
      identifier: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
    };
  }

  onImageTouchMove(event: TouchEvent): void {
    if (
      this.imageTouchStart &&
      (event.touches.length !== 1 || !this.isFullyZoomedOut())
    ) {
      this.imageTouchStart = null;
    }
  }

  onImageTouchEnd(event: TouchEvent): void {
    const start = this.imageTouchStart;
    this.imageTouchStart = null;
    if (!start || event.touches.length !== 0 || !this.isFullyZoomedOut()) {
      return;
    }

    const touch = Array.from(event.changedTouches).find(
      changedTouch => changedTouch.identifier === start.identifier
    );
    if (!touch) {
      return;
    }

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 50 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.25) {
      return;
    }

    this.showNavigationControls();
    void this.navigateImage(deltaX < 0 ? 1 : -1);
  }

  onImageTouchCancel(): void {
    this.imageTouchStart = null;
  }

  onFrameAnimationEnd(event: AnimationEvent): void {
    if (event.target !== event.currentTarget) {
      return;
    }

    if (event.animationName === 'popModal') {
      this.isOpening = false;
    } else if (
      event.animationName === 'swipeModalFromRight' ||
      event.animationName === 'swipeModalFromLeft'
    ) {
      this.swipeDirection = 0;
    }
  }

  async navigateImage(offset: number): Promise<void> {
    if (!this.image || this.images.length < 2 || this.isNavigating) {
      return;
    }

    const currentIndex = this.images.indexOf(this.image);
    if (currentIndex === -1) {
      return;
    }

    const nextIndex = (currentIndex + offset + this.images.length) % this.images.length;
    const nextImage = this.images[nextIndex];
    const request = ++this.navigationRequest;
    this.isNavigating = true;
    this.navigationError = false;
    let preloading: Promise<HTMLImageElement> | null = null;

    try {
      preloading = this.preloadImage(nextImage.thumbnailUrl);
      const loadedImage = await preloading;
      if (!loadedImage.naturalWidth || !loadedImage.naturalHeight) {
        throw new Error(`Preloaded thumbnail has no dimensions: ${nextImage.thumbnailUrl}`);
      }

      if (request !== this.navigationRequest || !this.image) {
        return;
      }

      this.swipeDirection = offset;
      this.imageChange.emit({
        image: nextImage,
        aspectRatio: loadedImage.naturalWidth / loadedImage.naturalHeight,
      });
    } catch (error) {
      if (request !== this.navigationRequest) {
        return;
      }
      if (preloading && this.preloadedImages.get(nextImage.thumbnailUrl) === preloading) {
        this.preloadedImages.delete(nextImage.thumbnailUrl);
      }
      console.error(`Unable to preload thumbnail: ${nextImage.thumbnailUrl}`, error);
      this.navigationError = true;
    } finally {
      if (request === this.navigationRequest) {
        this.isNavigating = false;
        this.changeDetector.markForCheck();
      }
    }
  }

  showNavigationControls(): void {
    this.isNavigationControlsActive = true;
    if (this.controlsActivityTimer) {
      clearTimeout(this.controlsActivityTimer);
    }

    this.controlsActivityTimer = setTimeout(() => {
      this.isNavigationControlsActive = false;
      this.controlsActivityTimer = null;
      this.changeDetector.markForCheck();
    }, 3000);
  }

  @HostListener('window:popstate')
  onPopState(): void {
    if (this.pushedState) {
      this.pushedState = false;
      this.lockScrollTemporarily();
      this.cleanUpAndClose();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.image && !this.isClosing) {
      this.close();
    }
  }

  close(): void {
    if (this.isClosing) return;
    this.clearNavigationControlsTimer();
    this.navigationRequest++;
    this.isNavigating = false;
    this.isOpening = false;
    this.swipeDirection = 0;

    if (this.pushedState && typeof window !== 'undefined') {
      this.lockScrollTemporarily();
      window.history.back();
    } else {
      this.cleanUpAndClose();
    }
  }

  ngOnDestroy(): void {
    this.clearNavigationControlsTimer();
    this.navigationRequest++;
    if (this.pushedState && typeof window !== 'undefined') {
      window.history.back();
    }
    this.unlockPageScroll();
    this.releaseScrollLock();
  }

  private lockScrollTemporarily(): void {
    if (typeof window === 'undefined') return;
    const targetPos = this.scrollPosition;
    window.scrollTo({ top: targetPos, behavior: 'instant' });

    if (this.lockInterval) clearInterval(this.lockInterval);
    this.lockInterval = setInterval(() => {
      if (window.scrollY !== targetPos) {
        window.scrollTo({ top: targetPos, behavior: 'instant' });
      }
    }, 5);
  }

  private releaseScrollLock(): void {
    if (this.lockInterval) {
      clearInterval(this.lockInterval);
      this.lockInterval = null;
    }
  }

  private clearNavigationControlsTimer(): void {
    if (this.controlsActivityTimer) {
      clearTimeout(this.controlsActivityTimer);
      this.controlsActivityTimer = null;
    }
    this.isNavigationControlsActive = false;
  }

  private isFullyZoomedOut(): boolean {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return true;
    }

    return Math.abs(window.visualViewport.scale - 1) <= 0.01;
  }

  private cleanUpAndClose(): void {
    if (typeof document !== 'undefined') {
      (document.activeElement as HTMLElement)?.blur();
    }
    
    this.isClosing = true;
    
    setTimeout(() => {
      this.isClosing = false;
      this.closeModal.emit();
      this.unlockPageScroll();
      this.releaseScrollLock();
    }, 250); 
  }

  private lockPageScroll(): void {
    if (typeof document === 'undefined' || this.isScrollLocked) {
      return;
    }

    this.bodyOverflow = document.body.style.overflow;
    this.documentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    this.isScrollLocked = true;
  }

  private unlockPageScroll(): void {
    if (typeof document === 'undefined' || !this.isScrollLocked) {
      return;
    }

    document.body.style.overflow = this.bodyOverflow;
    document.documentElement.style.overflow = this.documentOverflow;
    this.isScrollLocked = false;
  }

  private preloadAdjacentImages(): void {
    if (typeof Image === 'undefined' || this.images.length < 2 || !this.image) {
      return;
    }

    const currentIndex = this.images.indexOf(this.image);
    if (currentIndex === -1) {
      return;
    }

    const adjacentImages = [
      this.images[(currentIndex - 1 + this.images.length) % this.images.length],
      this.images[(currentIndex + 1) % this.images.length],
    ];
    const adjacentUrls = new Set([
      this.image.thumbnailUrl,
      ...adjacentImages.map(image => image.thumbnailUrl),
    ]);

    for (const url of this.preloadedImages.keys()) {
      if (!adjacentUrls.has(url)) {
        this.preloadedImages.delete(url);
      }
    }

    for (const image of adjacentImages) {
      const preloading = this.preloadImage(image.thumbnailUrl);
      void preloading.catch(() => {
        if (this.preloadedImages.get(image.thumbnailUrl) === preloading) {
          this.preloadedImages.delete(image.thumbnailUrl);
        }
      });
    }
  }

  private preloadImage(url: string): Promise<HTMLImageElement> {
    const existing = this.preloadedImages.get(url);
    if (existing) {
      return existing;
    }

    const preloadedImage = new Image();
    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      preloadedImage.onload = () => resolve(preloadedImage);
      preloadedImage.onerror = () => reject(new Error(`Unable to load image: ${url}`));
      preloadedImage.src = url;
    });

    this.preloadedImages.set(url, promise);
    return promise;
  }
}