import systemsData from '../../data/systems.json'
import balanceData from '../../data/balance.json'
import { getOutcomeTitle, getUpgradeCost, monthOf, seasonOf, yearOf } from '../engine/turn'
import { useGameState } from '../state/useGameState'
import type { SystemId } from '../state/types'
import './CityDashboard.css'

const SYSTEM_IDS: SystemId[] = ['energy', 'water', 'policy']

const SEASON_LABELS = { summer: 'Summer', winter: 'Winter', shoulder: 'Shoulder' }

export function CityDashboard() {
  const { state, region, upgrade, nextMonth, reset } = useGameState()

  // Resilience can be fractional (recovery adds 0.6 per level). Show it rounded DOWN,
  // so the number on screen always agrees with the outcome thresholds.
  const shownResilience = Math.floor(state.resilience)

  if (state.status !== 'playing') {
    return (
      <div className="dashboard">
        <h1>{getOutcomeTitle(state)}</h1>
        <p>
          {state.status === 'won'
            ? `${region.name} made it through all ${balanceData.totalTurns} months with a resilience of ${shownResilience}.`
            : `${region.name}'s resilience hit zero. The city could not recover.`}
        </p>
        <button className="primary" onClick={reset}>
          Play Again
        </button>
      </div>
    )
  }

  const month = monthOf(state.turn)
  const season = seasonOf(month)

  return (
    <div className="dashboard">
      <h1>{region.name}</h1>

      <div className="stats">
        <div className="stat">
          <span className="label">Date</span>
          <span className="value">
            Month {month} · Year {yearOf(state.turn)}
          </span>
        </div>
        <div className="stat">
          <span className="label">Season</span>
          <span className="value">{SEASON_LABELS[season]}</span>
        </div>
        <div className="stat">
          <span className="label">Money</span>
          <span className="value">${state.money}</span>
        </div>
        <div className="stat">
          <span className="label">Resilience</span>
          <span className="value">
            {shownResilience} / {balanceData.maxResilience}
          </span>
        </div>
      </div>

      {state.lastEvent && (
        <p className="event-log">
          Last month: {state.lastEvent.name} caused {state.lastEvent.damage} resilience damage.
        </p>
      )}

      <div className="systems">
        {SYSTEM_IDS.map((id) => {
          const def = systemsData[id]
          const level = state.systemLevels[id]
          const cost = getUpgradeCost(id, level)
          return (
            <div key={id} className="system-card">
              <h3>{def.name}</h3>
              <p>
                Level {level} / {def.maxLevel}
              </p>
              <button disabled={cost === null || state.money < cost} onClick={() => upgrade(id)}>
                {cost === null ? 'Maxed' : `Upgrade ($${cost})`}
              </button>
            </div>
          )
        })}
      </div>

      <button className="primary next-week" onClick={nextMonth}>
        Next Month
      </button>
    </div>
  )
}