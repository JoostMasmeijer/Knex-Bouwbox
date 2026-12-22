// Dutch names for the models in the catalogue booklets, so children see
// "Reuzenrad" instead of "Ferris Wheel". Unknown names are translated word by
// word when every word is known; otherwise the English name stays.

const NAMES: Record<string, string> = {
  'anchor': 'Anker', 'apple': 'Appel', 'bomber': 'Bommenwerper', 'bridge': 'Brug', 'bus': 'Bus',
  'butterfly': 'Vlinder', 'butterfly/weightlifter': 'Vlinder / Gewichtheffer', 'camera': 'Fotocamera',
  'cartwheeler': 'Radslag-robot', 'catamaran': 'Catamaran', 'catapult': 'Katapult',
  'clamming rake': 'Schelpenhark', 'coconut tree': 'Kokospalm', 'combo helicopter': 'Combi-helikopter',
  'cow': 'Koe', 'dinosaur': 'Dinosaurus', 'dragon': 'Draak', 'dragster': 'Dragster', 'drill': 'Boor',
  'dump truck': 'Kiepwagen', 'dune buggy': 'Strandbuggy', 'eggbeater': 'Eierklopper', 'elephant': 'Olifant',
  'excavator': 'Graafmachine', 'fan': 'Ventilator', 'ferris wheel': 'Reuzenrad', 'fish': 'Vis',
  'fishing boat': 'Vissersboot', 'fishing pole': 'Hengel', 'four wheeler': 'Quad',
  'giraffe, fence & tree': 'Giraf, hek en boom', 'go kart': 'Skelter', 'golf cart': 'Golfkarretje',
  "gone fishin'": 'Uit vissen', 'hammerhead shark': 'Hamerhaai', 'hammock': 'Hangmat',
  'hang glider': 'Deltavlieger', 'helicopter': 'Helikopter', 'high diver': 'Schoonspringer',
  'horse': 'Paard', 'hot air balloon': 'Luchtballon', 'hot rod': 'Hotrod', 'hummingbird': 'Kolibrie',
  'ice cream cone': 'IJshoorntje', 'ice cream cone/fish': 'IJshoorntje / Vis', 'inner tube': 'Zwemband', 'jellyfish': 'Kwal',
  'jet': 'Straaljager', 'jet fighter': 'Straaljager', 'lifeguard stand': 'Strandwachttoren',
  'little camera': 'Kleine fotocamera', 'little dinosaur': 'Kleine dinosaurus', 'little ferris wheel': 'Klein reuzenrad',
  'little hot air balloon': 'Kleine luchtballon', 'little merry-go-round': 'Kleine draaimolen',
  'lobster': 'Kreeft', 'megaphone': 'Megafoon', 'monkey & gym': 'Aap en klimrek', 'merry-go-round': 'Draaimolen', 'moon rover': 'Maanwagen',
  'moose/snowboarder': 'Eland / Snowboarder', 'motorcycle': 'Motor', 'mudfish': 'Modderkruiper',
  'muscle car': 'Sportauto', 'owl': 'Uil', 'parrot': 'Papegaai', 'patrol bot': 'Patrouillerobot',
  'picnic basket': 'Picknickmand', 'pick-up truck': 'Pick-up', 'picture frame': 'Fotolijstje',
  'plane': 'Vliegtuig', 'praying mantis': 'Bidsprinkhaan', 'robot': 'Robot', 'rocket ship': 'Raket',
  'roller coaster': 'Achtbaan', 'sailboat': 'Zeilboot', 'scooter': 'Scooter', 'scorpion': 'Schorpioen',
  'sea plane': 'Watervliegtuig', 'shuttle': 'Spaceshuttle', 'skier': 'Skiër', 'skyscraper': 'Wolkenkrabber',
  'stealth jet': 'Stealth-straaljager', 'steamroller': 'Wals', 'submarine': 'Onderzeeër', 'surfer': 'Surfer',
  'swing ride': 'Zweefmolen', 'swordfish': 'Zwaardvis', 'tic-tac-toe': 'Boter-kaas-en-eieren',
  'tow truck/ice cream': 'Takelwagen / IJsje', 'tow truck/squirrel': 'Takelwagen / Eekhoorn',
  'tractor': 'Tractor', 'treasure chest': 'Schatkist', 'tri-wheeler': 'Driewieler', 'truck': 'Vrachtwagen',
  'trumpet': 'Trompet', 'turtle': 'Schildpad', 'tyrannosaurus': 'T. rex', 'vintage roadster': 'Oldtimer',
  'waverunner': 'Waterscooter', 'whale': 'Walvis', 'wheeled cycle': 'Fiets', 'wind surfer': 'Windsurfer',
  'windmill': 'Windmolen', 'wrench': 'Moersleutel',
  // Sections in roller coaster booklets
  "k'nex building basics": 'Bouwtips', 'parts list': 'Onderdelenlijst', 'track building tips': 'Tips voor de baan',
  'tips and troubleshooting': 'Tips en oplossingen', 'building ideas': 'Bouwideeën', 'bouwideeën': 'Bouwideeën',
}

const WORDS: Record<string, string> = {
  airplane: 'vliegtuig', ball: 'bal', bat: 'vleermuis', bear: 'beer', bike: 'fiets', bird: 'vogel',
  boat: 'boot', bridge: 'brug', bug: 'kever', car: 'auto', cat: 'kat', crane: 'kraan', crab: 'krab',
  dog: 'hond', duck: 'eend', fire: 'brandweer', flower: 'bloem', frog: 'kikker', house: 'huis',
  lion: 'leeuw', monster: 'monster', mouse: 'muis', race: 'race', rocket: 'raket', ship: 'schip',
  shark: 'haai', snake: 'slang', spider: 'spin', star: 'ster', tank: 'tank', tower: 'toren',
  train: 'trein', tree: 'boom', truck: 'vrachtwagen', wheel: 'wiel', windmill: 'windmolen',
}

const key = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim()

export function toDutch(name: string): string {
  const k = key(name)
  if (NAMES[k]) return NAMES[k]
  const words = k.split(' ')
  if (words.length && words.every((w) => WORDS[w])) {
    const nl = words.map((w) => WORDS[w]).join(' ')
    return nl.charAt(0).toUpperCase() + nl.slice(1)
  }
  return name
}
