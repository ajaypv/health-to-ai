/**
 * One consistent icon set (Lucide, ISC licence) instead of emoji, which look different on every Android version.
 * Only the icons imported here end up in the bundle.
 */
import {
  Activity, Bed, Bike, Brain, Camera, Candy, Check, CircleHelp, Copy, createElement, Droplet, Dumbbell, Ellipsis, Flame, Flower2,
  Footprints, Gauge, Heart, HeartPulse, House, Mountain, MapPin, Medal, Moon, PersonStanding, Percent, Plus, RefreshCw, Ruler,
  Scale, Search, Thermometer, Timer, TrendingUp, Utensils, Beef, Waves, Wind, X, Zap, BatteryCharging, Trash2, Vibrate, Shield, Info, Maximize2, Sparkles, FileText, MessageSquare, Images, SendHorizontal, ChevronRight,
} from 'lucide';
import type { IconNode } from 'lucide';
import type { HealthDataType } from '@capgo/capacitor-health';
import { el } from '../core/util';

const ICONS = {
  activity: Activity, bed: Bed, bike: Bike, brain: Brain, camera: Camera, candy: Candy, check: Check, help: CircleHelp, copy: Copy,
  droplet: Droplet, dumbbell: Dumbbell, more: Ellipsis, flame: Flame, flower: Flower2, steps: Footprints, gauge: Gauge, heart: Heart,
  pulse: HeartPulse, home: House, mountain: Mountain, pin: MapPin, medal: Medal, moon: Moon, walk: PersonStanding, percent: Percent,
  plus: Plus, refresh: RefreshCw, ruler: Ruler, scale: Scale, search: Search, thermo: Thermometer, timer: Timer, trend: TrendingUp,
  food: Utensils, meat: Beef, waves: Waves, wind: Wind, close: X, zap: Zap, battery: BatteryCharging, trash: Trash2, vibrate: Vibrate,
  shield: Shield, info: Info, expand: Maximize2, sparkles: Sparkles, file: FileText, chat: MessageSquare, images: Images, send: SendHorizontal, chevron: ChevronRight,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/** A bare SVG, for buttons that already have their own box. */
export function svg(name: IconName): SVGElement {
  return createElement(ICONS[name], { 'aria-hidden': 'true', focusable: 'false' }) as SVGElement;
}

/** An SVG inside a tinted rounded square, coloured by the surrounding group (`--c`). */
export function icon(name: IconName, cls = 'ic'): HTMLElement {
  const box = el('span', cls);
  box.setAttribute('aria-hidden', 'true');
  box.append(svg(name));
  return box;
}

const METRIC_ICON: Partial<Record<HealthDataType, IconName>> = {
  steps: 'steps', distance: 'walk', distanceCycling: 'bike', flightsClimbed: 'mountain', calories: 'flame', totalCalories: 'zap', mindfulness: 'flower',
  heartRate: 'pulse', restingHeartRate: 'heart', heartRateVariability: 'trend', oxygenSaturation: 'waves', respiratoryRate: 'wind', vo2Max: 'gauge', bloodPressure: 'droplet',
  weight: 'scale', height: 'ruler', bodyFat: 'percent', bodyTemperature: 'thermo', basalBodyTemperature: 'thermo', basalCalories: 'battery', bloodGlucose: 'candy',
  dietaryEnergyConsumed: 'food', dietaryProtein: 'meat', dietaryWater: 'droplet',
};
export const metricIcon = (id: HealthDataType): IconName => METRIC_ICON[id] ?? 'activity';

const WORKOUT_ICON: Record<string, IconName> = {
  running: 'walk', runningTreadmill: 'walk', walking: 'steps', hiking: 'mountain', cycling: 'bike', bikingStationary: 'bike',
  swimming: 'waves', swimmingPool: 'waves', yoga: 'flower', strengthTraining: 'dumbbell', traditionalStrengthTraining: 'dumbbell', weightlifting: 'dumbbell',
  stairClimbing: 'mountain', elliptical: 'activity',
};
export const workoutIcon = (type: string): IconName => WORKOUT_ICON[type] ?? 'medal';
