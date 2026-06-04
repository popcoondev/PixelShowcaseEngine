import {
  AmbientLight,
  AxesHelper,
  BasicShadowMap,
  Box3,
  BoxGeometry,
  Color,
  ColorRepresentation,
  DirectionalLight,
  EdgesGeometry,
  GridHelper,
  Group,
  LinearToneMapping,
  LineBasicMaterial,
  LineSegments,
  MOUSE,
  Mesh,
  MeshStandardMaterial,
  MathUtils,
  NearestFilter,
  Plane,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  SphereGeometry,
  TextureLoader,
  DoubleSide,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Intersection,
  type Object3D,
  type Object3DEventMap,
  type Texture
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import {
  createAssetRegistry,
  resolveAssetMetadata
} from "../runtime/assets/assetRegistry";
import * as assetLoaders from "../runtime/assets/loadAssetModel";
import type { ResolvedSceneObject } from "../runtime/scene/resolveSceneRuntime";
import type {
  AssetMetadata,
  MaterialPreset,
  SceneDefinition,
  ShotDefinition
} from "../runtime/scene/types";

const textureLoader = new TextureLoader();

function applyMaterialPresetToPreviewObject(
  root: Group,
  preset: MaterialPreset = "default"
) {
  const surface =
    preset === "plastic"
      ? { roughness: 0.42, metalness: 0.08, envMapIntensity: 0.5 }
      : preset === "metal"
        ? { roughness: 0.22, metalness: 0.88, envMapIntensity: 0.95 }
        : preset === "mirror"
          ? { roughness: 0.05, metalness: 1, envMapIntensity: 1.1 }
          : { roughness: 0.9, metalness: 0.02, envMapIntensity: 0.3 };

  root.traverse((child) => {
    if (!(child instanceof Mesh)) {
      return;
    }

    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];

    const cloned = materials.map((material) => {
      const next = material.clone() as MeshStandardMaterial & {
        envMapIntensity?: number;
      };
      next.roughness = surface.roughness;
      next.metalness = surface.metalness;
      next.envMapIntensity = surface.envMapIntensity;
      next.needsUpdate = true;
      return next;
    });

    child.material = Array.isArray(child.material) ? cloned : cloned[0];
  });
}

interface StagePreviewHandle {
  dispose: () => void;
  resize: (width: number, height: number) => void;
  update: (
    sceneDefinition: SceneDefinition,
    shot: ShotDefinition,
    assetInput: StagePreviewAssetInput,
    interactions?: StagePreviewInteractions,
    options?: {
      resetCamera?: boolean;
    }
  ) => void;
}

interface StagePreviewInteractions {
  selectedPlacementId?: string;
  selectedRigTarget?: "camera" | "light" | "camera-target" | null;
  onSelectPlacement?: (placementId: string) => void;
  onSelectRigTarget?: (target: "camera" | "light" | "camera-target") => void;
  onDragPlacement?: (placementId: string, position: [number, number, number]) => void;
  onRotatePlacement?: (placementId: string, rotationY: number) => void;
  onDragRigTarget?: (target: "camera" | "light" | "camera-target", position: [number, number, number]) => void;
  onBeginDragPlacement?: (placementId: string) => void;
  dragAxis?: "free" | "x" | "y" | "z";
  transformMode?: "move" | "rotate";
  rotateAxis?: "x" | "y" | "z";
  editorControlMode?: "pov" | "object";
  previewExposure?: number;
  editorMode?: boolean;
  onCameraInfoChange?: (info: {
    azimuthDeg: number;
    polarDeg: number;
    distance: number;
  }) => void;
  onCameraTransformChange?: (camera: {
    position: [number, number, number];
    target: [number, number, number];
  }) => void;
}

type StagePreviewAssetInput = ResolvedSceneObject[] | AssetMetadata[];

function applyNearestFiltering(texture: Texture | null | undefined) {
  if (!texture) {
    return;
  }

  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
}

function snapScalar(value: number): number {
  return Math.round(value);
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function snapVector(source: Vector3): Vector3 {
  return new Vector3(
    snapScalar(source.x),
    snapScalar(source.y),
    snapScalar(source.z)
  );
}

function computePreviewThickness(asset: AssetMetadata): number {
  return Math.max(2, Math.min(12, Math.round(asset.pixelDepth * 0.18)));
}

function isResolvedSceneObjectArray(
  input: StagePreviewAssetInput
): input is ResolvedSceneObject[] {
  return input.length === 0 || "placement" in input[0];
}

function resolvePreviewObjects(
  sceneDefinition: SceneDefinition,
  input: StagePreviewAssetInput
): ResolvedSceneObject[] {
  if (isResolvedSceneObjectArray(input)) {
    return input;
  }

  const registry = createAssetRegistry(input);

  return sceneDefinition.objects
    .map((placement) => {
      const asset = resolveAssetMetadata(registry, placement.asset);
      return asset ? { placement, asset } : null;
    })
    .filter((entry): entry is ResolvedSceneObject => entry !== null);
}

function createPlateMesh(
  asset: AssetMetadata,
  placement: ResolvedSceneObject["placement"]
): Group {
  const geometry = new BoxGeometry(
    asset.pixelWidth,
    asset.pixelHeight,
    computePreviewThickness(asset)
  );

  const palette =
    placement.layer === "foreground"
      ? {
          front: "#b7dd78",
          side: "#7e9e43",
          top: "#d1ef97",
          line: "#e8f5c0"
        }
      : {
          front: "#f1d58c",
          side: "#b1924e",
          top: "#f8e7b4",
          line: "#fff4cf"
        };

  const materials = [
    new MeshStandardMaterial({
      color: new Color(palette.side),
      roughness: 0.95,
      metalness: 0.01
    }),
    new MeshStandardMaterial({
      color: new Color(palette.side),
      roughness: 0.95,
      metalness: 0.01
    }),
    new MeshStandardMaterial({
      color: new Color(palette.top),
      roughness: 0.88,
      metalness: 0.01
    }),
    new MeshStandardMaterial({
      color: new Color(palette.side),
      roughness: 0.96,
      metalness: 0.01
    }),
    new MeshStandardMaterial({
      color: new Color(palette.front),
      roughness: 0.9,
      metalness: 0.02
    }),
    new MeshStandardMaterial({
      color: new Color(palette.side),
      roughness: 0.96,
      metalness: 0.01
    })
  ];

  const preset = placement.materialPreset ?? "default";
  const surface =
    preset === "plastic"
      ? { roughness: 0.42, metalness: 0.08 }
      : preset === "metal"
        ? { roughness: 0.22, metalness: 0.88 }
        : preset === "mirror"
          ? { roughness: 0.05, metalness: 1 }
          : { roughness: 0.92, metalness: 0.02 };
  for (const material of materials) {
    material.roughness = surface.roughness;
    material.metalness = surface.metalness;
  }

  const mesh = new Mesh(geometry, materials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(0, asset.pixelHeight / 2, 0);

  const outline = new LineSegments(
    new EdgesGeometry(geometry),
    new LineBasicMaterial({
      color: new Color(palette.line)
    })
  );
  outline.position.copy(mesh.position);

  const group = new Group();
  group.position.set(
    snapScalar(placement.position[0]),
    snapScalar(placement.position[1]),
    snapScalar(placement.position[2])
  );
  group.rotation.y = MathUtils.degToRad(placement.rotationY ?? 0);
  group.add(mesh);
  group.add(outline);

  return group;
}

function createFallbackPlate(
  asset: AssetMetadata,
  placement: ResolvedSceneObject["placement"]
): Group {
  return createPlateMesh(asset, placement);
}

function attachSelectionMarker(object: Group, asset: AssetMetadata) {
  const bounds = new Box3().setFromObject(object);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const hitWidth = Math.max(6, Math.round(size.x + 2));
  const hitHeight = Math.max(6, Math.round(size.y + 2));
  const hitDepth = Math.max(4, Math.round(size.z + 2));

  const hitbox = new Mesh(
    new BoxGeometry(
      hitWidth,
      hitHeight,
      hitDepth
    ),
    new MeshStandardMaterial({
      color: new Color("#ffffff"),
      transparent: true,
      opacity: 0.001,
      roughness: 1,
      metalness: 0,
      depthWrite: false
    })
  );
  hitbox.name = "selection-hitbox";
  hitbox.userData.__skipHighlight = true;
  hitbox.position.copy(center);
  object.add(hitbox);

  const marker = new Mesh(
    new PlaneGeometry(
      Math.max(asset.pixelWidth + 6, hitWidth),
      Math.max(10, Math.max(asset.pixelDepth + 8, hitDepth))
    ),
    new MeshStandardMaterial({
      color: new Color("#f4c86b"),
      transparent: true,
      opacity: 0.2,
      side: DoubleSide,
      roughness: 1
    })
  );
  marker.name = "selection-marker";
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.18, 0);
  marker.visible = false;
  object.add(marker);

  const axes = new AxesHelper(
    Math.max(
      8,
      Math.round(Math.max(size.x, size.y, size.z, asset.pixelWidth, asset.pixelHeight, asset.pixelDepth) * 0.42)
    )
  );
  axes.name = "selection-axes";
  axes.position.set(
    center.x,
    Math.max(center.y, Math.round(size.y * 0.55)),
    center.z
  );
  axes.visible = false;
  object.add(axes);
}

function applySelectionState(object: Group, selected: boolean) {
  const highlight: ColorRepresentation = "#ffd36b";

  object.traverse((child) => {
    if (child instanceof Mesh) {
      if (child.name === "selection-hitbox" || child.userData?.__skipHighlight) {
        return;
      }
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];

      for (const material of materials) {
        const typedMaterial = material as MeshStandardMaterial & {
          userData: Record<string, unknown>;
        };

        if (!typedMaterial.userData.__baseEmissiveHex) {
          typedMaterial.userData.__baseEmissiveHex = typedMaterial.emissive.getHex();
        }
        if (!typedMaterial.userData.__baseEmissiveIntensity) {
          typedMaterial.userData.__baseEmissiveIntensity =
            typedMaterial.emissiveIntensity;
        }

        typedMaterial.emissive.set(
          typedMaterial.userData.__baseEmissiveHex as number
        );
        typedMaterial.emissiveIntensity = typedMaterial.userData
          .__baseEmissiveIntensity as number;
      }
    }

    if (child instanceof LineSegments) {
      const lineMaterial = child.material as LineBasicMaterial & {
        userData: Record<string, unknown>;
      };

      if (!lineMaterial.userData.__baseColorHex) {
        lineMaterial.userData.__baseColorHex = lineMaterial.color.getHex();
      }

      lineMaterial.color.set(
        selected ? highlight : (lineMaterial.userData.__baseColorHex as number)
      );
      lineMaterial.opacity = selected ? 1 : 0.82;
      lineMaterial.transparent = true;
    }

    if (child instanceof Mesh && child.name === "selection-marker") {
      child.visible = selected;
    }

    if (child instanceof AxesHelper && child.name === "selection-axes") {
      child.visible = selected;
    }
  });
}

function findPlacementRoot(object: Mesh | LineSegments | Group | null): Group | null {
  let current = object;

  while (current) {
    if (current.userData?.placementId) {
      return current as Group;
    }

    current = current.parent as Mesh | LineSegments | Group | null;
  }

  return null;
}

function findRigTarget(
  object: Mesh | LineSegments | Group | null
): "camera" | "light" | "camera-target" | null {
  let current = object;

  while (current) {
    if (current.userData?.rigTarget) {
      return current.userData.rigTarget as "camera" | "light" | "camera-target";
    }

    current = current.parent as Mesh | LineSegments | Group | null;
  }

  return null;
}

function pickPlacementRoot(
  intersections: Intersection<Object3D<Object3DEventMap>>[]
): Group | null {
  for (const intersection of intersections) {
    const root = findPlacementRoot(
      (intersection.object as Mesh | LineSegments | Group | undefined) ?? null
    );
    if (root?.userData.placementId) {
      return root;
    }
  }

  return null;
}

function pickRigTarget(
  intersections: Intersection<Object3D<Object3DEventMap>>[]
): "camera" | "light" | "camera-target" | null {
  for (const intersection of intersections) {
    const rigTarget = findRigTarget(
      (intersection.object as Mesh | LineSegments | Group | undefined) ?? null
    );
    if (rigTarget) {
      return rigTarget;
    }
  }

  return null;
}

function addBackdrop(scene: Scene | Group, definition: SceneDefinition) {
  const backdropMaterial = new MeshStandardMaterial({
    color: new Color("#3b4559"),
    roughness: 1
  });
  const backdrop = new Mesh(
    new PlaneGeometry(definition.ground.width * 1.2, definition.ground.width * 0.72),
    backdropMaterial
  );

  backdrop.position.set(0, definition.ground.width * 0.22, -definition.ground.depth * 0.38);
  scene.add(backdrop);

  if (definition.environment.stageBackdropImage) {
    textureLoader.load(
      definition.environment.stageBackdropImage,
      (texture) => {
        texture.colorSpace = SRGBColorSpace;
        applyNearestFiltering(texture);
        backdropMaterial.map = texture;
        backdropMaterial.needsUpdate = true;
      },
      undefined,
      () => {
        backdropMaterial.map = null;
        backdropMaterial.needsUpdate = true;
      }
    );
    return;
  }

  const spotlightPanel = new Mesh(
    new PlaneGeometry(definition.ground.width * 0.56, definition.ground.width * 0.36),
    new MeshStandardMaterial({
      color: new Color("#5b6880"),
      roughness: 1
    })
  );

  spotlightPanel.position.set(0, definition.ground.width * 0.24, -definition.ground.depth * 0.37);
  spotlightPanel.position.z += 0.2;
  scene.add(spotlightPanel);

  const horizonStrip = new Mesh(
    new PlaneGeometry(definition.ground.width * 1.08, definition.ground.width * 0.08),
    new MeshStandardMaterial({
      color: new Color("#8f9eb0"),
      roughness: 1
    })
  );
  horizonStrip.position.set(0, definition.ground.width * 0.09, -definition.ground.depth * 0.365);
  horizonStrip.position.z += 0.4;
  scene.add(horizonStrip);
}

function addGround(scene: Scene | Group, definition: SceneDefinition) {
  if (!definition.ground.enabled) {
    return;
  }

  const stageDeck = new Mesh(
    new BoxGeometry(definition.ground.width, 8, definition.ground.depth),
    new MeshStandardMaterial({
      color: new Color("#5b4738"),
      roughness: 0.98
    })
  );
  stageDeck.position.y = definition.ground.baseY - 4;
  stageDeck.receiveShadow = true;
  scene.add(stageDeck);

  const ground = new Mesh(
    new PlaneGeometry(definition.ground.width * 0.96, definition.ground.depth * 0.96),
    new MeshStandardMaterial({
      color: new Color("#7a644e"),
      roughness: 1
    })
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.y = definition.ground.baseY + 0.05;
  ground.receiveShadow = true;
  scene.add(ground);
}

function resolveFocusPosition(
  sceneDefinition: SceneDefinition,
  shot: ShotDefinition
): Vector3 {
  if (shot.dof.focusPoint) {
    return snapVector(new Vector3(...shot.dof.focusPoint));
  }

  if (!shot.dof.focusObject) {
    return snapVector(new Vector3(...shot.camera.target));
  }

  const focusedObject = sceneDefinition.objects.find(
    (object) => object.id === shot.dof.focusObject
  );

  if (!focusedObject) {
    return snapVector(new Vector3(...shot.camera.target));
  }

  return new Vector3(
    snapScalar(focusedObject.position[0]),
    snapScalar(focusedObject.position[1] + 18),
    snapScalar(focusedObject.position[2])
  );
}

function disposeSceneNode(node: Group | Mesh | LineSegments) {
  node.traverse((child) => {
    if (child instanceof Mesh || child instanceof LineSegments) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const material of materials) {
        if ("map" in material && material.map) {
          material.map.dispose();
        }
        if ("dispose" in material) {
          material.dispose();
        }
      }
    }
  });
}

function clearGroup(group: Group) {
  const children = [...group.children] as Array<Group | Mesh | LineSegments>;
  for (const child of children) {
    group.remove(child);
    disposeSceneNode(child);
  }
}

function clampPlacementPosition(
  definition: SceneDefinition,
  draggedObject: ResolvedSceneObject,
  position: [number, number, number]
): [number, number, number] {
  const halfWidth = definition.ground.width * 0.48;
  const halfDepth = definition.ground.depth * 0.48;
  const edgePaddingX = Math.max(4, draggedObject.asset.pixelWidth / 2);
  const edgePaddingZ = Math.max(4, draggedObject.asset.pixelDepth / 2);

  return [
    Math.min(
      halfWidth - edgePaddingX,
      Math.max(-halfWidth + edgePaddingX, snapScalar(position[0]))
    ),
    Math.max(0, snapScalar(position[1])),
    Math.min(
      halfDepth - edgePaddingZ,
      Math.max(-halfDepth + edgePaddingZ, snapScalar(position[2]))
    )
  ];
}

export function createStagePreview(
  container: HTMLElement,
  sceneDefinition: SceneDefinition,
  shot: ShotDefinition,
  assetInput: StagePreviewAssetInput,
  interactions: StagePreviewInteractions = {}
): StagePreviewHandle {
  const scene = new Scene();
  scene.background = new Color("#202532");
  scene.fog = null;

  const camera = new PerspectiveCamera(shot.camera.fov, 1, 0.1, 2000);
  const renderer = new WebGLRenderer({
    antialias: false,
    alpha: false
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = LinearToneMapping;
  renderer.toneMappingExposure = interactions.previewExposure ?? 1.35;
  renderer.setPixelRatio(Math.max(1, Math.min(2, window.devicePixelRatio)));
  renderer.shadowMap.enabled = shot.lighting.directional.castShadow;
  renderer.shadowMap.type = BasicShadowMap;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  renderer.domElement.style.imageRendering = "pixelated";
  container.appendChild(renderer.domElement);

  const controls = interactions.editorMode
    ? new OrbitControls(camera, renderer.domElement)
    : null;
  const transformControls = interactions.editorMode
    ? new TransformControls(camera, renderer.domElement)
    : null;
  const transformControlsHelper = transformControls
    ? transformControls.getHelper()
    : null;

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bokehPass = new BokehPass(scene, camera, {
    focus: camera.position.distanceTo(resolveFocusPosition(sceneDefinition, shot)),
    aperture: Math.max(0.00002, 0.0003 + shot.dof.blurStrength * 0.0018),
    maxblur: Math.min(0.02, 0.001 + shot.dof.blurStrength * 0.04)
  });
  composer.addPass(bokehPass);

  const ambientLight = new AmbientLight(0xffffff, 1);
  const directionalLight = new DirectionalLight(0xfff2d2, 1);
  directionalLight.shadow.mapSize.set(1024, 1024);
  directionalLight.shadow.camera.near = 1;
  directionalLight.shadow.camera.far = 320;
  directionalLight.shadow.camera.left = -120;
  directionalLight.shadow.camera.right = 120;
  directionalLight.shadow.camera.top = 120;
  directionalLight.shadow.camera.bottom = -120;
  scene.add(ambientLight);
  scene.add(directionalLight);

  const environmentGroup = new Group();
  const editorOverlayGroup = new Group();
  const stageGroup = new Group();
  scene.add(environmentGroup);
  scene.add(editorOverlayGroup);
  scene.add(stageGroup);

  const interactiveRoots = new Map<string, Group>();
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const dragPlane = new Plane(new Vector3(0, 1, 0), -sceneDefinition.ground.plateFloat);
  const dragPoint = new Vector3();
  let pressedPlacementId: string | null = null;
  let pressedRigTarget: "camera" | "light" | "camera-target" | null = null;
  let draggingPlacementId: string | null = null;
  let draggingRigTarget: "camera" | "light" | "camera-target" | null = null;
  let dragStartPosition: [number, number, number] | null = null;
  let dragStartClientY = 0;
  let pressClientX = 0;
  let pressClientY = 0;
  let lastLookClientX: number | null = null;
  let lastLookClientY: number | null = null;
  const dragThreshold = 6;
  let currentSceneDefinition = sceneDefinition;
  let currentShot = shot;
  let currentInteractions = interactions;
  let currentResolvedObjects = resolvePreviewObjects(sceneDefinition, assetInput);
  let loadGeneration = 0;
  let disposed = false;
  let lastReportedCameraKey = "";
  let cameraMarkerMesh: Mesh | null = null;
  let lightMarkerMesh: Mesh | null = null;
  let gizmoDragging = false;
  let pendingPlacementPosition:
    | { placementId: string; position: [number, number, number] }
    | null = null;
  let pendingPlacementRotation:
    | { placementId: string; rotationY: number }
    | null = null;
  let pendingRigPosition:
    | { target: "camera" | "light" | "camera-target"; position: [number, number, number] }
    | null = null;
  let transformDragStartPosition:
    | {
        kind: "placement" | "rig";
        id: string;
        position: [number, number, number];
      }
    | null = null;
  let transformDragStartRotation:
    | {
        placementId: string;
        rotationY: number;
      }
    | null = null;

  const getTransformAxis = () => {
    const axis = ((transformControls as unknown as { axis?: string | null }).axis ?? "").toUpperCase();
    if (axis.includes("X")) {
      return "x";
    }
    if (axis.includes("Y")) {
      return "y";
    }
    if (axis.includes("Z")) {
      return "z";
    }
    return null;
  };

  const quantizeMoveFromStart = (
    start: [number, number, number],
    raw: [number, number, number],
    axis: "x" | "y" | "z" | null
  ): [number, number, number] => {
    const next: [number, number, number] = [...start];
    if (axis === "x") {
      next[0] = start[0] + Math.round(raw[0] - start[0]);
    } else if (axis === "y") {
      next[1] = Math.max(0, start[1] + Math.round(raw[1] - start[1]));
    } else if (axis === "z") {
      next[2] = start[2] + Math.round(raw[2] - start[2]);
    } else {
      next[0] = start[0] + Math.round(raw[0] - start[0]);
      next[1] = Math.max(0, start[1] + Math.round(raw[1] - start[1]));
      next[2] = start[2] + Math.round(raw[2] - start[2]);
    }
    return [snapScalar(next[0]), snapScalar(next[1]), snapScalar(next[2])];
  };

  const quantizeRotationFromStart = (startRotationY: number, currentRotationY: number) => {
    const deltaDeg = MathUtils.radToDeg(currentRotationY) - startRotationY;
    const stepCount = Math.round(deltaDeg / 15);
    return startRotationY + stepCount * 15;
  };

  const emitCameraInfo = () => {
    if (!currentInteractions.onCameraInfoChange) {
      return;
    }

    const direction = new Vector3();
    camera.getWorldDirection(direction);
    const azimuth = Math.atan2(direction.x, direction.z) * (180 / Math.PI);
    const polar = Math.acos(
      Math.min(1, Math.max(-1, direction.y))
    ) * (180 / Math.PI);

    currentInteractions.onCameraInfoChange({
      azimuthDeg: roundToOneDecimal(azimuth),
      polarDeg: roundToOneDecimal(polar),
      distance: roundToOneDecimal(
        camera.position.distanceTo(controls ? controls.target : resolveFocusPosition(currentSceneDefinition, currentShot))
      )
    });
  };

  const emitCameraTransform = () => {
    if (!currentInteractions.editorMode || !currentInteractions.onCameraTransformChange) {
      return;
    }

    const position: [number, number, number] = [
      roundToOneDecimal(camera.position.x),
      roundToOneDecimal(camera.position.y),
      roundToOneDecimal(camera.position.z)
    ];
    const targetVector = controls ? controls.target : resolveFocusPosition(currentSceneDefinition, currentShot);
    const target: [number, number, number] = [
      roundToOneDecimal(targetVector.x),
      roundToOneDecimal(targetVector.y),
      roundToOneDecimal(targetVector.z)
    ];
    const nextKey = `${position.join(",")}|${target.join(",")}`;

    if (nextKey === lastReportedCameraKey) {
      return;
    }

    lastReportedCameraKey = nextKey;
    currentInteractions.onCameraTransformChange({ position, target });
  };

  const syncCameraMouseBindings = (shiftPressed: boolean) => {
    if (!controls) {
      return;
    }

    controls.mouseButtons.LEFT = shiftPressed ? MOUSE.PAN : MOUSE.ROTATE;
    controls.mouseButtons.MIDDLE = MOUSE.DOLLY;
    controls.mouseButtons.RIGHT = shiftPressed ? MOUSE.ROTATE : MOUSE.PAN;
  };

  const rotateVisiblePovFromPointer = (event: PointerEvent) => {
    if (!currentInteractions.editorMode || !currentInteractions.editorControlMode) {
      return false;
    }
    if (
      pressedPlacementId ||
      draggingPlacementId ||
      pressedRigTarget ||
      draggingRigTarget ||
      gizmoDragging
    ) {
      return false;
    }
    if (lastLookClientX === null || lastLookClientY === null) {
      lastLookClientX = event.clientX;
      lastLookClientY = event.clientY;
      return true;
    }

    const deltaX = event.clientX - lastLookClientX;
    const deltaY = event.clientY - lastLookClientY;
    lastLookClientX = event.clientX;
    lastLookClientY = event.clientY;

    if (Math.abs(deltaX) + Math.abs(deltaY) < 0.1) {
      return true;
    }

    const direction = new Vector3();
    camera.getWorldDirection(direction);
    const lookDistance = Math.max(
      24,
      camera.position.distanceTo(
        controls ? controls.target : resolveFocusPosition(currentSceneDefinition, currentShot)
      )
    );
    const sensitivity = 0.0042;
    const yaw = Math.atan2(direction.x, direction.z) - deltaX * sensitivity;
    const currentPitch = Math.asin(Math.max(-0.98, Math.min(0.98, direction.y)));
    const pitch = Math.max(
      MathUtils.degToRad(-68),
      Math.min(MathUtils.degToRad(68), currentPitch + deltaY * sensitivity)
    );
    const nextDirection = new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    ).normalize();
    const nextTarget = camera.position.clone().add(nextDirection.multiplyScalar(lookDistance));

    camera.lookAt(nextTarget);
    if (controls) {
      controls.target.copy(nextTarget);
      controls.update();
    }
    emitCameraInfo();
    emitCameraTransform();
    composer.render();
    return true;
  };

  if (controls) {
    controls.enableDamping = true;
    controls.enablePan = true;
    controls.enableRotate = true;
    controls.screenSpacePanning = false;
    controls.minDistance = 24;
    controls.maxDistance = 1200;
    controls.zoomSpeed = 1.15;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2.02;
    syncCameraMouseBindings(false);
    controls.addEventListener("change", emitCameraInfo);
    controls.addEventListener("end", emitCameraTransform);
  }

  if (transformControls) {
    transformControls.setSize(1.1);
    transformControls.setSpace("world");
    if (transformControlsHelper) {
      scene.add(transformControlsHelper);
    }

    transformControls.addEventListener("dragging-changed", (event) => {
      gizmoDragging = Boolean((event as { value?: boolean }).value);
      if (controls) {
        controls.enabled = !gizmoDragging;
      }

      if (gizmoDragging) {
        const attached = transformControls.object as Group | Mesh | null;
        if (attached?.userData?.placementId) {
          transformDragStartPosition = {
            kind: "placement",
            id: attached.userData.placementId as string,
            position: [
              snapScalar(attached.position.x),
              snapScalar(attached.position.y),
              snapScalar(attached.position.z)
            ]
          };
          transformDragStartRotation = {
            placementId: attached.userData.placementId as string,
            rotationY: Math.round(MathUtils.radToDeg(attached.rotation.y) / 15) * 15
          };
        } else if (attached?.userData?.rigTarget) {
          transformDragStartPosition = {
            kind: "rig",
            id: attached.userData.rigTarget as string,
            position: [
              snapScalar(attached.position.x),
              snapScalar(attached.position.y),
              snapScalar(attached.position.z)
            ]
          };
          transformDragStartRotation = null;
        } else {
          transformDragStartPosition = null;
          transformDragStartRotation = null;
        }
      }

      if (!gizmoDragging) {
        if (pendingPlacementPosition && currentInteractions.onDragPlacement) {
          currentInteractions.onDragPlacement(
            pendingPlacementPosition.placementId,
            pendingPlacementPosition.position
          );
        }
        if (pendingPlacementRotation && currentInteractions.onRotatePlacement) {
          currentInteractions.onRotatePlacement(
            pendingPlacementRotation.placementId,
            pendingPlacementRotation.rotationY
          );
        }
        if (pendingRigPosition && currentInteractions.onDragRigTarget) {
          currentInteractions.onDragRigTarget(
            pendingRigPosition.target,
            pendingRigPosition.position
          );
        }
        pendingPlacementPosition = null;
        pendingPlacementRotation = null;
        pendingRigPosition = null;
        transformDragStartPosition = null;
        transformDragStartRotation = null;
      }
    });

    transformControls.addEventListener("objectChange", () => {
      const attached = transformControls.object as Group | Mesh | null;
      if (!attached) {
        return;
      }

      const placementId = attached.userData?.placementId as string | undefined;
      if (placementId) {
        const draggedObject = currentResolvedObjects.find(
          ({ placement }) => placement.id === placementId
        );
        if (!draggedObject) {
          return;
        }

        if ((currentInteractions.transformMode ?? "move") === "rotate") {
          const snappedRotation = quantizeRotationFromStart(
            transformDragStartRotation?.placementId === placementId
              ? transformDragStartRotation.rotationY
              : Math.round(MathUtils.radToDeg(attached.rotation.y) / 15) * 15,
            attached.rotation.y
          );
          attached.rotation.y = MathUtils.degToRad(snappedRotation);
          pendingPlacementRotation = {
            placementId,
            rotationY: snappedRotation
          };
          return;
        }

        const nextPosition = clampPlacementPosition(
          currentSceneDefinition,
          draggedObject,
          quantizeMoveFromStart(
            transformDragStartPosition?.kind === "placement" &&
              transformDragStartPosition.id === placementId
              ? transformDragStartPosition.position
              : [
                  snapScalar(attached.position.x),
                  snapScalar(attached.position.y),
                  snapScalar(attached.position.z)
                ],
            [attached.position.x, attached.position.y, attached.position.z],
            getTransformAxis()
          )
        );
        attached.position.set(...nextPosition);
        pendingPlacementPosition = {
          placementId,
          position: nextPosition
        };
        return;
      }

      const rigTarget = attached.userData?.rigTarget as
        | "camera"
        | "light"
        | "camera-target"
        | undefined;

      if (!rigTarget) {
        return;
      }

      const nextPosition = quantizeMoveFromStart(
        transformDragStartPosition?.kind === "rig" &&
          transformDragStartPosition.id === rigTarget
          ? transformDragStartPosition.position
          : [
              snapScalar(attached.position.x),
              snapScalar(attached.position.y),
              snapScalar(attached.position.z)
            ],
        [attached.position.x, attached.position.y, attached.position.z],
        getTransformAxis()
      );
      attached.position.set(...nextPosition);
      pendingRigPosition = { target: rigTarget, position: nextPosition };

      if (rigTarget === "camera") {
        const delta = new Vector3(
          nextPosition[0] - currentShot.camera.position[0],
          nextPosition[1] - currentShot.camera.position[1],
          nextPosition[2] - currentShot.camera.position[2]
        );
        camera.position.set(...nextPosition);
        controls?.target.add(delta);
        emitCameraInfo();
      } else if (rigTarget === "light") {
        directionalLight.position.set(...nextPosition);
      }
    });
  }

  const setBackground = (definition: SceneDefinition) => {
    scene.background = new Color("#202532");
    if (!definition.environment.backgroundImage) {
      return;
    }

    textureLoader.load(
      definition.environment.backgroundImage,
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        applyNearestFiltering(texture);
        scene.background = texture;
      },
      undefined,
      () => {
        scene.background = new Color("#202532");
      }
    );
  };

  const syncTransformControl = () => {
    if (!transformControls) {
      return;
    }

    transformControls.detach();

    if (!currentInteractions.editorMode) {
      return;
    }

    const gizmoMode =
      currentInteractions.selectedRigTarget === "camera" ||
      currentInteractions.selectedRigTarget === "light"
        ? "translate"
        : (currentInteractions.transformMode ?? "move") === "rotate"
          ? "rotate"
          : "translate";

    transformControls.setMode(gizmoMode);
    transformControls.setSize(gizmoMode === "rotate" ? 0.56 : 1.02);
    transformControls.setTranslationSnap(null);
    transformControls.setRotationSnap(null);

    if (gizmoMode === "rotate") {
      transformControls.showX = false;
      transformControls.showY = true;
      transformControls.showZ = false;
      transformControls.showXY = false;
      transformControls.showYZ = false;
      transformControls.showXZ = false;
    } else {
      transformControls.showX = true;
      transformControls.showY = true;
      transformControls.showZ = true;
      transformControls.showXY = false;
      transformControls.showYZ = false;
      transformControls.showXZ = false;
    }

    if (currentInteractions.selectedRigTarget === "camera" && cameraMarkerMesh) {
      transformControls.attach(cameraMarkerMesh);
      return;
    }

    if (currentInteractions.selectedRigTarget === "light" && lightMarkerMesh) {
      transformControls.attach(lightMarkerMesh);
      return;
    }

    if (currentInteractions.selectedPlacementId) {
      const placementRoot = interactiveRoots.get(currentInteractions.selectedPlacementId);
      if (placementRoot) {
        transformControls.attach(placementRoot);
      }
    }
  };

  const rebuildEditorOverlays = (
    definition: SceneDefinition,
    activeShot: ShotDefinition,
    mode: boolean
  ) => {
    clearGroup(editorOverlayGroup);
    cameraMarkerMesh = null;
    lightMarkerMesh = null;
    if (!mode) {
      syncTransformControl();
      return;
    }

    const grid = new GridHelper(
      Math.max(definition.ground.width, definition.ground.depth),
      Math.max(
        12,
        Math.round(
          Math.max(definition.ground.width, definition.ground.depth) / 8
        )
      ),
      0x8e7a59,
      0x42362b
    );
    grid.position.y = definition.ground.baseY + 0.12;
    const material = grid.material as LineBasicMaterial;
    material.transparent = true;
    material.opacity = 0.42;
    editorOverlayGroup.add(grid);

    cameraMarkerMesh = null;

    const lightMarker = new Mesh(
      new BoxGeometry(6, 6, 6),
      new MeshStandardMaterial({
        color: new Color("#f7df9f"),
        emissive: new Color("#5a4616"),
        roughness: 0.4,
        metalness: 0
      })
    );
    lightMarker.position.fromArray(activeShot.lighting.directional.position);
    lightMarker.userData.rigTarget = "light";
    editorOverlayGroup.add(lightMarker);
    lightMarkerMesh = lightMarker;

    const lightAxes = new AxesHelper(10);
    lightAxes.position.copy(lightMarker.position);
    editorOverlayGroup.add(lightAxes);
    syncTransformControl();
  };

  const syncCamera = (definition: SceneDefinition, activeShot: ShotDefinition, resetCamera: boolean) => {
    const target = snapVector(new Vector3(...activeShot.camera.target));
    if (!controls || resetCamera) {
      camera.position.copy(snapVector(new Vector3(...activeShot.camera.position)));
      camera.lookAt(target);
      if (controls) {
        controls.target.copy(target);
        controls.update();
      }
    }
    camera.fov = activeShot.camera.fov;
    camera.updateProjectionMatrix();
  };

  const syncLighting = (activeShot: ShotDefinition, mode: boolean) => {
    ambientLight.intensity = activeShot.lighting.ambient.intensity + (mode ? 0.42 : 0);
    directionalLight.intensity =
      activeShot.lighting.directional.intensity + (mode ? 0.32 : 0);
    directionalLight.position.fromArray(activeShot.lighting.directional.position);
    directionalLight.castShadow = activeShot.lighting.directional.castShadow;
    renderer.shadowMap.enabled = activeShot.lighting.directional.castShadow;
  };

  const syncDof = (definition: SceneDefinition, activeShot: ShotDefinition) => {
    const focusPosition = resolveFocusPosition(definition, activeShot);
    const uniforms = bokehPass.uniforms as {
      focus: { value: number };
      aperture: { value: number };
      maxblur: { value: number };
    };
    bokehPass.enabled = activeShot.dof.enabled;
    uniforms.focus.value = camera.position.distanceTo(focusPosition);
    uniforms.aperture.value = Math.max(
      0.00002,
      0.0003 + activeShot.dof.blurStrength * 0.0018
    );
    uniforms.maxblur.value = Math.min(
      0.02,
      0.001 + activeShot.dof.blurStrength * 0.04
    );
  };

  const loadResolvedObjects = (resolvedObjects: ResolvedSceneObject[]) => {
    clearGroup(stageGroup);
    interactiveRoots.clear();
    stageGroup.position.y = currentSceneDefinition.ground.plateFloat;
    const generation = ++loadGeneration;

    void Promise.all(
      resolvedObjects.map(async (resolvedObject) => {
        const { placement, asset } = resolvedObject;

        if (placement.visible === false) {
          return;
        }

        try {
          const instance = await assetLoaders.loadAssetInstance(asset);
          if (disposed || generation !== loadGeneration) {
            return;
          }

          instance.position.set(
            snapScalar(placement.position[0]),
            snapScalar(placement.position[1]),
            snapScalar(placement.position[2])
          );
          instance.rotation.y = MathUtils.degToRad(placement.rotationY ?? 0);
          instance.userData.placementId = placement.id;
          instance.userData.assetWidth = asset.pixelWidth;
          instance.userData.assetDepth = asset.pixelDepth;
          applyMaterialPresetToPreviewObject(
            instance,
            placement.materialPreset ?? "default"
          );
          attachSelectionMarker(instance, asset);
          interactiveRoots.set(placement.id, instance);
          applySelectionState(
            instance,
            placement.id === currentInteractions.selectedPlacementId
          );
          stageGroup.add(instance);
          syncTransformControl();
        } catch {
          if (disposed || generation !== loadGeneration) {
            return;
          }

          const fallback = createFallbackPlate(asset, placement);
          fallback.rotation.y = MathUtils.degToRad(placement.rotationY ?? 0);
          fallback.userData.placementId = placement.id;
          fallback.userData.assetWidth = asset.pixelWidth;
          fallback.userData.assetDepth = asset.pixelDepth;
          attachSelectionMarker(fallback, asset);
          interactiveRoots.set(placement.id, fallback);
          applySelectionState(
            fallback,
            placement.id === currentInteractions.selectedPlacementId
          );
          stageGroup.add(fallback);
          syncTransformControl();
        }
      })
    ).then(() => {
      if (!disposed && generation === loadGeneration) {
        syncTransformControl();
        composer.render();
      }
    });
  };

  const applyState = (
    nextSceneDefinition: SceneDefinition,
    nextShot: ShotDefinition,
    nextAssetInput: StagePreviewAssetInput,
    nextInteractions: StagePreviewInteractions = currentInteractions,
    options: {
      resetCamera?: boolean;
    } = {}
  ) => {
    currentSceneDefinition = nextSceneDefinition;
    currentShot = nextShot;
    currentInteractions = nextInteractions;
    currentResolvedObjects = resolvePreviewObjects(nextSceneDefinition, nextAssetInput);
    dragPlane.constant = -nextSceneDefinition.ground.plateFloat;
    renderer.toneMappingExposure = nextInteractions.previewExposure ?? 1.35;
    setBackground(nextSceneDefinition);
    clearGroup(environmentGroup);
    addBackdrop(environmentGroup, nextSceneDefinition);
    addGround(environmentGroup, nextSceneDefinition);
    rebuildEditorOverlays(nextSceneDefinition, nextShot, !!nextInteractions.editorMode);
    syncCamera(nextSceneDefinition, nextShot, !!options.resetCamera);
    syncLighting(nextShot, !!nextInteractions.editorMode);
    syncDof(nextSceneDefinition, nextShot);
    loadResolvedObjects(currentResolvedObjects);
    syncTransformControl();
    emitCameraInfo();
  };

  const updatePointer = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  };

  const updateRaycasterFromCenter = () => {
    pointer.set(0, 0);
    raycaster.setFromCamera(pointer, camera);
  };

  const selectPlacement = (placementId: string) => {
    currentInteractions.onSelectPlacement?.(placementId);
    for (const [id, root] of interactiveRoots) {
      applySelectionState(root, id === placementId);
    }
    composer.render();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (gizmoDragging) {
      return;
    }
    updatePointer(event);
    if (event.shiftKey) {
      syncCameraMouseBindings(true);
      return;
    }
    if (currentInteractions.editorControlMode !== "object") {
      return;
    }
    updateRaycasterFromCenter();
    const intersections = raycaster.intersectObjects(
      [...interactiveRoots.values(), ...editorOverlayGroup.children],
      true
    );
    const root = pickPlacementRoot(intersections);
    if (root?.userData.placementId) {
      pressedPlacementId = root.userData.placementId as string;
      pressClientX = event.clientX;
      pressClientY = event.clientY;
      const draggedObject = currentResolvedObjects.find(
        ({ placement }) => placement.id === pressedPlacementId
      );
      dragStartPosition = draggedObject
        ? ([...draggedObject.placement.position] as [number, number, number])
        : null;
      dragStartClientY = event.clientY;
      if (controls) {
        controls.enabled = false;
      }
      selectPlacement(pressedPlacementId);
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
    if (
      !currentInteractions.selectedRigTarget &&
      currentInteractions.editorMode &&
      currentInteractions.selectedPlacementId &&
      currentInteractions.onDragPlacement
    ) {
      pressedPlacementId = currentInteractions.selectedPlacementId;
      pressClientX = event.clientX;
      pressClientY = event.clientY;
      const draggedObject = currentResolvedObjects.find(
        ({ placement }) => placement.id === pressedPlacementId
      );
      dragStartPosition = draggedObject
        ? ([...draggedObject.placement.position] as [number, number, number])
        : null;
      dragStartClientY = event.clientY;
      if (controls) {
        controls.enabled = false;
      }
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }

    const rigTarget = pickRigTarget(intersections);
    if (rigTarget) {
      pressedRigTarget = rigTarget;
      pressClientX = event.clientX;
      pressClientY = event.clientY;
      dragStartPosition =
        rigTarget === "camera"
          ? ([...currentShot.camera.position] as [number, number, number])
          : rigTarget === "light"
            ? ([...currentShot.lighting.directional.position] as [number, number, number])
            : ([...currentShot.camera.target] as [number, number, number]);
      dragStartClientY = event.clientY;
      if (controls) {
        controls.enabled = false;
      }
      currentInteractions.onSelectRigTarget?.(rigTarget);
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (gizmoDragging) {
      return;
    }

    if (
      !pressedPlacementId &&
      !draggingPlacementId &&
      !pressedRigTarget &&
      !draggingRigTarget &&
      rotateVisiblePovFromPointer(event)
    ) {
      return;
    }

    if (
      (!pressedPlacementId && !draggingPlacementId && !pressedRigTarget && !draggingRigTarget) ||
      (!currentInteractions.onDragPlacement && !currentInteractions.onDragRigTarget)
    ) {
      return;
    }

    if (!draggingPlacementId && pressedPlacementId) {
      const distance = Math.hypot(event.clientX - pressClientX, event.clientY - pressClientY);
      if (distance < dragThreshold) {
        return;
      }

      draggingPlacementId = pressedPlacementId;
      currentInteractions.onBeginDragPlacement?.(draggingPlacementId);
    }

    if (!draggingRigTarget && pressedRigTarget) {
      const distance = Math.hypot(event.clientX - pressClientX, event.clientY - pressClientY);
      if (distance < dragThreshold) {
        return;
      }

      draggingRigTarget = pressedRigTarget;
    }

    updatePointer(event);
    if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      return;
    }

    if (draggingPlacementId && currentInteractions.onDragPlacement) {
      const draggedObject = currentResolvedObjects.find(
        ({ placement }) => placement.id === draggingPlacementId
      );
      if (!draggedObject) {
        return;
      }

      const startPosition = dragStartPosition ?? draggedObject.placement.position;
      const freePosition: [number, number, number] = [
        dragPoint.x,
        draggedObject.placement.position[1],
        dragPoint.z
      ];
      const dragAxis = currentInteractions.dragAxis ?? "free";
      let nextPosition = clampPlacementPosition(
        currentSceneDefinition,
        draggedObject,
        freePosition
      );

      if (dragAxis === "x") {
        nextPosition = clampPlacementPosition(currentSceneDefinition, draggedObject, [
          dragPoint.x,
          startPosition[1],
          startPosition[2]
        ]);
      } else if (dragAxis === "z") {
        nextPosition = clampPlacementPosition(currentSceneDefinition, draggedObject, [
          startPosition[0],
          startPosition[1],
          dragPoint.z
        ]);
      } else if (dragAxis === "y") {
        const deltaY = snapScalar((dragStartClientY - event.clientY) / 6);
        nextPosition = clampPlacementPosition(currentSceneDefinition, draggedObject, [
          startPosition[0],
          Math.max(0, snapScalar(startPosition[1] + deltaY)),
          startPosition[2]
        ]);
      }

      currentInteractions.onDragPlacement(draggingPlacementId, nextPosition);
      return;
    }

    if (draggingRigTarget && currentInteractions.onDragRigTarget && dragStartPosition) {
      const dragAxis = currentInteractions.dragAxis ?? "free";
      const freePosition: [number, number, number] = [
        snapScalar(dragPoint.x),
        dragStartPosition[1],
        snapScalar(dragPoint.z)
      ];
      let nextPosition = freePosition;

      if (dragAxis === "x") {
        nextPosition = [snapScalar(dragPoint.x), dragStartPosition[1], dragStartPosition[2]];
      } else if (dragAxis === "z") {
        nextPosition = [dragStartPosition[0], dragStartPosition[1], snapScalar(dragPoint.z)];
      } else if (dragAxis === "y") {
        const deltaY = snapScalar((dragStartClientY - event.clientY) / 6);
        nextPosition = [
          dragStartPosition[0],
          Math.max(0, snapScalar(dragStartPosition[1] + deltaY)),
          dragStartPosition[2]
        ];
      }

      currentInteractions.onDragRigTarget(draggingRigTarget, nextPosition);
    }
  };

  const stopDragging = (event?: PointerEvent) => {
    if (event && renderer.domElement.hasPointerCapture(event.pointerId)) {
      renderer.domElement.releasePointerCapture(event.pointerId);
    }
    pressedPlacementId = null;
    pressedRigTarget = null;
    draggingPlacementId = null;
    draggingRigTarget = null;
    dragStartPosition = null;
    lastLookClientX = null;
    lastLookClientY = null;
    if (controls) {
      controls.enabled = true;
    }
    syncCameraMouseBindings(false);
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", stopDragging);
  renderer.domElement.addEventListener("pointerleave", stopDragging);
  renderer.domElement.addEventListener("pointercancel", stopDragging);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Shift") {
      syncCameraMouseBindings(true);
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Shift") {
      syncCameraMouseBindings(false);
    }
  };

  const onWindowBlur = () => {
    syncCameraMouseBindings(false);
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onWindowBlur);

  let animationFrameId = 0;

  const renderFrame = () => {
    controls?.update();
    composer.render();
    animationFrameId = window.requestAnimationFrame(renderFrame);
  };

  const resize = (width: number, height: number) => {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    composer.render();
  };

  const updatePreview = (
    nextSceneDefinition: SceneDefinition,
    nextShot: ShotDefinition,
    nextAssetInput: StagePreviewAssetInput,
    nextInteractions: StagePreviewInteractions = currentInteractions,
    options: {
      resetCamera?: boolean;
    } = {}
  ) => {
    applyState(
      nextSceneDefinition,
      nextShot,
      nextAssetInput,
      nextInteractions,
      options
    );
  };

  renderFrame();
  applyState(sceneDefinition, shot, assetInput, interactions, {
    resetCamera: true
  });

  return {
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(animationFrameId);
      controls?.removeEventListener("change", emitCameraInfo);
      controls?.removeEventListener("end", emitCameraTransform);
      controls?.dispose();
      transformControls?.detach();
      transformControls?.dispose();
      if (transformControlsHelper) {
        scene.remove(transformControlsHelper);
      }
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", stopDragging);
      renderer.domElement.removeEventListener("pointerleave", stopDragging);
      renderer.domElement.removeEventListener("pointercancel", stopDragging);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
    resize,
    update: updatePreview
  };
}

export default createStagePreview;
