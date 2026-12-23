"""Generate Akkado patches and sounds.json for 01-scalp-wire-mill."""
import json
from pathlib import Path

SND_DIR = Path(__file__).resolve().parent

PATCHES = {
    "bgm_mill.akkado": """// bgm_mill — 118 BPM D minor industrial wire-mill synth & metallic percussion loop.
// 8 bars of 4/4 = 32 beats = 16.271186s loop.
bpm = 118

fn bass_v(f, g, v) -> (saw(f) |> lp(@, 360 + 520 * v, 1.1) + sine(f * 0.5) * 0.45) * adsr(g, 0.004, 0.16, 0.25, 0.08) * v
fn arp_v(f, g, v) -> ((saw(f) * 0.32 + sine(f * 2.0) * 0.34) |> lp(@, 1800, 0.9)) * adsr(g, 0.004, 0.14, 0.10, 0.08) * v
fn kick_v(g, v) -> sine(44 + ar(g, 0.001, 0.055) * 125) * ar(g, 0.001, 0.18) * v
fn clang_v(g, v) -> (sine(740) * 0.45 + sine(1180) * 0.35 + sine(1910) * 0.20) * ar(g, 0.0008, 0.085) * v
fn hat_v(g, v, s) -> (noise(0, 0, s) |> hp(@, 5200, 0.9)) * ar(g, 0.0008, 0.038) * v

b_pat = n"[d2@0.5 ~@0.5 d2@0.5 d2@0.5 f2@0.5 ~@0.5 e2@0.5 c2@0.5 d2@0.5 ~@0.5 d2@0.5 a1@0.5 bb1@0.5 ~@0.5 c2@0.5 a1@0.5 d2@0.5 ~@0.5 d2@0.5 d2@0.5 f2@0.5 ~@0.5 g2@0.5 f2@0.5 e2@0.5 ~@0.5 c2@0.5 d2@0.5 a1@0.5 ~@0.5 c2@0.5 ~@0.5 d2@0.5 ~@0.5 d2@0.5 d2@0.5 f2@0.5 ~@0.5 e2@0.5 c2@0.5 d2@0.5 ~@0.5 d2@0.5 a1@0.5 bb1@0.5 ~@0.5 c2@0.5 a1@0.5 g1@0.5 ~@0.5 g1@0.5 bb1@0.5 a1@0.5 ~@0.5 c2@0.5 e2@0.5 d2@0.5 ~@0.5 a1@0.5 d2@0.5 ~@1.0]".slow(32)
a_pat = n"[d4@0.25 f4@0.25 a4@0.25 f4@0.25 d4@0.25 f4@0.25 a4@0.25 c5@0.25 bb3@0.25 d4@0.25 f4@0.25 d4@0.25 c4@0.25 e4@0.25 g4@0.25 e4@0.25 d4@0.25 f4@0.25 a4@0.25 f4@0.25 e4@0.25 g4@0.25 bb4@0.25 g4@0.25 a3@0.25 e4@0.25 g4@0.25 e4@0.25 d4@0.25 a3@0.25 ~@0.5 d4@0.25 f4@0.25 a4@0.25 f4@0.25 d4@0.25 f4@0.25 a4@0.25 c5@0.25 bb3@0.25 d4@0.25 f4@0.25 d4@0.25 c4@0.25 e4@0.25 g4@0.25 e4@0.25 g3@0.25 bb3@0.25 d4@0.25 bb3@0.25 a3@0.25 c#4@0.25 e4@0.25 g4@0.25 d4@0.25 f4@0.25 a4@0.25 f4@0.25 d4@0.5 ~@0.5]".slow(32)
k_pat = n"[c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.8@0.2 ~@0.8 c4:0.9@0.2 ~@0.8 c4:0.85@0.2 ~@0.8]".slow(32)
c_pat = n"[~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85 ~@1.0 c4:0.7@0.15 ~@1.85 c4:0.75@0.15 ~@0.85]".slow(32)
h_pat = n"[~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4 ~@0.5 c4:0.55@0.1 ~@0.4]".slow(32)

bs_l = b_pat |> bass_v(@.freq, @.gate, @.vel)
bs_r = b_pat |> bass_v(@.freq * 1.002, @.gate, @.vel)
ap_l = a_pat |> arp_v(@.freq * 0.999, @.gate, @.vel)
ap_r = a_pat |> arp_v(@.freq * 1.001, @.gate, @.vel)
kk = k_pat |> kick_v(@.gate, @.vel)
cl = c_pat |> clang_v(@.gate, @.vel)
ht_l = h_pat |> hat_v(@.gate, @.vel, 211)
ht_r = h_pat |> hat_v(@.gate, @.vel, 617)

mix_l = (bs_l * 0.24 + ap_l * 0.14 + kk * 0.30 + cl * 0.14 + ht_l * 0.08) |> hp(@, 42)
mix_r = (bs_r * 0.24 + ap_r * 0.14 + kk * 0.30 + cl * 0.14 + ht_r * 0.08) |> hp(@, 42)
out(mix_l, mix_r)
""",
    "sfx_tap.akkado": """// sfx_tap — Soft elastic scalp tap
bpm = 60
h = trigger(0.1)
p = ar(h, 0.001, 0.025)
body = sine(125 + p * 180) * ar(h, 0.001, 0.055) * 0.60
slap = (noise(0, 0, 17) |> bp(@, 1200, 1.4)) * ar(h, 0.0005, 0.018) * 0.28
mix = (body + slap) * 0.55 |> hp(@, 55)
out(mix, mix)
""",
    "sfx_sprout.akkado": """// sfx_sprout — Hair follicle sprout pop
bpm = 60
h = trigger(0.1)
env = ar(h, 0.001, 0.075)
tone = sine(260 + (1.0 - env) * 420) * env * 0.52
mix = tone |> hp(@, 90)
out(mix, mix)
""",
    "sfx_merge_soft.akkado": """// sfx_merge_soft — Soft organic hair merge brush
bpm = 60
h = trigger(0.1)
e = ar(h, 0.004, 0.11)
sw = (noise(0, 0, 41) |> bp(@, 1800 + e * 1400, 1.6)) * e * 0.42
ch = sine(320 + e * 240) * ar(h, 0.002, 0.09) * 0.32
mix = (sw + ch) * 0.58 |> hp(@, 100)
out(mix, mix)
""",
    "sfx_merge_metal.akkado": """// sfx_merge_metal — Metallic wire merge ping
bpm = 60
h = trigger(0.1)
e1 = ar(h, 0.001, 0.18)
e2 = ar(h, 0.001, 0.11)
m = (sine(880) * 0.45 + sine(1390) * 0.32 + sine(2140) * 0.22) * e1 + (noise(0, 0, 53) |> bp(@, 3400, 1.5)) * e2 * 0.18
mix = m * 0.46 |> hp(@, 120)
out(mix, mix)
""",
    "sfx_pluck.akkado": """// sfx_pluck — Hair root plucked out with tension snap
bpm = 60
h = trigger(0.1)
e = ar(h, 0.0008, 0.085)
pop = sine(190 + ar(h, 0.0005, 0.025) * 680) * e * 0.60
sn = (noise(0, 0, 71) |> hp(@, 2600, 1.0)) * ar(h, 0.0005, 0.022) * 0.35
mix = (pop + sn) * 0.52 |> hp(@, 70)
out(mix, mix)
""",
    "sfx_die_latch.akkado": """// sfx_die_latch — Heavy steel die chuck latch
bpm = 60
h = trigger(0.1)
e = ar(h, 0.0005, 0.065)
clunk = (sine(220 + ar(h, 0.0005, 0.015) * 320) * 0.55 + sine(920) * 0.30) * e
grit = (noise(0, 0, 83) |> bp(@, 2200, 1.8)) * ar(h, 0.0005, 0.028) * 0.40
mix = (clunk + grit) * 0.50 |> hp(@, 60)
out(mix, mix)
""",
    "sfx_die_draw.akkado": """// sfx_die_draw — Wire drawing suck & sharpen zip
bpm = 60
h = trigger(0.1)
e = ar(h, 0.015, 0.28)
zp = (saw(240 + (1.0 - e) * 680) |> bp(@, 1400 + (1.0 - e) * 1800, 1.8)) * e * 0.38
shave = (noise(0, 0, 97) |> bp(@, 3200, 1.4)) * e * 0.30
ding = sine(1320) * ar(h, 0.08, 0.16) * 0.22
mix = (zp + shave + ding) * 0.52 |> hp(@, 90)
out(mix, mix)
""",
    "sfx_die_spark.akkado": """// sfx_die_spark — Hard metal resistance spark
bpm = 60
h = trigger(0.1)
e = ar(h, 0.001, 0.12)
sp = (noise(0, 0, 109) |> hp(@, 4200, 1.2)) * e * 0.50
ring = (sine(1680) * 0.35 + sine(2730) * 0.28) * ar(h, 0.001, 0.08)
mix = (sp + ring) * 0.46 |> hp(@, 220)
out(mix, mix)
""",
    "sfx_upgrade.akkado": """// sfx_upgrade — Ratchet wrench upgrade lock
bpm = 60
h = trigger(0.1)
e1 = ar(h, 0.001, 0.09)
e2 = ar(h, 0.04, 0.18)
t1 = sine(520) * e1 * 0.38 + sine(780) * e2 * 0.42 + sine(1040) * e2 * 0.24
mix = t1 * 0.52 |> hp(@, 100)
out(mix, mix)
""",
    "sfx_clipper.akkado": """// sfx_clipper — Electric hair clipper buzz & shear
bpm = 60
h = trigger(0.1)
e = ar(h, 0.008, 0.20)
buzz = (saw(120) |> bp(@, 680, 1.5)) * e * 0.40
cut = (noise(0, 0, 131) |> bp(@, 3600, 1.3)) * e * 0.34
mix = (buzz + cut) * 0.50 |> hp(@, 80)
out(mix, mix)
""",
    "sfx_wig_pop.akkado": """// sfx_wig_pop — Heavy metallic wig lift-off resonance
bpm = 60
h = trigger(0.1)
e = ar(h, 0.005, 0.38)
thump = sine(95 + ar(h, 0.002, 0.08) * 180) * ar(h, 0.002, 0.22) * 0.55
chd = (sine(440) * 0.30 + sine(660) * 0.25 + sine(880) * 0.20) * e
mix = (thump + chd) * 0.48 |> hp(@, 50)
out(mix, mix)
""",
    "sfx_finale.akkado": """// sfx_finale — +10 superconductive resonance completion chord
bpm = 60
h = trigger(0.1)
e = ar(h, 0.02, 0.85)
ch = (sine(293.66) * 0.30 + sine(440.0) * 0.25 + sine(587.33) * 0.25 + sine(739.99) * 0.20 + sine(880.0) * 0.15) * e
sh = (sine(1174.66) * 0.16 + sine(1760.0) * 0.10) * ar(h, 0.08, 0.70)
mix = (ch + sh) * 0.45 |> hp(@, 60)
out(mix, mix)
""",
}

SOUNDS_JSON = [
    {"id": "bgm_mill", "kind": "bgm", "patch": "bgm_mill.akkado", "seconds": 16.271186, "bpm": 118},
    {"id": "sfx_tap", "kind": "sfx", "patch": "sfx_tap.akkado", "seconds": 0.20},
    {"id": "sfx_sprout", "kind": "sfx", "patch": "sfx_sprout.akkado", "seconds": 0.20},
    {"id": "sfx_merge_soft", "kind": "sfx", "patch": "sfx_merge_soft.akkado", "seconds": 0.25},
    {"id": "sfx_merge_metal", "kind": "sfx", "patch": "sfx_merge_metal.akkado", "seconds": 0.30},
    {"id": "sfx_pluck", "kind": "sfx", "patch": "sfx_pluck.akkado", "seconds": 0.25},
    {"id": "sfx_die_latch", "kind": "sfx", "patch": "sfx_die_latch.akkado", "seconds": 0.22},
    {"id": "sfx_die_draw", "kind": "sfx", "patch": "sfx_die_draw.akkado", "seconds": 0.42},
    {"id": "sfx_die_spark", "kind": "sfx", "patch": "sfx_die_spark.akkado", "seconds": 0.26},
    {"id": "sfx_upgrade", "kind": "sfx", "patch": "sfx_upgrade.akkado", "seconds": 0.32},
    {"id": "sfx_clipper", "kind": "sfx", "patch": "sfx_clipper.akkado", "seconds": 0.32},
    {"id": "sfx_wig_pop", "kind": "sfx", "patch": "sfx_wig_pop.akkado", "seconds": 0.55},
    {"id": "sfx_finale", "kind": "sfx", "patch": "sfx_finale.akkado", "seconds": 1.10},
]

def main():
    for name, src in PATCHES.items():
        (SND_DIR / name).write_text(src.strip() + "\n", encoding="utf-8")
    (SND_DIR / "sounds.json").write_text(json.dumps(SOUNDS_JSON, indent=2), encoding="utf-8")
    sfx_map = {it["id"]: f"assets/audio/{it['id']}.ogg" for it in SOUNDS_JSON}
    (SND_DIR / "sfx_map.json").write_text(json.dumps(sfx_map, indent=2), encoding="utf-8")
    print(f"Wrote {len(PATCHES)} patches and sounds.json")

if __name__ == "__main__":
    main()
