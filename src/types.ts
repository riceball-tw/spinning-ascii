// What a figure is made of, and what you can tell it to do.

export type Vec2 = [number, number]
export type Vec3 = [number, number, number]
type Axis = 'x' | 'y' | 'z'
/** '#rrggbb', '#rgb', or 'ink' for the text colour of wherever it is shown. */
export type Color = `#${string}` | 'ink'
export type Repeat =
  | { count: number; step?: Vec3; twist?: number; axis?: Axis }
  | { around: number; axis?: Axis }
  | { mirror: Axis }

interface Placed {
  at?: Vec3
  /** Degrees about x, y and z. */
  turn?: Vec3
  repeat?: Repeat | Repeat[]
  /** One colour, or a list the copies take in turn. */
  color?: Color | Color[]
}
interface Solid extends Placed {
  stretch?: Vec3
  /** Above 0 the part is a lamp. */
  glow?: number
  blink?: boolean
  /** Glass shows what is inside it, metal shines in hard bands. Left out, it is matt. A lamp has none. */
  material?: 'glass' | 'metal'
  rough?: number
  stripe?: { color: Color; every: number; axis?: Axis }
}
export interface Box extends Solid { shape: 'box'; /** [width, height, depth] */ size: Vec3; round?: number }
export interface Ball extends Solid { shape: 'ball'; /** A radius, or one for each axis. */ size: number | Vec3 }
export interface Cylinder extends Solid { shape: 'cylinder'; /** [radius, height] */ size: Vec2 }
export interface Cone extends Solid { shape: 'cone'; /** [bottom radius, top radius, height] */ size: Vec3 }
export interface Ring extends Solid { shape: 'ring'; /** [radius, thickness] */ size: Vec2 }
export interface Lathe extends Solid { shape: 'lathe'; /** [radius, y] points, spun round the y axis. */ profile: Vec2[]; smooth?: boolean }
export interface Tube extends Solid { shape: 'tube'; path: Vec3[]; /** The radius. */ size: number; smooth?: boolean; closed?: boolean }
export interface Plate extends Solid { shape: 'plate'; /** An outline of [x, y] points. */ points: Vec2[]; /** The depth. */ size: number; smooth?: boolean }
export interface Label extends Placed { shape: 'label'; text: string }
/** Single characters that stream through a cone: a beam, steam, falling petals. */
export interface Sparks extends Placed { shape: 'sparks'; /** The cone: [bottom radius, top radius, height] */ size: Vec3; /** How many, 60 if left out. */ count?: number; /** 1 crosses the cone in about three seconds. Below 0 they fall. */ speed?: number; /** The characters to use. */ chars?: string }
export type Shape = Box | Ball | Cylinder | Cone | Ring | Lathe | Tube | Plate | Label | Sparks
export interface Group extends Placed { parts: Part[] }
export type Part = Shape | Group

/** An object written as data. Every field is described in skills/spin-create/format.md. */
export interface Figure {
  name?: string
  ground?: 'spruce' | 'coal' | 'cobalt' | 'tomato' | 'rose' | 'paper'
  /** Degrees the viewer looks down from. */
  tilt?: number
  /** It has a front, which stays in view longer. */
  front?: boolean
  air?: 'snow' | 'stars' | 'none'
  parts: Part[]
}
/** A figure from a .json file, where TypeScript sees only plain strings and lists. check() says if it is a good one. */
export interface FigureData { name?: string; ground?: string; tilt?: number; front?: boolean; air?: string; parts: object[] }
/** What fromImage() makes of a picture. */
export interface Mask { k: 'mask'; w: number; h: number; a: string; rgb?: string; tint?: string; side?: string; puff?: number; relief?: number }

/** A name, any words, some numbers ("mon 3, tue 5"), a figure, or a picture from fromImage(). */
export type Input = string | Figure | FigureData | Mask

/** Colours are not here but in CSS: `--ascii-color` and `--ascii-ground`, on the element or above it. */
export interface Options {
  /** 'all' (default), 'classic', 'lines', 'binary', or the characters to use. */
  chars?: 'all' | 'classic' | 'lines' | 'binary' | (string & {})
  /** Width of one character in pixels. By default it suits the figure's width. */
  cell?: number
  /** 1 is normal, 0 holds still, below 0 turns the other way. */
  speed?: number
  /** Grows and shrinks, like the words of an old advert. true is normal, 2 goes twice as far, 0.5 half as far. */
  bounce?: boolean | number
}

export interface Control {
  set(figure: Input): Control
  update(options: Options): Control
  readonly options: Required<Options>
  readonly element: HTMLElement
  /** The frame on screen, as plain text. */
  text(): string
  destroy(): void
}
