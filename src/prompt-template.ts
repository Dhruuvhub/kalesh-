// Substitute once so punctuation or placeholder-like text inside names stays literal.
export function renderNames(text: string, player: string, match: string) {
  return text.replace(/\{(player|match)\}/g, (_, key) => (key === 'player' ? player : match))
}

export function templateLength(text: string) {
  const longestName = 'x'.repeat(16)
  return renderNames(text, longestName, longestName).length
}

export function templateError(text: string) {
  if (/[{}]/.test(renderNames(text, '', ''))) return 'Use only {player} and {match} for names.'
  if (templateLength(text) > 200) return 'Shorten the prompt to fit 200 characters with full names.'
  return ''
}
