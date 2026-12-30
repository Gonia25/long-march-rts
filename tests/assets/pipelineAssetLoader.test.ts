import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findPipelineAsset } from "../../src/assets/pipelineAssetLoader.js";
import type { PipelineManifest } from "../../src/assets/pipelineAssetLoader.js";

const manifestPath = path.join(
  process.cwd(),
  "public/assets/age1/pipeline/manifest.json",
);

function readManifest(): PipelineManifest {
  return JSON.parse(readFileSync(manifestPath, "utf8")) as PipelineManifest;
}

describe("Age 1 pipeline manifest", () => {
  it("lists converted props with three LODs each", () => {
    const manifest = readManifest();
    expect(manifest.schema).toBe(1);
    expect(manifest.era).toBe("age01");
    expect(manifest.assets.length).toBeGreaterThanOrEqual(10);
    for (const asset of manifest.assets) {
      expect(asset.lods.close).toMatch(/pipeline\/glb\/.+_close\.glb$/);
      expect(asset.lods.combat).toMatch(/_combat\.glb$/);
      expect(asset.lods.strategic).toMatch(/_strategic\.glb$/);
      expect(asset.triangles.close).toBeGreaterThan(0);
    }
  });

  it("resolves ids for scatter placement", () => {
    const manifest = readManifest();
    const pine = findPipelineAsset(manifest, "tree_pine");
    expect(pine?.category).toBe("tree");
    const fence = findPipelineAsset(manifest, "fence_simple");
    expect(fence?.tags).toContain("wood");
  });
});