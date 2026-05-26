import { useEffect, useRef, useState } from "react";
import { createStagePreview } from "../rendering/createStagePreview";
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

export function StagePreview({
  scene,
  shot,
  resolvedObjects,
  activeShotId = "main",
  availableShots = [],
  defaultShotId = "main",
  selectedPlacementId,
  onSelectPlacement,
  onDragPlacement,
  onBeginDragPlacement,
  dragAxis = "free",
  previewExposure = 1.35,
  editorMode = false,
  onCameraInfoChange
}: StagePreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [previewError, setPreviewError] = useState("");
  const headerMessage = editorMode
    ? "左ドラッグで素材移動。視点はドラッグとホイールで調整できます。"
    : "保存済み Scene / Shot を使って現在の構図を表示します。";
  const footerMessage = editorMode
    ? "素材をクリックで選択し、ドラッグで移動。ホイールでズーム、右ドラッグで視点調整。"
    : "ステージ上の素材は直接クリックで選択でき、ドラッグで位置を動かせます。";

  useEffect(() => {
    const mountNode = mountRef.current;
    if (!mountNode) {
      return;
    }

    setPreviewError("");

    let preview: ReturnType<typeof createStagePreview> | null = null;

    try {
      preview = createStagePreview(mountNode, scene, shot, resolvedObjects, {
        selectedPlacementId,
        onSelectPlacement,
        onDragPlacement,
        onBeginDragPlacement,
        dragAxis,
        previewExposure,
        editorMode,
        onCameraInfoChange
      });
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

      preview.resize(entry.contentRect.width, entry.contentRect.height);
    });

    resizeObserver.observe(mountNode);
    preview.resize(mountNode.clientWidth, mountNode.clientHeight);

    return () => {
      resizeObserver.disconnect();
      preview.dispose();
    };
  }, [dragAxis, editorMode, onBeginDragPlacement, onCameraInfoChange, onDragPlacement, onSelectPlacement, previewExposure, resolvedObjects, scene, selectedPlacementId, shot]);

  return (
    <section className="stage-card">
      <header className="stage-header">
        <div>
          <p className="panel-label">プレビュー</p>
          <h2>{editorMode ? "ステージ編集" : "ステージ表示"}</h2>
        </div>
        <div className="stage-header-meta">
          <p>{headerMessage}</p>
          <div className="shot-chip-row">
            {availableShots.map((shotId) => {
              const href =
                shotId === defaultShotId
                  ? window.location.pathname
                  : `${window.location.pathname}?shot=${encodeURIComponent(shotId)}`;

              return (
                <a
                  key={shotId}
                  href={href}
                  className={
                    shotId === activeShotId
                      ? "shot-chip shot-chip-active"
                      : "shot-chip"
                  }
                >
                  {shotId}
                </a>
              );
            })}
          </div>
        </div>
      </header>

      <div ref={mountRef} className="stage-canvas">
        {previewError ? (
          <div className="stage-fallback">
            <strong>プレビューを初期化できませんでした</strong>
            <pre>{previewError}</pre>
          </div>
        ) : null}
      </div>

      <footer className="stage-footer">
        <p>{footerMessage}</p>
      </footer>
    </section>
  );
}
