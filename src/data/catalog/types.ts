// Catalog types: camelCase mirrors of the read-only tables in supabase/seed.sql.

export type Category = 'push' | 'legs' | 'pull' | 'core' | 'cardio'
export type Measure = 'reps' | 'seconds'
export type ProgramLevel = 'beginner' | 'intermediate' | 'advanced'
export type PlacementTest = 'push_ups_max' | 'squats_60s' | 'plank_sec'
/** What an exercise needs beyond the floor and the home (pull-up bar spec AC3). */
export type Equipment = 'pull_up_bar'

export interface Exercise {
  slug: string
  name: string
  chain: string
  level: number
  category: Category
  measure: Measure
  perSide: boolean
  cues: string | null
  /** null: no equipment. Exercises that need some sit at the top of their chain. */
  equipment: Equipment | null
}

export interface Program {
  slug: string
  name: string
  level: ProgramLevel
  daysPerWeek: number
  estMinutes: number
  description: string | null
}

export interface ProgramDay {
  programSlug: string
  dayCode: string
  name: string
}

export interface ProgramSlot {
  programSlug: string
  dayCode: string
  position: number
  chain: string
  defaultLevel: number
  sets: number
  targetMin: number
  targetMax: number
  restSec: number
  isFinisher: boolean
}

export interface PlacementRule {
  test: PlacementTest
  chain: string
  minResult: number
  /** null = no upper bound */
  maxResult: number | null
  startLevel: number
}

export interface Catalog {
  exercises: Exercise[]
  programs: Program[]
  programDays: ProgramDay[]
  programSlots: ProgramSlot[]
  placementRules: PlacementRule[]
}
