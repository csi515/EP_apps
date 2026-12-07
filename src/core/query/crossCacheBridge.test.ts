import assert from 'node:assert/strict';
import {
  RESOURCE_TO_STORAGE_KEY_MAP,
  STORAGE_KEY_TO_RESOURCE_MAP,
  notifyStorageFromRefineResource,
  setupStorageToQueryBridge,
} from './crossCacheBridge';
import { STORAGE_KEYS, type StorageKey } from '@/services/adapters/storageKeys';
import { StorageService } from '@/services/storage';
import { setTenantQueryClient } from './tenantQueryKeys';

function mockQueryClient() {
  const invalidations: any[] = [];
  return {
    invalidations,
    invalidateQueries: (params: any) => {
      invalidations.push(params);
      return Promise.resolve();
    },
    clear: () => {},
  } as any;
}

function invalidatedResourceNames(client: ReturnType<typeof mockQueryClient>): string[] {
  return client.invalidations
    .filter((inv: any) => inv.queryKey)
    .map((inv: any) => inv.queryKey[0]);
}

async function runCrossCacheBridgeTests() {
  console.log('Running crossCacheBridge unit & integration tests...');

  // 1. Mapping table consistency
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['customers'], STORAGE_KEYS.STUDENTS);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['schedules'], STORAGE_KEYS.SCHEDULES);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['bookings'], STORAGE_KEYS.SCHEDULES);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['inventory_items'], STORAGE_KEYS.TEXTBOOKS);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['seat_rooms'], STORAGE_KEYS.PRACTICE_ROOM_BOOKINGS);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['shuttle_routes'], STORAGE_KEYS.SHUTTLE_RIDE_REQUESTS);
  assert.equal(RESOURCE_TO_STORAGE_KEY_MAP['tuition_invoices'], undefined);

  // 역매핑은 정매핑과 정확히 일치해야 한다
  for (const [resource, key] of Object.entries(RESOURCE_TO_STORAGE_KEY_MAP)) {
    assert.ok(
      STORAGE_KEY_TO_RESOURCE_MAP[key]?.includes(resource),
      `reverse map must include ${resource} for ${key}`
    );
  }
  for (const [key, resources] of Object.entries(STORAGE_KEY_TO_RESOURCE_MAP)) {
    for (const resource of resources ?? []) {
      assert.equal(RESOURCE_TO_STORAGE_KEY_MAP[resource], key);
    }
  }

  // 2. Refine resource CUD -> StorageService notify propagation
  const notifiedKeys: StorageKey[] = [];
  const unsubscribeSpy = StorageService.subscribe((key) => {
    if (key !== '*') {
      notifiedKeys.push(key as StorageKey);
    }
  });

  notifyStorageFromRefineResource('customers');
  notifyStorageFromRefineResource('inventory_items');
  notifyStorageFromRefineResource('shuttle_routes');
  notifyStorageFromRefineResource('unknown_resource'); // should safely ignore

  unsubscribeSpy();

  assert.deepEqual(notifiedKeys, [
    STORAGE_KEYS.STUDENTS,
    STORAGE_KEYS.TEXTBOOKS,
    STORAGE_KEYS.SHUTTLE_RIDE_REQUESTS,
  ]);

  // 3. StorageService change -> TanStack Query invalidation bridge
  const client = mockQueryClient();
  setTenantQueryClient(client);

  const cleanupBridge = setupStorageToQueryBridge(client, () => 'org-123');

  (StorageService as any).notify(STORAGE_KEYS.STUDENTS);
  assert.ok(
    invalidatedResourceNames(client).includes('customers'),
    'queryClient must invalidate customers query on STUDENTS change'
  );

  client.invalidations.length = 0;
  (StorageService as any).notify(STORAGE_KEYS.SCHEDULES);
  assert.ok(
    invalidatedResourceNames(client).includes('schedules'),
    'queryClient must invalidate schedules query on SCHEDULES change'
  );
  assert.ok(
    invalidatedResourceNames(client).includes('bookings'),
    'queryClient must invalidate bookings query on SCHEDULES change'
  );

  client.invalidations.length = 0;
  (StorageService as any).notify(STORAGE_KEYS.PRACTICE_ROOM_BOOKINGS);
  assert.ok(
    invalidatedResourceNames(client).includes('seat_rooms'),
    'queryClient must invalidate seat_rooms query on PRACTICE_ROOM_BOOKINGS change'
  );

  // 4. Wildcard '*' (full hydrate) invalidation
  client.invalidations.length = 0;
  (StorageService as any).notify('*');
  const invalidatedResources = invalidatedResourceNames(client);
  for (const resource of Object.keys(RESOURCE_TO_STORAGE_KEY_MAP)) {
    assert.ok(invalidatedResources.includes(resource), `wildcard must invalidate ${resource}`);
  }

  // 5. 매핑 없는 키는 리소스 무효화를 일으키지 않는다
  client.invalidations.length = 0;
  (StorageService as any).notify(STORAGE_KEYS.LOCKERS);
  assert.equal(invalidatedResourceNames(client).length, 0);

  // 6. Cleanup bridge removes listener
  cleanupBridge();
  client.invalidations.length = 0;
  (StorageService as any).notify(STORAGE_KEYS.STUDENTS);
  assert.equal(client.invalidations.length, 0, 'No invalidations after bridge cleanup');

  console.log('[test:cross-cache-bridge] all assertions passed successfully!');
}

runCrossCacheBridgeTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
