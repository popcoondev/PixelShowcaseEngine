import fs from "node:fs/promises";
import path from "node:path";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial
} from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

const publicDir = path.resolve("public");

class NodeFileReader {
  constructor() {
    this.onloadend = null;
    this.result = null;
  }

  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }

  async readAsDataURL(blob) {
    const buffer = Buffer.from(await blob.arrayBuffer());
    this.result = `data:${blob.type || "application/octet-stream"};base64,${buffer.toString("base64")}`;
    this.onloadend?.();
  }
}

globalThis.FileReader = NodeFileReader;

async function ensureDir(targetPath) {
  await fs.mkdir(targetPath, { recursive: true });
}

function exportGltf(root) {
  const exporter = new GLTFExporter();

  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (typeof result === "string") {
          resolve(result);
          return;
        }

        resolve(JSON.stringify(result, null, 2));
      },
      (error) => reject(error),
      {
        binary: false,
        onlyVisible: true
      }
    );
  });
}

function createHeroPlate() {
  const root = new Group();

  const mainPlate = new Mesh(
    new BoxGeometry(1, 1.5, 0.2),
    new MeshStandardMaterial({
      color: "#f2d489",
      roughness: 0.92,
      metalness: 0.02
    })
  );
  mainPlate.position.set(0, 0.75, 0);
  root.add(mainPlate);

  const topAccent = new Mesh(
    new BoxGeometry(0.72, 0.22, 0.22),
    new MeshStandardMaterial({
      color: "#fff0bc",
      roughness: 0.88,
      metalness: 0.01
    })
  );
  topAccent.position.set(0, 1.28, 0.02);
  root.add(topAccent);

  return root;
}

function createForegroundPlate() {
  const root = new Group();

  const leftGrass = new Mesh(
    new BoxGeometry(0.55, 0.8, 0.16),
    new MeshStandardMaterial({
      color: "#8ea257",
      roughness: 0.96,
      metalness: 0.01
    })
  );
  leftGrass.position.set(-0.18, 0.4, 0);
  root.add(leftGrass);

  const rightGrass = new Mesh(
    new BoxGeometry(0.55, 0.7, 0.16),
    new MeshStandardMaterial({
      color: "#7f934d",
      roughness: 0.96,
      metalness: 0.01
    })
  );
  rightGrass.position.set(0.2, 0.35, 0.01);
  root.add(rightGrass);

  const base = new Mesh(
    new BoxGeometry(1.3, 0.14, 0.18),
    new MeshStandardMaterial({
      color: "#667645",
      roughness: 0.97,
      metalness: 0.01
    })
  );
  base.position.set(0, 0.07, -0.01);
  root.add(base);

  return root;
}

await ensureDir(path.join(publicDir, "assets/characters"));
await ensureDir(path.join(publicDir, "assets/foreground"));

await fs.writeFile(
  path.join(publicDir, "assets/characters/eliot01.gltf"),
  await exportGltf(createHeroPlate()),
  "utf8"
);

await fs.writeFile(
  path.join(publicDir, "assets/foreground/grass_frame01.gltf"),
  await exportGltf(createForegroundPlate()),
  "utf8"
);

console.log("Generated sample glTF assets in public/assets");
