import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/client.ts';
import { ApiError } from '../src/api/errors.ts';
import { decodeRelationshipInteractions, validateRelationshipInteraction } from '../src/api/sessionDecoders.ts';
import { createSessionsApi } from '../src/api/sessions.ts';
import { prepareSessionMutation } from '../src/game/sessionMutation.ts';
import { getServerClockKey } from '../src/game/serverClock.ts';
import { adultSession } from './fixtures/adultSession.mjs';

function catalog(version = 12, personId = 'mother-custom-id') {
  const effects = { closeness: 5, trust: 1, happiness: 1, relationships: 1, partnerSatisfaction: 0, partnerConflict: 0 };
  return {
    version,
    personId,
    available: true,
    reason: null,
    options: [
      { id: 'gift', label: 'Подарить подарок', description: 'Знак внимания', cost: 600, currency: 'RUB', deferred: false, effects },
      { id: 'talk', label: 'Поговорить', description: 'Разговор', cost: 0, currency: 'RUB', deferred: false, effects: { ...effects, partnerConflict: -12 } },
    ],
  };
}

test('relationship catalogs preserve server effects, free actions and reasons for an empty list', () => {
  const page = catalog();
  assert.equal(decodeRelationshipInteractions(page, page.personId), page);
  const unavailable = { ...page, available: false, reason: 'Дайте человеку время.', options: [] };
  assert.equal(decodeRelationshipInteractions(unavailable, page.personId), unavailable);
  for (const changes of [{ currency: 'PPP_USD' }, { cost: -1 }, { deferred: null }, { effects: { trust: 1 } }]) {
    const invalid = { ...page, options: [{ ...page.options[0], ...changes }] };
    assert.throws(() => decodeRelationshipInteractions(invalid, page.personId));
  }
  assert.throws(() => decodeRelationshipInteractions(page, 'different-id'));
  assert.throws(() => validateRelationshipInteraction({ expectedVersion: 12, actionId: 'gift', cost: 0 }));
});

test('relationship GET and POST use the same person, and retries keep their key and version', async () => {
  const current = adultSession();
  const page = catalog(current.version);
  current.simulation.family.find((person) => person.id === page.personId).closeness = 80;
  const updated = structuredClone(current);
  updated.version += 1;
  updated.simulation.family.find((person) => person.id === page.personId).closeness += 5;
  const calls = [];
  const posts = [];
  const api = createSessionsApi(createApiClient({
    baseUrl: '/api',
    fetcher: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/guest')) return new Response(null, { status: 204 });
      if (options.method === 'GET') return Response.json(page);
      posts.push({ url, options });
      if (posts.length === 1) throw new TypeError('Response lost');
      return Response.json(updated);
    },
  }));
  const response = await api.getRelationshipInteractions(current.id, page.personId);
  const command = api.prepareRelationshipInteraction(current.id, page.personId, {
    expectedVersion: response.version,
    actionId: response.options[0].id,
  });
  await assert.rejects(command.execute(), { kind: 'network' });
  const result = await command.execute();
  const path = `/api/v1/sessions/${current.id}/relationships/${page.personId}/interactions`;
  assert.equal(calls[0].url, '/api/v1/guest');
  assert.equal(calls[1].url, path);
  assert.equal(calls[1].options.credentials, 'same-origin');
  for (const post of posts) {
    assert.equal(post.url, path);
    assert.equal(post.options.headers.get('Idempotency-Key'), command.idempotencyKey);
    assert.deepEqual(JSON.parse(post.options.body), { expectedVersion: current.version, actionId: 'gift' });
  }
  assert.deepEqual(result, updated);
  assert.equal(getServerClockKey(result), getServerClockKey(current));
});

test('an unavailable interaction refreshes the session without resubmitting the rejected action', async () => {
  const current = adultSession();
  const updated = { ...current, version: current.version + 1 };
  for (const code of ['VERSION_CONFLICT', 'INTERACTION_UNAVAILABLE', 'INTERACTIONS_UNSUPPORTED']) {
    let writes = 0;
    let reads = 0;
    const execute = prepareSessionMutation(current, () => ({
      idempotencyKey: 'key',
      async execute() {
        writes++;
        throw new ApiError('', 'http', 409, { code });
      },
    }), async () => {
      reads++;
      return updated;
    });
    const signal = new AbortController().signal;
    assert.deepEqual(await execute(signal), { session: updated, rejectedCode: code });
    assert.deepEqual(await execute(signal), { session: updated, rejectedCode: code });
    assert.equal(writes, 1);
    assert.equal(reads, 2);
  }
});
