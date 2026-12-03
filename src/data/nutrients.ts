/**
 * Which nutrients the Body tab tracks, how much of each a day should hold, and which body regions each one supports.
 *
 * Targets are the FDA Daily Values for adults (omega-3 uses the NIH "adequate intake" for men, which is the ALA figure,
 * because the FDA sets no value for it). The "supports" lines are short paraphrases of the NIH Office of Dietary
 * Supplements fact sheets linked beside each nutrient. They describe what a nutrient is needed for. They are not a
 * diagnosis and say nothing about any one person.
 */
export type NutrientId =
  | 'protein' | 'fibre' | 'vitA' | 'vitC' | 'vitD' | 'vitE' | 'vitK'
  | 'calcium' | 'iron' | 'potassium' | 'magnesium' | 'zinc' | 'omega3' | 'b12' | 'folate';

export type RegionId =
  | 'skin' | 'hair' | 'eyes' | 'brain' | 'nerves' | 'heart' | 'lungs'
  | 'liver' | 'gut' | 'kidneys' | 'glands' | 'bones' | 'muscles' | 'blood';

export interface Region {
  id: RegionId;
  label: string;
  /** One line for the sheet: what this part is, in plain words. */
  blurb: string;
}

export interface Link {
  region: RegionId;
  /** What the nutrient does for this region. */
  why: string;
}

export interface Nutrient {
  id: NutrientId;
  label: string;
  unit: string;
  /** Daily target in `unit`. */
  target: number;
  /** Where the "supports" lines come from. */
  source: { name: string; url: string };
  links: Link[];
}

export const REGIONS: Region[] = [
  { id: 'skin', label: 'Skin', blurb: 'Your largest organ and first barrier.' },
  { id: 'hair', label: 'Hair', blurb: 'Made of keratin, a protein.' },
  { id: 'eyes', label: 'Eyes', blurb: 'Light sensing, from cornea to retina.' },
  { id: 'brain', label: 'Brain', blurb: 'Thinking, memory and mood.' },
  { id: 'nerves', label: 'Nerves', blurb: 'The wiring that carries signals.' },
  { id: 'heart', label: 'Heart', blurb: 'Pumps blood around the body.' },
  { id: 'lungs', label: 'Lungs', blurb: 'Breathing and airways.' },
  { id: 'liver', label: 'Liver & pancreas', blurb: 'Processes what you eat.' },
  { id: 'gut', label: 'Digestive tract', blurb: 'Stomach and intestines.' },
  { id: 'kidneys', label: 'Kidneys', blurb: 'Filter blood and balance fluids.' },
  { id: 'glands', label: 'Glands & immune', blurb: 'Hormone glands and lymph nodes.' },
  { id: 'bones', label: 'Bones', blurb: 'The frame that holds you up.' },
  { id: 'muscles', label: 'Muscles', blurb: 'Movement, posture and strength.' },
  { id: 'blood', label: 'Blood', blurb: 'The large blood vessels and what they carry.' },
];

const ods = (page: string) => `https://ods.od.nih.gov/factsheets/${page}-HealthProfessional/`;
const GUIDELINES = { name: 'Dietary Guidelines for Americans', url: 'https://www.dietaryguidelines.gov/' };

export const NUTRIENTS: Nutrient[] = [
  {
    id: 'protein', label: 'Protein', unit: 'g', target: 50, source: GUIDELINES,
    links: [
      { region: 'muscles', why: 'Provides the amino acids muscle is built and repaired from.' },
      { region: 'skin', why: 'Skin is rebuilt continuously from protein, including collagen.' },
      { region: 'hair', why: 'Hair is made of keratin, a protein.' },
    ],
  },
  {
    id: 'fibre', label: 'Fibre', unit: 'g', target: 28, source: GUIDELINES,
    links: [
      { region: 'gut', why: 'Feeds gut bacteria and keeps digestion regular.' },
      { region: 'heart', why: 'Diets high in fibre are linked with lower cholesterol.' },
    ],
  },
  {
    id: 'vitA', label: 'Vitamin A', unit: 'µg', target: 900, source: { name: 'NIH ODS: Vitamin A', url: ods('VitaminA') },
    links: [
      { region: 'eyes', why: 'Needed for vision, including seeing in low light.' },
      { region: 'skin', why: 'Helps keep skin and the body’s linings healthy.' },
      { region: 'lungs', why: 'Needed for the normal working of the lungs.' },
      { region: 'kidneys', why: 'Needed for the normal working of the kidneys.' },
    ],
  },
  {
    id: 'vitC', label: 'Vitamin C', unit: 'mg', target: 90, source: { name: 'NIH ODS: Vitamin C', url: ods('VitaminC') },
    links: [
      { region: 'skin', why: 'Needed to make collagen, which gives skin its structure.' },
      { region: 'blood', why: 'Helps the body absorb iron from plant foods.' },
    ],
  },
  {
    id: 'vitD', label: 'Vitamin D', unit: 'µg', target: 20, source: { name: 'NIH ODS: Vitamin D', url: ods('VitaminD') },
    links: [
      { region: 'bones', why: 'Helps the body absorb calcium for bone.' },
      { region: 'muscles', why: 'Needed for normal muscle movement.' },
    ],
  },
  {
    id: 'vitE', label: 'Vitamin E', unit: 'mg', target: 15, source: { name: 'NIH ODS: Vitamin E', url: ods('VitaminE') },
    links: [
      { region: 'skin', why: 'An antioxidant that protects cells from damage.' },
      { region: 'glands', why: 'Involved in immune function.' },
    ],
  },
  {
    id: 'vitK', label: 'Vitamin K', unit: 'µg', target: 120, source: { name: 'NIH ODS: Vitamin K', url: ods('VitaminK') },
    links: [
      { region: 'blood', why: 'Needed to make the proteins that clot blood.' },
      { region: 'bones', why: 'Needed for proteins that build bone.' },
    ],
  },
  {
    id: 'calcium', label: 'Calcium', unit: 'mg', target: 1300, source: { name: 'NIH ODS: Calcium', url: ods('Calcium') },
    links: [
      { region: 'bones', why: 'The main mineral in bones and teeth.' },
      { region: 'muscles', why: 'Needed for muscles to contract.' },
      { region: 'nerves', why: 'Needed for nerves to send signals.' },
    ],
  },
  {
    id: 'iron', label: 'Iron', unit: 'mg', target: 18, source: { name: 'NIH ODS: Iron', url: ods('Iron') },
    links: [
      { region: 'blood', why: 'Part of haemoglobin, which carries oxygen in red blood cells.' },
      { region: 'muscles', why: 'Part of myoglobin, which stores oxygen in muscle.' },
    ],
  },
  {
    id: 'potassium', label: 'Potassium', unit: 'mg', target: 4700, source: { name: 'NIH ODS: Potassium', url: ods('Potassium') },
    links: [
      { region: 'heart', why: 'Helps keep heartbeat and blood pressure steady.' },
      { region: 'kidneys', why: 'Helps the kidneys balance fluid and minerals.' },
      { region: 'muscles', why: 'Needed for muscles to contract.' },
    ],
  },
  {
    id: 'magnesium', label: 'Magnesium', unit: 'mg', target: 420, source: { name: 'NIH ODS: Magnesium', url: ods('Magnesium') },
    links: [
      { region: 'muscles', why: 'Needed for muscle and nerve function.' },
      { region: 'heart', why: 'Helps keep a normal heart rhythm.' },
      { region: 'nerves', why: 'Needed for nerve signalling.' },
      { region: 'bones', why: 'Part of bone structure.' },
    ],
  },
  {
    id: 'zinc', label: 'Zinc', unit: 'mg', target: 11, source: { name: 'NIH ODS: Zinc', url: ods('Zinc') },
    links: [
      { region: 'skin', why: 'Needed for wound healing and healthy skin.' },
      { region: 'glands', why: 'Needed for normal immune function.' },
      { region: 'hair', why: 'Very low zinc is linked with hair loss.' },
    ],
  },
  {
    id: 'omega3', label: 'Omega-3', unit: 'g', target: 1.6, source: { name: 'NIH ODS: Omega-3 fatty acids', url: ods('Omega3FattyAcids') },
    links: [
      { region: 'heart', why: 'Eating fish rich in omega-3 is linked with heart health.' },
      { region: 'brain', why: 'DHA is a main building block of brain tissue.' },
      { region: 'eyes', why: 'DHA is found in high amounts in the retina.' },
    ],
  },
  {
    id: 'b12', label: 'Vitamin B12', unit: 'µg', target: 2.4, source: { name: 'NIH ODS: Vitamin B12', url: ods('VitaminB12') },
    links: [
      { region: 'nerves', why: 'Needed to keep nerve cells healthy.' },
      { region: 'brain', why: 'Needed for normal brain and nerve function.' },
      { region: 'blood', why: 'Needed to make red blood cells.' },
    ],
  },
  {
    id: 'folate', label: 'Folate', unit: 'µg', target: 400, source: { name: 'NIH ODS: Folate', url: ods('Folate') },
    links: [
      { region: 'blood', why: 'Needed to make red blood cells and DNA.' },
    ],
  },
];

export const NUTRIENT = Object.fromEntries(NUTRIENTS.map((n) => [n.id, n])) as Record<NutrientId, Nutrient>;
export const REGION = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, Region>;
