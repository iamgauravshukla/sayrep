/**
 * Seed exercise library (~100 common exercises) with spoken-alias support.
 * Aliases cover gym slang and common STT mishearings ("dumble", "benchpress").
 */

import type { ExerciseDef } from '../parser/types';

const e = (
  id: string,
  name: string,
  muscleGroup: string,
  aliases: string[] = [],
  bodyweight = false,
): ExerciseDef => ({ id, name, muscleGroup, aliases, bodyweight });

export const EXERCISE_SEED: ExerciseDef[] = [
  // ——— Chest ———
  e('bench-press', 'Bench Press', 'chest', ['bench', 'flat bench', 'barbell bench press', 'benchpress']),
  e('incline-bench-press', 'Incline Bench Press', 'chest', ['incline bench', 'incline barbell press']),
  e('decline-bench-press', 'Decline Bench Press', 'chest', ['decline bench']),
  e('db-bench-press', 'Dumbbell Bench Press', 'chest', ['db bench', 'dumbbell press', 'dumble press', 'db press']),
  e('incline-db-press', 'Incline Dumbbell Press', 'chest', ['incline db press', 'incline dumbbell']),
  e('chest-fly', 'Chest Fly', 'chest', ['dumbbell fly', 'db fly', 'flys', 'flies', 'pec fly']),
  e('cable-fly', 'Cable Fly', 'chest', ['cable crossover', 'crossovers']),
  e('pec-deck', 'Pec Deck', 'chest', ['butterfly machine', 'pec deck fly']),
  e('push-up', 'Push Up', 'chest', ['pushups', 'push ups', 'press ups'], true),
  e('dips', 'Dips', 'chest', ['chest dips', 'tricep dips', 'dip'], true),
  e('machine-chest-press', 'Machine Chest Press', 'chest', ['chest press machine', 'chest press']),

  // ——— Back ———
  e('deadlift', 'Deadlift', 'back', ['deadlifts', 'conventional deadlift', 'dead lift']),
  e('romanian-deadlift', 'Romanian Deadlift', 'back', ['rdl', 'romanian', 'stiff leg deadlift']),
  e('sumo-deadlift', 'Sumo Deadlift', 'back', ['sumo']),
  e('pull-up', 'Pull Up', 'back', ['pullups', 'pull ups', 'pullup'], true),
  e('chin-up', 'Chin Up', 'back', ['chinups', 'chin ups'], true),
  e('lat-pulldown', 'Lat Pulldown', 'back', ['pulldown', 'lat pull down', 'pulldowns']),
  e('barbell-row', 'Barbell Row', 'back', ['bent over row', 'bb row', 'barbell rows']),
  e('db-row', 'Dumbbell Row', 'back', ['db row', 'one arm row', 'single arm row', 'dumble row']),
  e('seated-cable-row', 'Seated Cable Row', 'back', ['cable row', 'seated row', 'low row']),
  e('t-bar-row', 'T-Bar Row', 'back', ['tbar row', 't bar']),
  e('machine-row', 'Machine Row', 'back', ['row machine', 'hammer row']),
  e('face-pull', 'Face Pull', 'back', ['face pulls', 'rope face pull']),
  e('shrug', 'Shrug', 'back', ['shrugs', 'barbell shrug', 'dumbbell shrug', 'trap shrug']),
  e('back-extension', 'Back Extension', 'back', ['hyperextension', 'hypers', 'back raises']),
  e('good-morning', 'Good Morning', 'back', ['good mornings']),

  // ——— Shoulders ———
  e('overhead-press', 'Overhead Press', 'shoulders', ['ohp', 'military press', 'shoulder press', 'barbell press', 'standing press']),
  e('db-shoulder-press', 'Dumbbell Shoulder Press', 'shoulders', ['db shoulder press', 'seated dumbbell press', 'dumble shoulder press']),
  e('arnold-press', 'Arnold Press', 'shoulders', ['arnolds']),
  e('lateral-raise', 'Lateral Raise', 'shoulders', ['side raise', 'lat raise', 'side laterals', 'lateral raises', 'side delts']),
  e('front-raise', 'Front Raise', 'shoulders', ['front raises']),
  e('rear-delt-fly', 'Rear Delt Fly', 'shoulders', ['reverse fly', 'rear delts', 'reverse pec deck']),
  e('upright-row', 'Upright Row', 'shoulders', ['upright rows']),
  e('machine-shoulder-press', 'Machine Shoulder Press', 'shoulders', ['shoulder press machine']),

  // ——— Biceps ———
  e('dumbbell-curl', 'Dumbbell Curl', 'biceps', ['db curl', 'db curls', 'dumbbell curls', 'dumble curl', 'dumble curls', 'curls']),
  e('barbell-curl', 'Barbell Curl', 'biceps', ['bb curl', 'barbell curls', 'straight bar curl']),
  e('ez-bar-curl', 'EZ Bar Curl', 'biceps', ['ez curl', 'easy bar curl', 'ez bar curls']),
  e('hammer-curl', 'Hammer Curl', 'biceps', ['hammer curls', 'hammers']),
  e('preacher-curl', 'Preacher Curl', 'biceps', ['preacher curls', 'preacher']),
  e('incline-curl', 'Incline Curl', 'biceps', ['incline dumbbell curl']),
  e('cable-curl', 'Cable Curl', 'biceps', ['cable curls', 'rope curl']),
  e('concentration-curl', 'Concentration Curl', 'biceps', ['concentration curls']),

  // ——— Triceps ———
  e('tricep-pushdown', 'Tricep Pushdown', 'triceps', ['pushdown', 'cable pushdown', 'rope pushdown', 'tricep extension cable', 'pushdowns']),
  e('overhead-tricep-extension', 'Overhead Tricep Extension', 'triceps', ['overhead extension', 'french press', 'overhead tricep']),
  e('skull-crusher', 'Skull Crusher', 'triceps', ['skull crushers', 'lying tricep extension', 'skullcrushers']),
  e('close-grip-bench', 'Close Grip Bench Press', 'triceps', ['close grip bench', 'cgbp', 'close grip']),
  e('tricep-kickback', 'Tricep Kickback', 'triceps', ['kickbacks', 'kickback']),
  e('bench-dip', 'Bench Dip', 'triceps', ['bench dips'], true),

  // ——— Legs ———
  e('squat', 'Squat', 'legs', ['squats', 'back squat', 'barbell squat']),
  e('front-squat', 'Front Squat', 'legs', ['front squats']),
  e('goblet-squat', 'Goblet Squat', 'legs', ['goblet squats', 'goblet']),
  e('hack-squat', 'Hack Squat', 'legs', ['hack squats', 'hack squat machine']),
  e('leg-press', 'Leg Press', 'legs', ['leg press machine', 'legpress']),
  e('lunge', 'Lunge', 'legs', ['lunges', 'walking lunges', 'dumbbell lunges']),
  e('bulgarian-split-squat', 'Bulgarian Split Squat', 'legs', ['bulgarians', 'split squat', 'bulgarian squat']),
  e('leg-extension', 'Leg Extension', 'legs', ['leg extensions', 'quad extension']),
  e('leg-curl', 'Leg Curl', 'legs', ['leg curls', 'hamstring curl', 'lying leg curl', 'seated leg curl']),
  e('hip-thrust', 'Hip Thrust', 'legs', ['hip thrusts', 'glute bridge', 'barbell hip thrust']),
  e('calf-raise', 'Calf Raise', 'legs', ['calf raises', 'calves', 'standing calf raise', 'seated calf raise']),
  e('step-up', 'Step Up', 'legs', ['step ups'], true),
  e('hip-abduction', 'Hip Abduction', 'legs', ['abduction machine', 'abductions']),
  e('hip-adduction', 'Hip Adduction', 'legs', ['adduction machine', 'adductions']),
  e('glute-kickback', 'Glute Kickback', 'legs', ['cable kickback', 'glute kickbacks']),
  e('box-jump', 'Box Jump', 'legs', ['box jumps'], true),

  // ——— Core ———
  e('plank', 'Plank', 'core', ['planks', 'front plank'], true),
  e('side-plank', 'Side Plank', 'core', ['side planks'], true),
  e('crunch', 'Crunch', 'core', ['crunches', 'ab crunch'], true),
  e('sit-up', 'Sit Up', 'core', ['situps', 'sit ups'], true),
  e('leg-raise', 'Leg Raise', 'core', ['leg raises', 'hanging leg raise', 'lying leg raise'], true),
  e('russian-twist', 'Russian Twist', 'core', ['russian twists', 'twists'], true),
  e('cable-crunch', 'Cable Crunch', 'core', ['rope crunch', 'kneeling cable crunch']),
  e('ab-wheel', 'Ab Wheel Rollout', 'core', ['ab rollout', 'ab wheel', 'rollouts'], true),
  e('mountain-climber', 'Mountain Climber', 'core', ['mountain climbers'], true),
  e('dead-bug', 'Dead Bug', 'core', ['dead bugs'], true),
  e('bicycle-crunch', 'Bicycle Crunch', 'core', ['bicycle crunches', 'bicycles'], true),
  e('v-up', 'V Up', 'core', ['v ups'], true),

  // ——— Olympic / full body ———
  e('clean-and-jerk', 'Clean and Jerk', 'full body', ['clean jerk']),
  e('power-clean', 'Power Clean', 'full body', ['cleans', 'power cleans']),
  e('snatch', 'Snatch', 'full body', ['power snatch']),
  e('thruster', 'Thruster', 'full body', ['thrusters']),
  e('kettlebell-swing', 'Kettlebell Swing', 'full body', ['kb swing', 'kettlebell swings', 'swings']),
  e('farmers-walk', 'Farmers Walk', 'full body', ['farmers carry', 'farmer walk', 'carries']),
  e('burpee', 'Burpee', 'full body', ['burpees'], true),
  e('turkish-get-up', 'Turkish Get Up', 'full body', ['get ups', 'tgu']),
  e('wall-ball', 'Wall Ball', 'full body', ['wall balls']),
  e('sled-push', 'Sled Push', 'full body', ['sled', 'prowler push']),

  // ——— Forearms / grip ———
  e('wrist-curl', 'Wrist Curl', 'forearms', ['wrist curls']),
  e('reverse-curl', 'Reverse Curl', 'forearms', ['reverse curls', 'reverse barbell curl']),
  e('dead-hang', 'Dead Hang', 'forearms', ['hangs', 'bar hang'], true),

  // ——— Cardio-ish strength ———
  e('rowing-machine', 'Rowing Machine', 'cardio', ['rower', 'erg', 'rowing']),
  e('assault-bike', 'Assault Bike', 'cardio', ['air bike', 'echo bike']),
  e('ski-erg', 'Ski Erg', 'cardio', ['ski machine']),
  e('jump-rope', 'Jump Rope', 'cardio', ['skipping', 'skipping rope'], true),

  // ——— Machines, misc ———
  e('smith-machine-squat', 'Smith Machine Squat', 'legs', ['smith squat']),
  e('smith-machine-bench', 'Smith Machine Bench Press', 'chest', ['smith bench']),
  e('cable-pull-through', 'Cable Pull Through', 'legs', ['pull through', 'pull throughs']),
  e('landmine-press', 'Landmine Press', 'shoulders', ['landmine']),
  e('landmine-row', 'Landmine Row', 'back', []),
  e('pendlay-row', 'Pendlay Row', 'back', ['pendlay']),
  e('meadows-row', 'Meadows Row', 'back', ['meadows']),
  e('zercher-squat', 'Zercher Squat', 'legs', ['zercher']),
  e('pistol-squat', 'Pistol Squat', 'legs', ['pistols', 'pistol squats'], true),
  e('nordic-curl', 'Nordic Curl', 'legs', ['nordics', 'nordic hamstring curl'], true),
  e('reverse-hyper', 'Reverse Hyper', 'back', ['reverse hypers']),
  e('seal-row', 'Seal Row', 'back', []),
  e('spider-curl', 'Spider Curl', 'biceps', ['spider curls']),
  e('drag-curl', 'Drag Curl', 'biceps', ['drag curls']),
  e('jm-press', 'JM Press', 'triceps', ['jm presses']),
];
