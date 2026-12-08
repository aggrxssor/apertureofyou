import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Navbar } from './navbar';

describe('Navbar', () => {
  let component: Navbar;
  let fixture: ComponentFixture<Navbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [Navbar]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Navbar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should not change its scroll state while an image modal is open', () => {
    const modal = document.createElement('div');
    modal.classList.add('image-modal-backdrop');
    document.body.appendChild(modal);

    component.isHidden = false;
    component.isAbsolute = true;
    component.isGlass = false;
    component.lastScrollTop = 42;

    component.onWindowScroll();

    expect(component.isHidden).toBeFalse();
    expect(component.isAbsolute).toBeTrue();
    expect(component.isGlass).toBeFalse();
    expect(component.lastScrollTop).toBe(42);

    modal.remove();
  });
});
