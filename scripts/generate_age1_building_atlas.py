#!/usr/bin/env python3
"""Paint the original Age 1 building texture atlas (hand-painted look).

Writes public/assets/age1/buildings/atlas.png as a 1024x1024 RGB PNG.
No third-party image libraries required.
"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

SIZE = 1024
TILE = 256
OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "age1" / "buildings" / "atlas.png"


def clamp(v: float, lo: float = 0.0, hi: float = 255.0) -> int:
    return int(max(lo, min(hi, v)))


def hash2(x: int, y: int, seed: int) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return (n & 0xFFFFFF) / 16777215.0


def value_noise(x: float, y: float, seed: int) -> float:
    x0 = math.floor(x)
    y0 = math.floor(y)
    fx = x - x0
    fy = y - y0
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)
    n00 = hash2(int(x0), int(y0), seed)
    n10 = hash2(int(x0) + 1, int(y0), seed)
    n01 = hash2(int(x0), int(y0) + 1, seed)
    n11 = hash2(int(x0) + 1, int(y0) + 1, seed)
    nx0 = n00 + (n10 - n00) * sx
    nx1 = n01 + (n11 - n01) * sx
    return nx0 + (nx1 - nx0) * sy


def fbm(x: float, y: float, seed: int, octaves: int = 4) -> float:
    amp = 0.5
    freq = 1.0
    total = 0.0
    norm = 0.0
    for i in range(octaves):
        total += value_noise(x * freq, y * freq, seed + i * 19) * amp
        norm += amp
        amp *= 0.5
        freq *= 2.03
    return total / norm


def mix(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        clamp(a[0] + (b[0] - a[0]) * t),
        clamp(a[1] + (b[1] - a[1]) * t),
        clamp(a[2] + (b[2] - a[2]) * t),
    )


def paint_thatch(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    strand = math.sin((u * 38.0 + fbm(u * 6.0, v * 2.0, 11) * 2.4) * math.pi)
    layer = math.sin(v * 22.0 + fbm(u * 3.0, v * 8.0, 17) * 1.6)
    n = fbm(u * 10.0, v * 10.0, 3)
    base = mix((168, 132, 62), (214, 176, 92), 0.45 + 0.4 * n)
    dark = mix(base, (92, 64, 28), 0.35 + 0.25 * abs(strand))
    lit = mix(dark, (232, 198, 118), 0.22 + 0.2 * max(0.0, layer))
    return lit


def paint_hide(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 5.0, v * 5.0, 29)
    blotch = fbm(u * 2.2, v * 2.2, 41)
    base = mix((92, 62, 38), (138, 96, 58), n)
    return mix(base, (64, 42, 28), blotch * 0.45)


def paint_timber(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    grain = math.sin((v * 28.0 + fbm(u * 4.0, v * 1.5, 7) * 3.0) * math.pi)
    plank = 0.12 if (px % 42) < 2 else 0.0
    n = fbm(u * 8.0, v * 3.0, 13)
    base = mix((118, 78, 42), (164, 112, 62), 0.4 + 0.4 * n)
    wood = mix(base, (78, 48, 26), 0.25 + 0.2 * abs(grain) + plank)
    return wood


def paint_stone(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    cell_x = px // 42
    cell_y = py // 34
    edge = 1.0 if (px % 42) < 3 or (py % 34) < 3 else 0.0
    n = fbm(u * 7.0 + cell_x, v * 7.0 + cell_y, 53)
    base = mix((112, 108, 98), (158, 152, 140), n)
    return mix(base, (72, 70, 66), edge * 0.7)


def paint_dirt(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 9.0, v * 9.0, 61)
    pebble = 1.0 if hash2(px, py, 71) > 0.93 else 0.0
    base = mix((92, 70, 42), (132, 102, 62), n)
    return mix(base, (150, 140, 120), pebble * 0.55)


def paint_cloth(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    weave = 0.08 * math.sin(u * 70.0) + 0.08 * math.sin(v * 70.0)
    n = fbm(u * 6.0, v * 6.0, 83)
    shade = 0.82 + 0.12 * n + weave
    c = clamp(255 * shade)
    return (c, c, clamp(c * 0.98))


def paint_fire(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 8.0, v * 8.0, 97)
    heat = max(0.0, 1.0 - abs(u - 0.5) * 1.6) * (0.35 + 0.65 * (1.0 - v))
    core = mix((255, 214, 92), (255, 120, 32), 1.0 - heat)
    return mix((48, 18, 10), core, min(1.0, heat + n * 0.25))


def paint_rope(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    twist = math.sin((u * 18.0 + v * 26.0) * math.pi)
    n = fbm(u * 12.0, v * 12.0, 101)
    base = mix((150, 122, 72), (188, 158, 96), n)
    return mix(base, (96, 74, 42), 0.3 + 0.25 * abs(twist))


def paint_char(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 8.0, v * 8.0, 109)
    crack = 1.0 if abs(math.sin((u * 14.0 + n) * math.pi)) > 0.92 else 0.0
    base = mix((42, 32, 26), (78, 52, 36), n)
    return mix(base, (168, 62, 28), crack * 0.55)


def paint_daub(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 6.0, v * 6.0, 127)
    crack = 1.0 if fbm(u * 14.0, v * 14.0, 131) > 0.72 else 0.0
    base = mix((168, 150, 118), (198, 180, 142), n)
    return mix(base, (120, 104, 82), crack * 0.4)


def paint_grain(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    row = math.sin(v * 36.0 + fbm(u * 4.0, v * 2.0, 139) * 2.0)
    n = fbm(u * 10.0, v * 10.0, 149)
    soil = mix((86, 64, 36), (118, 88, 48), n)
    crop = mix((92, 122, 48), (168, 154, 62), 0.5 + 0.5 * row)
    return mix(soil, crop, 0.55 + 0.25 * n)


def paint_berry(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 8.0, v * 8.0, 157)
    leaf = mix((46, 86, 38), (78, 122, 52), n)
    berry = hash2(px // 6, py // 6, 163) > 0.82
    return (148, 32, 48) if berry else leaf


def paint_logs(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    ring = math.sin((math.hypot(u - 0.5, (v * 4.0) % 1.0 - 0.5) * 28.0) * math.pi)
    n = fbm(u * 5.0, v * 9.0, 167)
    base = mix((108, 72, 40), (150, 104, 58), n)
    return mix(base, (72, 46, 26), 0.25 + 0.2 * abs(ring))


def paint_stretched_hide(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 4.0, v * 4.0, 173)
    edge = min(u, v, 1.0 - u, 1.0 - v)
    base = mix((176, 142, 96), (210, 178, 124), n)
    return mix(base, (92, 64, 40), 0.55 if edge < 0.06 else 0.0)


def paint_banner(px: int, py: int) -> tuple[int, int, int]:
    return paint_cloth(px, py)


def paint_plaster_band(px: int, py: int) -> tuple[int, int, int]:
    u = px / TILE
    v = py / TILE
    n = fbm(u * 5.0, v * 5.0, 181)
    stripe = 0.18 if 0.38 < v < 0.62 else 0.0
    base = mix((186, 168, 132), (214, 196, 158), n)
    return mix(base, (92, 78, 58), stripe)


PAINTERS = [
    paint_thatch,
    paint_hide,
    paint_timber,
    paint_stone,
    paint_dirt,
    paint_cloth,
    paint_fire,
    paint_rope,
    paint_char,
    paint_daub,
    paint_grain,
    paint_berry,
    paint_logs,
    paint_stretched_hide,
    paint_banner,
    paint_plaster_band,
]


def write_png(path: Path, width: int, height: int, rgb: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + rgb[y * width * 3 : (y + 1) * width * 3] for y in range(height))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def main() -> None:
    pixels = bytearray(SIZE * SIZE * 3)
    for tile_index, painter in enumerate(PAINTERS):
        tx = tile_index % 4
        ty = tile_index // 4
        for ly in range(TILE):
            for lx in range(TILE):
                r, g, b = painter(lx, ly)
                x = tx * TILE + lx
                y = ty * TILE + ly
                i = (y * SIZE + x) * 3
                pixels[i] = r
                pixels[i + 1] = g
                pixels[i + 2] = b
    write_png(OUT, SIZE, SIZE, bytes(pixels))
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
