# How to write a figure

You are building one 3D object that will spin, drawn in ASCII characters. You write it as a single JSON object: a list of simple solid parts. A program turns the parts into lit characters about 100 columns wide.

## Before writing

1. Name the two or three features that make this thing itself and nothing else. A lighthouse: a tapering tower, bands, a glass lantern on top. Build those first and make them bigger than life.
2. Think of it as a good toy: chunky, rounded, whole from every side. It turns, so the back and the sides are seen too.
3. Then add a few details a person would smile at. Most good figures have 12 to 40 parts, before repeats.

## The object

```
{ "name": "lamp", "ground": "spruce", "tilt": 16, "front": false, "air": "none", "parts": [ ... ] }
```

- `name`: one to three lowercase words.
- `ground`: the background. `spruce` (dark green), `coal` (near black), `cobalt` (strong blue), `tomato` (strong red), `rose` (pale pink), `paper` (white). Characters are read by brightness, so the object's main colours must be clearly lighter than a dark ground (all but `paper` and `rose` are dark) and clearly darker than a light one. Mid blue on tomato is lost even though the hue differs. Pick the ground last, to suit the object.
- `tilt`: how far the camera looks down, in degrees. 10 to 25 suits most things, 35 to 45 flat ones.
- `front`: `true` when the thing has a face or a front (a computer, a house, a robot, an animal). It then lingers facing the viewer.
- `air`: `snow`, `stars` or `none`.

Axes: x to the right, y up, z toward the viewer. The front faces +z. It spins about the vertical axis. Use any unit you like; the figure is centred and scaled to fit.

## Parts

Every part has a `shape`. Points in a `path`, `profile` or `points` are measured from the part's `at`, which is `[0, 0, 0]` if left out; every other shape is centred on it.

| shape | what it needs |
| --- | --- |
| `box` | `size: [width, height, depth]`; `round`: corner radius, optional |
| `ball` | `size: radius` or `[rx, ry, rz]` |
| `cylinder` | `size: [radius, height]`, standing up |
| `cone` | `size: [bottomRadius, topRadius, height]`, standing up; top radius 0 makes a point |
| `ring` | `size: [radius, thickness]`, lying flat like a tyre on the floor |
| `lathe` | `profile: [[radius, y], ...]` spun round the vertical axis: vases, bottles, bells, rockets. Start and end at radius 0 to close it. For a hollow thing, go up the inside wall and down the outside. `smooth: true` curves it, and the curve can swell a little past the points, so check anything wrapped round it |
| `tube` | `path: [[x, y, z], ...]`, `size: radius`: cables, handles, legs, tails. Curved unless `smooth: false`; `closed: true` joins the ends |
| `plate` | `points: [[x, y], ...]` an outline facing the viewer, `size: depth`: wings, fins, leaves, stars, ears. `smooth: true` curves it |
| `label` | `text`: real letters floating at `at`, always facing the viewer. Rarely needed |
| `sparks` | `size: [bottomRadius, topRadius, height]`: loose characters that stream up through a cone, for a beam, steam, a fountain or a flame. `count`: how many, 60 if left out, at most 400. `speed`: 1 if left out, below 0 they fall. `chars`: the characters to use, such as `"*+.'"`. A list of colours is mixed |

Any part may also have:

- `at: [x, y, z]`, and `turn: [x, y, z]` in degrees about its own centre, x first, then y, then z. To lay a cylinder along x use `[0, 0, 90]`, along z `[90, 0, 0]`.
- `color: "#rrggbb"`, or `"ink"` for the ground's own text colour, or a list of colours that repeats take in turn.
- `glow`: 0.6 to 1.2 makes it a light. A light is drawn flat, with no shading, so keep it to small parts: lamps, screens, flames. `blink: true` makes it pulse.
- `material`: how it takes the light, when it is not matt. A light (`glow`) has none.
  - `"glass"` is see-through: only its rim and a glint are drawn, and what is inside shows. For a globe, a dome, a jar or a bottle, best as a `ball` or a smooth `lathe`. Put something bright inside. A flat pane has no rim and disappears, so make windows and screens solid parts.
  - `"metal"` shines in hard bands, and a flat side flashes as it turns. For the one or two big smooth parts that should gleam: a cup, a horn, a blade. On small parts it only looks like noise, so leave those matt.
  - Anything else is colour and surface: `stripe` for the grain of wood or cloth, `rough` for fur or rock.
- `stripe: { "color": "#rrggbb", "every": 0.1, "axis": "y" }`: bands of a second colour.
- `rough`: 0.2 to 0.8 for fur, leaves, rock or bread.
- `stretch: [x, y, z]`: squash or lengthen any shape.
- `repeat`: one of these, or a list of them to combine.
  - `{ "count": 5, "step": [0.2, 0, 0] }` a row, centred on `at`. Add `"twist": 20` to turn each copy further, as in a spiral stair.
  - `{ "around": 8 }` copies in a circle about the vertical axis of the group; put the part away from the centre with `at`, which is where the first copy goes; the others follow anticlockwise seen from above. `"axis": "z"` makes the circle face the viewer, as wheel spokes do.
  - `{ "mirror": "x" }` the part and its mirror image: two eyes, two wings.

A part with `parts` instead of `shape` is a group. It takes `at`, `turn`, `color` and `repeat`, so a wheel or a leg is built once and placed many times.

## What makes it look good

- Detail thinner than about 1/40 of the whole figure disappears. Make it bigger or leave it out.
- Neighbouring parts need clearly different brightness, not only a different hue. Bright, warm, slightly pale colours read best; near-black only for small accents.
- Parts must touch or overlap. Something laid on a surface (a window, an eye, a button) has to stick out of it by about 1/50 of the figure, or it will be hidden or flicker.
- Round things look richer than flat ones, because the light changes across them.
- A little light helps: a lit window, a lamp, a flame, a screen.
- One stream of `sparks` brings a figure to life, when the thing has one: exhaust under a rocket, petals falling from a tree. Keep it clear of what must be recognised, because it is drawn over what is behind it, and keep it short: it counts towards the figure's size, so a long one makes the rest small.
- Do not add a floor or stand unless the thing has one.

## Example

```json
{ "name": "desk lamp", "ground": "spruce", "tilt": 14, "parts": [
  { "shape": "cylinder", "at": [0, 0.05, 0], "size": [0.42, 0.1], "color": "#f0a02c" },
  { "shape": "cylinder", "at": [0.2, 0.12, 0.2], "size": [0.05, 0.05], "color": "#ff7a5c", "glow": 1 },
  { "shape": "tube", "path": [[0, 0.1, 0], [-0.3, 0.7, 0], [0.12, 1.3, 0]], "smooth": false, "size": 0.045, "color": "#e8edf0" },
  { "shape": "ball", "at": [-0.3, 0.7, 0], "size": 0.09, "color": "#f0a02c" },
  { "at": [0.24, 1.3, 0], "turn": [0, 0, 50], "parts": [
    { "shape": "lathe", "profile": [[0, -0.08], [0.1, -0.1], [0.34, -0.36], [0.38, -0.36], [0.16, 0.06], [0, 0.1]], "smooth": true, "color": "#ffbf47" },
    { "shape": "ball", "at": [0, -0.24, 0], "size": 0.14, "color": "#fff1b8", "glow": 1.1 }
  ] }
] }
```
