import type { RockType } from '../types'

export interface GuideEntry {
  id: string
  group: 'rocks' | 'mohs' | 'karst'
  title: string
  body: string
  keywords: string[]
}

export const ROCK_GUIDE_LINKS: Record<Exclude<RockType, 'Unknown'>, string[]> = {
  Limestone: ['sedimentary', 'mohs-3', 'karren'],
  Dolomite: ['sedimentary'],
  Flysch: ['flysch'],
  Karst: ['doline', 'karren', 'polje'],
  'Igneous/Metamorphic': ['igneous', 'metamorphic'],
}

export const FIELD_GUIDE: GuideEntry[] = [
  {
    id: 'sedimentary',
    group: 'rocks',
    title: 'Sedimentary rocks',
    body: 'Formed from deposited grains, shells, or chemical precipitates. Look for layers, fossils, and a dull or sandy feel. Common alpine examples: limestone, dolomite, sandstone, shale, flysch.',
    keywords: ['sedimentary', 'layers', 'fossils', 'limestone', 'sandstone'],
  },
  {
    id: 'igneous',
    group: 'rocks',
    title: 'Igneous rocks',
    body: 'Cooled from magma or lava. Intrusive rocks such as granite show interlocking crystals. Extrusive rocks such as basalt are fine-grained or glassy. No fossils.',
    keywords: ['igneous', 'granite', 'basalt', 'crystals', 'lava'],
  },
  {
    id: 'metamorphic',
    group: 'rocks',
    title: 'Metamorphic rocks',
    body: 'Changed by heat and pressure. Look for foliation, stretched minerals, or a sugary recrystallized texture. Examples: slate, schist, gneiss, marble, quartzite.',
    keywords: ['metamorphic', 'foliation', 'schist', 'gneiss', 'marble'],
  },
  {
    id: 'mohs-1',
    group: 'mohs',
    title: '1 · Talc',
    body: 'Greasy feel. Easily scratched by a fingernail.',
    keywords: ['mohs', 'talc', 'fingernail', '1'],
  },
  {
    id: 'mohs-2',
    group: 'mohs',
    title: '2 · Gypsum',
    body: 'Fingernail can scratch it. A copper coin usually cannot.',
    keywords: ['mohs', 'gypsum', 'fingernail', '2'],
  },
  {
    id: 'mohs-3',
    group: 'mohs',
    title: '3 · Calcite',
    body: 'Copper coin scratches it. Fingernail does not. Limestone fizzes with dilute acid because it is mostly calcite.',
    keywords: ['mohs', 'calcite', 'coin', 'limestone', '3'],
  },
  {
    id: 'mohs-4',
    group: 'mohs',
    title: '4 · Fluorite',
    body: 'Knife or steel nail scratches it. Coin does not.',
    keywords: ['mohs', 'fluorite', 'knife', '4'],
  },
  {
    id: 'mohs-5',
    group: 'mohs',
    title: '5 · Apatite',
    body: 'Knife barely scratches it. Glass is harder.',
    keywords: ['mohs', 'apatite', 'knife', '5'],
  },
  {
    id: 'mohs-6',
    group: 'mohs',
    title: '6 · Orthoclase',
    body: 'Scratches glass. A steel file can still mark it.',
    keywords: ['mohs', 'orthoclase', 'feldspar', 'glass', '6'],
  },
  {
    id: 'mohs-7',
    group: 'mohs',
    title: '7 · Quartz',
    body: 'Scratches glass and steel. Common in veins and sandstone. Does not fizz with acid.',
    keywords: ['mohs', 'quartz', 'glass', '7'],
  },
  {
    id: 'mohs-8',
    group: 'mohs',
    title: '8 · Topaz',
    body: 'Scratches quartz. Rare as a field find on Slovenian hiking trails.',
    keywords: ['mohs', 'topaz', '8'],
  },
  {
    id: 'mohs-9',
    group: 'mohs',
    title: '9 · Corundum',
    body: 'Scratches topaz. Includes ruby and sapphire.',
    keywords: ['mohs', 'corundum', '9'],
  },
  {
    id: 'mohs-10',
    group: 'mohs',
    title: '10 · Diamond',
    body: 'Scratches everything else. Not a practical field test mineral on these trails.',
    keywords: ['mohs', 'diamond', '10'],
  },
  {
    id: 'field-tests',
    group: 'mohs',
    title: 'Common field tests',
    body: 'Fingernail is about 2.5, a copper coin about 3.5, a steel knife about 5.5, and window glass about 5.5. If the unknown scratches glass, it is harder than glass.',
    keywords: ['fingernail', 'coin', 'knife', 'glass', 'hardness'],
  },
  {
    id: 'doline',
    group: 'karst',
    title: 'Sinkhole / doline',
    body: 'A closed depression formed by dissolution or collapse of limestone. Dolines are the signature landform of karst plateaus.',
    keywords: ['sinkhole', 'doline', 'karst', 'depression'],
  },
  {
    id: 'uvala',
    group: 'karst',
    title: 'Uvala',
    body: 'A compound depression formed when neighboring dolines merge. Larger than a doline, smaller than a polje.',
    keywords: ['uvala', 'karst', 'doline'],
  },
  {
    id: 'polje',
    group: 'karst',
    title: 'Polje',
    body: 'A large flat-floored karst field, often seasonally flooded, with streams that sink at the rim. Planinsko and Cerkniško polje are classic Slovenian examples.',
    keywords: ['polje', 'karst', 'flood', 'cerknica'],
  },
  {
    id: 'karren',
    group: 'karst',
    title: 'Karren / limestone pavement',
    body: 'Solution grooves, pits, and clints on exposed limestone. Sharp karren can make off-trail walking slow and awkward.',
    keywords: ['karren', 'limestone pavement', 'clints', 'grikes'],
  },
  {
    id: 'flysch',
    group: 'karst',
    title: 'Flysch',
    body: 'A sedimentary sequence of alternating sandstone, marl, and shale, often deposited in deep marine basins. Less permeable than limestone, so streams stay on the surface.',
    keywords: ['flysch', 'sandstone', 'marl', 'shale'],
  },
  {
    id: 'fault',
    group: 'karst',
    title: 'Fault line',
    body: 'A fracture where rock masses have moved past each other. Valleys, springs, and shattered rock often follow faults.',
    keywords: ['fault', 'fracture', 'tectonic'],
  },
  {
    id: 'glacial-valley',
    group: 'karst',
    title: 'Glacial valley',
    body: 'A U-shaped valley carved by ice, often with steep walls, hanging tributaries, and moraines. Many Slovenian alpine valleys keep this glacial form.',
    keywords: ['glacial', 'valley', 'u-shaped', 'moraine'],
  },
]
