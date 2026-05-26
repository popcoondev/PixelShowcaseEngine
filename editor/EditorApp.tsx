import { useCallback, useEffect, useMemo, useState } from "react";
import { StagePreview } from "../ui/StagePreview";
import {
  loadAssetLibrary,
  loadSampleSceneForPath
} from "../runtime/scene/loadSampleScene";
import {
  resolveSceneRuntime,
  resolveShotSelection
} from "../runtime/scene/resolveSceneRuntime";
import type {
  AssetMetadata,
  AssetType,
  Layer,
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

const EDITOR_DRAFT_KEY = "pixel-showcase-engine/editor-draft";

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

function roundShotValue(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampTargetY(value: number): number {
  return Math.max(2, roundShotValue(value));
}

function normalizeAssetId(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/u, "")
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "") || "imported_asset";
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
      layer,
      visible: true
    };
  }

  return {
    id: createPlacementId(asset.assetId, placements),
    asset: asset.assetId,
    position: [mainCount * 12 - 6, 2, 0],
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
  const startsCompact =
    typeof window !== "undefined" && window.innerWidth <= 960;
  const scene = useMemo(() => loadSampleSceneForPath(window.location.pathname), []);
  const [sceneState, setSceneState] = useState(scene);
  const [assetLibrary, setAssetLibrary] = useState(() => loadAssetLibrary());
  const [placements, setPlacements] = useState(scene.objects);
  const [shots, setShots] = useState(scene.shots);
  const [leftPanelOpen, setLeftPanelOpen] = useState(!startsCompact);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [isStageDragOver, setIsStageDragOver] = useState(false);
  const [assetSearch, setAssetSearch] = useState("");
  const [assetTypeFilter, setAssetTypeFilter] = useState<AssetType | "all">("all");
  const [cameraInfo, setCameraInfo] = useState({
    azimuthDeg: 0,
    polarDeg: 0,
    distance: 0
  });
  const [dragAxis, setDragAxis] = useState<"free" | "x" | "y" | "z">("free");
  const [previewExposure, setPreviewExposure] = useState(1.35);
  const [selectedPlacementId, setSelectedPlacementId] = useState(
    scene.objects[0]?.id ?? ""
  );
  const [statusMessage, setStatusMessage] = useState("準備完了");
  const [historyPast, setHistoryPast] = useState<EditorSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorSnapshot[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState("");
  const [draftAvailable, setDraftAvailable] = useState(false);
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
  const stageStatusLabel = selectedResolvedObject
    ? `${selectedResolvedObject.placement.id} @ [${selectedResolvedObject.placement.position.join(", ")}]`
    : "未選択";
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
  const filteredAssetLibrary = useMemo(() => {
    const needle = assetSearch.trim().toLowerCase();

    return assetLibrary.filter((asset) => {
      const matchesType = assetTypeFilter === "all" || asset.type === assetTypeFilter;
      const matchesSearch =
        needle.length === 0 ||
        asset.label.toLowerCase().includes(needle) ||
        asset.assetId.toLowerCase().includes(needle);

      return matchesType && matchesSearch;
    });
  }, [assetLibrary, assetSearch, assetTypeFilter]);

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

    setPlacements((currentPlacements) => {
      const nextPlacement = createPlacementForAsset(asset, currentPlacements);
      setSelectedPlacementId(nextPlacement.id);
      setStatusMessage(options?.statusLabel ?? `${asset.label} をステージへ追加しました`);
      return [...currentPlacements, nextPlacement];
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
    setPlacements((currentPlacements) =>
      setPlacementPosition(currentPlacements, placementId, position)
    );
    setSelectedPlacementId(placementId);
    setStatusMessage(`${placementId} をドラッグ移動`);
  };

  const handleSelectPlacement = useCallback((placementId: string) => {
    setSelectedPlacementId(placementId);
    setStatusMessage(`${placementId} を選択`);
  }, []);

  const handleDragPlacement = useCallback(
    (placementId: string, position: [number, number, number]) => {
      dragSelectedPlacement(placementId, position);
    },
    []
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
    const objectUrl = URL.createObjectURL(file);
    const assetId = createPlacementId(normalizeAssetId(file.name), placements);
    const isDotplateJson = lowerName.endsWith(".dp.json") || lowerName.endsWith(".plate.json");

    const importedAsset: AssetMetadata = {
      assetId,
      label: file.name.replace(/\.[^.]+$/u, ""),
      type: "character",
      glb: objectUrl,
      source: isDotplateJson ? "dotplatepro-json" : "gltf",
      buildType: isDotplateJson ? "voxel" : "merged-plate",
      pixelWidth: 32,
      pixelHeight: 32,
      pixelDepth: 12,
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
    const objectUrl = URL.createObjectURL(file);
    setSceneState((currentScene) => ({
      ...currentScene,
      environment: {
        ...currentScene.environment,
        backgroundImage: objectUrl,
        backgroundMode: "image"
      }
    }));
    setStatusMessage(`${file.name} を背景画像として読み込みました`);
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

  return (
    <main className="app-shell editor-shell">
      <header className="editor-menu-bar">
        <div className="menu-cluster">
          <span className="menu-brand">Pixel Showcase Engine</span>
          <button type="button" className="menu-item" onClick={undoEditorChange} disabled={!canUndo}>
            戻す
          </button>
          <button type="button" className="menu-item" onClick={redoEditorChange} disabled={!canRedo}>
            やり直し
          </button>
          <button type="button" className="menu-item" onClick={() => setLeftPanelOpen((current) => !current)}>
            {leftPanelOpen ? "左パネルを隠す" : "左パネルを開く"}
          </button>
          <button type="button" className="menu-item" onClick={() => setRightPanelOpen((current) => !current)}>
            {rightPanelOpen ? "右パネルを隠す" : "右パネルを開く"}
          </button>
          <button type="button" className="menu-item" onClick={restoreDraft} disabled={!draftAvailable}>
            下書きを戻す
          </button>
          <button type="button" className="menu-item" onClick={clearDraft} disabled={!draftAvailable}>
            下書きを破棄
          </button>
        </div>
        <div className="menu-cluster menu-cluster-static">
          <span className="menu-item menu-item-static">シーン: {scene.sceneId}</span>
          <span className="menu-item menu-item-static">ショット: {shotSelection.activeShotId}</span>
          <span className="menu-item menu-item-static">配置: {placements.length}</span>
        </div>
      </header>

      <section
        className={
          leftPanelOpen && rightPanelOpen
            ? "editor-layout"
            : leftPanelOpen
              ? "editor-layout editor-layout-right-collapsed"
              : rightPanelOpen
                ? "editor-layout editor-layout-left-collapsed"
                : "editor-layout editor-layout-both-collapsed"
        }
      >
        {leftPanelOpen ? (
          <aside className="studio-panel studio-panel-scroll studio-panel-compact">
            <details className="panel-details" open>
              <summary>
                <span className="panel-label">読込</span>
                <strong>外部ファイル</strong>
              </summary>
              <div className="panel-details-body">
                <div className="import-grid">
                  <label className="import-card">
                    <strong>Scene JSON を開く</strong>
                    <span>.json</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void importSceneJson(file);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <label className="import-card">
                    <strong>素材を追加</strong>
                    <span>.glb / .gltf / .dp.json</span>
                    <input
                      type="file"
                      accept=".glb,.gltf,.json"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void importAssetFile(file);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <label className="import-card">
                    <strong>背景画像</strong>
                    <span>image/*</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          importBackgroundImage(file);
                        }
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            </details>

            <details className="panel-details" open>
              <summary>
                <span className="panel-label">素材</span>
                <strong>ライブラリ</strong>
              </summary>
              <div className="panel-details-body">
                <div className="asset-filter-bar">
                  <input
                    className="asset-search-input"
                    type="search"
                    placeholder="素材名で検索"
                    value={assetSearch}
                    onChange={(event) => setAssetSearch(event.target.value)}
                  />
                  {assetSearch ? (
                    <button
                      type="button"
                      className="toolbar-chip toolbar-chip-button"
                      onClick={() => setAssetSearch("")}
                    >
                      検索をクリア
                    </button>
                  ) : null}
                  <div className="quick-action-row">
                    {(["all", "character", "foreground", "background"] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={
                          assetTypeFilter === type
                            ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                            : "toolbar-chip toolbar-chip-button"
                        }
                        onClick={() => setAssetTypeFilter(type)}
                      >
                        {type === "all" ? "すべて" : type}
                      </button>
                    ))}
                  </div>
                </div>
                <ul className="tray-list">
                  {filteredAssetLibrary.map((asset) => (
                    <li key={asset.assetId} className="tray-item">
                      <strong>{asset.label}</strong>
                      <span>{asset.type}</span>
                      <span>
                        {asset.pixelWidth} x {asset.pixelHeight} x {asset.pixelDepth}
                      </span>
                      <button
                        type="button"
                        className="asset-add-button"
                        onClick={() => addAssetToScene(asset)}
                      >
                        ステージに追加
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="panel-copy panel-copy-muted">
                  {filteredAssetLibrary.length} / {assetLibrary.length} 件
                </p>
                {filteredAssetLibrary.length === 0 ? (
                  <p className="panel-copy">条件に合う素材はありません。</p>
                ) : null}
              </div>
            </details>
          </aside>
        ) : null}

        <section className="editor-stage-column">
          <section className="viewport-toolbar">
            <div className="viewport-toolbar-main">
              <p className="eyebrow">Viewport First</p>
              <strong>左ドラッグで配置。右ドラッグで視点。ホイールでズーム。</strong>
            </div>
            <div className="quick-action-row">
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={undoEditorChange} disabled={!canUndo}>
                戻す
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={redoEditorChange} disabled={!canRedo}>
                やり直し
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={framePlacementInShot}>
                選択へ寄せる
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={setStageAngleShot}>
                斜めビュー
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={setTopDownShot}>
                俯瞰ビュー
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={removeSelectedPlacement}>
                選択中を削除
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetPlacements}>
                配置を戻す
              </button>
              <button type="button" className="toolbar-chip toolbar-chip-button" onClick={resetShots}>
                構図を戻す
              </button>
            </div>
          </section>

          <section className="studio-stage-hud">
            <div className="hud-pill">
              <span className="toolbar-label">選択中</span>
              <strong>{stageStatusLabel}</strong>
            </div>
            <div className="hud-pill">
              <span className="toolbar-label">今やること</span>
              <strong>素材を入れる → クリック → 少し動かしてドラッグ開始</strong>
            </div>
            <div className="hud-pill">
              <span className="toolbar-label">ショット</span>
              <strong>{shotSelection.activeShotId}</strong>
            </div>
            <div className="hud-pill">
              <span className="toolbar-label">drag 軸</span>
              <strong>{dragAxis}</strong>
            </div>
            <div className="hud-pill">
              <span className="toolbar-label">露出</span>
              <strong>{previewExposure.toFixed(2)}</strong>
            </div>
          </section>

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
            {selectedPlacement && selectedAsset ? (
              <div className="viewport-selection-overlay">
                <div className="viewport-selection-card">
                  <div className="viewport-selection-header">
                    <div>
                      <span className="panel-label">選択中</span>
                      <strong>{selectedPlacement.id}</strong>
                    </div>
                    <button
                      type="button"
                      className="toolbar-chip toolbar-chip-button"
                      onClick={framePlacementInShot}
                    >
                      寄せる
                    </button>
                  </div>
                  <div className="viewport-selection-meta">
                    <span>{selectedAsset.label}</span>
                    <span>[{selectedPlacement.position.join(", ")}]</span>
                  </div>
                  <div className="quick-action-row">
                    {([
                      ["free", "自由", "1"],
                      ["x", "X 固定", "2"],
                      ["y", "Y 固定", "3"],
                      ["z", "Z 固定", "4"]
                    ] as const).map(([axis, label, shortcut]) => (
                      <button
                        key={axis}
                        type="button"
                        className={
                          dragAxis === axis
                            ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                            : "toolbar-chip toolbar-chip-button"
                        }
                        onClick={() => setDragAxis(axis)}
                      >
                        {label} <span className="chip-shortcut">{shortcut}</span>
                      </button>
                    ))}
                  </div>
                  <div className="viewport-selection-grid">
                    <button type="button" className="nudge-button gizmo-button gizmo-button-x" onClick={() => nudgeSelectedPlacement(0, -1)}>
                      X-
                    </button>
                    <button type="button" className="nudge-button gizmo-button gizmo-button-x" onClick={() => nudgeSelectedPlacement(0, 1)}>
                      X+
                    </button>
                    <button type="button" className="nudge-button gizmo-button gizmo-button-y" onClick={() => nudgeSelectedPlacement(1, -1)}>
                      Y-
                    </button>
                    <button type="button" className="nudge-button gizmo-button gizmo-button-y" onClick={() => nudgeSelectedPlacement(1, 1)}>
                      Y+
                    </button>
                    <button type="button" className="nudge-button gizmo-button gizmo-button-z" onClick={() => nudgeSelectedPlacement(2, -1)}>
                      Z-
                    </button>
                    <button type="button" className="nudge-button gizmo-button gizmo-button-z" onClick={() => nudgeSelectedPlacement(2, 1)}>
                      Z+
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            <div className="viewport-axis-overlay">
              <div className="viewport-axis-card">
                <span className="panel-label">座標ガイド</span>
                <div className="viewport-axis-legend">
                  <span className="axis-chip axis-chip-x">X 左右</span>
                  <span className="axis-chip axis-chip-y">Y 高さ</span>
                  <span className="axis-chip axis-chip-z">Z 奥行き</span>
                </div>
                <div className="viewport-axis-meta">
                  <span>drag {dragAxis}</span>
                  <span>yaw {cameraInfo.azimuthDeg}°</span>
                  <span>pitch {cameraInfo.polarDeg}°</span>
                  <span>dist {cameraInfo.distance}</span>
                </div>
              </div>
            </div>
            {isStageDragOver ? (
              <div className="viewport-drop-overlay">
                <strong>ここにファイルをドロップ</strong>
                <span>Scene JSON / glTF / GLB / dp.json / 背景画像</span>
              </div>
            ) : null}
            <StagePreview
              scene={runtimeScene.scene}
              resolvedObjects={runtimeScene.resolvedObjects}
              shot={shotSelection.activeShot}
              activeShotId={shotSelection.activeShotId}
              availableShots={availableShots}
              defaultShotId={scene.defaultShot}
              selectedPlacementId={selectedPlacementId}
              onSelectPlacement={handleSelectPlacement}
              onDragPlacement={handleDragPlacement}
              onBeginDragPlacement={handleBeginDragPlacement}
              dragAxis={dragAxis}
              previewExposure={previewExposure}
              editorMode
              onCameraInfoChange={handleCameraInfoChange}
            />
          </div>
        </section>

        {rightPanelOpen ? (
          <aside className="studio-panel studio-panel-scroll studio-panel-compact">
            <details className="panel-details" open>
              <summary id="stage-placements">
                <span className="panel-label">選択</span>
                <strong>配置中の素材</strong>
              </summary>
              <div className="panel-details-body">
                <ul className="tray-list">
                  {runtimeScene.resolvedObjects.map(({ placement, asset }) => (
                    <li key={placement.id}>
                      <button
                        type="button"
                        className={
                          placement.id === selectedPlacementId
                            ? "tray-item tray-item-button tray-item-active"
                            : "tray-item tray-item-button"
                        }
                        onClick={() => setSelectedPlacementId(placement.id)}
                      >
                        <strong>{placement.id}</strong>
                        <span>{asset.assetId}</span>
                        <span>[{placement.position.join(", ")}]</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </details>

            <details className="panel-details" open>
              <summary>
                <span className="panel-label">表示</span>
                <strong>Layer visibility</strong>
              </summary>
              <div className="panel-details-body">
                <div className="quick-action-row quick-action-row-stack">
                  {(["main", "foreground", "background"] as const).map((layer) => {
                    const isVisible = layerVisibility.get(layer) ?? true;
                    return (
                      <button
                        key={layer}
                        type="button"
                        className={
                          isVisible
                            ? "toolbar-chip toolbar-chip-button toolbar-chip-active"
                            : "toolbar-chip toolbar-chip-button"
                        }
                        onClick={() => setLayerVisibility(layer, !isVisible)}
                      >
                        {layer} {isVisible ? "ON" : "OFF"}
                      </button>
                    );
                  })}
                </div>
              </div>
            </details>

            <details className="panel-details" open>
              <summary>
                <span className="panel-label">舞台</span>
                <strong>背景と床</strong>
              </summary>
              <div className="panel-details-body">
                <div className="quick-action-row">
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
                    背景クリア
                  </button>
                </div>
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
              </div>
            </details>

            <details className="panel-details" open>
              <summary id="shot-inspector">
                <span className="panel-label">構図</span>
                <strong>カメラと光</strong>
              </summary>
              <div className="panel-details-body">
                <dl className="definition-list">
                  <div>
                    <dt>FOV</dt>
                    <dd>{shotSelection.activeShot.camera.fov}</dd>
                  </div>
                  <div>
                    <dt>camera</dt>
                    <dd>[{shotSelection.activeShot.camera.position.join(", ")}]</dd>
                  </div>
                  <div>
                    <dt>target</dt>
                    <dd>[{shotSelection.activeShot.camera.target.join(", ")}]</dd>
                  </div>
                  <div>
                    <dt>注視対象</dt>
                    <dd>{shotSelection.activeShot.dof.focusObject ?? "none"}</dd>
                  </div>
                  <div>
                    <dt>ぼかし</dt>
                    <dd>{shotSelection.activeShot.dof.blurStrength}</dd>
                  </div>
                </dl>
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
                </div>
                <div className="nudge-grid">
                  <button type="button" className="nudge-button" onClick={() => adjustShotFov(-1)}>
                    FOV -1
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotFov(1)}>
                    FOV +1
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotBlur(-0.02)}>
                    ぼかし -0.02
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotBlur(0.02)}>
                    ぼかし +0.02
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotDirectional(-0.05)}>
                    主光源 -0.05
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotDirectional(0.05)}>
                    主光源 +0.05
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotAmbient(-0.05)}>
                    環境光 -0.05
                  </button>
                  <button type="button" className="nudge-button" onClick={() => adjustShotAmbient(0.05)}>
                    環境光 +0.05
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 0, -2)}>
                    camera X -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 0, 2)}>
                    camera X +2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 1, -2)}>
                    camera Y -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 1, 2)}>
                    camera Y +2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 2, -2)}>
                    camera Z -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("position", 2, 2)}>
                    camera Z +2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 0, -2)}>
                    target X -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 0, 2)}>
                    target X +2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 1, -2)}>
                    target Y -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 1, 2)}>
                    target Y +2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 2, -2)}>
                    target Z -2
                  </button>
                  <button type="button" className="nudge-button" onClick={() => nudgeShotVector("target", 2, 2)}>
                    target Z +2
                  </button>
                </div>
              </div>
            </details>

            <details className="panel-details" open>
              <summary>
                <span className="panel-label">変形</span>
                <strong>移動と素材調整</strong>
              </summary>
              <div className="panel-details-body">
                {selectedAsset && selectedPlacement ? (
                  <>
                    <dl className="definition-list">
                      <div>
                        <dt>assetId</dt>
                        <dd>{selectedAsset.assetId}</dd>
                      </div>
                      <div>
                        <dt>layer</dt>
                        <dd>{selectedPlacement.layer}</dd>
                      </div>
                      <div>
                        <dt>座標</dt>
                        <dd>[{selectedPlacement.position.join(", ")}]</dd>
                      </div>
                    </dl>
                    <div className="nudge-grid">
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(0, -1)}>
                        X -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(0, 1)}>
                        X +1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(1, -1)}>
                        Y -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(1, 1)}>
                        Y +1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(2, -1)}>
                        Z -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => nudgeSelectedPlacement(2, 1)}>
                        Z +1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelWidth", -1)}>
                        幅 -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelWidth", 1)}>
                        幅 +1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelHeight", -1)}>
                        高さ -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelHeight", 1)}>
                        高さ +1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelDepth", -1)}>
                        奥行き -1
                      </button>
                      <button type="button" className="nudge-button" onClick={() => adjustSelectedAssetDimension("pixelDepth", 1)}>
                        奥行き +1
                      </button>
                    </div>
                    <div className="quick-action-row quick-action-row-stack">
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedAssetType("character")}>
                        character
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedAssetType("foreground")}>
                        foreground
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedAssetType("background")}>
                        background
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementLayer("main")}>
                        layer main
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementLayer("foreground")}>
                        layer foreground
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementLayer("background")}>
                        layer background
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementVisibility(true)}>
                        表示
                      </button>
                      <button type="button" className="toolbar-chip toolbar-chip-button" onClick={() => setSelectedPlacementVisibility(false)}>
                        非表示
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="panel-copy">ステージ上の素材を選ぶと、ここに最小限の調整だけ出ます。</p>
                )}
              </div>
            </details>

            <details className="panel-details">
              <summary id="scene-export">
                <span className="panel-label">保存</span>
                <strong>Scene JSON</strong>
              </summary>
              <div className="panel-details-body">
                <div className="quick-action-row">
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={copySceneJson}>
                    JSON をコピー
                  </button>
                  <button type="button" className="toolbar-chip toolbar-chip-button" onClick={downloadSceneJson}>
                    JSON を保存
                  </button>
                </div>
                <details className="export-details">
                  <summary>JSON を開く</summary>
                  <pre className="export-preview">{exportedSceneJson}</pre>
                </details>
              </div>
            </details>
          </aside>
        ) : null}
      </section>

      <section className="editor-status-bar">
        <span>状態: {statusMessage}</span>
        <span>選択中: {selectedPlacementId || "none"}</span>
        <span>履歴: {historyPast.length} / redo {historyFuture.length}</span>
        <span>Grid: 1 unit snap</span>
        <span>下書き: {draftSavedAt ? new Date(draftSavedAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "none"}</span>
        <span>Route: {window.location.pathname}</span>
      </section>

      <nav className="mobile-action-dock" aria-label="モバイル操作">
        <button
          type="button"
          className={leftPanelOpen ? "mobile-dock-button mobile-dock-button-active" : "mobile-dock-button"}
          onClick={() => setLeftPanelOpen((current) => !current)}
        >
          素材
        </button>
        <button
          type="button"
          className={rightPanelOpen ? "mobile-dock-button mobile-dock-button-active" : "mobile-dock-button"}
          onClick={() => setRightPanelOpen((current) => !current)}
        >
          設定
        </button>
        <button type="button" className="mobile-dock-button" onClick={framePlacementInShot}>
          寄せる
        </button>
        <button type="button" className="mobile-dock-button" onClick={setTopDownShot}>
          俯瞰
        </button>
        <button type="button" className="mobile-dock-button" onClick={undoEditorChange} disabled={!canUndo}>
          戻す
        </button>
      </nav>
    </main>
  );
}
