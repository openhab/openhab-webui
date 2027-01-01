import { isSemanticTag, isSemanticMetadata, semanticType } from '@/components/tags/tag-helpers'
import * as api from '@/api'

interface SemanticItem {
  name: string
  label?: string
  tags?: string[]
  metadata?: {
    semantics?: {
      value?: string
      config?: {
        hasLocation?: string
        isPointOf?: string
        isPartOf?: string
        relatesTo?: string
      }
    }
  }
}

export type SemanticType = 'Location' | 'Equipment' | 'Point' | null

export function getItemSemanticType(item?: SemanticItem): SemanticType {
  const metadataType = semanticType(item?.metadata?.semantics?.value || '')
  if (metadataType === 'Location' || metadataType === 'Equipment' || metadataType === 'Point') return metadataType
  return null
}

export function getSemanticParentName(item?: SemanticItem): string | undefined {
  const config = item?.metadata?.semantics?.config
  return config?.hasLocation || config?.isPointOf || config?.isPartOf
}

export function isSemanticParent(item?: SemanticItem): boolean {
  const type = getItemSemanticType(item)
  return type === 'Location' || type === 'Equipment'
}

export function getSemanticParentSelection(
  previousNames: string[],
  proposedNames: string[],
  availableItems: SemanticItem[]
): { existingParent?: SemanticItem; newParent?: SemanticItem } {
  const previousParents = previousNames
    .map((name) => availableItems.find((candidate) => candidate.name === name))
    .filter((candidate): candidate is SemanticItem => !!candidate && isSemanticParent(candidate))
  const proposedParents = proposedNames
    .map((name) => availableItems.find((candidate) => candidate.name === name))
    .filter((candidate): candidate is SemanticItem => !!candidate && isSemanticParent(candidate))
  const newParent =
    proposedParents.find((candidate) => !previousNames.includes(candidate.name || '')) ||
    (previousParents.length === 0 && proposedParents.length > 1 ? proposedParents[1] : undefined)
  const existingParent =
    previousParents.find((candidate) => candidate.name !== newParent?.name) ||
    (previousParents.length === 0 && proposedParents.length > 1 ? proposedParents[0] : undefined)

  return { existingParent, newParent }
}

export function matchesSemanticFilter(item: SemanticItem | undefined, filter: string): boolean {
  const filterType = semanticType(filter)
  if (!filterType) return false

  if (filter === filterType) {
    if (filterType === 'Property') {
      return semanticType(item?.metadata?.semantics?.config?.relatesTo || '') === 'Property'
    }
    return getItemSemanticType(item) === filterType
  }

  return item?.metadata?.semantics?.value === filter || item?.metadata?.semantics?.config?.relatesTo === filter
}

export function itemLabel(item?: SemanticItem): string | undefined {
  return item ? (item.label ? `${item.label} (${item.name})` : item.name) : undefined
}

export function isGroupItem(item: api.EnrichedItem | api.EnrichedGroupItem | api.GroupItem): item is api.EnrichedGroupItem {
  return item.type === 'Group'
}

export function getItemTypeLabel(item: api.EnrichedItem | api.EnrichedGroupItem | api.GroupItem) {
  let ret = item.type

  if (isGroupItem(item) && item.groupType) {
    ret += ` (${item.groupType}`
    if (item.function?.name) {
      ret += `:${item.function.name}`
      if (item.function.params) ret += `(${item.function.params.join(',')})`
    }
    ret += ')'
  }
  return ret
}

export function getItemSemanticLabel(item: api.EnrichedItem | api.EnrichedGroupItem) {
  let ret = ''
  const semanticMetadata = item.metadata?.semantics
  if (isSemanticMetadata(semanticMetadata)) {
    const classParts = semanticMetadata.value?.split('_')
    ret += classParts[0]
    if (classParts.length > 1) {
      ret += ' > ' + classParts.pop()
      if (semanticMetadata.config && semanticMetadata.config.relatesTo) {
        const relatesToParts = semanticMetadata.config.relatesTo.split('_')
        if (relatesToParts.length > 1) {
          ret += ' > ' + relatesToParts.pop()
        }
      }
    }
  }
  return ret
}

export function getItemTypeAndSemanticLabel(item: api.EnrichedItem | api.EnrichedGroupItem) {
  const semanticLabel = getItemSemanticLabel(item)
  const typeLabel = getItemTypeLabel(item)
  return semanticLabel ? `${typeLabel} · ${semanticLabel}` : typeLabel
}

export function getNonSemanticTags(item: api.EnrichedItem | api.EnrichedGroupItem) {
  if (!item.tags) return []
  return item.tags.filter((t) => !isSemanticTag(t))
}

/**
 * Validate the Item name against valid characters and (if `items` is passed) names of existing Items.
 *
 * @param {string} name Item name to validate
 * @param {api.EnrichedItem[] | api.EnrichedGroupItem[] | api.GroupItem[]} [items] Existing items to check for name conflicts
 * @returns {string} The error message if the name is invalid, or an empty string if the name is valid.
 */
export function validateItemName(name: string, items?: api.EnrichedItem[] | api.EnrichedGroupItem[] | api.GroupItem[]) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    return 'Required. Must not start with a number. A-Z,a-z,0-9,_ only'
  } else if (items && items.some((item) => item.name === name)) {
    return 'An Item with this name already exists'
  }
  return ''
}
