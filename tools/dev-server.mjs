import { execFile, spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const port = process.env.PSE_DEV_PORT ?? "4180";
const host = process.env.PSE_DEV_HOST ?? "127.0.0.1";
const viteBin = join(rootDir, "node_modules", ".bin", "vite");
const viteConfig = join(rootDir, "tools", "vite.dev.config.mjs");

function execFileText(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { cwd: rootDir }, (error, stdout) => {
      if (error) {
        resolve("");
        return;
      }
      resolve(stdout.trim());
    });
  });
}

async function killExistingPortUsers() {
  const stdout = await execFileText("lsof", ["-ti", `tcp:${port}`]);
  const pids = stdout
    .split(/\s+/u)
    .map((pid) => Number(pid))
    .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);

  if (pids.length === 0) {
    return;
  }

  console.log(`Clearing port ${port}: ${pids.join(", ")}`);
  await Promise.all(
    pids.map(
      (pid) =>
        new Promise((resolve) => {
          execFile("kill", [String(pid)], () => resolve());
        })
    )
  );
}

async function main() {
  await access(viteBin);
  await access(viteConfig);
  await killExistingPortUsers();

  const vite = spawn(
    viteBin,
    ["--config", viteConfig, "--host", host, "--port", port, "--strictPort"],
    {
      cwd: rootDir,
      stdio: "inherit"
    }
  );

  vite.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
