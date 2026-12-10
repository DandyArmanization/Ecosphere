import systemsData from '../../data/systems.json'
import eventsData from '../../data/events.json'
import balanceData from '../../data/balance.json'
import type { GameState, SystemId, SystemLevels, LastEvent } from '../state/types'

type EventDef = (typeof eventsData)[keyof typeof eventsData]

// Cost to go from `currentLevel` to `currentLevel + 1`, or null if already maxed out.
export function getUpgradeCost(systemId: SystemId, currentLevel: number): number | null {
  const def = systemsData[systemId]
  if (currentLevel >= def.maxLevel) return null
  const costs: number[] = def.upgradeCosts
  return costs[currentLevel - 1] ?? null
}

// Returns a new state with the system upgraded, or the same state unchanged
// if the upgrade isn't affordable or the system is already maxed.
export function upgradeSystem(state: GameState, systemId: SystemId): GameState {
  const currentLevel = state.systemLevels[systemId]
  const cost = getUpgradeCost(systemId, currentLevel)
  if (cost === null || state.money < cost) return state

  return {
    ...state,
    money: state.money - cost,
    systemLevels: { ...state.systemLevels, [systemId]: currentLevel + 1 },
  }
}

function totalSystemLevels(levels: SystemLevels): number {
  return levels.energy + levels.water + levels.policy
}


export type Season = 'summer' | 'winter' | 'shoulder'

// Which month of the year (1..12) a turn falls in. Turn 1 = month 1, turn 13 = month 1 again.
export function monthOf(turn: number): number {
  return ((turn - 1) % balanceData.monthsPerYear) + 1
}

// Which year (1, 2, 3...) a turn falls in. Turns 1-12 = year 1, turns 13-24 = year 2.
export function yearOf(turn: number): number {
  return Math.floor((turn - 1) / balanceData.monthsPerYear) + 1
}

// Which season a month is in, using the month lists in balance.json's seasonMonths.
export function seasonOf(month: number): Season {
  if (balanceData.seasonMonths.summer.includes(month)) return 'summer'
  if (balanceData.seasonMonths.winter.includes(month)) return 'winter'
  return 'shoulder'
}

export function calculateWeeklyTax(levels: SystemLevels): number {
  return balanceData.baseTax + totalSystemLevels(levels) * balanceData.taxPerSystemLevel
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

// Decides whether a climate event happens this month, and which one.
// Peak season (summer/winter): peakSeasonEventChance of that season's event.
// Shoulder months: offSeasonEventChance of a random event from the region's list.
function rollEvent(possibleEventIds: string[], month: number): EventDef | null {
  const regionEvents = possibleEventIds.map((id) => eventsData[id as keyof typeof eventsData])
  const season = seasonOf(month)

  if (season === 'shoulder') {
    if (Math.random() >= balanceData.offSeasonEventChance) return null
    return pickRandom(regionEvents)
  }

  if (Math.random() >= balanceData.peakSeasonEventChance) return null
  return regionEvents.find((event) => event.season === season) ?? null
}

// How much resilience an event removes.
// Each level of the defending system (and of Policy) cuts damage by a percentage,
// capped at maxDamageReduction, so at least 15% of the damage always lands.
// Severity grows each year: the climate gets worse over time.
export function resolveEventDamage(event: EventDef, levels: SystemLevels, turn: number): number {
  const defendingLevel = levels[event.mitigatingSystemId as SystemId]
  const reduction = Math.min(
    balanceData.maxDamageReduction,
    defendingLevel * event.mitigationPerLevel + levels.policy * balanceData.policyMitigationPerLevel,
  )
  const severity = 1 + (yearOf(turn) - 1) * balanceData.escalationPerYear
  return Math.round(event.baseDamage * severity * (1 - reduction))
}

// Runs one full week: resolve a possible climate event, collect tax income,
// advance the week counter, and check win/lose conditions.
export function advanceTurn(state: GameState, possibleEventIds: string[]): GameState {
  if (state.status !== 'playing') return state

 // 1. Recovery: a well-built city bounces back a little between shocks.
  let resilience = Math.min(
    balanceData.maxResilience,
    state.resilience + totalSystemLevels(state.systemLevels) * balanceData.recoveryPerSystemLevel,
  )

  // 2. Event (maybe): depends on this month's season.
  const event = rollEvent(possibleEventIds, monthOf(state.turn))
  let lastEvent: LastEvent | null = null
  if (event) {
    const damage = resolveEventDamage(event, state.systemLevels, state.turn)
    resilience = Math.max(0, resilience - damage)
    lastEvent = { name: event.name, damage }
  }

  // 3. Collect income.
  const money = state.money + calculateWeeklyTax(state.systemLevels)

  // 4. Advance the turn counter.
  const nextTurn = state.turn + 1

  // 5. Check win/lose.
  let status: GameState['status'] = 'playing'
  if (resilience <= balanceData.loseResilienceThreshold) {
    status = 'lost'
  } else if (nextTurn > balanceData.totalTurns) {
    status = 'won'
  }

  return {
    ...state,
    turn: Math.min(nextTurn, balanceData.totalTurns),
    money,
    resilience,
    status,
    lastEvent,
  }
}

// The headline shown at the end of the game.
// Lost → collapseTitle. Otherwise the outcome with the highest minResilience reached.
// Finished but below every outcome (e.g. resilience 0.4) → also collapseTitle.
  export function getOutcomeTitle(state: GameState): string {
    if (state.status === 'lost') return balanceData.collapseTitle
    const reached = balanceData.outcomes
      .filter((outcome) => state.resilience >= outcome.minResilience)
      .sort((a, b) => b.minResilience - a.minResilience)
    return reached[0]?.title ?? balanceData.collapseTitle
}