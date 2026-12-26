export type OutfitDef = [number, number, string];
export interface CharDef { id: string; name: string; tag: string; skin: number; hair: number; style: "short" | "pony" | "cap" | "long"; build: number; cost: number; model: "Soldier" | "Michelle" | "Xbot" | "Robot" | "ReadyPlayer"; outfits: OutfitDef[] }
export const CHARS: CharDef[] = [
  { id: "rafi", name: "রাফি", tag: "ভারসাম্য", skin: 0xc68a62, hair: 0x15110e, style: "short", build: 1, cost: 0, model: "Soldier", outfits: [[0x3d5a80, 0x2b2f3a, "ক্যাজুয়াল"], [0x7a1f1f, 0x22252b, "রেড জ্যাকেট"], [0x3a4d2f, 0x3b3a2a, "কমান্ডো"]] },
  { id: "nila", name: "নীলা", tag: "দ্রুত", skin: 0xd9a07a, hair: 0x1a0f0a, style: "pony", build: 0.92, cost: 0, model: "Michelle", outfits: [[0xb5446e, 0x2a2d38, "পিংক হুডি"], [0x2f7f7a, 0x20242c, "টিল জ্যাকেট"], [0xe0c050, 0x3a3328, "সানশাইন"]] },
  { id: "arman", name: "আরমান", tag: "ট্যাংক", skin: 0xa86f4a, hair: 0x0d0b0a, style: "cap", build: 1.06, cost: 800, model: "Soldier", outfits: [[0x2a2f3a, 0x1c1f26, "ব্ল্যাক অপস"], [0x6a3b1f, 0x2c2a22, "ডেজার্ট"], [0x1f5f8f, 0x252a33, "ব্লু ক্যাপ"]] },
  { id: "mitu", name: "মিতু", tag: "স্নাইপার", skin: 0xe0b090, hair: 0x3a2013, style: "long", build: 0.9, cost: 1200, model: "Michelle", outfits: [[0x5a3f7a, 0x25222e, "পার্পল"], [0xd8d8d0, 0x30343c, "হোয়াইট ওপস"], [0x8a2f2f, 0x1f2128, "ক্রিমসন"]] },
  { id: "joy", name: "জয়", tag: "ঝুঁকিবাজ", skin: 0xb07a55, hair: 0x15110e, style: "short", build: 1, cost: 600, model: "Soldier", outfits: [[0x6b7a3a, 0x2f3320, "অলিভ"], [0xb3452d, 0x3a2b24, "রাস্ট"], [0x3a6f9a, 0x20262e, "ওশান"]] },
  { id: "rumi", name: "রুমি", tag: "চালাক", skin: 0xc58b66, hair: 0x120d0a, style: "long", build: 0.92, cost: 900, model: "Michelle", outfits: [[0x19b8a6, 0x24282f, "মিন্ট"], [0xff7a2a, 0x2a2a2a, "সানসেট"], [0xf2f2f2, 0x31353d, "আইস"]] },
  { id: "xbot", name: "এক্স-বট", tag: "রোবট", skin: 0xcccccc, hair: 0x111111, style: "short", build: 1, cost: 1500, model: "Xbot", outfits: [[0x19e3ff, 0x222222, "সায়ান কোর"], [0xff3d9a, 0x222222, "পিঙ্ক কোর"], [0xf2c14e, 0x222222, "গোল্ড কোর"]] },
  { id: "robo", name: "রোবো", tag: "মজাদার", skin: 0xd9a030, hair: 0x111111, style: "short", build: 1, cost: 0, model: "Robot", outfits: [[0xffffff, 0xffffff, "হলুদ"], [0xaaccff, 0xaaccff, "নীল"], [0xffbbcc, 0xffbbcc, "গোলাপি"]] },
  { id: "nabab", name: "নবাব", tag: "স্টাইলিশ", skin: 0xc68a62, hair: 0x15110e, style: "short", build: 1, cost: 1000, model: "ReadyPlayer", outfits: [[0xffffff, 0xffffff, "গোলাপি সুট"], [0xbbccdd, 0xbbccdd, "ধূসর সুট"], [0xddccaa, 0xddccaa, "ক্রিম সুট"]] },
];
export const GUN_CLASSES: [string, string][] = [["ar", "অ্যাসল্ট রাইফেল"], ["smg", "এসএমজি"], ["shotgun", "শটগান"], ["sniper", "স্নাইপার"], ["dmr", "ডিএমআর"], ["lmg", "এলএমজি"], ["pistol", "পিস্তল"], ["revolver", "রিভলভার"]];
