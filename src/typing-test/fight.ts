export const koHits = 10

export interface Fight {
  playerHits: number
  aiHits: number
  nextAttack: number
}

export function newFight(): Fight {
  return { playerHits: 0, aiHits: 0, nextAttack: 2200 }
}

// Use elapsed test time so a delayed timer or background tab doesn't change the score.
export function advanceFight(fight: Fight, elapsed: number): Fight {
  let { aiHits, nextAttack } = fight
  while (aiHits < koHits && nextAttack <= elapsed) {
    aiHits++
    if (aiHits === koHits) break
    // Mix single blows with a quick follow-up, then take a longer rest.
    nextAttack += [2500, 1750, 950, 2200][aiHits % 4]
  }
  return aiHits === fight.aiHits ? fight : { ...fight, aiHits, nextAttack }
}

export function submitWord(fight: Fight, correct: boolean, elapsed: number): Fight {
  const current = advanceFight(fight, elapsed)
  if (correct) return { ...current, playerHits: current.playerHits + 1 }
  // The opponent takes an opening when a word is missed.
  return { ...current, nextAttack: Math.min(current.nextAttack, elapsed + 650) }
}

export function health(hitsTaken: number) {
  return Math.max(0, 100 - hitsTaken * 10)
}
