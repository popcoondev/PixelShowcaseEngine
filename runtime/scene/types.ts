export type AssetType =
  | "character"
  | "foreground"
  | "background"
  | "ground"
  | "fx"
  | "ui";

export type RenderType = "opaque" | "translucent";
export type BuildType = "merged-plate" | "voxel";
export type Orientation = "stage-front";
export type MaterialPreset = "default" | "plastic" | "metal" | "mirror";
export type Layer =
  | "background"
  | "ground"
  | "object"
  | "ui"
  | "fx"
  | "foreground"
  | "main";

export type Vec3 = [number, number, number];

export interface AssetMetadata {
  assetId: string;
  label: string;
  type: AssetType;
  glb: string;
  source?: "dotplatepro-json" | "gltf";
  buildType: BuildType;
  pixelWidth: number;
  pixelHeight: number;
  pixelDepth: number;
  origin: "bottom-center";
  orientation: Orientation;
  renderType: RenderType;
  snap: {
    x: number;
    y: number;
    z: number;
  };
  tags?: string[];
}

export interface SceneObjectPlacement {
  id: string;
  asset: string;
  position: Vec3;
  rotationY?: number;
  orientation: Orientation;
  layer: Layer;
  visible?: boolean;
  materialPreset?: MaterialPreset;
}

export interface ShotDefinition {
  camera: {
    position: Vec3;
    target: Vec3;
    fov: number;
    allowLightPan?: boolean;
    allowLightZoom?: boolean;
    allowParallax?: boolean;
  };
  lighting: {
    directional: {
      intensity: number;
      position: Vec3;
      castShadow: boolean;
    };
    ambient: {
      intensity: number;
    };
  };
  dof: {
    enabled: boolean;
    focusDistance: number;
    focusObject?: string;
    focusPoint?: Vec3;
    blurStrength: number;
  };
}

export interface SceneDefinition {
  sceneId: string;
  title: string;
  defaultShot: string;
  environment: {
    backgroundImage: string;
    stageBackdropImage?: string;
    ceilingImage?: string;
    backgroundMode?: "image" | "plane-layers";
  };
  ground: {
    enabled: boolean;
    width: number;
    depth: number;
    baseY: number;
    plateFloat: number;
  };
  objects: SceneObjectPlacement[];
  shots: Record<string, ShotDefinition>;
}
