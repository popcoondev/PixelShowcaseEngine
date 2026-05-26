import { useMemo } from "react";
import { StagePreview } from "../ui/StagePreview";
import {
  loadAssetLibrary,
  loadSampleSceneForPath
} from "../runtime/scene/loadSampleScene";
import {
  resolveSceneRuntime,
  resolveShotSelection
} from "../runtime/scene/resolveSceneRuntime";

export function App() {
  const scene = useMemo(() => loadSampleSceneForPath(window.location.pathname), []);
  const assetLibrary = useMemo(() => loadAssetLibrary(), []);
  const runtimeScene = useMemo(
    () => resolveSceneRuntime(scene, assetLibrary),
    [assetLibrary, scene]
  );
  const shotSelection = useMemo(
    () => resolveShotSelection(scene, window.location.search),
    [scene]
  );
  const availableShots = useMemo(() => Object.keys(scene.shots), [scene]);
  const hasShotFallback =
    shotSelection.requestedShotId !== null &&
    shotSelection.requestedShotId !== shotSelection.activeShotId;

  return (
    <main className="app-shell">
      <header className="hero-bar">
        <div>
          <p className="eyebrow">Pixel Showcase Engine MVP1</p>
          <h1>{scene.title}</h1>
          <p className="lede">
            Viewer scaffold for a composition-first showcase runtime. This route
            loads a stage scene and its saved shot instead of a free-roam camera.
          </p>
        </div>
        <div className="route-chip">Route: {window.location.pathname}</div>
      </header>

      <section className="viewer-layout">
        <StagePreview
          scene={runtimeScene.scene}
          resolvedObjects={runtimeScene.resolvedObjects}
          shot={shotSelection.activeShot}
          activeShotId={shotSelection.activeShotId}
          availableShots={availableShots}
          defaultShotId={scene.defaultShot}
        />

        <aside className="info-panel">
          <section className="panel-block">
            <p className="panel-label">Stage</p>
            <h2>{scene.sceneId}</h2>
            <dl className="definition-list">
              <div>
                <dt>Default shot</dt>
                <dd>{scene.defaultShot}</dd>
              </div>
              <div>
                <dt>Active shot</dt>
                <dd>{shotSelection.activeShotId}</dd>
              </div>
              <div>
                <dt>Objects</dt>
                <dd>{runtimeScene.resolvedObjects.length}</dd>
              </div>
              <div>
                <dt>Ground</dt>
                <dd>
                  {scene.ground.width} x {scene.ground.depth}
                </dd>
              </div>
            </dl>
          </section>

          <section className="panel-block">
            <p className="panel-label">Shot</p>
            <h2>Composition Data</h2>
            <dl className="definition-list">
              <div>
                <dt>FOV</dt>
                <dd>{shotSelection.activeShot.camera.fov}</dd>
              </div>
              <div>
                <dt>Focus object</dt>
                <dd>{shotSelection.activeShot.dof.focusObject ?? "none"}</dd>
              </div>
              <div>
                <dt>DOF</dt>
                <dd>{shotSelection.activeShot.dof.enabled ? "enabled" : "disabled"}</dd>
              </div>
              <div>
                <dt>Directional</dt>
                <dd>{shotSelection.activeShot.lighting.directional.intensity}</dd>
              </div>
            </dl>
          </section>

          <section className="panel-block">
            <p className="panel-label">Shots</p>
            <h2>Available Compositions</h2>
            {hasShotFallback ? (
              <p className="shot-note">
                Requested shot `{shotSelection.requestedShotId}` was not found,
                so the runtime fell back to `{scene.defaultShot}`.
              </p>
            ) : (
              <p className="shot-note">
                Shot selection is resolved by runtime without changing stage
                data.
              </p>
            )}
            {runtimeScene.missingAssetIds.length > 0 ? (
              <p className="shot-note">
                Missing assets: {runtimeScene.missingAssetIds.join(", ")}
              </p>
            ) : null}
          </section>

          <section className="panel-block">
            <p className="panel-label">Current scope</p>
            <ul className="compact-list">
              <li>Scene and Shot contracts are loaded from JSON.</li>
              <li>Asset metadata resolves through a dedicated runtime registry.</li>
              <li>Shot selection falls back to the default composition safely.</li>
            </ul>
          </section>
        </aside>
      </section>
    </main>
  );
}
