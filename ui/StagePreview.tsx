import { useEffect, useRef, useState } from "react";
import * as stagePreviewModule from "../rendering/createStagePreview";
import type {
  SceneDefinition,
  ShotDefinition
} from "../runtime/scene/types";
import type { ResolvedSceneObject } from "../runtime/scene/resolveSceneRuntime";

interface StagePreviewProps {
  scene: SceneDefinition;
  shot: ShotDefinition;
  resolvedObjects: ResolvedSceneObject[];
  activeShotId: string;
  availableShots: string[];
  defaultShotId: string;
  title?: string;
  showShotLabel?: boolean;
  compact?: boolean;
  showHeader?: boolean;
  selectedPlacementId?: string;
  selectedRigTarget?: "camera" | "light" | "camera-target" | null;
  onSelectPlacement?: (placementId: string) => void;
  onSelectRigTarget?: (target: "camera" | "light" | "camera-target") => void;
  onDragPlacement?: (placementId: string, position: [number, number, number]) => void;
  onRotatePlacement?: (placementId: string, rotationY: number) => void;
  onDragRigTarget?: (target: "camera" | "light" | "camera-target", position: [number, number, number]) => void;
  onNudgeCameraTarget?: (axis: 0 | 1 | 2, delta: number) => void;
  onBeginDragPlacement?: (placementId: string) => void;
  dragAxis?: "free" | "x" | "y" | "z";
  transformMode?: "move" | "rotate";
  rotateAxis?: "x" | "y" | "z";
  previewExposure?: number;
  syncCameraViewKey?: number;
  editorControlMode?: "pov" | "object";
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

export function StagePreview({
  scene,
  shot,
  resolvedObjects,
  activeShotId = "main",
  availableShots = [],
  defaultShotId = "main",
  title,
  showShotLabel = false,
  compact = false,
  showHeader = true,
  selectedPlacementId,
  selectedRigTarget,
  onSelectPlacement,
  onSelectRigTarget,
  onDragPlacement,
  onRotatePlacement,
  onDragRigTarget,
  onNudgeCameraTarget,
  onBeginDragPlacement,
  dragAxis = "free",
  transformMode = "move",
  rotateAxis = "y",
  previewExposure = 1.35,
  syncCameraViewKey = 0,
  editorControlMode = "pov",
  editorMode = false,
  onCameraInfoChange,
  onCameraTransformChange
}: StagePreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const createPreview =
    "createStagePreview" in stagePreviewModule &&
    typeof stagePreviewModule.createStagePreview === "function"
      ? stagePreviewModule.createStagePreview
      : typeof stagePreviewModule.default === "function"
        ? stagePreviewModule.default
        : null;
  const previewRef = useRef<ReturnType<NonNullable<typeof createPreview>> | null>(null);
  const previousShotIdRef = useRef(activeShotId);
  const previousSyncCameraViewKeyRef = useRef(syncCameraViewKey);
  const lastSizeRef = useRef({ width: 0, height: 0 });
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    const mountNode = mountRef.current;
    if (!mountNode) {
      return;
    }

    if (!createPreview) {
      setPreviewError("createStagePreview export が見つかりません");
      return;
    }

    setPreviewError("");

    let preview: ReturnType<NonNullable<typeof createPreview>> | null = null;

    try {
      preview = createPreview(mountNode, scene, shot, resolvedObjects, {
        selectedPlacementId,
        onSelectPlacement,
        onSelectRigTarget,
        onDragPlacement,
        onRotatePlacement,
        onDragRigTarget,
        onBeginDragPlacement,
        dragAxis,
        transformMode,
        rotateAxis,
        editorControlMode,
        previewExposure,
        editorMode,
        onCameraInfoChange,
        onCameraTransformChange
      });
      previewRef.current = preview;
    } catch (error) {
      const message =
        error instanceof Error ? error.stack || error.message : String(error);
      setPreviewError(message);
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (
        width <= 0 ||
        height <= 0 ||
        (lastSizeRef.current.width === width && lastSizeRef.current.height === height)
      ) {
        return;
      }

      lastSizeRef.current = { width, height };
      window.requestAnimationFrame(() => {
        preview.resize(width, height);
      });
    });

    resizeObserver.observe(mountNode);
    const initialWidth = Math.round(mountNode.clientWidth);
    const initialHeight = Math.round(mountNode.clientHeight);
    lastSizeRef.current = { width: initialWidth, height: initialHeight };
    preview.resize(initialWidth, initialHeight);

    return () => {
      resizeObserver.disconnect();
      preview.dispose();
      previewRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!previewRef.current) {
      return;
    }

    try {
      const shouldSyncCameraView =
        previousSyncCameraViewKeyRef.current !== syncCameraViewKey;
      previewRef.current.update(scene, shot, resolvedObjects, {
        selectedPlacementId,
        onSelectPlacement,
        onSelectRigTarget,
        onDragPlacement,
        onRotatePlacement,
        onDragRigTarget,
        onBeginDragPlacement,
        dragAxis,
        transformMode,
        rotateAxis,
        editorControlMode,
        previewExposure,
        editorMode,
        onCameraInfoChange,
        onCameraTransformChange
      }, {
        resetCamera:
          !editorMode ||
          previousShotIdRef.current !== activeShotId ||
          shouldSyncCameraView
      });
      previousShotIdRef.current = activeShotId;
      previousSyncCameraViewKeyRef.current = syncCameraViewKey;
      setPreviewError("");
    } catch (error) {
      const message =
        error instanceof Error ? error.stack || error.message : String(error);
      setPreviewError(message);
    }
  }, [
    activeShotId,
    dragAxis,
    editorMode,
    editorControlMode,
    onBeginDragPlacement,
    onCameraInfoChange,
    onCameraTransformChange,
    onDragPlacement,
    onRotatePlacement,
    onDragRigTarget,
    onSelectPlacement,
    onSelectRigTarget,
    previewExposure,
    syncCameraViewKey,
    resolvedObjects,
    scene,
    selectedPlacementId,
    selectedRigTarget,
    shot,
    transformMode,
    rotateAxis
  ]);

  return (
    <section className={compact ? "stage-card stage-card-compact" : "stage-card"}>
      {showHeader ? (
        <header className="stage-header">
          <div>
            <h2>{title ?? "Preview"}</h2>
          </div>
          {showShotLabel ? (
            <div className="stage-header-meta">
              <span className="toolbar-chip">{activeShotId}</span>
            </div>
          ) : null}
        </header>
      ) : null}

      <div ref={mountRef} className="stage-canvas">
        {editorMode ? (
          <div
            className={
              editorControlMode === "object"
                ? "viewport-reticle viewport-reticle-object"
                : "viewport-reticle"
            }
            aria-hidden="true"
          >
            <span />
          </div>
        ) : null}
        {editorMode && !compact && (selectedRigTarget === "camera" || selectedRigTarget === "camera-target") && onNudgeCameraTarget ? (
          <div className="camera-target-overlay">
            <span className="panel-label">見る先</span>
            <div className="camera-target-pad">
              <button type="button" className="camera-target-pad-button" onClick={() => onNudgeCameraTarget(1, 2)}>
                ↑
              </button>
              <button type="button" className="camera-target-pad-button" onClick={() => onNudgeCameraTarget(0, -2)}>
                ←
              </button>
              <button type="button" className="camera-target-pad-button camera-target-pad-center" onClick={() => onSelectRigTarget?.("camera-target")}>
                ◎
              </button>
              <button type="button" className="camera-target-pad-button" onClick={() => onNudgeCameraTarget(0, 2)}>
                →
              </button>
              <button type="button" className="camera-target-pad-button" onClick={() => onNudgeCameraTarget(1, -2)}>
                ↓
              </button>
            </div>
          </div>
        ) : null}
        {previewError ? (
          <div className="stage-fallback">
            <strong>プレビューを初期化できませんでした</strong>
            <pre>{previewError}</pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export default StagePreview;
