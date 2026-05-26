import assetLibraryJson from "../../assets/library/example.asset-library.json";
import sampleSceneJson from "../../scenes/examples/mvp1-sample.scene.json";
import type { AssetMetadata, SceneDefinition } from "./types";

const SAMPLE_SCENE_PATH = "/scene/mvp1_stage_sample";
const sampleScene = sampleSceneJson as unknown as SceneDefinition;
const assetLibrary = assetLibraryJson as unknown as AssetMetadata[];

export function loadSampleSceneForPath(pathname: string): SceneDefinition {
  if (pathname === "/" || pathname === SAMPLE_SCENE_PATH) {
    return sampleScene;
  }

  return sampleScene;
}

export function loadAssetLibrary(): AssetMetadata[] {
  return assetLibrary;
}
