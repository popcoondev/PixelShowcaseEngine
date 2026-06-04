import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent
} from "react";
import { StagePreview } from "../ui/StagePreview";
import * as sampleSceneModule from "../runtime/scene/loadSampleScene";
import {
  resolveSceneRuntime,
  resolveShotSelection
} from "../runtime/scene/resolveSceneRuntime";
import type {
  AssetMetadata,
  AssetType,
  Layer,
  MaterialPreset,
  SceneObjectPlacement,
  ShotDefinition
} from "../runtime/scene/types";

interface EditorSnapshot {
  sceneState: typeof loadSampleSceneForPath extends (...args: never[]) => infer T ? T : never;
  assetLibrary: AssetMetadata[];
  placements: SceneObjectPlacement[];
  shots: Record<string, ShotDefinition>;
  selectedPlacementId: string;
}

interface EditorDraft extends EditorSnapshot {
  savedAt: string;
}

const loadSampleSceneForPath =
  "loadSampleSceneForPath" in sampleSceneModule &&
  typeof sampleSceneModule.loadSampleSceneForPath === "function"
    ? sampleSceneModule.loadSampleSceneForPath
    : (() => {
        throw new Error("loadSampleSceneForPath export が見つかりません");
      });

const loadAssetLibrary =
  "loadAssetLibrary" in sampleSceneModule &&
  typeof sampleSceneModule.loadAssetLibrary === "function"
    ? sampleSceneModule.loadAssetLibrary
    : (() => {
        throw new Error("loadAssetLibrary export が見つかりません");
      });

const EDITOR_DRAFT_KEY = "pixel-showcase-engine/editor-draft";
const MOBILE_EDITOR_MEDIA_QUERY =
  "(max-width: 760px)";

function movePlacement(
  placements: SceneObjectPlacement[],
  selectedPlacementId: string,
  axis: 0 | 1 | 2,
  delta: number
): SceneObjectPlacement[] {
  return placements.map((placement) => {
    if (placement.id !== selectedPlacementId) {
      return placement;
    }

    const nextPosition = [...placement.position] as [number, number, number];
    nextPosition[axis] += delta;

    return {
      ...placement,
      position: nextPosition
    };
  });
}

function setPlacementPosition(
  placements: SceneObjectPlacement[],
  placementId: string,
  position: [number, number, number]
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.id === placementId
      ? {
          ...placement,
          position
        }
      : placement
  );
}

function updatePlacementRotation(
  placements: SceneObjectPlacement[],
  placementId: string,
  rotationY: number
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.id === placementId
      ? {
          ...placement,
          rotationY
        }
      : placement
  );
}

function roundShotValue(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampTargetY(value: number): number {
  return Math.max(2, roundShotValue(value));
}

function clampFocusY(value: number): number {
  return Math.max(0, roundShotValue(value));
}

function normalizeAssetId(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/u, "")
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "") || "imported_asset";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Failed to read file as data URL"));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("Failed to read file as data URL"));
    };
    reader.readAsDataURL(file);
  });
}

function inferLayerFromAssetType(type: AssetMetadata["type"]): Layer {
  if (type === "foreground") {
    return "foreground";
  }
  if (type === "background") {
    return "background";
  }
  if (type === "ground") {
    return "ground";
  }
  if (type === "ui") {
    return "ui";
  }
  if (type === "fx") {
    return "fx";
  }

  return "main";
}

function createPlacementId(assetId: string, placements: SceneObjectPlacement[]): string {
  let index = 1;
  let nextId = `${assetId}_${index}`;

  while (placements.some((placement) => placement.id === nextId)) {
    index += 1;
    nextId = `${assetId}_${index}`;
  }

  return nextId;
}

function createPlacementForAsset(
  asset: AssetMetadata,
  placements: SceneObjectPlacement[]
): SceneObjectPlacement {
  const mainCount = placements.filter((placement) => placement.layer === "main").length;
  const foregroundCount = placements.filter(
    (placement) => placement.layer === "foreground"
  ).length;
  const layer = inferLayerFromAssetType(asset.type);

  if (layer === "foreground") {
    return {
      id: createPlacementId(asset.assetId, placements),
      asset: asset.assetId,
      position: [foregroundCount * 18 - 18, 2, 16 + foregroundCount * 2],
      orientation: "stage-front",
      rotationY: 0,
      layer,
      visible: true
    };
  }

  return {
    id: createPlacementId(asset.assetId, placements),
    asset: asset.assetId,
    position: mainCount === 0 ? [0, 2, 0] : [mainCount * 18 - 9, 2, 0],
    rotationY: 0,
    orientation: "stage-front",
    layer,
    visible: true
  };
}

function updateAssetMetadataInLibrary(
  assets: AssetMetadata[],
  assetId: string,
  updater: (asset: AssetMetadata) => AssetMetadata
): AssetMetadata[] {
  return assets.map((asset) => (asset.assetId === assetId ? updater(asset) : asset));
}

function updatePlacementLayer(
  placements: SceneObjectPlacement[],
  placementId: string,
  layer: Layer
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.id === placementId
      ? {
          ...placement,
          layer
        }
      : placement
  );
}

function updatePlacementVisibility(
  placements: SceneObjectPlacement[],
  placementId: string,
  visible: boolean
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.id === placementId
      ? {
          ...placement,
          visible
        }
      : placement
  );
}

function updatePlacementMaterialPreset(
  placements: SceneObjectPlacement[],
  placementId: string,
  materialPreset: MaterialPreset
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.id === placementId
      ? {
          ...placement,
          materialPreset
        }
      : placement
  );
}

function updateLayerVisibility(
  placements: SceneObjectPlacement[],
  layer: Layer,
  visible: boolean
): SceneObjectPlacement[] {
  return placements.map((placement) =>
    placement.layer === layer
      ? {
          ...placement,
          visible
        }
      : placement
  );
}

function cloneSnapshot<T>(value: T): T {
  return structuredClone(value);
}

export function EditorApp() {
  const scene = useMemo(() => loadSampleSceneForPath(window.location.pathname), []);
  const [sceneState, setSceneState] = useState(scene);
  const [assetLibrary, setAssetLibrary] = useState(() => loadAssetLibrary());
  const [placements, setPlacements] = useState(scene.objects);
  const [shots, setShots] = useState(scene.shots);
  const [leftPanelOpen, setLeftPanelOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [isMobileEditor, setIsMobileEditor] = useState(() =>
    window.matchMedia(MOBILE_EDITOR_MEDIA_QUERY).matches
  );
  const [isCompactDesktop, setIsCompactDesktop] = useState(false);
  const [activeInspector, setActiveInspector] = useState<
    "object" | "camera" | "light" | "look" | "stage" | "export"
  >("object");
  const [showInspectorDetails, setShowInspectorDetails] = useState(false);
  const [isStageDragOver, setIsStageDragOver] = useState(false);
  const [cameraInfo, setCameraInfo] = useState({
    azimuthDeg: 0,
    polarDeg: 0,
    distance: 0
  });
  const [dragAxis, setDragAxis] = useState<"free" | "x" | "y" | "z">("free");
  const [transformMode, setTransformMode] = useState<"move" | "rotate">("move");
  const [rotateAxis, setRotateAxis] = useState<"x" | "y" | "z">("y");
  const dragAxisLabel =
    dragAxis === "x" ? "X" : dragAxis === "y" ? "Y" : dragAxis === "z" ? "Z" : "自由";
  const [previewExposure, setPreviewExposure] = useState(1.35);
  const [selectedPlacementId, setSelectedPlacementId] = useState(
    scene.objects[0]?.id ?? ""
  );
  const [selectedRigTarget, setSelectedRigTarget] = useState<"camera" | "light" | "camera-target" | null>(null);
  const [editorControlMode, setEditorControlMode] = useState<"pov" | "object">("pov");
  const [statusMessage, setStatusMessage] = useState("準備完了");
  const [historyPast, setHistoryPast] = useState<EditorSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorSnapshot[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState("");
  const [draftAvailable, setDraftAvailable] = useState(false);
  const [syncCameraViewKey, setSyncCameraViewKey] = useState(0);
  const nudgeRepeatDelayRef = useRef<number | null>(null);
  const nudgeRepeatIntervalRef = useRef<number | null>(null);
  const canUndo = historyPast.length > 0;
  const canRedo = historyFuture.length > 0;
  const editableScene = useMemo(
    () => ({
      ...sceneState,
      objects: placements,
      shots
    }),
    [placements, sceneState, shots]
  );
  const runtimeScene = useMemo(
    () => resolveSceneRuntime(editableScene, assetLibrary),
    [assetLibrary, editableScene]
  );
  const shotSelection = useMemo(
    () => resolveShotSelection(editableScene, window.location.search),
    [editableScene]
  );
  const availableShots = useMemo(() => Object.keys(editableScene.shots), [editableScene]);
  const selectedResolvedObject = runtimeScene.resolvedObjects.find(
    ({ placement }) => placement.id === selectedPlacementId
  );
  const selectedAsset = selectedResolvedObject?.asset ?? null;
  const selectedPlacement = selectedResolvedObject?.placement ?? null;
  const layerVisibility = useMemo(() => {
    const layerMap = new Map<Layer, boolean>();
    for (const placement of placements) {
      if (!layerMap.has(placement.layer)) {
        layerMap.set(placement.layer, placement.visible !== false);
      }
    }
    return layerMap;
  }, [placements]);
  const exportedSceneJson = useMemo(
    () =>
      JSON.stringify(
        {
          ...sceneState,
          objects: placements,
          shots
        },
        null,
        2
      ),
    [placements, sceneState, shots]
  );
  const viewerShareUrl = useMemo(
    () =>
      `${window.location.origin}/scene/mvp1_stage_sample?shot=${encodeURIComponent(
        shotSelection.activeShotId
      )}`,
    [shotSelection.activeShotId]
  );
  const nudgeSelectedPlacement = (axis: 0 | 1 | 2, delta: number) => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      movePlacement(currentPlacements, selectedPlacementId, axis, delta)
    );
  };

  const createEditorSnapshot = useCallback(
    (): EditorSnapshot => ({
      sceneState: cloneSnapshot(sceneState),
      assetLibrary: cloneSnapshot(assetLibrary),
      placements: cloneSnapshot(placements),
      shots: cloneSnapshot(shots),
      selectedPlacementId
    }),
    [assetLibrary, placements, sceneState, selectedPlacementId, shots]
  );

  const applyEditorSnapshot = useCallback((snapshot: EditorSnapshot) => {
    setSceneState(cloneSnapshot(snapshot.sceneState));
    setAssetLibrary(cloneSnapshot(snapshot.assetLibrary));
    setPlacements(cloneSnapshot(snapshot.placements));
    setShots(cloneSnapshot(snapshot.shots));
    setSelectedPlacementId(snapshot.selectedPlacementId);
  }, []);

  const applyEditorDraft = useCallback((draft: EditorDraft) => {
    applyEditorSnapshot(draft);
    setDraftSavedAt(draft.savedAt);
    setDraftAvailable(true);
    setStatusMessage("下書きを復元しました");
  }, [applyEditorSnapshot]);

  const pushHistorySnapshot = useCallback(() => {
    const snapshot = createEditorSnapshot();
    setHistoryPast((current) => [...current.slice(-39), snapshot]);
    setHistoryFuture([]);
  }, [createEditorSnapshot]);

  const persistDraft = useCallback(() => {
    const draft: EditorDraft = {
      ...createEditorSnapshot(),
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(EDITOR_DRAFT_KEY, JSON.stringify(draft));
    setDraftSavedAt(draft.savedAt);
    setDraftAvailable(true);
  }, [createEditorSnapshot]);

  const undoEditorChange = useCallback(() => {
    setHistoryPast((past) => {
      const previous = past[past.length - 1];
      if (!previous) {
        return past;
      }

      setHistoryFuture((future) => [createEditorSnapshot(), ...future.slice(0, 39)]);
      applyEditorSnapshot(previous);
      setStatusMessage("ひとつ前に戻しました");
      return past.slice(0, -1);
    });
  }, [applyEditorSnapshot, createEditorSnapshot]);

  const redoEditorChange = useCallback(() => {
    setHistoryFuture((future) => {
      const next = future[0];
      if (!next) {
        return future;
      }

      setHistoryPast((past) => [...past.slice(-39), createEditorSnapshot()]);
      applyEditorSnapshot(next);
      setStatusMessage("やり直しました");
      return future.slice(1);
    });
  }, [applyEditorSnapshot, createEditorSnapshot]);

  const adjustActiveShot = (
    updater: (shot: ShotDefinition) => ShotDefinition
  ) => {
    const activeShotId = shotSelection.activeShotId;

    pushHistorySnapshot();
    setShots((currentShots) => ({
      ...currentShots,
      [activeShotId]: updater(currentShots[activeShotId])
    }));
  };

  const adjustShotFov = (delta: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      camera: {
        ...shot.camera,
        fov: Math.max(6, Math.min(60, roundShotValue(shot.camera.fov + delta)))
      }
    }));
  };

  const adjustShotBlur = (delta: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        blurStrength: Math.max(
          0,
          Math.min(1, roundShotValue(shot.dof.blurStrength + delta))
        )
      }
    }));
  };

  const adjustShotDirectional = (delta: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      lighting: {
        ...shot.lighting,
        directional: {
          ...shot.lighting.directional,
          intensity: Math.max(
            0,
            roundShotValue(shot.lighting.directional.intensity + delta)
          )
        }
      }
    }));
  };

  const nudgeShotVector = (
    key: "position" | "target",
    axis: 0 | 1 | 2,
    delta: number
  ) => {
    const axisLabel = axis === 0 ? "X" : axis === 1 ? "Y" : "Z";
    const targetLabel = key === "position" ? "camera" : "target";
    adjustActiveShot((shot) => {
      const nextVector = [...shot.camera[key]] as [number, number, number];
      nextVector[axis] = roundShotValue(nextVector[axis] + delta);

      return {
        ...shot,
        camera: {
          ...shot.camera,
          [key]: nextVector
        }
      };
    });
    setStatusMessage(`${targetLabel} の ${axisLabel} を ${delta > 0 ? "+" : ""}${delta} 調整`);
  };

  const nudgeCameraPov = (direction: "forward" | "back" | "left" | "right") => {
    adjustActiveShot((shot) => {
      const position = shot.camera.position;
      const target = shot.camera.target;
      const forwardX = target[0] - position[0];
      const forwardZ = target[2] - position[2];
      const forwardLength = Math.hypot(forwardX, forwardZ) || 1;
      const normalizedForward = [
        forwardX / forwardLength,
        forwardZ / forwardLength
      ];
      const normalizedRight = [
        normalizedForward[1],
        -normalizedForward[0]
      ];
      const move =
        direction === "forward"
          ? normalizedForward
          : direction === "back"
            ? [-normalizedForward[0], -normalizedForward[1]]
            : direction === "right"
              ? normalizedRight
              : [-normalizedRight[0], -normalizedRight[1]];
      const deltaX = Math.round(move[0]);
      const deltaZ = Math.round(move[1]);
      const safeDeltaX = deltaX === 0 && Math.abs(move[0]) > Math.abs(move[1])
        ? Math.sign(move[0])
        : deltaX;
      const safeDeltaZ = deltaZ === 0 && Math.abs(move[1]) >= Math.abs(move[0])
        ? Math.sign(move[1])
        : deltaZ;

      return {
        ...shot,
        camera: {
          ...shot.camera,
          position: [
            roundShotValue(position[0] + safeDeltaX),
            position[1],
            roundShotValue(position[2] + safeDeltaZ)
          ],
          target: [
            roundShotValue(target[0] + safeDeltaX),
            target[1],
            roundShotValue(target[2] + safeDeltaZ)
          ]
        }
      };
    });
    setSelectedRigTarget("camera");
    setActiveInspector("camera");
    setSyncCameraViewKey((current) => current + 1);
    setStatusMessage(
      direction === "forward"
        ? "W: カメラマンが前へ1px移動"
        : direction === "back"
          ? "S: カメラマンが後ろへ1px移動"
          : direction === "left"
            ? "A: カメラマンが左へ1px移動"
            : "D: カメラマンが右へ1px移動"
    );
  };

  const adjustShotAmbient = (delta: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      lighting: {
        ...shot.lighting,
        ambient: {
          ...shot.lighting.ambient,
          intensity: Math.max(0, roundShotValue(shot.lighting.ambient.intensity + delta))
        }
      }
    }));
  };

  const nudgeDirectionalLightPosition = (
    axis: 0 | 1 | 2,
    delta: number
  ) => {
    const axisLabel = axis === 0 ? "X" : axis === 1 ? "Y" : "Z";
    adjustActiveShot((shot) => {
      const nextVector = [...shot.lighting.directional.position] as [number, number, number];
      nextVector[axis] = roundShotValue(nextVector[axis] + delta);
      return {
        ...shot,
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            position: nextVector
          }
        }
      };
    });
    setStatusMessage(`light の ${axisLabel} を ${delta > 0 ? "+" : ""}${delta} 調整`);
  };

  const setShotFov = (value: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      camera: {
        ...shot.camera,
        fov: roundShotValue(value)
      }
    }));
  };

  const setShotBlur = (value: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        blurStrength: roundShotValue(value)
      }
    }));
  };

  const setShotDofEnabled = (enabled: boolean) => {
    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        enabled
      }
    }));
    setStatusMessage(enabled ? "DOF を有効化" : "DOF を無効化");
  };

  const setShotDirectional = (value: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      lighting: {
        ...shot.lighting,
        directional: {
          ...shot.lighting.directional,
          intensity: roundShotValue(value)
        }
      }
    }));
  };

  const setShotAmbient = (value: number) => {
    adjustActiveShot((shot) => ({
      ...shot,
      lighting: {
        ...shot.lighting,
        ambient: {
          ...shot.lighting.ambient,
          intensity: roundShotValue(value)
        }
      }
    }));
  };

  const setDirectionalLightAxis = (axis: 0 | 1 | 2, value: number) => {
    adjustActiveShot((shot) => {
      const nextVector = [...shot.lighting.directional.position] as [number, number, number];
      nextVector[axis] = roundShotValue(value);
      return {
        ...shot,
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            position: nextVector
          }
        }
      };
    });
    setStatusMessage("light を移動");
  };

  const setShotFocusObject = (focusObject?: string) => {
    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        focusObject,
        focusPoint: focusObject ? undefined : shot.dof.focusPoint
      }
    }));
    setStatusMessage(
      focusObject ? `${focusObject} を注視対象に設定` : "注視対象を object 固定から解除"
    );
  };

  const applyLookPreset = (
    preset: "natural" | "miniature" | "dramatic" | "crisp"
  ) => {
    pushHistorySnapshot();

    if (preset === "natural") {
      adjustActiveShot((shot) => ({
        ...shot,
        camera: {
          ...shot.camera,
          fov: 24
        },
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            intensity: 1.2
          },
          ambient: {
            ...shot.lighting.ambient,
            intensity: 0.74
          }
        },
        dof: {
          ...shot.dof,
          enabled: true,
          blurStrength: 0.18
        }
      }));
      setPreviewExposure(1.35);
      setStatusMessage("自然な展示ルックに切り替え");
      return;
    }

    if (preset === "miniature") {
      adjustActiveShot((shot) => ({
        ...shot,
        camera: {
          ...shot.camera,
          fov: 20
        },
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            intensity: 1.35
          },
          ambient: {
            ...shot.lighting.ambient,
            intensity: 0.62
          }
        },
        dof: {
          ...shot.dof,
          enabled: true,
          blurStrength: 0.42
        }
      }));
      setPreviewExposure(1.48);
      setStatusMessage("ミニチュア展示ルックに切り替え");
      return;
    }

    if (preset === "dramatic") {
      adjustActiveShot((shot) => ({
        ...shot,
        camera: {
          ...shot.camera,
          fov: 18
        },
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            intensity: 1.5
          },
          ambient: {
            ...shot.lighting.ambient,
            intensity: 0.42
          }
        },
        dof: {
          ...shot.dof,
          enabled: true,
          blurStrength: 0.56
        }
      }));
      setPreviewExposure(1.22);
      setStatusMessage("ドラマチックな展示ルックに切り替え");
      return;
    }

    adjustActiveShot((shot) => ({
      ...shot,
      camera: {
        ...shot.camera,
        fov: 28
      },
      lighting: {
        ...shot.lighting,
        directional: {
          ...shot.lighting.directional,
          intensity: 1.05
        },
        ambient: {
          ...shot.lighting.ambient,
          intensity: 0.88
        }
      },
      dof: {
        ...shot.dof,
        enabled: false,
        blurStrength: 0.02
      }
    }));
    setPreviewExposure(1.56);
    setStatusMessage("クリアな商品ルックに切り替え");
  };

  const setShotFocusPointFromTarget = () => {
    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        focusObject: undefined,
        focusPoint: [...shot.camera.target] as [number, number, number]
      }
    }));
    setStatusMessage("focus point を camera target に合わせました");
  };

  const setShotFocusPointFromSelectedPlacement = () => {
    if (!selectedPlacement) {
      return;
    }

    adjustActiveShot((shot) => ({
      ...shot,
      dof: {
        ...shot.dof,
        focusObject: undefined,
        focusPoint: [
          selectedPlacement.position[0],
          clampFocusY(selectedPlacement.position[1] + 12),
          selectedPlacement.position[2]
        ]
      }
    }));
    setStatusMessage(`${selectedPlacement.id} を focus point に設定`);
  };

  const setShotFocusPointAxis = (axis: 0 | 1 | 2, value: number) => {
    adjustActiveShot((shot) => {
      const basePoint =
        shot.dof.focusPoint ??
        ([...shot.camera.target] as [number, number, number]);
      const nextPoint = [...basePoint] as [number, number, number];
      nextPoint[axis] = axis === 1 ? clampFocusY(value) : roundShotValue(value);

      return {
        ...shot,
        dof: {
          ...shot.dof,
          focusObject: undefined,
          focusPoint: nextPoint
        }
      };
    });
    setStatusMessage("focus point を調整");
  };

  const framePlacementInShot = () => {
    if (!selectedPlacement || !selectedAsset) {
      return;
    }

    adjustActiveShot((shot) => {
      const currentTarget = shot.camera.target;
      const offset: [number, number, number] = [
        roundShotValue(shot.camera.position[0] - currentTarget[0]),
        roundShotValue(shot.camera.position[1] - currentTarget[1]),
        roundShotValue(shot.camera.position[2] - currentTarget[2])
      ];
      const nextTarget: [number, number, number] = [
        selectedPlacement.position[0],
        clampTargetY(selectedPlacement.position[1] + selectedAsset.pixelHeight * 0.45),
        selectedPlacement.position[2]
      ];

      return {
        ...shot,
        camera: {
          ...shot.camera,
          target: nextTarget,
          position: [
            roundShotValue(nextTarget[0] + offset[0]),
            roundShotValue(nextTarget[1] + offset[1]),
            roundShotValue(nextTarget[2] + offset[2])
          ]
        }
      };
    });
    setStatusMessage(`${selectedPlacement.id} に視点を寄せました`);
  };

  const setTopDownShot = () => {
    const target: [number, number, number] = selectedPlacement
      ? [
          selectedPlacement.position[0],
          clampTargetY(selectedPlacement.position[1] + 12),
          selectedPlacement.position[2]
        ]
      : [...shotSelection.activeShot.camera.target] as [number, number, number];

    adjustActiveShot((shot) => ({
      ...shot,
      camera: {
        ...shot.camera,
        target,
        position: [target[0], target[1] + 140, target[2] + 4],
        fov: Math.min(shot.camera.fov, 32)
      }
    }));
    setStatusMessage("俯瞰ビューへ切り替えました");
  };

  const setStageAngleShot = () => {
    const target: [number, number, number] = selectedPlacement
      ? [
          selectedPlacement.position[0],
          clampTargetY(selectedPlacement.position[1] + 16),
          selectedPlacement.position[2]
        ]
      : [...shotSelection.activeShot.camera.target] as [number, number, number];

    adjustActiveShot((shot) => ({
      ...shot,
      camera: {
        ...shot.camera,
        target,
        position: [target[0] + 64, target[1] + 58, target[2] + 86],
        fov: Math.max(18, Math.min(shot.camera.fov, 28))
      }
    }));
    setStatusMessage("斜めビューへ切り替えました");
  };

  const addAssetToScene = (
    asset: AssetMetadata,
    options?: { skipHistory?: boolean; statusLabel?: string }
  ) => {
    if (!options?.skipHistory) {
      pushHistorySnapshot();
    }

    const nextPlacement = createPlacementForAsset(asset, placements);

    setPlacements((currentPlacements) => {
      setSelectedRigTarget(null);
      setSelectedPlacementId(nextPlacement.id);
      setActiveInspector("object");
      setShowInspectorDetails(false);
      setStatusMessage(options?.statusLabel ?? `${asset.label} をステージへ追加しました`);
      return [...currentPlacements, nextPlacement];
    });

    adjustActiveShot((shot) => {
      const nextTarget: [number, number, number] = [
        nextPlacement.position[0],
        clampTargetY(nextPlacement.position[1] + asset.pixelHeight * 0.45),
        nextPlacement.position[2]
      ];
      const nextPosition: [number, number, number] = [
        roundShotValue(nextTarget[0] + Math.max(42, asset.pixelWidth * 1.1)),
        roundShotValue(nextTarget[1] + Math.max(34, asset.pixelHeight * 0.65)),
        roundShotValue(nextTarget[2] + Math.max(58, asset.pixelWidth * 1.45))
      ];

      return {
        ...shot,
        camera: {
          ...shot.camera,
          target: nextTarget,
          position: nextPosition,
          fov: Math.min(26, Math.max(20, shot.camera.fov))
        },
        dof: {
          ...shot.dof,
          focusObject: nextPlacement.id
        }
      };
    });
    setRightPanelOpen(true);
  };

  const removeSelectedPlacement = () => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) => {
      const nextPlacements = currentPlacements.filter(
        (placement) => placement.id !== selectedPlacementId
      );
      setSelectedPlacementId(nextPlacements[0]?.id ?? "");
      return nextPlacements;
    });
  };

  const resetPlacements = () => {
    pushHistorySnapshot();
    setPlacements(sceneState.objects);
    setSelectedPlacementId(sceneState.objects[0]?.id ?? "");
    setStatusMessage("配置を初期状態に戻しました");
  };

  const resetShots = () => {
    pushHistorySnapshot();
    setShots(sceneState.shots);
    setStatusMessage("構図調整を初期状態に戻しました");
  };

  const dragSelectedPlacement = (
    placementId: string,
    position: [number, number, number]
  ) => {
    const snappedPosition: [number, number, number] = [
      Math.round(position[0]),
      Math.round(position[1]),
      Math.round(position[2])
    ];
    setPlacements((currentPlacements) =>
      setPlacementPosition(currentPlacements, placementId, snappedPosition)
    );
    setSelectedPlacementId(placementId);
    setStatusMessage(`${placementId} をドラッグ移動`);
  };

  const handleSelectPlacement = useCallback((placementId: string) => {
    setSelectedRigTarget(null);
    setSelectedPlacementId(placementId);
    setActiveInspector("object");
    setRightPanelOpen(true);
    setStatusMessage(`${placementId} を選択`);
  }, []);

  const handleSelectRigTarget = useCallback((target: "camera" | "light" | "camera-target") => {
    setSelectedRigTarget(target);
    setRightPanelOpen(true);
    setActiveInspector(target === "light" ? "light" : "camera");
    setStatusMessage(
      target === "camera"
        ? "camera を選択"
        : target === "camera-target"
          ? "camera target を選択"
          : "light を選択"
    );
  }, []);

  const handleDragPlacement = useCallback(
    (placementId: string, position: [number, number, number]) => {
      dragSelectedPlacement(placementId, position);
    },
    []
  );

  const handleRotatePlacement = useCallback(
    (placementId: string, rotationY: number) => {
      setPlacements((currentPlacements) =>
        updatePlacementRotation(currentPlacements, placementId, roundShotValue(rotationY))
      );
      setSelectedPlacementId(placementId);
      setStatusMessage(`${placementId} を ${roundShotValue(rotationY)}° 回転`);
    },
    []
  );

  const handleDragRigTarget = useCallback(
    (target: "camera" | "light" | "camera-target", position: [number, number, number]) => {
      if (target === "camera") {
        adjustActiveShot((shot) => {
          const delta: [number, number, number] = [
            roundShotValue(position[0] - shot.camera.position[0]),
            roundShotValue(position[1] - shot.camera.position[1]),
            roundShotValue(position[2] - shot.camera.position[2])
          ];
          return {
            ...shot,
            camera: {
              ...shot.camera,
              position,
              target: [
                roundShotValue(shot.camera.target[0] + delta[0]),
                roundShotValue(shot.camera.target[1] + delta[1]),
                roundShotValue(shot.camera.target[2] + delta[2])
              ]
            }
          };
        });
        setStatusMessage("camera をドラッグ移動");
        return;
      }

      if (target === "camera-target") {
        adjustActiveShot((shot) => ({
          ...shot,
          camera: {
            ...shot.camera,
            target: position
          }
        }));
        setStatusMessage("camera target をドラッグ移動");
        return;
      }

      adjustActiveShot((shot) => ({
        ...shot,
        lighting: {
          ...shot.lighting,
          directional: {
            ...shot.lighting.directional,
            position
          }
        }
      }));
      setStatusMessage("light をドラッグ移動");
    },
    []
  );

  const nudgeCameraTargetFromPreview = useCallback(
    (axis: 0 | 1 | 2, delta: number) => {
      nudgeShotVector("target", axis, delta);
      setSelectedRigTarget("camera-target");
      openInspector("camera");
    },
    [nudgeShotVector]
  );

  const handleBeginDragPlacement = useCallback(() => {
    pushHistorySnapshot();
  }, [pushHistorySnapshot]);

  const handleCameraInfoChange = useCallback(
    (info: { azimuthDeg: number; polarDeg: number; distance: number }) => {
      setCameraInfo((current) =>
        current.azimuthDeg === info.azimuthDeg &&
        current.polarDeg === info.polarDeg &&
        current.distance === info.distance
          ? current
          : info
      );
    },
    []
  );

  const handleCameraTransformChange = useCallback(
    (nextCamera: { position: [number, number, number]; target: [number, number, number] }) => {
      const activeShotId = shotSelection.activeShotId;
      setShots((currentShots) => {
        const currentShot = currentShots[activeShotId];
        if (
          currentShot.camera.position.join(",") === nextCamera.position.join(",") &&
          currentShot.camera.target.join(",") === nextCamera.target.join(",")
        ) {
          return currentShots;
        }

        return {
          ...currentShots,
          [activeShotId]: {
            ...currentShot,
            camera: {
              ...currentShot.camera,
              position: nextCamera.position,
              target: nextCamera.target
            }
          }
        };
      });
    },
    [shotSelection.activeShotId]
  );

  const resetObjectAdjustments = () => {
    if (!selectedPlacementId) {
      return;
    }

    const basePlacement = sceneState.objects.find((placement) => placement.id === selectedPlacementId);
    if (!basePlacement) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      currentPlacements.map((placement) =>
        placement.id === selectedPlacementId
          ? {
              ...placement,
              position: [...basePlacement.position] as [number, number, number],
              rotationY: basePlacement.rotationY ?? 0,
              materialPreset: basePlacement.materialPreset,
              layer: basePlacement.layer,
              visible: basePlacement.visible
            }
          : placement
      )
    );
    setStatusMessage(`${selectedPlacementId} の調整をリセット`);
  };

  const resetCameraAdjustments = () => {
    const baseShot = sceneState.shots[shotSelection.activeShotId];
    if (!baseShot) {
      return;
    }

    pushHistorySnapshot();
    setShots((currentShots) => ({
      ...currentShots,
      [shotSelection.activeShotId]: {
        ...currentShots[shotSelection.activeShotId],
        camera: cloneSnapshot(baseShot.camera)
      }
    }));
    setStatusMessage("カメラを初期状態に戻しました");
  };

  const resetLightAdjustments = () => {
    const baseShot = sceneState.shots[shotSelection.activeShotId];
    if (!baseShot) {
      return;
    }

    pushHistorySnapshot();
    setShots((currentShots) => ({
      ...currentShots,
      [shotSelection.activeShotId]: {
        ...currentShots[shotSelection.activeShotId],
        lighting: cloneSnapshot(baseShot.lighting)
      }
    }));
    setStatusMessage("光を初期状態に戻しました");
  };

  const resetLookAdjustments = () => {
    const baseShot = sceneState.shots[shotSelection.activeShotId];
    if (!baseShot) {
      return;
    }

    pushHistorySnapshot();
    setShots((currentShots) => ({
      ...currentShots,
      [shotSelection.activeShotId]: {
        ...currentShots[shotSelection.activeShotId],
        dof: cloneSnapshot(baseShot.dof),
        camera: {
          ...currentShots[shotSelection.activeShotId].camera,
          fov: baseShot.camera.fov
        }
      }
    }));
    setPreviewExposure(1.35);
    setStatusMessage("見え方を初期状態に戻しました");
  };

  const resetStageAdjustments = () => {
    pushHistorySnapshot();
    setSceneState((currentScene) => ({
      ...currentScene,
      environment: cloneSnapshot(scene.environment),
      ground: cloneSnapshot(scene.ground)
    }));
    setStatusMessage("舞台設定を初期状態に戻しました");
  };

  const adjustSelectedAssetDimension = (
    dimension: "pixelWidth" | "pixelHeight" | "pixelDepth",
    delta: number
  ) => {
    if (!selectedAsset) {
      return;
    }

    pushHistorySnapshot();
    setAssetLibrary((currentAssets) =>
      updateAssetMetadataInLibrary(currentAssets, selectedAsset.assetId, (asset) => ({
        ...asset,
        [dimension]: Math.max(1, asset[dimension] + delta)
      }))
    );
    setStatusMessage(`${selectedAsset.assetId} の ${dimension} を調整`);
  };

  const setSelectedAssetType = (type: AssetType) => {
    if (!selectedAsset) {
      return;
    }

    pushHistorySnapshot();
    setAssetLibrary((currentAssets) =>
      updateAssetMetadataInLibrary(currentAssets, selectedAsset.assetId, (asset) => ({
        ...asset,
        type
      }))
    );
    setStatusMessage(`${selectedAsset.assetId} の type を ${type} に変更`);
  };

  const setSelectedPlacementLayer = (layer: Layer) => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      updatePlacementLayer(currentPlacements, selectedPlacementId, layer)
    );
    setStatusMessage(`${selectedPlacementId} の layer を ${layer} に変更`);
  };

  const setSelectedPlacementVisibility = (visible: boolean) => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      updatePlacementVisibility(currentPlacements, selectedPlacementId, visible)
    );
    setStatusMessage(`${selectedPlacementId} を ${visible ? "表示" : "非表示"} に変更`);
  };

  const setSelectedPlacementMaterialPreset = (materialPreset: MaterialPreset) => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      updatePlacementMaterialPreset(currentPlacements, selectedPlacementId, materialPreset)
    );
    const label =
      materialPreset === "plastic"
        ? "プラスチック"
        : materialPreset === "metal"
          ? "メタル"
          : materialPreset === "mirror"
            ? "ミラー"
            : "標準";
    setStatusMessage(`${selectedPlacementId} の質感を ${label} に変更`);
  };

  const setSelectedPlacementRotationY = (rotationY: number) => {
    if (!selectedPlacementId) {
      return;
    }

    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      updatePlacementRotation(
        currentPlacements,
        selectedPlacementId,
        roundShotValue(rotationY)
      )
    );
    setStatusMessage(`${selectedPlacementId} の回転を ${roundShotValue(rotationY)}° に変更`);
  };

  const openInspector = (
    section: "object" | "camera" | "light" | "look" | "stage" | "export"
  ) => {
    setActiveInspector(section);
    setShowInspectorDetails(false);
    if (isMobileEditor) {
      setLeftPanelOpen(false);
    }
    setRightPanelOpen(true);
  };

  const setLayerVisibility = (layer: Layer, visible: boolean) => {
    pushHistorySnapshot();
    setPlacements((currentPlacements) =>
      updateLayerVisibility(currentPlacements, layer, visible)
    );
    setStatusMessage(`${layer} layer を ${visible ? "表示" : "非表示"} に変更`);
  };

  const setGroundEnabled = (enabled: boolean) => {
    pushHistorySnapshot();
    setSceneState((currentScene) => ({
      ...currentScene,
      ground: {
        ...currentScene.ground,
        enabled
      }
    }));
    setStatusMessage(`ground を ${enabled ? "有効" : "無効"} に変更`);
  };

  const setGroundNumeric = (
    key: "width" | "depth" | "plateFloat",
    value: number
  ) => {
    pushHistorySnapshot();
    setSceneState((currentScene) => ({
      ...currentScene,
      ground: {
        ...currentScene.ground,
        [key]: roundShotValue(value)
      }
    }));
    setStatusMessage(`ground.${key} を調整`);
  };

  const clearBackgroundImage = () => {
    pushHistorySnapshot();
    setSceneState((currentScene) => ({
      ...currentScene,
      environment: {
        ...currentScene.environment,
        backgroundImage: "",
        backgroundMode: "plane-layers"
      }
    }));
    setStatusMessage("背景画像をクリアしました");
  };

  const clearStageBackdropImage = () => {
    pushHistorySnapshot();
    setSceneState((currentScene) => ({
      ...currentScene,
      environment: {
        ...currentScene.environment,
        stageBackdropImage: ""
      }
    }));
    setStatusMessage("舞台背面画像をクリアしました");
  };

  const copySceneJson = async () => {
    try {
      await navigator.clipboard.writeText(exportedSceneJson);
      setStatusMessage("Scene JSON をコピーしました");
    } catch {
      setStatusMessage("コピーに失敗しました");
    }
  };

  const downloadSceneJson = () => {
    const blob = new Blob([exportedSceneJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sceneState.sceneId}.scene.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage("Scene JSON をダウンロードしました");
  };

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(viewerShareUrl);
      setStatusMessage("Viewer URL をコピーしました");
    } catch {
      setStatusMessage("Viewer URL のコピーに失敗しました");
    }
  };

  const restoreDraft = () => {
    const rawDraft = localStorage.getItem(EDITOR_DRAFT_KEY);
    if (!rawDraft) {
      setStatusMessage("復元できる下書きがありません");
      return;
    }

    try {
      const draft = JSON.parse(rawDraft) as EditorDraft;
      applyEditorDraft(draft);
    } catch {
      setStatusMessage("下書きの復元に失敗しました");
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(EDITOR_DRAFT_KEY);
    setDraftAvailable(false);
    setDraftSavedAt("");
    setStatusMessage("保存済みの下書きを削除しました");
  };

  const stopNudgeRepeat = useCallback(() => {
    if (nudgeRepeatDelayRef.current !== null) {
      window.clearTimeout(nudgeRepeatDelayRef.current);
      nudgeRepeatDelayRef.current = null;
    }
    if (nudgeRepeatIntervalRef.current !== null) {
      window.clearInterval(nudgeRepeatIntervalRef.current);
      nudgeRepeatIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopNudgeRepeat, [stopNudgeRepeat]);

  const createNudgeRepeatHandlers = (
    nudge: () => void
  ) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      stopNudgeRepeat();
      nudge();
      nudgeRepeatDelayRef.current = window.setTimeout(() => {
        nudgeRepeatIntervalRef.current = window.setInterval(nudge, 84);
      }, 260);
    },
    onPointerUp: stopNudgeRepeat,
    onPointerCancel: stopNudgeRepeat,
    onLostPointerCapture: stopNudgeRepeat,
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) {
        nudge();
      }
    }
  });

  const renderVectorPad = (
    label: string,
    onNudge: (axis: 0 | 1 | 2, delta: number) => void,
    step = 1,
    hint?: string
  ) => (
    <div className="vector-pad-card">
      <div className="vector-pad-header">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className="vector-pad">
        <button
          type="button"
          className="vector-pad-button"
          {...createNudgeRepeatHandlers(() => onNudge(1, step))}
          aria-label={`${label} 上へ`}
        >
          上へ
        </button>
        <button
          type="button"
          className="vector-pad-button"
          {...createNudgeRepeatHandlers(() => onNudge(0, -step))}
          aria-label={`${label} 左へ`}
        >
          左へ
        </button>
        <button
          type="button"
          className="vector-pad-button vector-pad-button-center"
          {...createNudgeRepeatHandlers(() => onNudge(2, -step))}
          aria-label={`${label} 手前へ`}
        >
          手前
        </button>
        <button
          type="button"
          className="vector-pad-button"
          {...createNudgeRepeatHandlers(() => onNudge(0, step))}
          aria-label={`${label} 右へ`}
        >
          右へ
        </button>
        <button
          type="button"
          className="vector-pad-button"
          {...createNudgeRepeatHandlers(() => onNudge(1, -step))}
          aria-label={`${label} 下へ`}
        >
          下へ
        </button>
        <button
          type="button"
          className="vector-pad-button vector-pad-button-depth"
          {...createNudgeRepeatHandlers(() => onNudge(2, step))}
          aria-label={`${label} 奥へ`}
        >
          奥
        </button>
      </div>
    </div>
  );

  const importSceneJson = async (file: File) => {
    try {
      pushHistorySnapshot();
      const text = await file.text();
      const importedScene = JSON.parse(text) as typeof sceneState;
      setSceneState(importedScene);
      setPlacements(importedScene.objects ?? []);
      setShots(importedScene.shots ?? {});
      setSelectedPlacementId(importedScene.objects?.[0]?.id ?? "");
      setStatusMessage(`${file.name} を Scene JSON として読み込みました`);
    } catch {
      setStatusMessage("Scene JSON の読み込みに失敗しました");
    }
  };

  const importAssetFile = async (file: File) => {
    pushHistorySnapshot();
    const lowerName = file.name.toLowerCase();
    const objectUrl = await readFileAsDataUrl(file);
    const assetId = createPlacementId(normalizeAssetId(file.name), placements);
    const isDotplateJson = lowerName.endsWith(".dp.json") || lowerName.endsWith(".plate.json");

    const importedAsset: AssetMetadata = {
      assetId,
      label: file.name.replace(/\.[^.]+$/u, ""),
      type: "character",
      glb: objectUrl,
      source: isDotplateJson ? "dotplatepro-json" : "gltf",
      buildType: isDotplateJson ? "voxel" : "merged-plate",
      pixelWidth: 64,
      pixelHeight: 96,
      pixelDepth: 16,
      origin: "bottom-center",
      orientation: "stage-front",
      renderType: "opaque",
      snap: {
        x: 1,
        y: 1,
        z: 1
      },
      tags: ["imported", "editor"]
    };

    setAssetLibrary((currentAssets) => [...currentAssets, importedAsset]);
    addAssetToScene(importedAsset, {
      skipHistory: true,
      statusLabel: `${file.name} を読み込み、ステージへ追加しました`
    });
  };

  const importBackgroundImage = (file: File) => {
    pushHistorySnapshot();
    void readFileAsDataUrl(file).then((objectUrl) => {
      setSceneState((currentScene) => ({
        ...currentScene,
        environment: {
          ...currentScene.environment,
          backgroundImage: objectUrl,
          backgroundMode: "image"
        }
      }));
      setStatusMessage(`${file.name} を背景画像として読み込みました`);
    });
  };

  const importStageBackdropImage = (file: File) => {
    pushHistorySnapshot();
    void readFileAsDataUrl(file).then((objectUrl) => {
      setSceneState((currentScene) => ({
        ...currentScene,
        environment: {
          ...currentScene.environment,
          stageBackdropImage: objectUrl
        }
      }));
      setStatusMessage(`${file.name} を舞台背面画像として読み込みました`);
    });
  };

  const handleDroppedFiles = async (files: FileList | File[]) => {
    const fileEntries = Array.from(files);

    for (const file of fileEntries) {
      if (file.type.startsWith("image/")) {
        importBackgroundImage(file);
        continue;
      }

      if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const text = await file.text();
          const parsed = JSON.parse(text) as Partial<typeof sceneState>;
          if (parsed.sceneId && Array.isArray(parsed.objects) && parsed.shots) {
            const importedScene = parsed as typeof sceneState;
            setSceneState(importedScene);
            setPlacements(importedScene.objects ?? []);
            setShots(importedScene.shots ?? {});
            setSelectedPlacementId(importedScene.objects?.[0]?.id ?? "");
            setStatusMessage(`${file.name} を Scene JSON として読み込みました`);
            continue;
          }
        } catch {
          // Asset import fallback is handled below.
        }
      }

      await importAssetFile(file);
    }
  };

  useEffect(() => {
    const rawDraft = localStorage.getItem(EDITOR_DRAFT_KEY);
    if (!rawDraft) {
      return;
    }

    try {
      const draft = JSON.parse(rawDraft) as EditorDraft;
      setDraftSavedAt(draft.savedAt);
      setDraftAvailable(true);
    } catch {
      localStorage.removeItem(EDITOR_DRAFT_KEY);
    }
  }, []);

  useEffect(() => {
    persistDraft();
  }, [assetLibrary, persistDraft, placements, sceneState, selectedPlacementId, shots]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if (isTypingTarget) {
        return;
      }

      const wantsUndo =
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === "z";
      if (wantsUndo) {
        event.preventDefault();
        if (canUndo) {
          undoEditorChange();
        }
        return;
      }

      const wantsRedo =
        (event.metaKey || event.ctrlKey) &&
        (event.key.toLowerCase() === "y" ||
          (event.shiftKey && event.key.toLowerCase() === "z"));
      if (wantsRedo) {
        event.preventDefault();
        if (canRedo) {
          redoEditorChange();
        }
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeSelectedPlacement();
        setStatusMessage("選択中の素材を削除しました");
        return;
      }

      if (event.key === " ") {
        event.preventDefault();
        setEditorControlMode((current) => {
          const nextMode = current === "pov" ? "object" : "pov";
          setStatusMessage(
            nextMode === "pov"
              ? "POVモード: 見ているカメラマンを操作"
              : "OBJECTモード: 別カメラマン視点で対象を選択"
          );
          return nextMode;
        });
        return;
      }

      if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === "w" || key === "a" || key === "s" || key === "d") {
          event.preventDefault();
          nudgeCameraPov(
            key === "w"
              ? "forward"
              : key === "s"
                ? "back"
                : key === "a"
                  ? "left"
                  : "right"
          );
          return;
        }
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        nudgeSelectedPlacement(0, -1);
        setStatusMessage("X を -1 移動");
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        nudgeSelectedPlacement(0, 1);
        setStatusMessage("X を +1 移動");
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        nudgeSelectedPlacement(2, -1);
        setStatusMessage("Z を -1 移動");
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        nudgeSelectedPlacement(2, 1);
        setStatusMessage("Z を +1 移動");
        return;
      }

      if (event.key === "PageUp") {
        event.preventDefault();
        nudgeSelectedPlacement(1, 1);
        setStatusMessage("Y を +1 移動");
        return;
      }

      if (event.key === "PageDown") {
        event.preventDefault();
        nudgeSelectedPlacement(1, -1);
        setStatusMessage("Y を -1 移動");
        return;
      }

      if (event.key === "1") {
        setDragAxis("free");
        setStatusMessage("drag 軸を自由に変更");
        return;
      }

      if (event.key === "2") {
        setDragAxis("x");
        setStatusMessage("drag 軸を X 固定に変更");
        return;
      }

      if (event.key === "3") {
        setDragAxis("y");
        setStatusMessage("drag 軸を Y 固定に変更");
        return;
      }

      if (event.key === "4") {
        setDragAxis("z");
        setStatusMessage("drag 軸を Z 固定に変更");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canRedo, canUndo, redoEditorChange, undoEditorChange]);

  useEffect(() => {
    const syncLayoutMode = () => {
      const mobile = window.matchMedia(MOBILE_EDITOR_MEDIA_QUERY).matches;
      const compact = false;
      setIsMobileEditor(mobile);
      setIsCompactDesktop(compact);
      if (mobile) {
        setLeftPanelOpen(false);
        setRightPanelOpen(true);
      }
      if (!mobile) {
        setRightPanelOpen(true);
      }
    };

    syncLayoutMode();
    window.addEventListener("resize", syncLayoutMode);
    return () => window.removeEventListener("resize", syncLayoutMode);
  }, []);

  return (
    <main className="app-shell editor-shell">
      <header className="editor-menu-bar">
        <div className="menu-cluster">
          <span className="menu-brand">PSE</span>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              if (isMobileEditor) {
                setRightPanelOpen(false);
              }
              setLeftPanelOpen((current) => !current);
            }}
          >
            ⤓ 読込
          </button>
          <button type="button" className="menu-item" onClick={undoEditorChange} disabled={!canUndo}>
            戻す
          </button>
          <button type="button" className="menu-item" onClick={redoEditorChange} disabled={!canRedo}>
            やり直し
          </button>
          <button
            type="button"
            className={activeInspector === "export" ? "menu-item toolbar-chip-active" : "menu-item"}
            onClick={() => openInspector("export")}
          >
            ⇪ 出力
          </button>
        </div>
      </header>

      <section
        className={
          isMobileEditor
            ? "editor-workspace editor-workspace-mobile"
            : leftPanelOpen && rightPanelOpen
              ? "editor-workspace editor-workspace-desktop editor-workspace-with-left editor-workspace-with-right"
              : leftPanelOpen
                ? "editor-workspace editor-workspace-desktop editor-workspace-with-left"
                : "editor-workspace editor-workspace-desktop editor-workspace-with-right"
        }
      >
        {leftPanelOpen ? (
          <aside className={isMobileEditor ? "editor-drawer editor-drawer-import editor-drawer-mobile studio-panel studio-panel-scroll studio-panel-compact" : "editor-drawer editor-drawer-import studio-panel studio-panel-scroll studio-panel-compact"}>
            <section className="panel-details panel-details-static">
              <div className="panel-details-summary panel-details-summary-inline">
                <div>
                  <span className="panel-label">Import</span>
                  <strong>読込</strong>
                </div>
                <button type="button" className="menu-item" onClick={() => setLeftPanelOpen(false)}>
                  閉じる
                </button>
              </div>
              <div className="panel-details-body">
                <div className="import-grid">
                  <label className="import-card">
                    <strong>Scene JSON</strong>
                    <span>.json</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void importSceneJson(file);
                          setLeftPanelOpen(false);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <label className="import-card">
                    <strong>素材</strong>
                    <span>.glb / .gltf / .dp.json</span>
                    <input
                      type="file"
                      accept=".glb,.gltf,.json"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void importAssetFile(file);
                          setLeftPanelOpen(false);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <label className="import-card">
                    <strong>遠景背景</strong>
                    <span>image/*</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          importBackgroundImage(file);
                          setLeftPanelOpen(false);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <label className="import-card">
                    <strong>舞台背面画像</strong>
                    <span>image/*</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          importStageBackdropImage(file);
                          setLeftPanelOpen(false);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            </section>
          </aside>
        ) : null}

        <section className="editor-stage-column">
          {!isMobileEditor ? (
            <section className="viewport-toolbar">
              <div className="viewport-toolbar-group viewport-toolbar-group-selection">
                <strong>{selectedRigTarget ?? selectedPlacementId ?? "なし"}</strong>
              </div>
              <div className="viewport-toolbar-group">
                <div className="quick-action-row quick-action-row-static">
                  <button
                    type="button"
                    className={
                      transformMode === "move"
                        ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                        : "toolbar-chip toolbar-chip-button"
                    }
                    onClick={() => setTransformMode("move")}
                  >
                    ✥ 移動
                  </button>
                  <button
                    type="button"
                    className={
                      transformMode === "rotate"
                        ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                        : "toolbar-chip toolbar-chip-button"
                    }
                    onClick={() => setTransformMode("rotate")}
                    disabled={Boolean(selectedRigTarget)}
                  >
                    ⟳ 回転
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          <section className="editor-preview-grid">
            <div
              className={
                isStageDragOver
                  ? "viewport-drop-zone viewport-drop-zone-active"
                  : "viewport-drop-zone"
              }
              onDragOver={(event) => {
                event.preventDefault();
                setIsStageDragOver(true);
              }}
              onDragLeave={() => setIsStageDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsStageDragOver(false);
                if (event.dataTransfer.files.length > 0) {
                  void handleDroppedFiles(event.dataTransfer.files);
                }
              }}
            >
              {isStageDragOver ? (
                <div className="viewport-drop-overlay">
                  <strong>ここにファイルをドロップ</strong>
                  <span>Scene JSON / glTF / GLB / dp.json / 背景画像</span>
                </div>
              ) : null}
              <StagePreview
                title="Preview"
                scene={runtimeScene.scene}
                resolvedObjects={runtimeScene.resolvedObjects}
                shot={shotSelection.activeShot}
                activeShotId={shotSelection.activeShotId}
                availableShots={availableShots}
                defaultShotId={scene.defaultShot}
                selectedPlacementId={selectedPlacementId}
                selectedRigTarget={selectedRigTarget}
                onSelectPlacement={handleSelectPlacement}
                onSelectRigTarget={handleSelectRigTarget}
                onDragPlacement={handleDragPlacement}
                onRotatePlacement={handleRotatePlacement}
                onDragRigTarget={handleDragRigTarget}
                onNudgeCameraTarget={nudgeCameraTargetFromPreview}
                onBeginDragPlacement={handleBeginDragPlacement}
                dragAxis={dragAxis}
                transformMode={transformMode}
                rotateAxis={rotateAxis}
                previewExposure={previewExposure}
                syncCameraViewKey={syncCameraViewKey}
                editorControlMode={editorControlMode}
                editorMode
                onCameraInfoChange={handleCameraInfoChange}
                onCameraTransformChange={handleCameraTransformChange}
              />
            </div>
          </section>
        </section>

        {(isMobileEditor ? !leftPanelOpen : true) ? (
          <aside className={isMobileEditor ? "editor-drawer editor-drawer-inspector editor-drawer-mobile studio-panel studio-panel-scroll studio-panel-compact" : "editor-drawer editor-drawer-inspector studio-panel studio-panel-scroll studio-panel-compact"}>
            <div className="drawer-toolbar">
              <span className="panel-label">Inspector</span>
              <button
                type="button"
                className={showInspectorDetails ? "menu-item toolbar-chip-active" : "menu-item"}
                onClick={() => setShowInspectorDetails((current) => !current)}
              >
                {showInspectorDetails ? "詳細 ON" : "詳細"}
              </button>
            </div>
            <div className={isMobileEditor ? "mobile-inspector-tabs" : "inspector-tabs"}>
              <button
                type="button"
                className={activeInspector === "object" ? "menu-item toolbar-chip-active" : "menu-item"}
                onClick={() => {
                  setSelectedRigTarget(null);
                  setActiveInspector("object");
                }}
              >
                素材
              </button>
              <button
                type="button"
                className={activeInspector === "camera" ? "menu-item toolbar-chip-active" : "menu-item"}
                onClick={() => {
                  setSelectedRigTarget("camera");
                  setActiveInspector("camera");
                }}
              >
                カメラ
              </button>
              <button
                type="button"
                className={activeInspector === "light" ? "menu-item toolbar-chip-active" : "menu-item"}
                onClick={() => {
                  setSelectedRigTarget("light");
                  setActiveInspector("light");
                }}
              >
                光
              </button>
              <button type="button" className={activeInspector === "look" ? "menu-item toolbar-chip-active" : "menu-item"} onClick={() => setActiveInspector("look")}>
                見え方
              </button>
              <button type="button" className={activeInspector === "stage" ? "menu-item toolbar-chip-active" : "menu-item"} onClick={() => setActiveInspector("stage")}>
                舞台
              </button>
              <button type="button" className={activeInspector === "export" ? "menu-item toolbar-chip-active" : "menu-item"} onClick={() => setActiveInspector("export")}>
                出力
              </button>
            </div>
            {activeInspector === "stage" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">舞台</span>
                  <strong>背景と床</strong>
                </div>
                <div className="panel-details-body">
                <div className="quick-action-row">
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetStageAdjustments}>
                    リセット
                  </button>
                  <button
                    type="button"
                    className={
                      sceneState.ground.enabled
                        ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                        : "toolbar-chip toolbar-chip-button"
                    }
                    onClick={() => setGroundEnabled(!sceneState.ground.enabled)}
                  >
                    ground {sceneState.ground.enabled ? "ON" : "OFF"}
                  </button>
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={clearBackgroundImage}
                  >
                    遠景背景クリア
                  </button>
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={clearStageBackdropImage}
                  >
                    舞台背景 OFF
                  </button>
                </div>
                <label className="import-card">
                  <strong>舞台背景を差し替え</strong>
                  <span>image/*</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        importStageBackdropImage(file);
                      }
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                {showInspectorDetails ? (
                <div className="slider-stack">
                  <label className="slider-field">
                    <span>床 幅</span>
                    <input
                      type="range"
                      min="64"
                      max="320"
                      step="1"
                      value={sceneState.ground.width}
                      onChange={(event) => setGroundNumeric("width", Number(event.target.value))}
                    />
                    <strong>{sceneState.ground.width}</strong>
                  </label>
                  <label className="slider-field">
                    <span>床 奥行</span>
                    <input
                      type="range"
                      min="64"
                      max="320"
                      step="1"
                      value={sceneState.ground.depth}
                      onChange={(event) => setGroundNumeric("depth", Number(event.target.value))}
                    />
                    <strong>{sceneState.ground.depth}</strong>
                  </label>
                  <label className="slider-field">
                    <span>浮かせ量</span>
                    <input
                      type="range"
                      min="0"
                      max="12"
                      step="0.5"
                      value={sceneState.ground.plateFloat}
                      onChange={(event) => setGroundNumeric("plateFloat", Number(event.target.value))}
                    />
                    <strong>{sceneState.ground.plateFloat}</strong>
                  </label>
                </div>
                ) : null}
                </div>
              </section>
            ) : null}

            {activeInspector === "camera" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">カメラ</span>
                  <strong>位置と向き</strong>
                </div>
                <div className="panel-details-body">
                  <p className="panel-copy panel-copy-tight">
                    W/A/S/D でカメラマンを1pxずつ移動。押しっぱなしで連続移動します。
                  </p>
                  <div className="quick-action-row">
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetCameraAdjustments}>
                      リセット
                    </button>
                  </div>
                  <div className="vector-pad-stack">
                    {renderVectorPad("カメラを動かす", (axis, delta) =>
                      nudgeShotVector("position", axis, delta),
                      1,
                      "撮る場所を1pxずつ移動"
                    )}
                    {renderVectorPad("見る先を動かす", (axis, delta) =>
                      nudgeShotVector("target", axis, delta),
                      1,
                      "画面中心を1pxずつ調整"
                    )}
                  </div>
                  <div className="slider-stack">
                    <label className="slider-field">
                      <span>FOV</span>
                      <input
                        type="range"
                        min="6"
                        max="60"
                        step="1"
                        value={shotSelection.activeShot.camera.fov}
                        onChange={(event) => setShotFov(Number(event.target.value))}
                      />
                      <strong>{shotSelection.activeShot.camera.fov}</strong>
                    </label>
                  </div>
                  {showInspectorDetails ? (
                    <dl className="definition-list">
                      <div>
                        <dt>camera</dt>
                        <dd>[{shotSelection.activeShot.camera.position.join(", ")}]</dd>
                      </div>
                      <div>
                        <dt>target</dt>
                        <dd>[{shotSelection.activeShot.camera.target.join(", ")}]</dd>
                      </div>
                    </dl>
                  ) : null}
                </div>
              </section>
            ) : null}

            {activeInspector === "light" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">光</span>
                  <strong>主光源</strong>
                </div>
                <div className="panel-details-body">
                  <div className="quick-action-row">
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetLightAdjustments}>
                      リセット
                    </button>
                  </div>
                  <dl className="definition-list">
                    <div>
                      <dt>light</dt>
                      <dd>[{shotSelection.activeShot.lighting.directional.position.join(", ")}]</dd>
                    </div>
                    <div>
                      <dt>強さ</dt>
                      <dd>{shotSelection.activeShot.lighting.directional.intensity}</dd>
                    </div>
                    <div>
                      <dt>環境光</dt>
                      <dd>{shotSelection.activeShot.lighting.ambient.intensity}</dd>
                    </div>
                  </dl>
                  <div className="slider-stack">
                    <label className="slider-field">
                      <span>光X</span>
                      <input type="range" min="-180" max="180" step="1" value={shotSelection.activeShot.lighting.directional.position[0]} onChange={(event) => setDirectionalLightAxis(0, Number(event.target.value))} />
                      <strong>{shotSelection.activeShot.lighting.directional.position[0]}</strong>
                    </label>
                    <label className="slider-field">
                      <span>光Y</span>
                      <input type="range" min="0" max="180" step="1" value={shotSelection.activeShot.lighting.directional.position[1]} onChange={(event) => setDirectionalLightAxis(1, Number(event.target.value))} />
                      <strong>{shotSelection.activeShot.lighting.directional.position[1]}</strong>
                    </label>
                    <label className="slider-field">
                      <span>光Z</span>
                      <input type="range" min="-180" max="180" step="1" value={shotSelection.activeShot.lighting.directional.position[2]} onChange={(event) => setDirectionalLightAxis(2, Number(event.target.value))} />
                      <strong>{shotSelection.activeShot.lighting.directional.position[2]}</strong>
                    </label>
                    <label className="slider-field">
                      <span>主光源</span>
                      <input type="range" min="0" max="3" step="0.01" value={shotSelection.activeShot.lighting.directional.intensity} onChange={(event) => setShotDirectional(Number(event.target.value))} />
                      <strong>{shotSelection.activeShot.lighting.directional.intensity}</strong>
                    </label>
                    <label className="slider-field">
                      <span>環境光</span>
                      <input type="range" min="0" max="3" step="0.01" value={shotSelection.activeShot.lighting.ambient.intensity} onChange={(event) => setShotAmbient(Number(event.target.value))} />
                      <strong>{shotSelection.activeShot.lighting.ambient.intensity}</strong>
                    </label>
                  </div>
                </div>
              </section>
            ) : null}

            {activeInspector === "look" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">見え方</span>
                  <strong>レンズ / DOF / 露出</strong>
                </div>
                <div className="panel-details-body">
                <div className="quick-action-row">
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetLookAdjustments}>
                    リセット
                  </button>
                </div>
                <div className="property-chip-group">
                  <span className="property-chip-group-title">ルック preset</span>
                  <div className="quick-action-row">
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => applyLookPreset("natural")}>
                      自然
                    </button>
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => applyLookPreset("miniature")}>
                      ミニチュア
                    </button>
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => applyLookPreset("dramatic")}>
                      ドラマ
                    </button>
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => applyLookPreset("crisp")}>
                      クリア
                    </button>
                  </div>
                </div>

                <div className="property-chip-group">
                  <span className="property-chip-group-title">DOF</span>
                  <div className="quick-action-row">
                    <button
                      type="button"
                      className={
                        shotSelection.activeShot.dof.enabled
                          ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                          : "toolbar-chip toolbar-chip-button"
                      }
                      onClick={() => setShotDofEnabled(true)}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      className={
                        !shotSelection.activeShot.dof.enabled
                          ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                          : "toolbar-chip toolbar-chip-button"
                      }
                      onClick={() => setShotDofEnabled(false)}
                    >
                      OFF
                    </button>
                  </div>
                </div>

                <div className="property-chip-group">
                  <span className="property-chip-group-title">注視モード</span>
                  <div className="quick-action-row">
                    <button
                      type="button"
                      className={
                        shotSelection.activeShot.dof.focusObject
                          ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                          : "toolbar-chip toolbar-chip-button"
                      }
                      onClick={() => setShotFocusObject(selectedPlacement?.id)}
                      disabled={!selectedPlacement}
                    >
                      素材追従
                    </button>
                    <button
                      type="button"
                      className={
                        !shotSelection.activeShot.dof.focusObject
                          ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                          : "toolbar-chip toolbar-chip-button"
                      }
                      onClick={setShotFocusPointFromTarget}
                    >
                      手動
                    </button>
                  </div>
                </div>

                <div className="slider-stack">
                  <label className="slider-field">
                    <span>FOV</span>
                    <input
                      type="range"
                      min="6"
                      max="60"
                      step="1"
                      value={shotSelection.activeShot.camera.fov}
                      onChange={(event) => setShotFov(Number(event.target.value))}
                    />
                    <strong>{shotSelection.activeShot.camera.fov}</strong>
                  </label>
                  <label className="slider-field">
                    <span>ぼかし</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={shotSelection.activeShot.dof.blurStrength}
                      onChange={(event) => setShotBlur(Number(event.target.value))}
                    />
                    <strong>{shotSelection.activeShot.dof.blurStrength}</strong>
                  </label>
                  <label className="slider-field">
                    <span>露出</span>
                    <input
                      type="range"
                      min="0.8"
                      max="2.4"
                      step="0.01"
                      value={previewExposure}
                      onChange={(event) => setPreviewExposure(Number(event.target.value))}
                    />
                    <strong>{previewExposure.toFixed(2)}</strong>
                  </label>
                  {showInspectorDetails ? (
                    <>
                  <label className="slider-field">
                    <span>注視X</span>
                    <input
                      type="range"
                      min="-160"
                      max="160"
                      step="1"
                      value={(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[0]}
                      onChange={(event) => setShotFocusPointAxis(0, Number(event.target.value))}
                    />
                    <strong>{(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[0]}</strong>
                  </label>
                  <label className="slider-field">
                    <span>注視Y</span>
                    <input
                      type="range"
                      min="0"
                      max="160"
                      step="1"
                      value={(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[1]}
                      onChange={(event) => setShotFocusPointAxis(1, Number(event.target.value))}
                    />
                    <strong>{(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[1]}</strong>
                  </label>
                  <label className="slider-field">
                    <span>注視Z</span>
                    <input
                      type="range"
                      min="-160"
                      max="160"
                      step="1"
                      value={(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[2]}
                      onChange={(event) => setShotFocusPointAxis(2, Number(event.target.value))}
                    />
                    <strong>{(shotSelection.activeShot.dof.focusPoint ?? shotSelection.activeShot.camera.target)[2]}</strong>
                  </label>
                  <label className="slider-field">
                    <span>主光源</span>
                    <input
                      type="range"
                      min="0"
                      max="3"
                      step="0.01"
                      value={shotSelection.activeShot.lighting.directional.intensity}
                      onChange={(event) => setShotDirectional(Number(event.target.value))}
                    />
                    <strong>{shotSelection.activeShot.lighting.directional.intensity}</strong>
                  </label>
                  <label className="slider-field">
                    <span>環境光</span>
                    <input
                      type="range"
                      min="0"
                      max="3"
                      step="0.01"
                      value={shotSelection.activeShot.lighting.ambient.intensity}
                      onChange={(event) => setShotAmbient(Number(event.target.value))}
                    />
                    <strong>{shotSelection.activeShot.lighting.ambient.intensity}</strong>
                  </label>
                    </>
                  ) : null}
                </div>
                {showInspectorDetails ? (
                <div className="quick-action-row quick-action-row-stack">
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={() => setShotFocusObject(selectedPlacement?.id)}
                    disabled={!selectedPlacement}
                  >
                    素材を注視
                  </button>
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={setShotFocusPointFromSelectedPlacement}
                    disabled={!selectedPlacement}
                  >
                    素材位置を注視点に
                  </button>
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={setShotFocusPointFromTarget}
                  >
                    camera target を注視点に
                  </button>
                  <button
                    type="button"
                    className="toolbar-chip toolbar-chip-button"
                    onClick={() => setShotFocusObject(undefined)}
                  >
                    素材固定を解除
                  </button>
                </div>
                ) : null}
                </div>
              </section>
            ) : null}

            {activeInspector === "object" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">素材</span>
                  <strong>オブジェクト</strong>
                </div>
                <div className="panel-details-body">
                <div className="quick-action-row">
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetObjectAdjustments} disabled={!selectedPlacement}>
                    リセット
                  </button>
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={removeSelectedPlacement} disabled={!selectedPlacement}>
                    削除
                  </button>
                  <button
                    type="button"
                    className={
                      transformMode === "move"
                        ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                        : "toolbar-chip toolbar-chip-button"
                    }
                    onClick={() => setTransformMode("move")}
                  >
                    移動
                  </button>
                  <button
                    type="button"
                    className={
                      transformMode === "rotate"
                        ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                        : "toolbar-chip toolbar-chip-button"
                    }
                    onClick={() => setTransformMode("rotate")}
                  >
                    回転
                  </button>
                </div>
                {selectedAsset && selectedPlacement ? (
                  <>
                    <section className="inspector-tree">
                      <header className="inspector-tree-node inspector-tree-node-root">
                        <div className="inspector-tree-bullet" />
                        <div className="inspector-tree-content">
                          <strong>{selectedPlacement.id}</strong>
                          <span>{selectedAsset.assetId}</span>
                          <span>[{selectedPlacement.position.join(", ")}]</span>
                        </div>
                      </header>

                      <details className="inspector-tree-branch" open>
                        <summary>変形</summary>
                        <div className="inspector-tree-panel">
                          {renderVectorPad("移動", (axis, delta) => nudgeSelectedPlacement(axis, delta))}
                          <div className="quick-action-row">
                            <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementRotationY((selectedPlacement.rotationY ?? 0) - 15)}>回転 -15°</button>
                            <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementRotationY((selectedPlacement.rotationY ?? 0) + 15)}>回転 +15°</button>
                          </div>
                          <label className="slider-field">
                            <span>Y回転</span>
                            <input
                              type="range"
                              min="-180"
                              max="180"
                              step="1"
                              value={selectedPlacement.rotationY ?? 0}
                              onChange={(event) => setSelectedPlacementRotationY(Number(event.target.value))}
                            />
                            <strong>{selectedPlacement.rotationY ?? 0}°</strong>
                          </label>
                          {showInspectorDetails ? (
                          <div className="nudge-grid">
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelWidth", -1)}>幅 -1</button>
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelWidth", 1)}>幅 +1</button>
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelHeight", -1)}>高さ -1</button>
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelHeight", 1)}>高さ +1</button>
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelDepth", -1)}>奥行き -1</button>
                            <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelDepth", 1)}>奥行き +1</button>
                          </div>
                          ) : null}
                        </div>
                      </details>

                      <details className="inspector-tree-branch" open>
                        <summary>質感</summary>
                        <div className="inspector-tree-panel">
                          <div className="quick-action-row">
                            <button
                              type="button"
                              className={
                                (selectedPlacement.materialPreset ?? "default") === "default"
                                  ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                                  : "toolbar-chip toolbar-chip-button"
                              }
                              onClick={() => setSelectedPlacementMaterialPreset("default")}
                            >
                              ◻ 標準
                            </button>
                            <button
                              type="button"
                              className={
                                selectedPlacement.materialPreset === "plastic"
                                  ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                                  : "toolbar-chip toolbar-chip-button"
                              }
                              onClick={() => setSelectedPlacementMaterialPreset("plastic")}
                            >
                              ◌ プラスチック
                            </button>
                            <button
                              type="button"
                              className={
                                selectedPlacement.materialPreset === "metal"
                                  ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                                  : "toolbar-chip toolbar-chip-button"
                              }
                              onClick={() => setSelectedPlacementMaterialPreset("metal")}
                            >
                              ✦ メタル
                            </button>
                            <button
                              type="button"
                              className={
                                selectedPlacement.materialPreset === "mirror"
                                  ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                                  : "toolbar-chip toolbar-chip-button"
                              }
                              onClick={() => setSelectedPlacementMaterialPreset("mirror")}
                            >
                              ✧ ミラー
                            </button>
                          </div>
                        </div>
                      </details>

                      {showInspectorDetails ? (
                      <details className="inspector-tree-branch">
                        <summary>分類</summary>
                        <div className="inspector-tree-panel">
                          <div className="property-chip-group">
                            <span className="property-chip-group-title">種別</span>
                            <div className="quick-action-row">
                              <button type="button" className={selectedAsset.type === "character" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedAssetType("character")}>キャラクター</button>
                              <button type="button" className={selectedAsset.type === "foreground" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedAssetType("foreground")}>前景</button>
                              <button type="button" className={selectedAsset.type === "background" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedAssetType("background")}>背景</button>
                            </div>
                          </div>
                          <div className="property-chip-group">
                            <span className="property-chip-group-title">レイヤー</span>
                            <div className="quick-action-row">
                              <button type="button" className={selectedPlacement.layer === "main" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedPlacementLayer("main")}>main</button>
                              <button type="button" className={selectedPlacement.layer === "foreground" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedPlacementLayer("foreground")}>foreground</button>
                              <button type="button" className={selectedPlacement.layer === "background" ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedPlacementLayer("background")}>background</button>
                            </div>
                          </div>
                          <div className="property-chip-group">
                            <span className="property-chip-group-title">表示</span>
                            <div className="quick-action-row">
                              <button type="button" className={selectedPlacement.visible !== false ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedPlacementVisibility(true)}>表示</button>
                              <button type="button" className={selectedPlacement.visible === false ? "toolbar-chip toolbar-chip-button toolbar-chip-active" : "toolbar-chip toolbar-chip-button"} onClick={() => setSelectedPlacementVisibility(false)}>非表示</button>
                            </div>
                          </div>
                        </div>
                      </details>
                      ) : null}
                    </section>
                  </>
                ) : (
                  <p className="panel-copy">
                    preview 上の素材をクリックすると、この場所に調整だけ表示します。
                  </p>
                )}
                </div>
              </section>
            ) : null}

            {activeInspector === "export" ? (
              <section className="panel-details panel-details-static">
                <div className="panel-details-summary">
                  <span className="panel-label">出力</span>
                  <strong>JSON / URL</strong>
                </div>
                <div className="panel-details-body">
                  <div className="quick-action-row">
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={copySceneJson}>
                      JSON をコピー
                    </button>
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={downloadSceneJson}>
                      JSON を保存
                    </button>
                    <button type="button" className="toolbar-chip toolbar-chip-button" onClick={copyShareUrl}>
                      Viewer URL
                    </button>
                  </div>
                  <p className="panel-copy panel-copy-tight">{viewerShareUrl}</p>
                  {showInspectorDetails ? (
                    <pre className="export-preview">{exportedSceneJson}</pre>
                  ) : null}
                </div>
              </section>
            ) : null}
          </aside>
        ) : null}
      </section>

      <section className="editor-status-bar">
        <span>状態: {statusMessage}</span>
        <span>選択中: {selectedRigTarget ?? (selectedPlacementId || "none")}</span>
        <span>履歴: {historyPast.length} / redo {historyFuture.length}</span>
        <span>Grid: 1 unit snap</span>
        <span>Mode: {editorControlMode === "pov" ? "POV" : "OBJECT"}</span>
        <span>Space: POV/OBJECT</span>
        <span>WASD: カメラマン移動</span>
        <span>Route: {window.location.pathname}</span>
      </section>
    </main>
  );
}
