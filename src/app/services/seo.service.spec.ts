import { canonicalLocalizedUrl } from './seo.service';

describe('canonicalLocalizedUrl', () => {
  it('uses lowercase, slashless paths for subpages', () => {
    expect(canonicalLocalizedUrl('en', '/gallery/Croatia/'))
      .toBe('https://apertureofyou.com/en/gallery/croatia');
  });

  it('keeps a trailing slash on locale homepages', () => {
    expect(canonicalLocalizedUrl('hu', '/'))
      .toBe('https://apertureofyou.com/hu/');
  });
});
