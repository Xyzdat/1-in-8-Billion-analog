import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { highlightsSession } from './fixtures/highlightsSession.mjs';
import { adultFinances } from './fixtures/adultSession.mjs';

let vite;
before(async () => {
  vite = await createServer({
    cacheDir: 'node_modules/.vite-highlights-tests',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
  });
});
after(async () => { await vite?.close(); });

test('death introduction uses actual death cause and current home, without inventing last words or death in the birth city', async () => {
  const { default: Intro } = await vite.ssrLoadModule('/src/components/lifeSlideshow/DeathIntro.tsx');
  const session = highlightsSession();
  const finances = adultFinances();
  finances.location = { countryCode: 'GE', country: 'Грузия', city: 'Тбилиси' };
  const html = renderToStaticMarkup(createElement(Intro, { session, finances }));
  assert.match(html, /возраст 35/);
  assert.match(html, /Причина смерти · Инсульт/);
  assert.match(html, /Грузия, Тбилиси/);
  assert.doesNotMatch(html, /Япония|Жизнь была хорошей|Игровая модель/);
  finances.version -= 1;
  const stale = renderToStaticMarkup(createElement(Intro, { session, finances }));
  assert.doesNotMatch(stale, /Тбилиси|Япония/);
});

test('slide renders only the first two narrative sentences and retains the complete saved chapter', async () => {
  const { default: Slide } = await vite.ssrLoadModule('/src/components/lifeSlideshow/HighlightSlide.tsx');
  const session = highlightsSession();
  session.highlights.slides[0].decisions[0].result = 'Ты поступаешь на программу. Учёбу предстоит совмещать с работой. Третье предложение не показывается.';
  const before = structuredClone(session);
  const html = renderToStaticMarkup(createElement(Slide, { slide: session.highlights.slides[0], session }));
  assert.match(html, /data-life-backdrop="school"[\s\S]*school\.jpg[\s\S]*6 лет[\s\S]*Сохранённая глава 6/);
  assert.match(html, /6 лет/);
  assert.match(html, /Сохранённая глава 6/);
  assert.match(html, /Ты поступаешь на программу\. Учёбу предстоит совмещать с работой\./);
  assert.doesNotMatch(html, /Третье предложение|Твой выбор|Реальный ответ|Дальнейшая судьба/);
  assert.doesNotMatch(html, /importance|TRACKED_ENTITY|баллов|привело к/);
  assert.deepEqual(session, before);
});

test('slideshow illustrates the age and theme of each memory independently of the final state', async () => {
  const { default: Slide } = await vite.ssrLoadModule('/src/components/lifeSlideshow/HighlightSlide.tsx');
  const session = highlightsSession();
  const { career } = session.simulation.adult;
  career.status = 'RETIRED';
  career.beganMonth = 780;
  const source = session.highlights.slides[0];
  const render = (month, domain) => renderToStaticMarkup(createElement(Slide, {
    session,
    slide: { ...source, age: Math.floor(month / 12), month, domain },
  }));
  const birth = render(0, 'FAMILY');
  assert.match(birth, /data-life-backdrop="home"/);
  assert.match(birth, /data-person-id="protagonist" data-sprite="newborn"/);
  assert.doesNotMatch(birth, /data-person-id="relative:(partner-1|child-1)"/);
  assert.match(render(228, 'EDUCATION'), /data-life-backdrop="campus"[\s\S]*data-age-stage="young"/);
  assert.match(render(280, 'BUSINESS'), /data-life-backdrop="work"/);
  assert.match(render(280, 'SOCIAL'), /data-life-backdrop="park"/);
  assert.match(render(400, 'SOCIAL'), /data-life-backdrop="work"/);
  assert.match(render(840, 'SOCIAL'), /data-life-backdrop="retirement"[\s\S]*data-age-stage="senior"/);
  assert.match(render(840, 'EDUCATION'), /data-life-backdrop="campus"/);
});
