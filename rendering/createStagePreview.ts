import {
  AmbientLight,
  AxesHelper,
  BasicShadowMap,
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
  Plane,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  DoubleSide,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import {
  createAssetRegistry,
  resolveAssetMetadata
} from "../runtime/assets/assetRegistry";
import { loadAssetInstance } from "../runtime/assets/loadAssetModel";
import type { ResolvedSceneObject } from "../runtime/scene/resolveSceneRuntime";
import type {
  AssetMetadata,
  SceneDefinition,
  ShotDefinition
} from "../runtime/scene/types";

const textureLoader = new TextureLoader();

interface StagePreviewHandle {
  dispose: () => void;
  resize: (width: number, height: number) => void;
}

interface StagePreviewInteractions {
  selectedPlacementId?: string;
  onSelectPlacement?: (placementId: string) => void;
  onDragPlacement?: (placementId: string, position: [number, number, number]) => void;
  onBeginDragPlacement?: (placementId: string) => void;
  dragAxis?: "free" | "x" | "y" | "z";
  previewExposure?: number;
  editorMode?: boolean;
  onCameraInfoChange?: (info: {
    azimuthDeg: number;
    polarDeg: number;
    distance: number;
  }) => void;
}

type StagePreviewAssetInput = ResolvedSceneObject[] | AssetMetadata[];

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
  const marker = new Mesh(
    new PlaneGeometry(asset.pixelWidth + 6, Math.max(10, asset.pixelDepth + 8)),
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
      Math.round(Math.max(asset.pixelWidth, asset.pixelHeight, asset.pixelDepth) * 0.42)
    )
  );
  axes.name = "selection-axes";
  axes.position.set(0, Math.max(2, Math.round(asset.pixelHeight * 0.55)), 0);
  axes.visible = false;
  object.add(axes);
}

function applySelectionState(object: Group, selected: boolean) {
  const highlight: ColorRepresentation = "#ffd36b";

  object.traverse((child) => {
    if (child instanceof Mesh) {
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

function addBackdrop(scene: Scene, definition: SceneDefinition) {
  const backdrop = new Mesh(
    new PlaneGeometry(definition.ground.width * 1.2, definition.ground.width * 0.72),
    new MeshStandardMaterial({
      color: new Color("#3b4559"),
      roughness: 1
    })
  );

  backdrop.position.set(0, definition.ground.width * 0.22, -definition.ground.depth * 0.38);
  scene.add(backdrop);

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

function addGround(scene: Scene, definition: SceneDefinition) {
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

  if (sceneDefinition.environment.backgroundImage) {
    textureLoader.load(
      sceneDefinition.environment.backgroundImage,
      (texture) => {
        texture.colorSpace = SRGBColorSpace;
        scene.background = texture;
      },
      undefined,
      () => {
        scene.background = new Color("#202532");
      }
    );
  }

  const camera = new PerspectiveCamera(
    shot.camera.fov,
    1,
    0.1,
    2000
  );
  camera.position.copy(snapVector(new Vector3(...shot.camera.position)));
  camera.lookAt(snapVector(new Vector3(...shot.camera.target)));

  const renderer = new WebGLRenderer({
    antialias: false,
    alpha: false
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = LinearToneMapping;
  renderer.toneMappingExposure = interactions.previewExposure ?? 1.35;
  renderer.setPixelRatio(Math.max(1, Math.floor(window.devicePixelRatio)));
  renderer.shadowMap.enabled = shot.lighting.directional.castShadow;
  renderer.shadowMap.type = BasicShadowMap;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  renderer.domElement.style.imageRendering = "pixelated";
  container.appendChild(renderer.domElement);

  const focusPosition = resolveFocusPosition(sceneDefinition, shot);

  const controls = interactions.editorMode
    ? new OrbitControls(camera, renderer.domElement)
    : null;

  const emitCameraInfo = () => {
    if (!interactions.onCameraInfoChange) {
      return;
    }

    const direction = new Vector3();
    camera.getWorldDirection(direction);
    const azimuth = Math.atan2(direction.x, direction.z) * (180 / Math.PI);
    const polar = Math.acos(
      Math.min(1, Math.max(-1, direction.y))
    ) * (180 / Math.PI);

    interactions.onCameraInfoChange({
      azimuthDeg: roundToOneDecimal(azimuth),
      polarDeg: roundToOneDecimal(polar),
      distance: roundToOneDecimal(
        camera.position.distanceTo(controls ? controls.target : focusPosition)
      )
    });
  };

  if (controls) {
    controls.enableDamping = true;
    controls.enablePan = true;
    controls.enableRotate = true;
    controls.screenSpacePanning = false;
    controls.target.copy(snapVector(new Vector3(...shot.camera.target)));
    controls.minDistance = 24;
    controls.maxDistance = 420;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2.02;
    controls.mouseButtons.LEFT = MOUSE.ROTATE;
    controls.mouseButtons.MIDDLE = MOUSE.DOLLY;
    controls.mouseButtons.RIGHT = MOUSE.PAN;
    controls.addEventListener("change", emitCameraInfo);
    controls.update();
  }

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const cameraDistanceToFocus = camera.position.distanceTo(focusPosition);
  const bokehPass = new BokehPass(scene, camera, {
    focus: focusPosition.distanceTo(camera.position),
    aperture: Math.max(0.00002, 0.0003 + shot.dof.blurStrength * 0.0018),
    maxblur: Math.min(0.02, 0.001 + shot.dof.blurStrength * 0.04)
  });
  bokehPass.enabled = shot.dof.enabled;
  composer.addPass(bokehPass);

  const ambientLight = new AmbientLight(0xffffff, shot.lighting.ambient.intensity);
  if (interactions.editorMode) {
    ambientLight.intensity += 0.42;
  }
  scene.add(ambientLight);

  const directionalLight = new DirectionalLight(
    0xfff2d2,
    shot.lighting.directional.intensity
  );
  if (interactions.editorMode) {
    directionalLight.intensity += 0.32;
  }
  directionalLight.position.fromArray(shot.lighting.directional.position);
  directionalLight.castShadow = shot.lighting.directional.castShadow;
  directionalLight.shadow.mapSize.set(1024, 1024);
  directionalLight.shadow.camera.near = 1;
  directionalLight.shadow.camera.far = 320;
  directionalLight.shadow.camera.left = -120;
  directionalLight.shadow.camera.right = 120;
  directionalLight.shadow.camera.top = 120;
  directionalLight.shadow.camera.bottom = -120;
  scene.add(directionalLight);

  addBackdrop(scene, sceneDefinition);
  addGround(scene, sceneDefinition);

  if (interactions.editorMode) {
    const grid = new GridHelper(
      Math.max(sceneDefinition.ground.width, sceneDefinition.ground.depth),
      Math.max(
        12,
        Math.round(
          Math.max(sceneDefinition.ground.width, sceneDefinition.ground.depth) / 8
        )
      ),
      0x8e7a59,
      0x42362b
    );
    grid.position.y = sceneDefinition.ground.baseY + 0.12;
    const material = grid.material as LineBasicMaterial;
    material.transparent = true;
    material.opacity = 0.42;
    scene.add(grid);
  }

  const stageGroup = new Group();
  stageGroup.position.y = sceneDefinition.ground.plateFloat;
  scene.add(stageGroup);

  const resolvedObjects = resolvePreviewObjects(sceneDefinition, assetInput);
  const interactiveRoots = new Map<string, Group>();
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const dragPlane = new Plane(new Vector3(0, 1, 0), -sceneDefinition.ground.plateFloat);
  const dragPoint = new Vector3();
  let pressedPlacementId: string | null = null;
  let draggingPlacementId: string | null = null;
  let dragStartPosition: [number, number, number] | null = null;
  let dragStartClientY = 0;
  let pressClientX = 0;
  let pressClientY = 0;
  const dragThreshold = 6;

  let disposed = false;

  const assetLoads = resolvedObjects.map(async (resolvedObject) => {
    const { placement, asset } = resolvedObject;

    if (placement.visible === false) {
      return;
    }

    try {
      const instance = await loadAssetInstance(asset);
      if (disposed) {
        return;
      }

      instance.position.set(
        snapScalar(placement.position[0]),
        snapScalar(placement.position[1]),
        snapScalar(placement.position[2])
      );
      instance.userData.placementId = placement.id;
      instance.userData.assetWidth = asset.pixelWidth;
      instance.userData.assetDepth = asset.pixelDepth;
      attachSelectionMarker(instance, asset);
      interactiveRoots.set(placement.id, instance);
      applySelectionState(
        instance,
        placement.id === interactions.selectedPlacementId
      );
      stageGroup.add(instance);
    } catch {
      if (disposed) {
        return;
      }

      const fallback = createFallbackPlate(asset, placement);
      fallback.userData.placementId = placement.id;
      fallback.userData.assetWidth = asset.pixelWidth;
      fallback.userData.assetDepth = asset.pixelDepth;
      attachSelectionMarker(fallback, asset);
      interactiveRoots.set(placement.id, fallback);
      applySelectionState(
        fallback,
        placement.id === interactions.selectedPlacementId
      );
      stageGroup.add(fallback);
    }
  });

  const updatePointer = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  };

  const selectPlacement = (placementId: string) => {
    interactions.onSelectPlacement?.(placementId);
    for (const [id, root] of interactiveRoots) {
      applySelectionState(root, id === placementId);
    }
    composer.render();
  };

  const onPointerDown = (event: PointerEvent) => {
    updatePointer(event);
    const intersections = raycaster.intersectObjects(
      [...interactiveRoots.values()],
      true
    );
    const root = findPlacementRoot(
      (intersections[0]?.object as Mesh | LineSegments | Group | undefined) ?? null
    );

    if (!root?.userData.placementId) {
      return;
    }

    pressedPlacementId = root.userData.placementId as string;
    pressClientX = event.clientX;
    pressClientY = event.clientY;
    const draggedObject = resolvedObjects.find(
      ({ placement }) => placement.id === pressedPlacementId
    );
    dragStartPosition = draggedObject
      ? [...draggedObject.placement.position] as [number, number, number]
      : null;
    dragStartClientY = event.clientY;
    if (controls) {
      controls.enabled = false;
    }
    selectPlacement(pressedPlacementId);
    renderer.domElement.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if ((!pressedPlacementId && !draggingPlacementId) || !interactions.onDragPlacement) {
      return;
    }

    if (!draggingPlacementId && pressedPlacementId) {
      const distance = Math.hypot(event.clientX - pressClientX, event.clientY - pressClientY);
      if (distance < dragThreshold) {
        return;
      }

      draggingPlacementId = pressedPlacementId;
      interactions.onBeginDragPlacement?.(draggingPlacementId);
    }

    if (!draggingPlacementId) {
      return;
    }

    const draggedObject = resolvedObjects.find(
      ({ placement }) => placement.id === draggingPlacementId
    );
    if (!draggedObject) {
      return;
    }

    updatePointer(event);
    if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      return;
    }

    const halfWidth = sceneDefinition.ground.width * 0.48;
    const halfDepth = sceneDefinition.ground.depth * 0.48;
    const edgePaddingX = Math.max(4, draggedObject.asset.pixelWidth / 2);
    const edgePaddingZ = Math.max(4, draggedObject.asset.pixelDepth / 2);
    const freeX = Math.min(
      halfWidth - edgePaddingX,
      Math.max(-halfWidth + edgePaddingX, snapScalar(dragPoint.x))
    );
    const freeZ = Math.min(
      halfDepth - edgePaddingZ,
      Math.max(-halfDepth + edgePaddingZ, snapScalar(dragPoint.z))
    );
    const startPosition =
      dragStartPosition ?? draggedObject.placement.position;
    const dragAxis = interactions.dragAxis ?? "free";
    let nextPosition: [number, number, number] = [
      freeX,
      draggedObject.placement.position[1],
      freeZ
    ];

    if (dragAxis === "x") {
      nextPosition = [freeX, startPosition[1], startPosition[2]];
    } else if (dragAxis === "z") {
      nextPosition = [startPosition[0], startPosition[1], freeZ];
    } else if (dragAxis === "y") {
      const deltaY = snapScalar((dragStartClientY - event.clientY) / 6);
      nextPosition = [
        startPosition[0],
        Math.max(0, snapScalar(startPosition[1] + deltaY)),
        startPosition[2]
      ];
    }

    interactions.onDragPlacement(draggingPlacementId, nextPosition);
  };

  const stopDragging = (event?: PointerEvent) => {
    if (event && renderer.domElement.hasPointerCapture(event.pointerId)) {
      renderer.domElement.releasePointerCapture(event.pointerId);
    }
    pressedPlacementId = null;
    draggingPlacementId = null;
    dragStartPosition = null;
    if (controls) {
      controls.enabled = true;
    }
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", stopDragging);
  renderer.domElement.addEventListener("pointerleave", stopDragging);
  renderer.domElement.addEventListener("pointercancel", stopDragging);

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

  renderFrame();
  emitCameraInfo();
  void Promise.all(assetLoads).then(() => {
    if (!disposed) {
      composer.render();
    }
  });

  return {
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(animationFrameId);
      controls?.removeEventListener("change", emitCameraInfo);
      controls?.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", stopDragging);
      renderer.domElement.removeEventListener("pointerleave", stopDragging);
      renderer.domElement.removeEventListener("pointercancel", stopDragging);
      composer.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
    },
    resize
  };
}
