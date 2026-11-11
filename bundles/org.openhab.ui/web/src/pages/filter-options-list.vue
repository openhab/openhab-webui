<template>
  <f7-chip
    v-for="option in typeof filter.options === 'function' ? filter.options() : filter.options"
    :key="option"
    :text="option"
    :color="isFilterSelected(option) ? 'blue' : ''"
    media-bg-color="blue"
    style="margin-right: 6px; cursor: pointer"
    @click="toggleFilterSelection(option)">
    <template #media>
      <f7-icon
        v-if="isFilterSelected(option)"
        ios="f7:checkmark_circle_fill"
        md="material:check_circle"
        aurora="f7:checkmark_circle_fill" />
    </template>
  </f7-chip>
</template>

<script lang="ts" setup>
import { p } from '@/assets/definitions/widgets/helpers'
import { isFieldValueToken, type FilterDefinition, type FieldValueToken } from '@/components/search-helpers'

const props = defineProps<{
  field: string
  filter: FilterDefinition
  token: FieldValueToken | null
}>()

const emits = defineEmits<{
  (e: 'update:token', token: FieldValueToken): void
  (e: 'add:token', token: FieldValueToken): void
  (e: 'delete:token', token: FieldValueToken): void
}>()

function isFilterSelected(value: string): boolean {
  if (!props.token || !isFieldValueToken(props.token)) return false

  const isSelected = props.token.values.some((v) => filterValueMatches(v, value))
  return (props.token.negated && !isSelected) || (!props.token.negated && isSelected)
}

function filterValueMatches(tokenValue: string, value: string): boolean {
  const literal = tokenValue.startsWith('=') ? tokenValue.slice(1) : tokenValue
  return literal.toLowerCase() === value.toLowerCase()
}

function toggleFilterSelection(value: string): void {
  const selected = !isFilterSelected(value)

  if (!props.token) {
    if (selected) {
      emits('add:token', { type: 'fieldValue', field: props.field, values: [`=${value}`], negated: false })
    }
    return
  }

  const tokenValues = [...props.token.values]
  const valueIndex = tokenValues.findIndex((v) => filterValueMatches(v, value))
  if (selected === !props.token.negated) {
    tokenValues.push(`=${value}`)
  } else if (valueIndex !== -1) {
    tokenValues.splice(valueIndex, 1)
  }

  if (tokenValues.length === 0) {
    emits('delete:token', props.token)
  } else {
    emits('update:token', { ...props.token, values: tokenValues })
  }
}
</script>
