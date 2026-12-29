import { expect, test, type Page } from '@playwright/test';

const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJlMmUtdXNlciIsInJvbGUiOiJBVVRIT1JJVFkiLCJleHAiOjQxMDI0NDQ4MDB9.signature';
// Names, units and formats that stay in Latin letters in every language.
const keptAsIs = /ClimaX|English|Google|OpenStreetMap|Open-Meteo|CPCB|SAMPLE|AQI|PM2\.5|PM10|N95|JSON|JPEG|PNG|WebP|MP4|MB|IoT|SMS|µg\/m³|E2E|e2e@example\.invalid|contributors/g;
const pages = ['/dashboard', '/map', '/hotspots', '/predictions', '/alerts', '/reports', '/calendar', '/stations', '/health', '/cross-border', '/analytics', '/data-explorer', '/faq', '/settings'];

async function prepare(page: Page, language: string, signedIn: boolean, role = 'AUTHORITY') {
  await page.addInitScript(([value, chosen]) => {
    if (value) window.localStorage.setItem('climax_access_token', value);
    if (chosen && !window.localStorage.getItem('climax_language')) window.localStorage.setItem('climax_language', chosen);
  }, [signedIn ? token : '', language]);
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    const data = url.includes('/users/me') ? { id: 'e2e-user', email: 'e2e@example.invalid', full_name: 'E2E', role, preferred_language: 'en', is_active: true } : url.includes('/analytics/summary') ? { observations: 0, reports: 0, incidents: 0, alerts: 0, interventions: 0 } : url.includes('/weather') ? {} : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  });
}

async function englishLeftOn(page: Page): Promise<string[]> {
  const texts = await page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent && !parent.closest('script, style, noscript, nextjs-portal, next-route-announcer')) found.push(walker.currentNode.textContent ?? '');
    }
    for (const element of document.querySelectorAll('[aria-label]')) if (!element.closest('.leaflet-container')) found.push(element.getAttribute('aria-label') ?? '');
    return found;
  });
  return [...new Set(texts.filter((text) => /[A-Za-z]{2,}/.test(text.replace(keptAsIs, ''))))];
}

for (const language of ['hi', 'mr']) {
  for (const [path, role] of [...pages.map((page) => [page, 'AUTHORITY']), ['/reports', 'CITIZEN'], ['/login', ''], ['/register', '']]) {
    test(`${path} is fully in ${language} and fits a 375px viewport${role === 'CITIZEN' ? ' for a citizen' : ''}`, async ({ page }) => {
      await prepare(page, language, Boolean(role), role);
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await englishLeftOn(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    });
  }
}

test('the language chosen before signing in is kept', async ({ page }) => {
  await prepare(page, '', false);
  await page.goto('/login');
  await expect(page.locator('h1')).toHaveText('Sign in');
  await page.getByLabel('Language').selectOption('mr');
  await expect(page.locator('h1')).toHaveText('साइन इन करा');
  await page.evaluate((value) => window.localStorage.setItem('climax_access_token', value), token);
  await page.goto('/reports');
  await expect(page.locator('h1')).toHaveText('नागरिकांच्या तक्रारी');
});

for (const [role, title, forms] of [['CITIZEN', 'Report pollution', 1], ['AUTHORITY', 'Citizen reports', 0]] as const) {
  test(`the report form is ${forms ? 'shown to a citizen' : 'not shown to an officer'}`, async ({ page }) => {
    await prepare(page, 'en', true, role);
    await page.goto('/reports');
    await expect(page.locator('h1')).toHaveText(title);
    await expect(page.locator('main form')).toHaveCount(forms);
  });
}
