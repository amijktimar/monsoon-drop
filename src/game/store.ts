export interface Item { id: string; name: string; price: number; c: number; c2?: number }
export const GUN_SKINS: Item[] = [
  { id: "std", name: "স্ট্যান্ডার্ড", price: 0, c: 0 },
  { id: "neon", name: "নিয়ন পিঙ্ক", price: 300, c: 0xff3d9a },
  { id: "cyan", name: "সায়ান", price: 300, c: 0x19e3ff },
  { id: "camo", name: "জঙ্গল", price: 400, c: 0x4f7a3a },
  { id: "crim", name: "ক্রিমসন", price: 600, c: 0xd22b3a },
  { id: "gold", name: "সোনালি", price: 900, c: 0xf2c14e },
];
export const CHUTES: Item[] = [
  { id: "std", name: "ক্লাসিক", price: 0, c: 0xe03a2a, c2: 0xf0a020 },
  { id: "neon", name: "নিয়ন", price: 250, c: 0xff3d9a, c2: 0x19e3ff },
  { id: "flag", name: "সবুজ-লাল", price: 350, c: 0x0b7a4b, c2: 0xd22b3a },
  { id: "galaxy", name: "গ্যালাক্সি", price: 500, c: 0x4a2b9a, c2: 0x19b8e6 },
  { id: "gold", name: "সোনালি", price: 1000, c: 0xf2c14e, c2: 0xfff1b0 },
];
export const WALLS: Item[] = [
  { id: "std", name: "ক্রিস্টাল", price: 0, c: 0x19e3ff },
  { id: "mag", name: "ম্যাগমা", price: 300, c: 0xff7a2a },
  { id: "pink", name: "গোলাপি নিয়ন", price: 300, c: 0xff3d9a },
  { id: "gold", name: "সোনালি", price: 700, c: 0xf2c14e },
];
export interface Skins { gun: number; chute: [number, number]; wall: number }
