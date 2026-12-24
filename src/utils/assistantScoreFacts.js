export function getAssistantScoreFacts(facts) {
  return facts.filter((fact) => (
    fact
    && typeof fact.regionCode === 'string'
    && typeof fact.regionName === 'string'
    && ['flood', 'landslide'].includes(fact.hazardType)
    && typeof fact.score === 'number'
    && Number.isFinite(fact.score)
  ))
}
