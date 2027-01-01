export const RULE_SERIALIZATION_OPTIONS = Object.freeze({
  NORMAL: 'Normal',
  ALL: 'Include all',
  STUB: 'Stub only',
  STRIPPED: 'Strip template'
})

export interface RuleYamlExportItem {
  value: string
  title: string
  tooltip: string
}

export function getRuleYamlExportItems(canStub: boolean, canStrip: boolean): RuleYamlExportItem[] {
  const items: RuleYamlExportItem[] = [
    {
      value: RULE_SERIALIZATION_OPTIONS.NORMAL,
      title: 'Normal',
      tooltip: 'Empty collections and normally irrelevant elements are omitted'
    },
    {
      value: RULE_SERIALIZATION_OPTIONS.ALL,
      title: 'With All Details',
      tooltip: 'Empty collections and normally irrelevant elements are included'
    }
  ]

  if (canStub) {
    items.push({
      value: RULE_SERIALIZATION_OPTIONS.STUB,
      title: 'Rule Stub Only',
      tooltip: 'Only the template and the configured template parameters are included'
    })
  }
  if (canStrip) {
    items.push({
      value: RULE_SERIALIZATION_OPTIONS.STRIPPED,
      title: 'Stripped Of Template',
      tooltip: 'The template and the configured parameters are removed, resulting in an identical but fully independent rule'
    })
  }

  return items
}
