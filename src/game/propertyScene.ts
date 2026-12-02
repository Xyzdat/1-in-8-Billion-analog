import type { PurchasedItem } from '../api/financeTypes.ts';
import type { Purchase } from './spending.ts';

const illustratedProperty = ['house', 'bicycle', 'motorcycle', 'laptop'] as const;
export type SceneProperty = typeof illustratedProperty[number];

export function getOwnedSceneProperty(
  localPurchases?: readonly Pick<Purchase, 'section' | 'itemId'>[],
  serverPurchases?: readonly Pick<PurchasedItem, 'categoryId' | 'itemId' | 'status'>[] | null,
): SceneProperty[] | undefined {
  if (!localPurchases && !serverPurchases) return undefined;

  const owned = new Set<string>();
  for (const purchase of localPurchases ?? []) {
    if (purchase.section === 'property') owned.add(purchase.itemId);
  }
  for (const purchase of serverPurchases ?? []) {
    if (purchase.categoryId === 'property' && purchase.status === 'PURCHASED') {
      owned.add(purchase.itemId);
    }
  }
  return illustratedProperty.filter((id) => owned.has(id));
}
