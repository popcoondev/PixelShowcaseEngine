import {
  BoxGeometry,
  Box3,
  Color,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Object3D,
  Texture,
  Vector3
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AssetMetadata } from "../scene/types";

const loader = new GLTFLoader();
const assetCache = new Map<string, Promise<Group>>();
const upAxis = new Vector3(0, 1, 0);
const dotplateMaterialCache = new Map<string, MeshStandardMaterial>();

interface DotplateLayer {
  color: string;
  height: number;
  pixels: [number, number][];
}

interface DotplateJsonAsset {
  format: "dotplatepro-json";
  version: number;
  assetId: string;
  pixelWidth: number;
  pixelHeight: number;
  layers: DotplateLayer[];
}

function applyNearestFiltering(texture: Texture | null | undefined) {
  if (!texture) {
    return;
  }

  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
}

function applyPixelFidelityToMaterial(material: Material) {
  const typedMaterial = material as Material & {
    map?: Texture | null;
    alphaMap?: Texture | null;
    emissiveMap?: Texture | null;
    normalMap?: Texture | null;
    roughnessMap?: Texture | null;
    metalnessMap?: Texture | null;
  };

  applyNearestFiltering(typedMaterial.map);
  applyNearestFiltering(typedMaterial.alphaMap);
  applyNearestFiltering(typedMaterial.emissiveMap);
  applyNearestFiltering(typedMaterial.normalMap);
  applyNearestFiltering(typedMaterial.roughnessMap);
  applyNearestFiltering(typedMaterial.metalnessMap);
}

function smoothImportedMesh(mesh: Mesh) {
  const geometry = mesh.geometry;
  if ("computeVertexNormals" in geometry) {
    geometry.computeVertexNormals();
    geometry.normalizeNormals();
  }

  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) {
    const typedMaterial = material as MeshStandardMaterial & {
      flatShading?: boolean;
      needsUpdate?: boolean;
    };
    typedMaterial.flatShading = false;
    typedMaterial.needsUpdate = true;
  }
}

function snapObjectToPixelGrid(object: Object3D) {
  object.position.set(
    Math.round(object.position.x),
    Math.round(object.position.y),
    Math.round(object.position.z)
  );
}

function cloneLoadedAsset(root: Group): Group {
  return root.clone(true);
}

function normalizeAssetInstance(
  asset: AssetMetadata,
  sourceRoot: Object3D
): Group {
  const instance = cloneLoadedAsset(sourceRoot as Group);
  const bounds = new Box3().setFromObject(instance);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());

  const scaleX = asset.pixelWidth / Math.max(size.x, 0.0001);
  const scaleY = asset.pixelHeight / Math.max(size.y, 0.0001);
  const previewDepth = Math.max(2, Math.min(12, Math.round(asset.pixelDepth * 0.18)));
  const scaleZ = previewDepth / Math.max(size.z, 0.0001);
  const scale = Math.min(scaleX, scaleY, scaleZ);

  instance.scale.setScalar(scale);
  instance.updateMatrixWorld(true);

  const scaledBounds = new Box3().setFromObject(instance);
  const scaledCenter = scaledBounds.getCenter(new Vector3());
  const scaledSize = scaledBounds.getSize(new Vector3());

  instance.position.set(
    -scaledCenter.x,
    scaledSize.y / 2 - scaledCenter.y,
    -scaledCenter.z
  );
  snapObjectToPixelGrid(instance);

  instance.traverse((child) => {
    snapObjectToPixelGrid(child);

    if ("castShadow" in child) {
      child.castShadow = true;
    }
    if ("receiveShadow" in child) {
      child.receiveShadow = true;
    }

    if (child instanceof Mesh) {
      if (asset.source !== "dotplatepro-json") {
        smoothImportedMesh(child);
      }

      if (Array.isArray(child.material)) {
        child.material.forEach(applyPixelFidelityToMaterial);
      } else if (child.material) {
        applyPixelFidelityToMaterial(child.material);
      }
    }
  });

  const root = new Group();
  root.name = asset.assetId;
  root.up.copy(upAxis);
  root.add(instance);

  return root;
}

async function fetchAssetRoot(assetPath: string): Promise<Group> {
  const gltf = await loader.loadAsync(assetPath);
  return gltf.scene;
}

function getDotplateMaterial(colorValue: string): MeshStandardMaterial {
  const cached = dotplateMaterialCache.get(colorValue);
  if (cached) {
    return cached;
  }

  const material = new MeshStandardMaterial({
    color: new Color(colorValue),
    roughness: 0.92,
    metalness: 0.02
  });
  dotplateMaterialCache.set(colorValue, material);
  return material;
}

function buildDotplateRuntimeAsset(dotplate: DotplateJsonAsset): Group {
  const root = new Group();
  root.name = dotplate.assetId;

  for (const layer of dotplate.layers) {
    const geometry = new BoxGeometry(1, 1, Math.max(1, layer.height));
    const material = getDotplateMaterial(layer.color);

    for (const [x, y] of layer.pixels) {
      const voxel = new Mesh(geometry, material);
      voxel.position.set(
        x - dotplate.pixelWidth / 2 + 0.5,
        dotplate.pixelHeight - y - 0.5,
        Math.max(1, layer.height) / 2
      );
      voxel.castShadow = true;
      voxel.receiveShadow = true;
      root.add(voxel);
    }
  }

  return root;
}

async function fetchDotplateAsset(assetPath: string): Promise<Group> {
  const response = await fetch(assetPath);
  if (!response.ok) {
    throw new Error(`Failed to fetch dotplatepro asset: ${assetPath}`);
  }

  const dotplate = (await response.json()) as DotplateJsonAsset;
  return buildDotplateRuntimeAsset(dotplate);
}

export async function loadAssetInstance(asset: AssetMetadata): Promise<Group> {
  const cached = assetCache.get(asset.glb);
  if (cached) {
    return normalizeAssetInstance(asset, await cached);
  }

  const loadPromise =
    asset.source === "dotplatepro-json"
      ? fetchDotplateAsset(asset.glb)
      : fetchAssetRoot(asset.glb);
  assetCache.set(asset.glb, loadPromise);

  return normalizeAssetInstance(asset, await loadPromise);
}
