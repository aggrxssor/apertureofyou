import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, LOCALE_ID } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

type SiteLocale = 'en' | 'hu';

const SITE_ORIGIN = 'https://apertureofyou.com';

export function canonicalLocalizedUrl(locale: SiteLocale, routeUrl: string): string {
  const routePath = routeUrl
    .split(/[?#]/, 1)[0]
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();

  return `${SITE_ORIGIN}/${locale}/${routePath}`;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly locale: SiteLocale;

  constructor(
    private readonly router: Router,
    private readonly activatedRoute: ActivatedRoute,
    private readonly title: Title,
    private readonly meta: Meta,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(LOCALE_ID) localeId: string,
  ) {
    this.locale = localeId.toLowerCase().startsWith('hu') ? 'hu' : 'en';
  }

  initialize(): void {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.updateMetadata());

    if (this.router.navigated) {
      this.updateMetadata();
    }
  }

  private updateMetadata(): void {
    const routeUrl = this.router.url.split(/[?#]/, 1)[0];
    const canonicalUrl = canonicalLocalizedUrl(this.locale, routeUrl);
    const title = this.getRouteTitle() || this.title.getTitle();
    const description = this.getDescription(routeUrl);

    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({
      property: 'og:locale',
      content: this.locale === 'hu' ? 'hu_HU' : 'en_US',
    });

    this.setCanonical(canonicalUrl);
    this.setLanguageAlternates(routeUrl);
  }

  private getRouteTitle(): string | undefined {
    let snapshot = this.activatedRoute.snapshot;
    let title = snapshot.title;

    while (snapshot.firstChild) {
      snapshot = snapshot.firstChild;
      title = snapshot.title ?? title;
    }

    return title;
  }

  private getDescription(routeUrl: string): string {
    const routePath = routeUrl
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    const isHungarian = this.locale === 'hu';

    if (routePath === 'gallery') {
      return isHungarian
        ? 'Fedezd fel az Aperture of You fotógalériáját, utazási és portréfotóit.'
        : 'Explore the Aperture of You photography gallery, featuring travel and portrait photography.';
    }

    if (routePath.startsWith('gallery/')) {
      const country = routePath.slice('gallery/'.length).replace(/-/g, ' ');
      const countryName = country.charAt(0).toUpperCase() + country.slice(1);
      return isHungarian
        ? 'Fedezd fel az Aperture of You galéria utazási és portréfotóit.'
        : `Explore travel and portrait photography from ${countryName} in the Aperture of You gallery.`;
    }

    const descriptions: Record<string, { en: string; hu: string }> = {
      '': {
        en: 'Cinematic portrait photography and visual stories by Aperture of You.',
        hu: 'Filmszerű portréfotózás és vizuális történetek az Aperture of You oldalán.',
      },
      about: {
        en: 'Learn about Aperture of You and the photographer behind the images.',
        hu: 'Ismerd meg az Aperture of You fotósát és a képek mögötti történetet.',
      },
      contact: {
        en: 'Get in touch with Aperture of You about photography and collaborations.',
        hu: 'Vedd fel a kapcsolatot az Aperture of You oldalával fotózás és együttműködés ügyében.',
      },
      portfolio: {
        en: 'View selected photography and creative work by Aperture of You.',
        hu: 'Tekintsd meg az Aperture of You válogatott fotóit és kreatív munkáit.',
      },
      services: {
        en: 'Explore photography services and creative work from Aperture of You.',
        hu: 'Ismerd meg az Aperture of You fotózási szolgáltatásait és kreatív munkáit.',
      },
    };

    return descriptions[routePath]?.[this.locale] ?? descriptions[''][this.locale];
  }

  private setCanonical(href: string): void {
    let canonical = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

    if (!canonical) {
      canonical = this.document.createElement('link');
      canonical.rel = 'canonical';
      this.document.head.appendChild(canonical);
    }

    canonical.href = href;
  }

  private setLanguageAlternates(routeUrl: string): void {
    this.document.head
      .querySelectorAll('link[rel="alternate"][hreflang]')
      .forEach(link => link.remove());

    const alternatives: Array<[string, SiteLocale]> = [
      ['en', 'en'],
      ['hu', 'hu'],
      ['x-default', 'en'],
    ];

    for (const [language, locale] of alternatives) {
      const link = this.document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = language;
      link.href = canonicalLocalizedUrl(locale, routeUrl);
      this.document.head.appendChild(link);
    }
  }
}
