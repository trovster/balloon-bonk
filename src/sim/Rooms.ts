import type { Box } from './Balloon'

/** Where a kit model goes, in room metres. Models are placed by the middle of their base, at one scale (see RoomView). */
export interface Model {
  file: string
  x: number
  y?: number
  z?: number
  /** Quarter turns. */
  turn?: number
  /** Place it by its own origin instead: the fan spins round that. */
  spin?: boolean
  /** Kit material name → colour. */
  paint: Record<string, number>
}
export interface Item {
  name: string
  label: string
  models: Model[]
  /** The slowest it ever sends the balloon away. */
  pop: number
  /** Which way a balloon that comes back is nudged: towards open floor. */
  off: -1 | 1
  boxes: Box[]
}
export interface Wind {
  area: Box
  push: [number, number]
  off: number
  on: number
}
export interface Room {
  name: string
  items: Item[]
  wind: Wind
}
export type RoomId = 'living' | 'bedroom' | 'kitchen' | 'bathroom'

const TEAL = 0x14a89d, YELLOW = 0xffc52e, ORANGE = 0xff8a3a, VIOLET = 0x7d5fe0, BLUE = 0x3f8ff0, PINK = 0xff7fb0
const LEGS = 0x6b4a3a, STEEL = 0x8f97a8, DARK = 0x2f2a4a, CREAM = 0xfff6e3, WHITE = 0xffffff

// The boxes were measured from the models, and the layouts are checked by the "nothing gets stuck" test: run it after moving anything.
export const ROOMS: Record<RoomId, Room> = {
  living: {
    name: 'Living room',
    items: [
      {
        name: 'sofa', label: 'Sofa', pop: 3.5, off: 1,
        models: [{ file: 'loungeSofa', x: 0.835, z: -0.1, paint: { carpet: TEAL, wood: LEGS } }],
        boxes: [[0, 0.17, 0, 0.63], [0.17, 1.5, 0, 0.39], [1.5, 1.67, 0, 0.63]],
      },
      {
        name: 'fan', label: 'Ceiling fan', pop: 3, off: 1,
        models: [{ file: 'ceilingFan', x: 1.2, y: 2.2, spin: true, paint: { wood: BLUE, metalLight: CREAM, lamp: YELLOW } }],
        boxes: [[0.76, 1.65, 2.2, 2.35]],
      },
      {
        name: 'lamp', label: 'Floor lamp', pop: 2.5, off: 1,
        models: [{ file: 'lampRoundFloor', x: 2.48, paint: { lamp: YELLOW, metal: STEEL } }],
        boxes: [[2.35, 2.61, 1.16, 1.46]],
      },
      {
        name: 'bear', label: 'Bear', pop: 3, off: -1,
        models: [{ file: 'bear', x: 3.72, y: 1.29, z: -0.29, paint: { fur: 0xa8623a, wood: 0xe0a866, metalDark: DARK } }],
        boxes: [[3.5, 3.94, 1.5, 1.9]],
      },
      {
        name: 'table', label: 'Coffee table', pop: 2.5, off: -1,
        models: [{ file: 'tableCoffee', x: 3.66, paint: { wood: ORANGE } }],
        boxes: [[3.1, 4.22, 0, 0.39]],
      },
      {
        name: 'telly', label: 'Telly', pop: 2.5, off: -1,
        models: [
          { file: 'cabinetTelevision', x: 5.32, paint: { wood: VIOLET } },
          { file: 'televisionVintage', x: 5.32, y: 0.53, paint: { wood: PINK, metal: STEEL, metalMedium: CREAM, metalDark: DARK } },
        ],
        boxes: [[4.64, 6, 0, 0.53], [4.97, 5.67, 0.53, 0.99]],
      },
    ],
    // the ceiling fan
    wind: { area: [0.7, 1.7, 0, 2.2], push: [0, -1.5], off: 6, on: 4 },
  },
  bedroom: {
    name: 'Bedroom',
    items: [
      {
        name: 'bedside', label: 'Bedside table', pop: 2.5, off: 1,
        models: [
          { file: 'cabinetBed', x: 0.225, paint: { wood: ORANGE, metal: CREAM } },
          { file: 'lampRoundTable', x: 0.23, y: 0.4, paint: { lamp: YELLOW, metal: STEEL } },
        ],
        boxes: [[0, 0.45, 0, 0.4], [0.1, 0.36, 0.4, 0.93]],
      },
      {
        name: 'bed', label: 'Bed', pop: 5, off: 1,
        models: [{ file: 'bedSingle', x: 1.455, turn: 1, paint: { carpet: BLUE, carpetWhite: CREAM, wood: 0x2c5fb8, metal: STEEL } }],
        boxes: [[0.5, 0.61, 0, 0.64], [0.61, 2.41, 0, 0.44]],
      },
      {
        name: 'ceilingLamp', label: 'Ceiling lamp', pop: 2.5, off: 1,
        models: [{ file: 'lampSquareCeiling', x: 2.5, y: 2.1, paint: { lamp: YELLOW, metal: STEEL } }],
        boxes: [[2.4, 2.6, 2.1, 2.36]],
      },
      {
        name: 'shelf', label: 'Bookshelf', pop: 2.5, off: -1,
        models: [
          { file: 'books', x: 3.72, y: 1.53, paint: { carpetDarker: PINK, carpetWhite: CREAM, plant: TEAL, metal: YELLOW } },
          { file: 'books', x: 3.98, y: 1.53, paint: { carpetDarker: BLUE, carpetWhite: YELLOW, plant: ORANGE, metal: CREAM } },
        ],
        boxes: [[3.6, 4.1, 1.5, 1.7]],
      },
      {
        name: 'desk', label: 'Desk', pop: 2.5, off: -1,
        models: [{ file: 'desk', x: 3.925, paint: { wood: VIOLET, metal: CREAM } }],
        boxes: [[3.3, 4.55, 0, 0.65]],
      },
      {
        name: 'bookcase', label: 'Low bookcase', pop: 2.5, off: -1,
        models: [{ file: 'bookcaseOpenLow', x: 5.66, paint: { wood: TEAL } }],
        boxes: [[5.32, 6, 0, 0.65]],
      },
    ],
    // a draught from the window
    wind: { area: [2.6, 6, 0.8, 2], push: [0.6, 0], off: 6, on: 4 },
  },
  kitchen: {
    name: 'Kitchen',
    items: [
      {
        name: 'fridge', label: 'Fridge', pop: 2.5, off: 1,
        models: [{ file: 'kitchenFridgeSmall', x: 0.366, z: -0.2, paint: { metalLight: TEAL, metal: CREAM, metalDark: DARK } }],
        boxes: [[0, 0.73, 0, 1.02]],
      },
      {
        name: 'cooker', label: 'Cooker', pop: 3, off: 1,
        models: [{ file: 'kitchenStove', x: 1.096, z: -0.1, paint: { wood: YELLOW, metal: CREAM, metalDark: DARK, carpetWhite: WHITE } }],
        boxes: [[0.73, 1.46, 0, 0.77]],
      },
      {
        name: 'hood', label: 'Cooker hood', pop: 2.5, off: 1,
        models: [{ file: 'hoodModern', x: 1.096, y: 2.12, z: -0.2, paint: { metalMedium: VIOLET } }],
        boxes: [[0.73, 1.46, 2.12, 2.8]], // solid beside the flue too, or a balloon could perch there
      },
      {
        name: 'toaster', label: 'Toaster', pop: 3.5, off: -1,
        models: [
          { file: 'table', x: 3.2, paint: { wood: ORANGE } },
          { file: 'toaster', x: 3.2, y: 0.555, paint: { metalMedium: CREAM, metal: PINK } },
        ],
        boxes: [[2.49, 3.92, 0, 0.56], [3.04, 3.36, 0.56, 0.78]],
      },
      {
        name: 'sink', label: 'Sink', pop: 2.5, off: -1,
        models: [
          { file: 'kitchenSink', x: 4.905, z: -0.1, paint: { wood: BLUE, woodDark: 0x2c5fb8, metal: CREAM, metalLight: CREAM } },
          { file: 'kitchenCabinet', x: 5.635, z: -0.1, paint: { wood: BLUE, woodDark: 0x2c5fb8, metal: CREAM } },
        ],
        boxes: [[4.54, 6, 0, 0.77]],
      },
      {
        name: 'microwave', label: 'Microwave', pop: 2.5, off: -1,
        models: [{ file: 'kitchenMicrowave', x: 5.7, y: 1.45, z: -0.28, paint: { metalMedium: ORANGE, metalDark: DARK, carpetWhite: CREAM } }],
        boxes: [[5.4, 6, 1.42, 1.76]],
      },
    ],
    // the cooker hood sucks it up, but lets go before it's pinned there
    wind: { area: [0.73, 1.46, 0.8, 1.65], push: [0, 4], off: 6, on: 4 },
  },
  bathroom: {
    name: 'Bathroom',
    items: [
      {
        name: 'bath', label: 'Bath', pop: 4, off: 1,
        models: [{ file: 'bathtub', x: 1.01, turn: 2, paint: { carpetWhite: TEAL, metalLight: YELLOW, metalDark: STEEL } }],
        boxes: [[0, 2.02, 0, 0.61]],
      },
      { name: 'shower', label: 'Shower', pop: 2.5, off: 1, models: [], boxes: [[0.8, 1.2, 2.1, 2.25]] }, // not in the kit: see RoomView
      {
        name: 'toilet', label: 'Toilet', pop: 3, off: 1,
        models: [{ file: 'toilet', x: 2.5, turn: 1, paint: { carpetWhite: WHITE, _defaultMat: BLUE, metalLight: YELLOW, metalDark: STEEL } }],
        boxes: [[2.09, 2.25, 0, 0.77], [2.11, 2.91, 0, 0.44]],
      },
      {
        name: 'basin', label: 'Basin', pop: 2.5, off: -1,
        models: [{ file: 'bathroomSink', x: 4.14, z: -0.2, paint: { _defaultMat: PINK, carpetWhite: PINK, metalLight: YELLOW } }],
        boxes: [[3.98, 4.3, 0, 0.68], [3.85, 4.43, 0.68, 0.88]],
      },
      {
        name: 'mirror', label: 'Mirror', pop: 2.5, off: -1,
        models: [{ file: 'bathroomMirror', x: 4.14, y: 1.45, z: -0.37, paint: { wood: ORANGE, metal: 0xa9dcf5, glass: CREAM } }],
        boxes: [[3.88, 4.4, 1.45, 2.19]],
      },
      {
        name: 'washer', label: 'Washing machine', pop: 3, off: -1,
        models: [{ file: 'washer', x: 5.66, z: -0.1, paint: { metalLight: CREAM, metalMedium: BLUE, metalDark: DARK } }],
        boxes: [[5.33, 6, 0, 0.8]],
      },
    ],
    // the shower
    wind: { area: [0.75, 1.25, 0.6, 2.1], push: [0, -1.5], off: 6, on: 4 },
  },
}
