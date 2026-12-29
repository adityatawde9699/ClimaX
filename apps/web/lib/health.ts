import { bandIndex } from '@/lib/aqi';

/** General precautions for each CPCB band, Good to Severe. Not medical advice for one person. */
export const healthGroups = [
  { name: 'Children and schools', advice: [
    'Outdoor play and sports as usual.',
    'Outdoor play is fine. Watch children who have asthma.',
    'Shorten long outdoor sports. Let children with asthma rest when they need to.',
    'Move sports and assembly indoors. Keep inhalers within reach.',
    'Keep children indoors and stop outdoor activity.',
    'Keep children indoors with windows closed. Follow any school closure notice.',
  ] },
  { name: 'Older people and pregnant women', advice: [
    'No special care needed.',
    'Slow down if you feel breathless.',
    'Choose short, easy walks away from main roads.',
    'Stay indoors in the morning and evening, when smoke settles.',
    'Stay indoors. Have someone else run errands.',
    'Stay indoors in the cleanest room and avoid any exertion.',
  ] },
  { name: 'Asthma, lung or heart disease', advice: [
    'Continue your usual medicine.',
    'Minor breathing discomfort is possible. Carry your medicine.',
    'Avoid hard exercise outdoors. Keep your reliever inhaler with you.',
    'Avoid going out. See a doctor if symptoms increase.',
    'Stay indoors and follow the plan your doctor gave you.',
    'Stay indoors. Get medical help early if breathing gets harder.',
  ] },
  { name: 'Outdoor workers and traffic police', advice: [
    'Work as usual.',
    'Work as usual and drink enough water.',
    'Take regular breaks away from traffic and dust.',
    'Wear a well-fitted N95 mask and rotate duties.',
    'Wear an N95 mask and keep shifts outdoors short.',
    'Postpone outdoor work that is not essential. Wear an N95 mask if you must go.',
  ] },
  { name: 'Everyone else', advice: [
    'Enjoy the outdoors.',
    'Outdoor activity is fine.',
    'Most people can carry on. Avoid busy roads when exercising.',
    'Exercise indoors and cut time near traffic.',
    'Avoid outdoor exercise. Wear an N95 mask outside.',
    'Go out only when you must, with an N95 mask.',
  ] },
] as const;

export const homeSteps = [
  'Close windows during the morning and evening peaks, and air the house in the early afternoon.',
  'Do not burn waste, leaves or incense indoors while the air is poor.',
  'Wet-mop floors instead of dry sweeping, which lifts dust.',
  'A cloth or surgical mask does little against PM2.5. Use a well-fitted N95.',
] as const;

export const warningSigns = ['Severe breathlessness, or trouble speaking', 'Chest pain or tightness', 'Blue lips or fingertips', 'Confusion or fainting'] as const;

export const adviceFor = (group: (typeof healthGroups)[number], aqi: number) => group.advice[bandIndex(aqi)];
