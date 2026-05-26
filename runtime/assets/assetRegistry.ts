import type { AssetMetadata } from "../scene/types";

export type AssetRegistry = Map<string, AssetMetadata>;

export function createAssetRegistry(assetLibrary: AssetMetadata[]): AssetRegistry {
  const registry = new Map<string, AssetMetadata>();

  for (const asset of assetLibrary) {
    registry.set(asset.assetId, asset);
  }

  return registry;
}

export function resolveAssetMetadata(
  registry: AssetRegistry,
  assetId: string
): AssetMetadata | null {
  return registry.get(assetId) ?? null;
}
