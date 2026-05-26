declare module "three/examples/jsm/loaders/GLTFLoader.js" {
  import { Group, Loader, LoadingManager } from "three";

  export interface GLTF {
    scene: Group;
  }

  export class GLTFLoader extends Loader {
    constructor(manager?: LoadingManager);
    loadAsync(
      url: string,
      onProgress?: (event: ProgressEvent<EventTarget>) => void
    ): Promise<GLTF>;
  }
}
