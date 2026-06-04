import { defineConfig } from "vite";
import ts from "typescript";

const DEP_IMPORTS = new Map([
  ["react", "/node_modules/.vite/deps/react.js"],
  ["react-dom/client", "/node_modules/.vite/deps/react-dom_client.js"],
  ["react/jsx-dev-runtime", "/node_modules/.vite/deps/react_jsx-dev-runtime.js"],
  ["three", "/node_modules/.vite/deps/three.js"],
  [
    "three/examples/jsm/controls/OrbitControls.js",
    "/node_modules/.vite/deps/three_examples_jsm_controls_OrbitControls__js.js"
  ],
  [
    "three/examples/jsm/controls/TransformControls.js",
    "/node_modules/.vite/deps/three_examples_jsm_controls_TransformControls__js.js"
  ],
  [
    "three/examples/jsm/loaders/GLTFLoader.js",
    "/node_modules/.vite/deps/three_examples_jsm_loaders_GLTFLoader__js.js"
  ],
  [
    "three/examples/jsm/postprocessing/BokehPass.js",
    "/node_modules/.vite/deps/three_examples_jsm_postprocessing_BokehPass__js.js"
  ],
  [
    "three/examples/jsm/postprocessing/EffectComposer.js",
    "/node_modules/.vite/deps/three_examples_jsm_postprocessing_EffectComposer__js.js"
  ],
  [
    "three/examples/jsm/postprocessing/RenderPass.js",
    "/node_modules/.vite/deps/three_examples_jsm_postprocessing_RenderPass__js.js"
  ]
]);

function rewriteRuntimeImports(code) {
  let nextCode = code;
  for (const [specifier, replacement] of DEP_IMPORTS) {
    nextCode = nextCode
      .replaceAll(`from "${specifier}"`, `from "${replacement}"`)
      .replaceAll(`from '${specifier}'`, `from '${replacement}'`)
      .replaceAll(`import("${specifier}")`, `import("${replacement}")`)
      .replaceAll(`import('${specifier}')`, `import('${replacement}')`);
  }
  nextCode = nextCode.replace(
    /import\s+\{\s*([^}]+)\s*\}\s+from\s+["']\/node_modules\/\.vite\/deps\/react_jsx-dev-runtime\.js["'];/g,
    (_statement, imports) => {
      const bindings = imports
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [source, alias] = part.split(/\s+as\s+/);
          return alias ? `${source.trim()}: ${alias.trim()}` : source.trim();
        })
        .join(", ");
      return `import __pseJsxDevRuntime from "/node_modules/.vite/deps/react_jsx-dev-runtime.js";\nconst { ${bindings} } = __pseJsxDevRuntime;`;
    }
  );
  nextCode = nextCode.replace(
    /import\s+\{\s*([^}]+)\s*\}\s+from\s+["']\/node_modules\/\.vite\/deps\/react\.js["'];/g,
    (_statement, imports) => {
      const bindings = imports
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [source, alias] = part.split(/\s+as\s+/);
          return alias ? `${source.trim()}: ${alias.trim()}` : source.trim();
        })
        .join(", ");
      return `import __pseReactRuntime from "/node_modules/.vite/deps/react.js";\nconst { ${bindings} } = __pseReactRuntime;`;
    }
  );
  return nextCode;
}

function transpileProjectTsx() {
  return {
    name: "pse-transpile-project-tsx",
    enforce: "pre",
    transform(code, id) {
      const filename = id.split("?")[0];
      if (!/\.(?:tsx|ts)$/.test(filename) || filename.includes("/node_modules/")) {
        return null;
      }
      const output = ts.transpileModule(code, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSXDev,
          jsxImportSource: "react",
          sourceMap: false
        },
        fileName: filename
      });
      return {
        code: rewriteRuntimeImports(output.outputText),
        map: null
      };
    }
  };
}

export default defineConfig({
  plugins: [transpileProjectTsx()],
  optimizeDeps: {
    include: [
      "react",
      "react-dom/client",
      "react/jsx-dev-runtime",
      "three",
      "three/examples/jsm/controls/OrbitControls.js",
      "three/examples/jsm/controls/TransformControls.js",
      "three/examples/jsm/loaders/GLTFLoader.js",
      "three/examples/jsm/postprocessing/BokehPass.js",
      "three/examples/jsm/postprocessing/EffectComposer.js",
      "three/examples/jsm/postprocessing/RenderPass.js"
    ]
  },
  server: {
    allowedHosts: true
  }
});
