export type MinuteDraft = {
  matter: string
  resolution: string
  reference: string
  instructions: string
}

// Keep the source wording. Staff review the pair before recording any decision.
export function minuteDrafts(text: string): MinuteDraft[] {
  const drafts: MinuteDraft[] = []
  let matter = '',
    decision = '',
    reference = '',
    instructions = '',
    previous = ''
  let section: 'matter' | 'decision' | 'instructions' | 'context' = 'context'
  function finish() {
    if (decision.trim())
      drafts.push({
        matter: matter.trim(),
        resolution: decision.trim(),
        reference,
        instructions: instructions.trim(),
      })
    decision = ''
    instructions = ''
  }
  for (const raw of text.split(/(?:[\n\f]+|(?<=[.;])\s+(?=(?:resolution|decision|matter|issue)\s*:|(?:the (?:board|committee)|it was) (?:agreed|resolved|decided)\b))/i)) {
    let line = raw.trim()
    if (!line) continue
    const item = line.match(
      /^(?:(?:minute|item|agenda item)\s+(\d+(?:[./-]\d+)*[a-z]?)\b[\s:.)–-]*|(\d+(?:\.\d+)*)(?:[.)]\s+|\s+[-–:]\s*))/i,
    )
    if (item) {
      finish()
      reference = 'Minute ' + (item[1] || item[2])
      matter = ''
      previous = ''
      section = 'matter'
      line = line.slice(item[0].length).trim()
      if (!line) continue
    }
    const issue = line.match(
      /^(?:matter(?:s)?(?: arising| at hand)?|issue|finding|observation|discussion)\s*[:–-]\s*(.*)$/i,
    )
    const resolved = line.match(
      /^(?:(?:resolution|decision)(?:\s+\d+)?\s*[:–-]\s*|(?:it was (?:resolved|agreed)|(?:the )?(?:board|committee|meeting) (?:resolved|agreed|approved|directed|decided)|resolved|agreed)\b\s*(?:that\s+|[:–-]\s*)?)(.*)$/i,
    )
    if (issue) {
      finish()
      matter = issue[1]
      section = 'matter'
    } else if (resolved) {
      finish()
      matter ||= previous
      decision = resolved[1] || ''
      section = 'decision'
    } else if (
      /^(?:owner|responsible(?: officer)?|deadline|due(?: date)?|risk(?: level)?|priority(?: level)?|action(?: owner)?)\s*[:–-]/i.test(
        line,
      )
    ) {
      instructions += (instructions ? '\n' : '') + line
      section = 'instructions'
    } else if (section === 'decision') {
      decision += (decision ? ' ' : '') + line
    } else if (section === 'matter') {
      matter += (matter ? ' ' : '') + line
    } else if (section === 'instructions') {
      instructions += ' ' + line
    }
    previous = line
  }
  finish()
  return drafts
}
