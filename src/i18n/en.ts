// Every UI string in English. The source of the Messages type: he.ts must have
// the same keys and signatures, so a missing Hebrew string fails the typecheck.
// Strings with values are functions, so each language owns its plurals and
// word order (Hebrew language support spec AC14).

import type { AuthErrorKind } from '../sync/authErrors'
import type { Equipment } from '../data/catalog/types'
import type { ExerciseType } from '../domain/exerciseTypes'
import type { Language } from './language'

/** The language the button switches to, written in that language (spec UI contract). */
const switchTo: { label: string; language: Language } = { label: 'עברית', language: 'he' }

const errors: Record<AuthErrorKind, string> = {
  'invalid-email': 'Enter a valid email address.',
  'send-failed': "Couldn't send the email. Try again.",
  'too-many': 'Too many emails. Wait a few minutes and try again.',
  'link-expired': 'This sign-in link has expired or was already used. Send a new email.',
  'google-failed': "Couldn't sign in with Google. Try again.",
  offline: "You're offline. Connect to the internet to sign in.",
  'download-failed': "Couldn't get your workouts from your account. Try again.",
  'delete-offline': "You're offline. Connect to the internet to delete your account.",
  'delete-failed': "Couldn't delete your account. Try again.",
}

const exerciseTypes: Record<ExerciseType, string> = {
  push: 'Push',
  shoulder: 'Shoulders',
  squat: 'Squat',
  hinge: 'Hips',
  calves: 'Calves',
  pull: 'Pull',
  plank: 'Plank',
  core_front: 'Front core',
  side_plank: 'Side plank',
  finishers: 'Finishers',
}

/** Equipment labels (pull-up bar spec UI contract). */
const equipment: Record<Equipment, string> = {
  pull_up_bar: 'Pull-up bar',
}

export const en = {
  language: {
    switchTo,
    saveFailed: "Couldn't save your language on this device.",
  },
  common: {
    back: 'Back',
    cancel: 'Cancel',
    tryAgain: 'Try again',
    next: 'Next',
    save: 'Save',
    done: 'Done',
    start: 'Start',
    stop: 'Stop',
    restart: 'Restart',
    goToHome: 'Go to home',
    resumeWorkout: 'Resume workout',
    noWorkoutsYet: 'No workouts yet. Start your first one.',
    levelChanges: 'Level changes',
    timeLeft: 'Time left',
    timeHeld: 'Time held',
    timesUp: "Time's up",
    /** The timer readout. */
    seconds: (n: number) => `${n} s`,
    decrease: 'Decrease',
    increase: 'Increase',
    howToDo: (exercise: string) => `How to do ${exercise}`,
    playDemo: 'Play demo',
    pauseDemo: 'Pause demo',
    noSetsLogged: 'No sets logged.',
    loadFailed: "Couldn't load your data on this device. Reload to try again.",
    reload: 'Reload',
    /** "Level up" card and retest lines: the arrow points in reading direction. */
    change: (from: string, to: string) => `${from} → ${to}`,
  },
  ratings: { easy: 'Easy', good: 'Good', hard: 'Hard' },
  exerciseTypes,
  equipment,
  home: {
    startWorkout: 'Start workout',
    streak: (weeks: number) => `${weeks}-week streak · `,
    thisWeek: (done: number, perWeek: number) => `${done} of ${perWeek} this week`,
    retestHeading: 'Time for a placement retest',
    retestPrompt: (tests: number): string =>
      tests === 1
        ? "A quick test checks that your program still fits. Your levels won't go down."
        : tests === 2
          ? "Two quick tests check that your program still fits. Your levels won't go down."
          : "Three quick tests check that your program still fits. Your levels won't go down.",
    retakeTest: 'Retake test',
    notNow: 'Not now',
    dismissFailed: "Couldn't save this on this device. Try again.",
    nextWorkout: (label: string) => `Next workout: ${label}`,
    nextWorkoutExercises: 'Next workout exercises',
    newTag: 'New',
    deload: 'Deload week: one set fewer per exercise.',
    welcomeBack: "Welcome back. Today's targets are a bit lighter.",
    workoutInProgress: 'Workout in progress',
    lastWorkout: 'Last workout',
    history: 'History',
    exercises: 'Exercises',
    account: 'Account',
    startFailed: "Couldn't start the workout on this device. Try again.",
  },
  intro: {
    tagline: 'Bodyweight workouts at home.',
    text: 'Three quick tests set your program and where you start: push-ups, squats in 60 seconds and a plank hold.',
    start: 'Start placement test',
    chooseTypes: 'Choose exercise types',
    signIn: 'Already have an account? Sign in',
  },
  exerciseTypesScreen: {
    onboardingTitle: 'Choose your exercises',
    onboardingLine: 'Your workouts include only the exercises you pick. You can change this later.',
    settingsTitle: 'Your exercises',
    settingsLine: 'Your workouts include only the exercises you pick. Changes apply from your next workout.',
    invalid: 'Choose at least one exercise besides Finishers.',
    automatic: 'Automatic',
    needsBar: 'Needs a pull-up bar',
    equipmentHeading: 'Equipment',
    equipmentLine: 'Check what you have at home.',
  },
  exerciseTest: {
    repsText: "Do as many reps as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0.",
    secondsText: 'Hold as long as you can with good form. Tap Stop when your form breaks.',
    weakerSide: 'Test your weaker side.',
  },
  placement: {
    submit: { seeMyProgram: 'See my program', seeMyResults: 'See my results', save: 'Save' },
    saveError: {
      results: "Couldn't save your results on this device. Try again.",
      exercises: "Couldn't save your exercises on this device. Try again.",
    },
    blocked: 'Finish or end your workout first. Then you can retake the test.',
    pushUpsTitle: 'Push-ups',
    pushUpsText:
      "Do as many full push-ups as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0.",
    pushUpsDone: 'Push-ups done',
    squatsTitle: 'Squats in 60 seconds',
    squatsText:
      'Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps running.',
    startTimer: 'Start timer',
    restartTimer: 'Restart timer',
    squatsDone: 'Squats done',
    plankTitle: 'Plank hold',
    plankText:
      'Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you need to rest.',
    secondsHeld: 'Seconds held',
    /** The retest intro's list of tests, joined by TextFormats.testList. */
    testPhrases: { 'push-ups': 'push-ups', squats: 'squats in 60 seconds', plank: 'a plank hold' },
  },
  result: {
    title: 'Your program',
    daysAWeek: (days: number, minutes: number) => `${days} days a week · about ${minutes} min`,
    pushUps: (n: number) => `Push-ups: ${n}`,
    squats: (n: number) => `Squats in 60 s: ${n}`,
    plank: (n: number) => `Plank: ${n} s`,
    /** "Knee Push-up: 20 reps" (choose individual exercises spec AC11). */
    exerciseTest: (exercise: string, amount: string) => `${exercise}: ${amount}`,
    rotation: (a: string, b: string) =>
      `You alternate the two workouts: ${a}, ${b}, ${a} one week, then ${b}, ${a}, ${b} the next.`,
  },
  retest: {
    title: 'Placement retest',
    start: 'Start retest',
    allTests: 'The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold.',
    someTests: (list: string) => `Tests for the exercise types you train: ${list}.`,
    resultsTitle: 'Retest results',
    was: (n: number) => ` (was ${n})`,
    wasSeconds: (n: number) => ` (was ${n} s)`,
    whatChanged: 'What changed',
    newProgram: (name: string) => `New program: ${name}`,
    unchanged: 'Your program and levels stay the same.',
  },
  workout: {
    endWorkout: 'End workout',
    exerciseOf: (n: number, count: number) => `Exercise ${n} of ${count}`,
    setOf: (n: number, count: number) => `Set ${n} of ${count}`,
    level: (n: number) => `Level ${n}`,
    target: 'Target',
    showCues: 'Show cues',
    logSet: 'Log set',
    tooHard: 'Too hard / pain',
    leftSide: 'Left side',
    rightSide: 'Right side',
    repsDone: (perSide: boolean): string => (perSide ? 'Reps done each side' : 'Reps done'),
    secondsHeld: (perSide: boolean): string => (perSide ? 'Seconds held each side' : 'Seconds held'),
    setSaveFailed: "Couldn't save this set on this device. Try again.",
    saveFailed: "Couldn't save your workout on this device. Try again.",
    rest: 'Rest',
    addSeconds: 'Add 15 seconds',
    plusSeconds: '+15 s',
    skipRest: 'Skip rest',
    sound: 'Sound',
    upNext: (exercise: string, set: number, sets: number) => `Up next: ${exercise}, set ${set} of ${sets}`,
    howDidItFeel: (exercise: string) => `How did ${exercise} feel?`,
    nextExercise: 'Next exercise',
    finishWorkout: 'Finish workout',
    workout: 'Workout',
    easierTitle: 'Switch to an easier variant?',
    easierConfirm: 'Switch to easier',
    painNote: 'If something hurts, stop. Sharp or lasting pain is a reason to rest.',
    easierNext: (exercise: string) => `Next: ${exercise}.`,
    skipTitle: 'Skip this exercise?',
    skipConfirm: 'Skip exercise',
    easiest: 'This is the easiest variant.',
    pickedSkipLine: 'Next time it starts lighter.',
    endTitle: 'End workout?',
    keepGoing: 'Keep going',
    setsSaved: "Sets you've logged are saved.",
    nothingLogged: 'Nothing is logged yet.',
  },
  summary: {
    title: 'Workout done',
    extraSet: (sets: number, exercise: string) => `Next time: ${sets} sets of ${exercise}`,
    levelUp: (change: string) => `Level up: ${change}`,
    nextTime: (exercise: string) => `Next time: ${exercise}`,
  },
  history: {
    title: 'History',
    progress: 'Progress',
    workouts: 'Workouts',
    retake: 'Retake placement test',
    chartFigure: (title: string) => `${title} progress`,
    chartImage: (title: string) => `${title}: best set per workout`,
    date: 'Date',
    exercise: 'Exercise',
    bestSet: 'Best set',
    /** "Workout A: Push, legs and hips · Dec 1" */
    workoutTitle: (label: string, date: string) => `${label} · ${date}`,
  },
  account: {
    title: 'Account',
    blocked: 'Finish or end your workout first. Then you can sign in.',
    intro: 'Sign in to back up your workouts and use them on your other devices. PlainFit works without an account.',
    google: 'Continue with Google',
    email: 'Email',
    sendLink: 'Email me a sign-in link',
    /** The email is passed in separately and wrapped in <bdi> (spec AC20). */
    sentBefore: 'We sent a sign-in link to ',
    sentAfter: '.',
    linkNote: 'Open the link to sign in. It works once, for 1 hour.',
    sendAgain: 'Send again',
    differentEmail: 'Use a different email',
    signedInAs: 'Signed in as ',
    signOut: 'Sign out',
    signOutAnyway: 'Sign out anyway',
    signOutTitle: 'Sign out?',
    signOutBody: "Your workouts stay in your account. This device's copy is removed. Sign in again to see them here.",
    signOutUnsynced:
      "Some changes haven't synced yet. Signing out now loses them. Connect to the internet first to keep them.",
    deleteAccount: 'Delete account',
    deleteTitle: 'Delete account?',
    deleteBody: "This permanently deletes your account and all your workouts, on every device. This can't be undone.",
    /** The title around the email: "Sign in as <email>?" */
    confirmBefore: 'Sign in as ',
    confirmAfter: '?',
    confirmSignIn: 'Sign in',
    confirmBody: "This sign-in link wasn't requested on this device. Continue only if you asked for it.",
    confirmLocalData: 'Your workouts on this device will be added to this account.',
    errors,
    status: {
      synced: 'All changes are synced.',
      syncing: 'Syncing…',
      offline: "You're offline. Changes are saved on this device and sync when you're back online.",
      failed: "Couldn't sync. Changes are saved on this device.",
    },
  },
}

export type Messages = typeof en
