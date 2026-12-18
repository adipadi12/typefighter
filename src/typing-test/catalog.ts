export type Slot = 'suit' | 'gloves' | 'headgear'
export type Outfit = Partial<Record<Slot, string>>
export const cosmetics: { id: string; slot: Slot; name: string; price: number; color: number }[] = [
  { id: 'jade', slot: 'suit', name: 'Jade', price: 100, color: 0x12ce91 },
  { id: 'violet', slot: 'suit', name: 'Ultraviolet', price: 150, color: 0x9750ff },
  { id: 'frost', slot: 'suit', name: 'Frost', price: 200, color: 0xe1f1ff },
  { id: 'gold', slot: 'gloves', name: 'Gold rush', price: 100, color: 0xffb51c },
  { id: 'pink', slot: 'gloves', name: 'Bubblegum', price: 75, color: 0xff4c93 },
  { id: 'ink', slot: 'gloves', name: 'Midnight', price: 75, color: 0x303557 },
  { id: 'band', slot: 'headgear', name: 'Headband', price: 50, color: 0xffeb98 },
  { id: 'crown', slot: 'headgear', name: 'Champion crown', price: 250, color: 0xffc02d },
  { id: 'ears', slot: 'headgear', name: 'Cat ears', price: 150, color: 0xff8fbc },
]
export const packs = [
  { units: 100, rupees: 49 },
  { units: 300, rupees: 129 },
  { units: 700, rupees: 249 },
]
export type Result = { id: string; label: string; date: string; wpm: number; raw: number; errors: number; elapsed: number; accuracy: number }
export type Profile = {
  name: string; balance: number; owned: string[]; outfit: Outfit
  wins: number; losses: number; draws: number; history: Result[]; best: number; tests: number
}
export type Session = { profile: Profile | null; checkout: 'off' | 'test' | 'live' }
