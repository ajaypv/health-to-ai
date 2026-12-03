/** Plain-language notes behind each number. Written by hand so they work offline and cost no AI tokens. */
export type InfoKey = 'resting' | 'hrv' | 'breathing' | 'spo2' | 'stress' | 'sleepScore' | 'recovery' | 'sleepNeed';

export interface Info {
  title: string;
  what: string;
  usual: string;
  moves: string[];
}

export const INFO: Record<InfoKey, Info> = {
  resting: {
    title: 'Resting heart rate',
    what: 'How many times your heart beats a minute when you are calm and still, usually measured around sleep.',
    usual: 'Most adults sit between 50 and 90. What matters more is your own normal: a rate that stays a few beats higher than usual for days can mean you are tired, ill or stressed.',
    moves: ['Better fitness lowers it over weeks.', 'Poor sleep, alcohol, illness and heat raise it.', 'A hard workout can lift it for a day.'],
  },
  hrv: {
    title: 'Heart rate variability',
    what: 'The small changes in time between heartbeats, in milliseconds. A higher number usually means your body is more relaxed and ready to adapt.',
    usual: 'It varies a lot from person to person, so compare yourself with yourself. A lower reading than your usual range is a hint to take it easier.',
    moves: ['Good sleep and regular exercise tend to raise it.', 'Stress, alcohol and illness tend to lower it.', 'Different watches measure it differently, so keep to one.'],
  },
  breathing: {
    title: 'Breathing rate',
    what: 'How many breaths you take a minute, usually measured while you sleep.',
    usual: 'Healthy adults at rest breathe about 12 to 20 times a minute. It tends to be very steady for each person.',
    moves: ['Illness or a stuffy nose can raise it.', 'Altitude and hard training can change it for a few days.'],
  },
  spo2: {
    title: 'Blood oxygen',
    what: 'The share of oxygen carried in your blood, as a percentage, estimated by your watch.',
    usual: 'Readings of 95% and above are typical. Wrist readings can be off, especially when the watch is loose or you are moving.',
    moves: ['Altitude lowers it.', 'A loose watch, cold hands or movement give poor readings.', 'Low readings with symptoms are worth a call to a clinician.'],
  },
  stress: {
    title: 'Body stress (estimated)',
    what: 'An estimate worked out by this app from your heart rate against your resting rate while you were awake and still. It is not a score from your watch.',
    usual: 'Short rises are normal. What counts is how long it stays high and whether you get calm stretches.',
    moves: ['Walking, breathing slowly and sleep help.', 'Caffeine, rushing and poor sleep push it up.'],
  },
  sleepScore: {
    title: 'Sleep score',
    what: 'A score out of 100 worked out by this app: time asleep, the share of deep and REM sleep, time awake in bed and how regular your bedtime is.',
    usual: '80 and above is good, 60 to 79 is fair. It is a rough guide from the data your watch records, not a medical measure.',
    moves: ['A regular bedtime helps most.', 'Late caffeine, alcohol and screens can cut deep sleep.'],
  },
  recovery: {
    title: 'Recovery (estimated)',
    what: 'A rough guide to how ready you are today, worked out by this app from last night’s sleep, your resting heart rate against your usual, and your stress estimate.',
    usual: '70 and above suggests a good day to push, 40 to 69 a steady day, and under 40 a day to go easier.',
    moves: ['Sleep and a calm evening move it most.', 'It is an estimate, not a medical measure.'],
  },
  sleepNeed: {
    title: 'How sleep need is worked out',
    what: 'Your target is 7 h 30 m a night. Sleep you have missed over the last week is added on top, as a sleep debt, so tonight’s suggestion can be a little longer.',
    usual: 'Most adults feel best with 7 to 9 hours. Catching up is slow, so a little extra over several nights works better than one long lie-in.',
    moves: ['Your own bedtime pattern sets the suggested bedtime.', 'Naps are not counted.'],
  },
};
