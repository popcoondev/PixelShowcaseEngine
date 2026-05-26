import {
  createAssetRegistry,
  resolveAssetMetadata,
  type AssetRegistry
} from "../assets/assetRegistry";
import type {
  AssetMetadata,
  SceneDefinition,
  SceneObjectPlacement,
  ShotDefinition
} from "./types";

export interface ResolvedSceneObject {
  placement: SceneObjectPlacement;
  asset: AssetMetadata;
}

export interface ResolvedSceneRuntime {
  scene: SceneDefinition;
  registry: AssetRegistry;
  resolvedObjects: ResolvedSceneObject[];
  missingAssetIds: string[];
}

export interface ShotSelectionResult {
  requestedShotId: string | null;
  activeShotId: string;
  activeShot: ShotDefinition;
}

export function resolveShotSelection(
  scene: SceneDefinition,
  search: string
): ShotSelectionResult {
  const params = new URLSearchParams(search);
  const requestedShotId = params.get("shot");
  const activeShotId =
    requestedShotId && scene.shots[requestedShotId]
      ? requestedShotId
      : scene.defaultShot;

  return {
    requestedShotId,
    activeShotId,
    activeShot: scene.shots[activeShotId]
  };
}

export function resolveSceneRuntime(
  scene: SceneDefinition,
  assetLibrary: AssetMetadata[]
): ResolvedSceneRuntime {
  const registry = createAssetRegistry(assetLibrary);
  const resolvedObjects: ResolvedSceneObject[] = [];
  const missingAssetIds: string[] = [];

  for (const placement of scene.objects) {
    const asset = resolveAssetMetadata(registry, placement.asset);

    if (!asset) {
      missingAssetIds.push(placement.asset);
      continue;
    }

    resolvedObjects.push({
      placement,
      asset
    });
  }

  return {
    scene,
    registry,
    resolvedObjects,
    missingAssetIds
  };
}
