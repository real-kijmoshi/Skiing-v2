import type { CoachId } from './types.js'

export interface Coach { name: string; focus: string; persona: string; tips: string[] }

export const COACHES: Record<CoachId, Coach> = {
  greta: {
    name: 'Greta', focus: 'Technique',
    persona: 'You focus on clean technique: balance, edging, pressure and turn shape. You are calm, precise and encouraging.',
    tips: [
      'Next run, feel your shins press the front of your boots through the whole turn.',
      'Next run, start each turn by rolling your ankles before anything else moves.',
      'Next run, keep your hands in front, as if you were carrying a tray.',
      'Next run, make every turn the same size and finish it across the hill.',
      'Next run, let your legs turn while your chest keeps facing down the valley.',
    ],
  },
  max: {
    name: 'Max', focus: 'Pace and line',
    persona: 'You focus on line choice, rhythm, speed control and pacing the day. You are direct and energetic.',
    tips: [
      'Next run, look two turns ahead, not at your ski tips.',
      'Next run, control your speed with the end of the turn, not with the brakes.',
      'Next run, pick a rhythm, count one, two for each turn, and keep it to the bottom.',
      'Next run, ski at eighty percent and make it smooth. Smooth is where speed comes from.',
      'Drink something on this lift. Tired legs make bad lines.',
    ],
  },
  kai: {
    name: 'Kai', focus: 'Freestyle',
    persona: 'You focus on playful skiing: small jumps, pops, switch and flat-ground tricks, always built up in safe steps. You are relaxed and funny.',
    tips: [
      'Next run, practise a pop on the flat: bend, then push off both feet evenly.',
      'Next run, find an easy green and ski ten metres backwards, looking over your shoulder.',
      'Before any jump, ride past it once and check that the landing is clear.',
      'Next run, land small bumps with soft knees and quiet arms.',
      'Next run, try a slow three-sixty on flat snow. Look where you want to go and let the skis follow.',
    ],
  },
}

export interface Lesson { id: string; title: string; level: string; coach: CoachId; steps: string[] }

export const LESSONS: Lesson[] = [
  { id: 'stop', title: 'Stop when you want to', level: 'First days', coach: 'greta', steps: [
    'Choose the flattest slope you can find, with nobody below you.',
    'Point your ski tips together and push your heels apart, like a slice of pizza.',
    'Glide a few metres, then push your heels wider until you stop. Do that five times.',
    'Now stop at a place you pick before you start. When you can hit it three times in a row, you are ready for turns.',
  ] },
  { id: 'parallel', title: 'From wedge to parallel', level: 'Easy runs', coach: 'greta', steps: [
    'Start on an easy, wide run and make slow turns with a small wedge.',
    'At the end of each turn, let the inside ski slide in until both skis match.',
    'Each time, match them a little earlier. Stand mostly on the outside ski.',
    'If it falls apart, slow down and finish your turns more across the hill.',
  ] },
  { id: 'carve', title: 'First carved turns', level: 'Confident', coach: 'greta', steps: [
    'Find a wide, gentle, empty slope and glide straight at walking speed.',
    'Roll both ankles to one side and wait. Do not twist your feet, let the ski shape turn you.',
    'Look back at your track. Two thin lines mean you carved. A wide smear means you skidded.',
    'Link one left and one right. Keep the turns long, because carving picks up speed fast.',
  ] },
  { id: 'line', title: 'Read the slope ahead', level: 'Easy runs', coach: 'max', steps: [
    'Before you start, find the first place where you could stop safely.',
    'While you ski, keep your eyes two turns ahead and give people below you plenty of room.',
    'Before a roll where you cannot see the other side, slow down until you can.',
    'At your stopping place, stand at the side where people above can see you.',
  ] },
  { id: 'steeps', title: 'Stay calm on steep runs', level: 'Confident', coach: 'max', steps: [
    'Stand sideways, and sideslip a few metres to feel how the snow grips.',
    'Make one turn, finish it right across the hill, and stop. Repeat until it feels boring.',
    'Reach down the hill with your pole before each turn. It keeps you from leaning back.',
    'Now link two turns, then three. Any time you feel rushed, finish across the hill.',
  ] },
  { id: 'pop', title: 'Your first small jump', level: 'Freestyle', coach: 'kai', steps: [
    'Start with no jump at all. On flat snow, bend your knees and hop off both feet evenly.',
    'Pick a tiny roller. Ride over it once without jumping and check that the landing is clear.',
    'Come in slowly, stand tall at the lip, and hop gently. Look at the landing, not your skis.',
    'Land on both feet with soft knees, then move out of the landing right away.',
  ] },
  { id: 'switch', title: 'Ski backwards', level: 'Freestyle', coach: 'kai', steps: [
    'Use an almost flat, empty slope, with a friend watching above you.',
    'Start facing uphill with a small wedge, heels together and tips apart.',
    'Look over one shoulder the whole time and make slow turns to that side.',
    'Then switch shoulders. Stop often and check the slope below.',
  ] },
]
