#!/usr/bin/env node
/**
 * Long March bulk asset pipeline — fetch CC0 sources, stylize, LOD, manifest + contact sheet.
 *
 * Usage: node tools/asset-pipeline/run.mjs --era age01
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { buildContactSheet } from "./lib/contactSheet.mjs";
import { processSourceGlb, readGlb, stampMetadata, writeGlb } from "./lib/transform.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

function parseArgs(argv) {
  const era = argv.includes("--era") ? argv[argv.indexOf("--era") + 1] : "age01";
  const dryRun = argv.includes("--dry-run");
  return { era, dryRun };
}

async function readJson(rel) {
  const raw = await fs.readFile(path.join(ROOT, rel), "utf8");
  return JSON.parse(raw);
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await ensureDir(path.dirname(dest));
  await fs.writeFile(dest, buf);
  return buf.length;
}

async function fileSize(file) {
  const st = await fs.stat(file);
  return st.size;
}

function relPublic(abs) {
  const pub = path.join(ROOT, "public");
  return path.relative(pub, abs).split(path.sep).join("/");
}

export async function runPipeline({ era, dryRun } = {}) {
  const style = await readJson(`tools/asset-pipeline/eras/${era}.style.json`);
  const catalog = await readJson(`tools/asset-pipeline/catalog/${era}.sources.json`);
  const outRoot = path.join(ROOT, catalog.outputDir);
  const glbOut = path.join(outRoot, "glb");
  const cacheDir = path.join(__dirname, ".cache", era);
  await ensureDir(glbOut);
  await ensureDir(cacheDir);

  const manifest = {
    schema: 1,
    era: catalog.era,
    generatedAt: new Date().toISOString(),
    styleRef: `tools/asset-pipeline/eras/${era}.style.json`,
    assets: [],
  };

  const thumbCells = [];
  let downloadedBytes = 0;

  for (const entry of catalog.entries) {
    const cacheName = createHash("sha1").update(entry.sourceUrl).digest("hex").slice(0, 12);
    const cachePath = path.join(cacheDir, `${entry.id}_${cacheName}.glb`);
    console.log(`→ ${entry.id}`);
    if (!dryRun) {
      if (!(await exists(cachePath))) {
        const n = await download(entry.sourceUrl, cachePath);
        downloadedBytes += n;
      } else {
        downloadedBytes += await fileSize(cachePath);
      }
      if (downloadedBytes > 25 * 1024 * 1024) {
        throw new Error("Download budget exceeded 25 MB for this run");
      }
    }

    if (dryRun) continue;

    const { closeDoc, combatDoc, strategicDoc, preview, triangleCounts } = await processSourceGlb(
      cachePath,
      style,
      entry.category,
    );

    const lodPaths = {};
    for (const [lod, doc] of [
      ["close", closeDoc],
      ["combat", combatDoc],
      ["strategic", strategicDoc],
    ]) {
      const fileName = `${entry.id}_${lod}.glb`;
      const abs = path.join(glbOut, fileName);
      stampMetadata(doc, {
        era: catalog.era,
        id: entry.id,
        lod,
        category: entry.category,
        materialHints: style.materials,
        teamMaskAttribute: "_TEAMMASK",
      });
      await writeGlb(doc, abs);
      lodPaths[lod] = relPublic(abs);
    }

    thumbCells.push({ id: entry.id, positions: preview.positions, colors: preview.colors });

    manifest.assets.push({
      id: entry.id,
      category: entry.category,
      tags: entry.tags,
      license: entry.license,
      sourceUrl: entry.sourceUrl,
      lods: lodPaths,
      triangles: triangleCounts,
      placement: {
        groundOffset: 0,
        defaultScale: 1,
        castShadow: entry.category !== "rock",
      },
    });
  }

  if (!dryRun && thumbCells.length) {
    const sheetPath = path.join(outRoot, "age01_contact_sheet.jpg");
    await buildContactSheet(thumbCells, sheetPath);
    manifest.preview = relPublic(sheetPath);
  }

  if (!dryRun) {
    const manifestPath = path.join(outRoot, "manifest.json");
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`\nWrote ${manifest.assets.length} assets → ${path.relative(ROOT, manifestPath)}`);
    console.log(`Downloaded/cache read ~${(downloadedBytes / 1024).toFixed(0)} KiB this run`);
  }

  return manifest;
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("run.mjs")) {
  const opts = parseArgs(process.argv.slice(2));
  runPipeline(opts).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}