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
import type { AssetMetadata, MaterialPreset } from "../scene/types";

const loader = new GLTFLoader();
const assetCache = new Map<string, Promise<Group>>();
const upAxis = new Vector3(0, 1, 0);
const dotplateMaterialCache = new Map<string, MeshStandardMaterial>();

interface DotplateLayer {
  color: string;
  opacity?: number;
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

type DotplateColorInput =
  | string
  | [number, number, number]
  | [number, number, number, number]
  | {
      r?: number;
      g?: number;
      b?: number;
      a?: number;
      alpha?: number;
      hex?: string;
      value?: string;
    };

interface DotplatePaletteEntry {
  color?: DotplateColorInput;
  hex?: string;
  value?: string;
  alpha?: number;
  a?: number;
}

interface DotplatePixelObject {
  x?: number;
  y?: number;
  color?: DotplateColorInput;
  rgba?: DotplateColorInput;
  fill?: DotplateColorInput;
  height?: number;
  z?: number;
  alpha?: number;
  a?: number;
  paletteIndex?: number;
  palette?: number;
  colorIndex?: number;
  index?: number;
  visible?: boolean;
  transparent?: boolean;
}

interface DotplateNormalizedColor {
  hex: string;
  opacity: number;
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

function getMaterialPresetValues(preset: MaterialPreset = "default") {
  if (preset === "plastic") {
    return {
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.5
    };
  }

  if (preset === "metal") {
    return {
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 0.95
    };
  }

  if (preset === "mirror") {
    return {
      roughness: 0.05,
      metalness: 1,
      envMapIntensity: 1.1
    };
  }

  return {
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.3
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function toHexChannel(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0");
}

function normalizeColorValue(
  input: DotplateColorInput | null | undefined,
  fallbackOpacity = 1
): DotplateNormalizedColor | null {
  if (!input) {
    return null;
  }

  if (typeof input === "string") {
    const value = input.trim();

    if (value === "transparent") {
      return { hex: "#000000", opacity: 0 };
    }

    if (/^#?[0-9a-f]{8}$/iu.test(value)) {
      const hex = value.startsWith("#") ? value.slice(1) : value;
      const opacity = clamp01(parseInt(hex.slice(6, 8), 16) / 255);
      return {
        hex: `#${hex.slice(0, 6)}`,
        opacity
      };
    }

    if (/^#?[0-9a-f]{6}$/iu.test(value)) {
      return {
        hex: value.startsWith("#") ? value : `#${value}`,
        opacity: fallbackOpacity
      };
    }

    const rgbaMatch = value.match(
      /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/iu
    );
    if (rgbaMatch) {
      const [, r, g, b, a] = rgbaMatch;
      return {
        hex: `#${toHexChannel(Number(r))}${toHexChannel(Number(g))}${toHexChannel(Number(b))}`,
        opacity: a ? clamp01(Number(a)) : fallbackOpacity
      };
    }
  }

  if (Array.isArray(input)) {
    if (input.length >= 3) {
      const [r = 0, g = 0, b = 0, a = fallbackOpacity] = input;
      return {
        hex: `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`,
        opacity:
          input.length >= 4
            ? clamp01(a > 1 ? a / 255 : a)
            : fallbackOpacity
      };
    }
    return null;
  }

  if (typeof input === "object") {
    if (typeof input.hex === "string") {
      return normalizeColorValue(input.hex, input.alpha ?? input.a ?? fallbackOpacity);
    }
    if (typeof input.value === "string") {
      return normalizeColorValue(input.value, input.alpha ?? input.a ?? fallbackOpacity);
    }
    if (
      typeof input.r === "number" &&
      typeof input.g === "number" &&
      typeof input.b === "number"
    ) {
      return {
        hex: `#${toHexChannel(input.r)}${toHexChannel(input.g)}${toHexChannel(input.b)}`,
        opacity: clamp01(
          typeof input.alpha === "number"
            ? input.alpha > 1
              ? input.alpha / 255
              : input.alpha
            : typeof input.a === "number"
              ? input.a > 1
                ? input.a / 255
                : input.a
              : fallbackOpacity
        )
      };
    }
  }

  return null;
}

function resolvePaletteColor(
  palette: DotplatePaletteEntry[] | undefined,
  pixel: DotplatePixelObject
): DotplateNormalizedColor | null {
  const index =
    pixel.paletteIndex ??
    pixel.palette ??
    pixel.colorIndex ??
    pixel.index;

  if (typeof index !== "number" || !palette?.[index]) {
    return null;
  }

  const entry = palette[index];
  return normalizeColorValue(
    entry.color ?? entry.hex ?? entry.value,
    entry.alpha ?? entry.a ?? 1
  );
}

function normalizePixels(
  pixels: unknown
): [number, number][] {
  if (!Array.isArray(pixels)) {
    return [];
  }

  return pixels.flatMap((pixel) => {
    if (
      Array.isArray(pixel) &&
      pixel.length >= 2 &&
      typeof pixel[0] === "number" &&
      typeof pixel[1] === "number"
    ) {
      return [[pixel[0], pixel[1]] as [number, number]];
    }

    if (
      pixel &&
      typeof pixel === "object" &&
      typeof (pixel as DotplatePixelObject).x === "number" &&
      typeof (pixel as DotplatePixelObject).y === "number"
    ) {
      return [[(pixel as DotplatePixelObject).x!, (pixel as DotplatePixelObject).y!] as [number, number]];
    }

    return [];
  });
}

function normalizeDotplateAsset(raw: unknown): DotplateJsonAsset {
  const data = raw as Record<string, unknown>;
  const pixelWidth = Number(data.pixelWidth ?? data.width ?? 32);
  const pixelHeight = Number(data.pixelHeight ?? data.height ?? 32);
  const assetId = String(data.assetId ?? data.name ?? "imported_dotplate");
  const palette = Array.isArray(data.palette)
    ? (data.palette as DotplatePaletteEntry[])
    : undefined;

  if (Array.isArray(data.layers) && data.layers.length > 0) {
    const layers = (data.layers as Array<Record<string, unknown>>)
      .map((layer) => {
        const color = normalizeColorValue(
          (layer.color ?? layer.rgba ?? layer.fill) as DotplateColorInput,
          Number(layer.opacity ?? 1)
        );
        const pixels = normalizePixels(layer.pixels);
        const height = Number(layer.height ?? layer.z ?? 1);

        if (!color || color.opacity <= 0 || pixels.length === 0) {
          return null;
        }

        const normalizedLayer: DotplateLayer = {
          color: color.hex,
          opacity: color.opacity,
          height,
          pixels
        };

        return normalizedLayer;
      })
      .filter((layer): layer is DotplateLayer => Boolean(layer));

    return {
      format: "dotplatepro-json",
      version: Number(data.version ?? 1),
      assetId,
      pixelWidth,
      pixelHeight,
      layers
    };
  }

  const rawPixels = Array.isArray(data.pixels) ? (data.pixels as DotplatePixelObject[]) : [];
  const grouped = new Map<string, DotplateLayer>();

  for (const pixel of rawPixels) {
    if (!pixel || pixel.visible === false || pixel.transparent === true) {
      continue;
    }

    if (typeof pixel.x !== "number" || typeof pixel.y !== "number") {
      continue;
    }

    const resolvedColor =
      normalizeColorValue(
        pixel.color ?? pixel.rgba ?? pixel.fill,
        typeof pixel.alpha === "number" ? pixel.alpha : pixel.a ?? 1
      ) ?? resolvePaletteColor(palette, pixel);

    if (!resolvedColor || resolvedColor.opacity <= 0) {
      continue;
    }

    const height = Number(pixel.height ?? pixel.z ?? 1);
    const key = `${resolvedColor.hex}|${resolvedColor.opacity}|${height}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.pixels.push([pixel.x, pixel.y]);
      continue;
    }

    grouped.set(key, {
      color: resolvedColor.hex,
      opacity: resolvedColor.opacity,
      height,
      pixels: [[pixel.x, pixel.y]]
    });
  }

  return {
    format: "dotplatepro-json",
    version: Number(data.version ?? 1),
    assetId,
    pixelWidth,
    pixelHeight,
    layers: [...grouped.values()]
  };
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

export function applyMaterialPresetToObject(
  root: Object3D,
  preset: MaterialPreset = "default"
) {
  const surface = getMaterialPresetValues(preset);

  root.traverse((child) => {
    if (!(child instanceof Mesh)) {
      return;
    }

    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];

    const clonedMaterials = materials.map((material) => {
      const clone = material.clone() as MeshStandardMaterial & {
        envMapIntensity?: number;
      };
      clone.roughness = surface.roughness;
      clone.metalness = surface.metalness;
      clone.envMapIntensity = surface.envMapIntensity;
      clone.needsUpdate = true;
      return clone;
    });

    child.material = Array.isArray(child.material)
      ? clonedMaterials
      : clonedMaterials[0];
  });
}

async function fetchAssetRoot(assetPath: string): Promise<Group> {
  const gltf = await loader.loadAsync(assetPath);
  return gltf.scene;
}

function getDotplateMaterial(colorValue: string, opacity = 1): MeshStandardMaterial {
  const key = `${colorValue}|${opacity.toFixed(3)}`;
  const cached = dotplateMaterialCache.get(key);
  if (cached) {
    return cached;
  }

  const material = new MeshStandardMaterial({
    color: new Color(colorValue),
    roughness: 0.92,
    metalness: 0.02,
    transparent: opacity < 1,
    opacity,
    alphaTest: opacity < 1 ? 0.02 : 0,
    depthWrite: opacity >= 1
  });
  dotplateMaterialCache.set(key, material);
  return material;
}

function buildDotplateRuntimeAsset(dotplate: DotplateJsonAsset): Group {
  const root = new Group();
  root.name = dotplate.assetId;

  for (const layer of dotplate.layers) {
    const geometry = new BoxGeometry(1, 1, Math.max(1, layer.height));
    const material = getDotplateMaterial(layer.color, layer.opacity ?? 1);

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

  const dotplate = normalizeDotplateAsset(await response.json());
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
