// Hook PostToolUse (Write|Edit): pasa el archivo por Prettier y ESLint.
// Recibe el JSON del hook por stdin. Exit 2 = errores de lint que Claude debe corregir.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const raw = readFileSync(0, "utf8").replace(/^﻿/, "");
let filePath;
try {
  filePath = JSON.parse(raw)?.tool_input?.file_path;
} catch {
  process.exit(0);
}
if (!filePath) process.exit(0);

const root = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const file = path.resolve(filePath);
const rel = path.relative(root, file);

// Fuera del proyecto o en carpetas excluidas.
if (rel.startsWith("..") || path.isAbsolute(rel)) process.exit(0);
if (/^(node_modules|\.next|references|\.playwright-mcp)([\\/]|$)/.test(rel)) {
  process.exit(0);
}
if (!existsSync(file)) process.exit(0);

const ext = path.extname(file).toLowerCase();
const codeExts = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const docExts = [".md", ".mdx"];
if (![...codeExts, ...docExts].includes(ext)) process.exit(0);

const run = (bin, args) =>
  spawnSync(process.execPath, [path.join(root, "node_modules", bin), ...args], {
    cwd: root,
    encoding: "utf8",
  });

const prettier = run("prettier/bin/prettier.cjs", ["--write", file]);
if (prettier.status !== 0) {
  console.error(
    `Prettier falló en ${rel}:\n${prettier.stderr}${prettier.stdout}`,
  );
  process.exit(2);
}

if (codeExts.includes(ext)) {
  const eslint = run("eslint/bin/eslint.js", ["--fix", file]);
  if (eslint.status !== 0) {
    console.error(
      `ESLint encontró errores en ${rel}:\n${eslint.stdout}${eslint.stderr}`,
    );
    process.exit(2);
  }
}
