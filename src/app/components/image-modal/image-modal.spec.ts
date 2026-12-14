import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { ImageModal } from './image-modal';

function imageDataUrl(width: number, height: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function touch(identifier: number, clientX: number, clientY: number): Touch {
  return { identifier, clientX, clientY } as Touch;
}

function touchEvent(touches: Touch[], changedTouches: Touch[] = touches): TouchEvent {
  return { touches, changedTouches } as unknown as TouchEvent;
}

describe('ImageModal', () => {
  let component: ImageModal;
  let fixture: ComponentFixture<ImageModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ImageModal]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImageModal);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reveal the full image after it loads', () => {
    fixture.componentRef.setInput('aspectRatio', 1.5);
    fixture.componentRef.setInput('image', {
      id: 'test',
      title: '',
      alt: 'Test image',
      thumbnailUrl: 'thumbnail.jpg',
      midSizedUrl: 'full.jpg',
      orientation: 'landscape',
    });
    fixture.detectChanges();

    const imageStack: HTMLDivElement = fixture.nativeElement.querySelector('.image-modal-image');
    expect(imageStack.classList.contains('loaded')).toBeFalse();

    const fullImage: HTMLImageElement = fixture.nativeElement.querySelector('.image-modal-full');
    fullImage.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    expect(imageStack.classList.contains('loaded')).toBeTrue();
  });

  it('should size the image area to the viewport while preserving its aspect ratio', () => {
    fixture.componentRef.setInput('aspectRatio', 2 / 3);

    const imageDisplaySize = component.imageDisplaySize;
    expect(imageDisplaySize).not.toBeNull();
    if (!imageDisplaySize) {
      return;
    }

    expect(imageDisplaySize.width / imageDisplaySize.height).toBeCloseTo(2 / 3);
    expect(imageDisplaySize.width).toBeLessThanOrEqual(window.innerWidth);
    expect(imageDisplaySize.height).toBeLessThanOrEqual(window.innerHeight);
  });

  it('should reset the loading state when the image changes', () => {
    fixture.componentRef.setInput('image', {
      id: 'first',
      title: '',
      alt: 'First image',
      thumbnailUrl: 'first-thumbnail.jpg',
      midSizedUrl: 'first-full.jpg',
      orientation: 'landscape',
    });
    fixture.detectChanges();
    component.onImageLoad();
    fixture.detectChanges();

    fixture.componentRef.setInput('image', {
      id: 'second',
      title: '',
      alt: 'Second image',
      thumbnailUrl: 'second-thumbnail.jpg',
      midSizedUrl: 'second-full.jpg',
      orientation: 'portrait',
    });
    fixture.detectChanges();

    const imageStack: HTMLDivElement = fixture.nativeElement.querySelector('.image-modal-image');
    expect(imageStack.classList.contains('loaded')).toBeFalse();
  });

  it('should update the image area ratio when the thumbnail loads', () => {
    fixture.componentRef.setInput('aspectRatio', 1.5);
    fixture.componentRef.setInput('image', {
      id: 'panorama',
      title: '',
      alt: 'Panorama',
      thumbnailUrl: 'panorama-thumbnail.jpg',
      midSizedUrl: 'panorama-full.jpg',
      orientation: 'landscape',
    });
    fixture.detectChanges();

    const placeholder: HTMLImageElement = fixture.nativeElement.querySelector('.image-modal-placeholder');
    Object.defineProperty(placeholder, 'naturalWidth', { configurable: true, value: 2400 });
    Object.defineProperty(placeholder, 'naturalHeight', { configurable: true, value: 1000 });
    placeholder.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const imageDisplaySize = component.imageDisplaySize;
    expect(imageDisplaySize).not.toBeNull();
    if (imageDisplaySize) {
      expect(imageDisplaySize.width / imageDisplaySize.height).toBeCloseTo(2.4);
    }
  });

  it('should preload the next thumbnail and emit its aspect ratio', (done: DoneFn) => {
    const first = {
      id: 'first',
      title: '',
      alt: 'First image',
      thumbnailUrl: imageDataUrl(1500, 1000),
      midSizedUrl: imageDataUrl(1500, 1000),
      orientation: 'landscape' as const,
    };
    const second = {
      id: 'second',
      title: '',
      alt: 'Second image',
      thumbnailUrl: imageDataUrl(2400, 1000),
      midSizedUrl: imageDataUrl(1500, 1000),
      orientation: 'landscape' as const,
    };

    component.imageChange.subscribe(selection => {
      expect(selection.image).toBe(second);
      expect(selection.aspectRatio).toBeCloseTo(2.4);
      expect(component.swipeDirection).toBe(1);
      done();
    });
    fixture.componentRef.setInput('images', [first, second]);
    fixture.componentRef.setInput('image', first);
    fixture.detectChanges();

    component.navigateImage(1);
  });

  it('should wrap from the last image to the first image', (done: DoneFn) => {
    const first = {
      id: 'first',
      title: '',
      alt: 'First image',
      thumbnailUrl: imageDataUrl(1500, 1000),
      midSizedUrl: imageDataUrl(1500, 1000),
      orientation: 'landscape' as const,
    };
    const second = {
      id: 'second',
      title: '',
      alt: 'Second image',
      thumbnailUrl: imageDataUrl(1000, 1500),
      midSizedUrl: imageDataUrl(1000, 1500),
      orientation: 'portrait' as const,
    };

    component.imageChange.subscribe(selection => {
      expect(selection.image).toBe(first);
      expect(selection.aspectRatio).toBeCloseTo(1.5);
      expect(component.swipeDirection).toBe(1);
      done();
    });
    fixture.componentRef.setInput('images', [first, second]);
    fixture.componentRef.setInput('image', second);
    fixture.detectChanges();

    component.navigateImage(1);
  });

  it('should navigate correctly when images have duplicate IDs', (done: DoneFn) => {
    const first = {
      id: 'duplicate',
      title: '',
      alt: 'First image',
      thumbnailUrl: imageDataUrl(1500, 1000),
      midSizedUrl: imageDataUrl(1500, 1000),
      orientation: 'landscape' as const,
    };
    const second = {
      id: 'duplicate',
      title: '',
      alt: 'Second image',
      thumbnailUrl: imageDataUrl(1000, 1500),
      midSizedUrl: imageDataUrl(1000, 1500),
      orientation: 'portrait' as const,
    };
    const third = {
      id: 'third',
      title: '',
      alt: 'Third image',
      thumbnailUrl: imageDataUrl(1200, 1000),
      midSizedUrl: imageDataUrl(1200, 1000),
      orientation: 'landscape' as const,
    };

    component.imageChange.subscribe(selection => {
      expect(selection.image).toBe(third);
      done();
    });
    fixture.componentRef.setInput('images', [first, second, third]);
    fixture.componentRef.setInput('image', second);
    fixture.detectChanges();

    component.navigateImage(1);
  });

  it('should only disable navigation buttons while an image is preloading', () => {
    const first = {
      id: 'first',
      title: '',
      alt: 'First image',
      thumbnailUrl: imageDataUrl(1500, 1000),
      midSizedUrl: imageDataUrl(1500, 1000),
      orientation: 'landscape' as const,
    };
    const second = {
      id: 'second',
      title: '',
      alt: 'Second image',
      thumbnailUrl: imageDataUrl(1000, 1500),
      midSizedUrl: imageDataUrl(1000, 1500),
      orientation: 'portrait' as const,
    };
    fixture.componentRef.setInput('images', [first, second]);
    fixture.componentRef.setInput('image', first);
    fixture.detectChanges();

    const nextButton: HTMLButtonElement = fixture.nativeElement.querySelector('.image-modal-next');
    expect(component.isOpening).toBeTrue();
    expect(nextButton.disabled).toBeFalse();

    component.swipeDirection = 1;
    fixture.detectChanges();
    expect(nextButton.disabled).toBeFalse();

    component.isNavigating = true;
    fixture.detectChanges();
    expect(nextButton.disabled).toBeTrue();
  });

  it('should keep navigation controls active for three seconds after opening or interaction', fakeAsync(() => {
    fixture.componentRef.setInput('image', {
      id: 'first',
      title: '',
      alt: 'First image',
      thumbnailUrl: 'first-thumbnail.jpg',
      midSizedUrl: 'first-full.jpg',
      orientation: 'landscape',
    });
    fixture.detectChanges();

    expect(component.isNavigationControlsActive).toBeTrue();
    tick(2500);
    component.showNavigationControls();
    tick(2500);
    expect(component.isNavigationControlsActive).toBeTrue();
    tick(500);
    expect(component.isNavigationControlsActive).toBeFalse();
  }));

  it('should navigate in the direction of a horizontal image swipe', () => {
    const images = [
      {
        id: 'first',
        title: '',
        alt: 'First image',
        thumbnailUrl: 'first-thumbnail.jpg',
        midSizedUrl: 'first-full.jpg',
        orientation: 'landscape' as const,
      },
      {
        id: 'second',
        title: '',
        alt: 'Second image',
        thumbnailUrl: 'second-thumbnail.jpg',
        midSizedUrl: 'second-full.jpg',
        orientation: 'landscape' as const,
      },
    ];
    fixture.componentRef.setInput('images', images);
    fixture.componentRef.setInput('image', images[0]);
    fixture.detectChanges();
    spyOn(component, 'navigateImage').and.resolveTo();

    const start = touch(1, 200, 100);
    component.onImageTouchStart(touchEvent([start]));
    component.onImageTouchEnd(touchEvent([], [touch(1, 120, 110)]));

    expect(component.navigateImage).toHaveBeenCalledOnceWith(1);
  });

  it('should not navigate for pinch gestures or while browser zoom is active', () => {
    const images = [
      {
        id: 'first',
        title: '',
        alt: 'First image',
        thumbnailUrl: 'first-thumbnail.jpg',
        midSizedUrl: 'first-full.jpg',
        orientation: 'landscape' as const,
      },
      {
        id: 'second',
        title: '',
        alt: 'Second image',
        thumbnailUrl: 'second-thumbnail.jpg',
        midSizedUrl: 'second-full.jpg',
        orientation: 'landscape' as const,
      },
    ];
    fixture.componentRef.setInput('images', images);
    fixture.componentRef.setInput('image', images[0]);
    fixture.detectChanges();
    spyOn(component, 'navigateImage').and.resolveTo();

    const firstTouch = touch(1, 200, 100);
    const secondTouch = touch(2, 210, 100);
    component.onImageTouchStart(touchEvent([firstTouch]));
    component.onImageTouchStart(touchEvent([firstTouch, secondTouch]));
    component.onImageTouchEnd(touchEvent([], [touch(1, 100, 100)]));
    expect(component.navigateImage).not.toHaveBeenCalled();

    spyOnProperty(window, 'visualViewport', 'get').and.returnValue({ scale: 2 } as VisualViewport);
    component.onImageTouchStart(touchEvent([firstTouch]));
    component.onImageTouchEnd(touchEvent([], [touch(1, 100, 100)]));
    expect(component.navigateImage).not.toHaveBeenCalled();
  });
});
