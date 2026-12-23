"""Generate crisp pixel-art UI frames and icons matching the 3x Dead Cells 3D pixel grid."""
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets" / "ui"
OUT.mkdir(parents=True, exist_ok=True)

# Palette (Industrial Steel + Brass + Scalp Accent)
T = (0, 0, 0, 0)
INK = (14, 17, 24, 255)
DARK = (26, 32, 44, 255)
STEEL = (54, 65, 84, 255)
STEEL_HI = (98, 114, 140, 255)
STEEL_B = (142, 160, 186, 255)
BRASS = (212, 148, 56, 255)
BRASS_HI = (246, 206, 108, 255)
BRASS_LO = (138, 86, 30, 255)
WARN = (224, 84, 46, 255)
CYAN = (76, 232, 246, 255)
SKIN = (226, 166, 132, 255)
SKIN_LO = (168, 102, 74, 255)


def make_grid(w, h, bg=T):
    return [[bg for _ in range(w)] for _ in range(h)]


def save_px(grid, name, scale=3):
    h, w = len(grid), len(grid[0])
    im = Image.new("RGBA", (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = grid[y][x]
    if scale > 1:
        im = im.resize((w * scale, h * scale), Image.Resampling.NEAREST)
    im.save(OUT / name)


def draw_frame(w, h, fill=DARK, rim=STEEL, hi=STEEL_HI, rivet=BRASS_HI):
    g = make_grid(w, h, fill)
    for x in range(w):
        g[0][x] = INK
        g[h - 1][x] = INK
        if 1 <= x < w - 1:
            g[1][x] = hi
            g[h - 2][x] = rim
    for y in range(h):
        g[y][0] = INK
        g[y][w - 1] = INK
        if 1 <= y < h - 1:
            g[y][1] = hi if y < h - 2 else rim
            g[y][w - 2] = rim
    # Inner bevel
    for x in range(2, w - 2):
        g[2][x] = INK
        g[h - 3][x] = INK
    for y in range(2, h - 2):
        g[y][2] = INK
        g[y][w - 3] = INK
    # Corner rivets
    for ry, rx in [(1, 1), (1, w - 2), (h - 2, 1), (h - 2, w - 2)]:
        g[ry][rx] = rivet
    # Cut outer corners for crisp industrial chamfer
    for cy, cx in [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]:
        g[cy][cx] = T
    return g


def draw_icon(rows, cmap):
    h = len(rows)
    w = len(rows[0])
    g = make_grid(w, h, T)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in cmap:
                g[y][x] = cmap[ch]
    return g


def main():
    # 9-slice frames (at 1x pixel art, scaled 3x -> 9-slice border 12px)
    save_px(draw_frame(36, 18, DARK, STEEL, STEEL_HI, BRASS_HI), "ui_top_bar.png", 3)
    save_px(draw_frame(32, 24, DARK, STEEL, STEEL_HI, BRASS), "ui_btn_frame.png", 3)
    save_px(draw_frame(44, 36, (18, 22, 30, 245), STEEL, BRASS, BRASS_HI), "ui_modal_frame.png", 3)

    cm = {
        ".": T, "#": INK, "s": STEEL, "S": STEEL_HI, "W": STEEL_B,
        "b": BRASS, "B": BRASS_HI, "d": BRASS_LO, "r": WARN, "c": CYAN,
        "k": SKIN, "K": SKIN_LO,
    }

    icons = {
        "ico_hub.png": [
            "................",
            ".......##.......",
            "......#BB#......",
            ".....#BBBB#.....",
            "....#BB##BB#....",
            "...#BB#..#BB#...",
            "..#BB#....#BB#..",
            "..####S##S####..",
            "....#SS##SS#....",
            "....#SSbbSS#....",
            "....#SSbbSS#....",
            "....#SSbbSS#....",
            "....#SSbbSS#....",
            "....########....",
            "................",
            "................",
        ],
        "ico_sound.png": [
            "................",
            "........##......",
            ".......#SS#..#..",
            "......#SSS#.#c#.",
            "..#####SSS#..#c#",
            ".#SSSS#SSS#.#.#c",
            ".#SSSS#SSS#.#c#c",
            ".#SSSS#SSS#.#c#c",
            ".#SSSS#SSS#.#.#c",
            "..#####SSS#..#c#",
            "......#SSS#.#c#.",
            ".......#SS#..#..",
            "........##......",
            "................",
            "................",
            "................",
        ],
        "ico_sound_off.png": [
            "................",
            "........##......",
            ".......#SS#.....",
            "......#SSS#.....",
            "..#####SSS#.#r#.",
            ".#SSSS#SSS#..#r#",
            ".#SSSS#SSS#...#r",
            ".#SSSS#SSS#..#r#",
            ".#SSSS#SSS#.#r#.",
            "..#####SSS#.....",
            "......#SSS#.....",
            ".......#SS#.....",
            "........##......",
            "................",
            "................",
            "................",
        ],
        "ico_reset.png": [
            "................",
            ".....######.....",
            "...##BBBBBB##...",
            "..#BB######BB#..",
            ".#BB#......#BB#.",
            ".#BB#....##BBBB#",
            ".#BB#.....#BBBB#",
            ".#BB#......###..",
            ".#BB#...........",
            ".#BB#......#BB#.",
            "..#BB######BB#..",
            "...##BBBBBB##...",
            ".....######.....",
            "................",
            "................",
            "................",
        ],
        "ico_pore.png": [
            "................",
            ".......##.......",
            "......#WW#......",
            "......#WW#......",
            "....#.#WW#.#....",
            "...#S##WW##S#...",
            "....#.#WW#.#....",
            "......#WW#......",
            "...##########...",
            "..#kkkkkkkkkk#..",
            ".#kkkKK##KKkkk#.",
            ".#kkkkKKKKkkkk#.",
            ".#kkkkkkkkkkkk#.",
            "..############..",
            "................",
            "................",
        ],
        "ico_pulse.png": [
            "................",
            "........###.....",
            ".......#BB#.....",
            "......#BB#......",
            ".....#BB#.......",
            "....#BBBBBB#....",
            "...#BBBBBB#.....",
            "........#B#.....",
            ".......#BB#.....",
            "......#BB#......",
            ".....#BB#.......",
            "....#BB#........",
            "....###.........",
            "................",
            "................",
            "................",
        ],
        "ico_grip.png": [
            "................",
            "....##....##....",
            "...#rr#..#rr#...",
            "...#rr#..#rr#...",
            "...#SS#..#SS#...",
            "...#SS#..#SS#...",
            "...#SS#..#SS#...",
            "...#SS####SS#...",
            "....#SSSSSS#....",
            ".....#SSSS#.....",
            "......####......",
            ".....#c..c#.....",
            "....#c....c#....",
            "................",
            "................",
            "................",
        ],
        "ico_die.png": [
            "................",
            "....########....",
            "..##SSSSSSSS##..",
            ".#SS#bbbbbb#SS#.",
            ".#S#bb####bb#S#.",
            "#SS#b##..##b#SS#",
            "#SS#b#....#b#SS#",
            "#SS#b#....#b#SS#",
            "#SS#b##..##b#SS#",
            ".#S#bb####bb#S#.",
            ".#SS#bbbbbb#SS#.",
            "..##SSSSSSSS##..",
            "....########....",
            "................",
            "................",
            "................",
        ],
        "ico_clipper.png": [
            "................",
            "....#W#W#W#W#...",
            "....#########...",
            "....#SSSSSSS#...",
            "....#bbbbbbb#...",
            "....#SSSSSSS#...",
            "....#SS###SS#...",
            ".....#S#r#S#....",
            ".....#S###S#....",
            ".....#SSSSS#....",
            ".....#SSSSS#....",
            ".....#bbbbb#....",
            "......#####.....",
            ".......#S#......",
            ".......###......",
            "................",
        ],
        "ico_wig.png": [
            "................",
            ".....######.....",
            "...##BBBBBB##...",
            "..#BBWWBBWWBB#..",
            ".#BBWBBBBBBWBB#.",
            ".#BBBBBBBBBBBB#.",
            ".#BBdBBBBBBdBB#.",
            ".#BBdBBBBBBdBB#.",
            "..#d########d#..",
            "...##......##...",
            "......####......",
            ".....#cccc#.....",
            "......####......",
            "................",
            "................",
            "................",
        ],
    }

    for name, rows in icons.items():
        save_px(draw_icon(rows, cm), name, 3)

    print(f"Generated {len(icons) + 3} pixel UI assets in {OUT}")


if __name__ == "__main__":
    main()
