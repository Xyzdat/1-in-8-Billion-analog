import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { birthAndLifeSession } from './fixtures/birthAndLifeSession.mjs';
import { adultSession } from './fixtures/adultSession.mjs';
import { getFamilyAgeColors, getFamilyAppearance, withFamilySkin } from '../src/game/familyAppearance.ts';
import { resolveFamilySkinTones } from '../src/game/familySkin.ts';
import { getGameScene, getLifeBackdrop } from '../src/game/lifeBackdrop.ts';
import { getOwnedSceneProperty } from '../src/game/propertyScene.ts';

let vite;
let initialSettings;
let initialStats;
before(async () => {
  vite = await createServer({
    cacheDir: 'node_modules/.vite-family-tests',
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { noExternal: ['react-country-flag'] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
  });
  ({ initialSettings, initialStats } = await vite.ssrLoadModule('/src/mocks/mockData.ts'));
});
after(async () => { await vite?.close(); });

test('the server game replaces the old picture with the current family and preserves the session', async () => {
  const { default: Game } = await vite.ssrLoadModule('/src/components/gamePage/GamePage.tsx');
  const session = birthAndLifeSession();
  session.character.gender = 'Женщина';
  const original = structuredClone(session);
  const html = renderToStaticMarkup(createElement(Game, {
    server: { session, busy: false, failure: null, notice: '' }, onRestart() {},
  }));
  assert.match(html, /role="img" aria-label="Семья:/);
  assert.match(html, /data-person-id="relative:mother-custom-id"/);
  assert.doesNotMatch(html, /data-person-id="relative:father"|game-family\.png/);
  assert.match(html, /data-person-id="protagonist" data-sprite="girl-age-03"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Летопись жизни/);
  assert.deepEqual(session, original);
});

test('the mock game uses selected settings instead of a preassembled family picture', async () => {
  const { default: Game } = await vite.ssrLoadModule('/src/components/gamePage/GamePage.tsx');
  const html = renderToStaticMarkup(createElement(Game, {
    settings: { ...initialSettings, family: 'Две мамы', siblings: 'Две сестры' },
    stats: initialStats,
    onRestart() {},
  }));
  assert.equal((html.match(/data-sprite="adult-woman-/g) ?? []).length, 2);
  assert.equal((html.match(/data-sprite="girl-age-03"/g) ?? []).length, 2);
  assert.equal((html.match(/data-sprite="newborn"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /data-sprite="adult-man-/);
});

test('the game applies independent personal colors and restores exactly the same family SVG', async () => {
  const { default: Game } = await vite.ssrLoadModule('/src/components/gamePage/GamePage.tsx');
  const session = birthAndLifeSession();
  const original = structuredClone(session);
  const render = (saved) => renderToStaticMarkup(createElement(Game, {
    server: { session: saved, busy: false, failure: null, notice: '' }, onRestart() {},
  }));
  const html = render(session);
  const personId = 'relative:mother-custom-id';
  const skin = resolveFamilySkinTones([{ id: personId, parentIds: [] }], session.id, session.character.birthplace.countryCode)[personId];
  const profile = withFamilySkin(getFamilyAppearance(session.id, personId), skin);
  assert(html.includes(`data-appearance-id="${profile.id}"`));
  assert(html.includes(`fill="${profile.colors.skin}"`));
  assert(html.includes(`fill="${profile.colors.hair}"`));
  assert(html.includes(`fill="${profile.colors.shirt}"`));
  const scene = (markup) => markup.match(/<svg[^>]*role="img"[^>]*>[\s\S]*?<\/svg>/)[0];
  assert.equal(scene(render(JSON.parse(JSON.stringify(session)))), scene(html));
  assert.deepEqual(session, original);
});

test('confirmed age and adult state select the scene through GamePage and survive reload', async () => {
  const { default: Game } = await vite.ssrLoadModule('/src/components/gamePage/GamePage.tsx');
  const session = adultSession();
  const { adult } = session.simulation;
  const renderScene = (saved) => renderToStaticMarkup(createElement(Game, {
    server: { session: saved, busy: false, failure: null, notice: '' },
    onRestart() {},
  })).match(/<svg[^>]*data-life-backdrop="[a-z]+"[^>]*>[\s\S]*?<\/svg>/)[0];

  for (const [age, career, education, expected] of [
    [5, 'UNEMPLOYED', 'COMPLETED', 'home'],
    [6, 'UNEMPLOYED', 'COMPLETED', 'home'],
    [7, 'UNEMPLOYED', 'COMPLETED', 'school'],
    [17, 'UNEMPLOYED', 'COMPLETED', 'school'],
    [18, 'UNEMPLOYED', 'IN_PROGRESS', 'campus'],
    [22, 'PROBATION', 'COMPLETED', 'work'],
    [23, 'EMPLOYED', 'COMPLETED', 'work'],
    [25, 'BUSINESS', 'COMPLETED', 'work'],
    [29, 'UNEMPLOYED', 'COMPLETED', 'park'],
    [65, 'RETIRED', 'COMPLETED', 'retirement'],
  ]) {
    session.state.age = age;
    session.simulation.elapsedMonths = age * 12;
    adult.career.status = career;
    adult.education.status = education;
    const scene = renderScene(session);
    assert.match(scene, new RegExp(`data-life-backdrop="${expected}"`));
    assert.match(scene, /data-person-id="protagonist"/);
    if (expected !== 'home') {
      assert.match(scene, new RegExp(`life-backgrounds/${expected}\\.jpg`));
      if (expected === 'park' || expected === 'retirement') {
        assert.match(scene, /data-person-id="relative:partner-1"/);
      } else {
        assert.doesNotMatch(scene, /data-person-id="relative:/);
      }
    }
    assert.equal(renderScene(JSON.parse(JSON.stringify(session))), scene);
  }

  const { simulation, ...legacy } = session;
  assert.match(renderScene(legacy), /data-life-backdrop="park"/);
});

test('the scene menu unlocks school at seven and shows a hint beside its button', async () => {
  const { default: GameScene } = await vite.ssrLoadModule('/src/components/gamePage/GameScene.tsx');
  const render = (age) => renderToStaticMarkup(createElement(GameScene, {
    settings: { name: 'Герой', family: 'Мать и отец' },
    age,
  }));
  const childhood = render(6);
  assert.match(childhood, /data-life-backdrop="home"/);
  assert.match(childhood, /aria-label="Выбрать окружение" aria-expanded="false"/);
  assert.match(childhood, /aria-pressed="true">Дом/);
  assert.doesNotMatch(childhood, /Можно поменять окружение|>Школа</);

  const school = render(7);
  assert.match(school, /data-life-backdrop="school"/);
  assert.match(school, /aria-pressed="false">Дом/);
  assert.match(school, /aria-pressed="true">Школа/);
  assert.match(school, /role="status">Можно поменять окружение/);
  assert.match(school, /data-person-id="classmate:[^"]+"/);
  assert.doesNotMatch(school, /data-person-id="birth:/);
});

test('home uses only owned property and keeps items out of other scenes', async () => {
  const { default: FamilyScene } = await vite.ssrLoadModule('/src/components/gamePage/FamilyScene.tsx');
  const purchases = [
    { categoryId: 'property', itemId: 'house', status: 'PURCHASED' },
    { categoryId: 'property', itemId: 'bicycle', status: 'PURCHASED' },
    { categoryId: 'property', itemId: 'motorcycle', status: 'SOLD' },
    { categoryId: 'property', itemId: 'laptop', status: 'PURCHASED' },
  ];
  const property = getOwnedSceneProperty(undefined, purchases);
  const render = (backdrop, owned) => renderToStaticMarkup(createElement(FamilyScene, {
    settings: { name: 'Герой' },
    age: 30,
    backdrop,
    property: owned,
  }));
  const home = render('home', property);
  for (const id of ['house', 'bicycle', 'laptop']) {
    assert(home.includes(`data-scene-property="${id}"`), id);
  }
  assert.match(home, /Загородный дом: Герой, Велосипед, Ноутбук/);
  assert.doesNotMatch(home, /motorcycle\.png/);
  assert.doesNotMatch(render('work', property), /data-scene-property/);
  purchases[0].status = 'SOLD';
  const afterSale = render('home', getOwnedSceneProperty(undefined, purchases));
  assert.match(afterSale, /pixel-prototype\/background\.png/);
  assert.doesNotMatch(afterSale, /house-yard\.png/);
  assert.deepEqual(getOwnedSceneProperty([{ section: 'property', itemId: 'motorcycle' }]), ['motorcycle']);
  assert.equal(getOwnedSceneProperty(undefined, null), undefined);
});

test('the adult scene menu offers only current activities and supports simultaneous work and study', () => {
  const { adult } = adultSession().simulation;
  assert.deepEqual(getGameScene(5, adult), { automatic: 'home', options: ['home'] });
  assert.deepEqual(getGameScene(7, adult), { automatic: 'school', options: ['home', 'school'] });
  assert.deepEqual(getGameScene(25, adult), { automatic: 'work', options: ['home', 'work', 'park'] });
  adult.education.status = 'IN_PROGRESS';
  assert.deepEqual(getGameScene(25, adult), { automatic: 'campus', options: ['home', 'campus', 'work', 'park'] });
  adult.education.status = 'COMPLETED';
  adult.career.status = 'RETIRED';
  assert.deepEqual(getGameScene(65, adult), { automatic: 'retirement', options: ['home', 'park', 'retirement'] });
  assert.deepEqual(getGameScene(22, null, 'gap'), { automatic: 'park', options: ['home', 'park'] });
});

test('the mock career choice selects a workplace or a place of study', () => {
  assert.equal(getLifeBackdrop(18, null, 'work'), 'work');
  assert.equal(getLifeBackdrop(18, null, 'university'), 'campus');
  assert.equal(getLifeBackdrop(18, null, 'college'), 'campus');
  assert.equal(getLifeBackdrop(18, null, 'gap'), 'park');
});

test('age changes the rendered hair and face while preserving the original appearance', async () => {
  const { default: FamilyScene } = await vite.ssrLoadModule('/src/components/gamePage/FamilyScene.tsx');
  const session = birthAndLifeSession();
  const { character } = session;
  const render = (age, family = []) => renderToStaticMarkup(createElement(FamilyScene, {
    settings: { name: character.name, gender: character.gender },
    sessionId: session.id,
    countryCode: character.birthplace.countryCode,
    age,
    family,
  }));
  const { colors } = getFamilyAppearance(session.id, 'protagonist');
  let prevHair = '';
  for (const [age, stage] of [[44, 'young'], [45, 'mature'], [65, 'senior'], [80, 'elder']]) {
    const markup = render(age);
    const aged = getFamilyAgeColors(colors, stage);
    assert.match(markup, new RegExp(`data-age-stage="${stage}"`));
    assert(markup.includes(`fill="${aged.hair}"`));
    assert(markup.includes(`fill="${colors.shirt}"`));
    assert.notEqual(aged.hair, prevHair);
    assert.equal(markup.includes('data-age-details'), age >= 65);
    assert.equal(
      markup.match(/data-appearance-id="([^"]+)"/)[1],
      render(22).match(/data-appearance-id="([^"]+)"/)[1],
    );
    prevHair = aged.hair;
  }
  const mother = { ...session.simulation.family[0], age: 68 };
  const mixed = render(4, [mother]);
  assert.match(mixed, /data-person-id="relative:mother-custom-id"[^>]*data-age-stage="senior"/);
  assert.match(mixed, /data-person-id="protagonist"[^>]*data-age-stage="young"/);
});
