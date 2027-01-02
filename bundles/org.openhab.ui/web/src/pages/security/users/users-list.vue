<template>
  <f7-page class="users-list-page" @page:afterin="loadUsers">
    <f7-navbar>
      <oh-nav-content
        :title="t('users.title')"
        back-link="Security"
        back-link-url="/security/"
        :f7router
        :actions="[
          {
            id: 'select',
            label: showCheckboxes ? 'Done' : 'Select',
            icon: { md: 'material:done_all' },
            run: () => toggleCheck()
          }
        ]" />
      <f7-subnavbar v-show="ready" :inner="false">
        <f7-searchbar
          ref="searchbar"
          :custom-search="true"
          @searchbar:search="onSearch"
          @searchbar:clear="onSearchClear"
          placeholder="Search users"
          :disable-button="!theme.aurora" />
      </f7-subnavbar>
    </f7-navbar>

    <!-- Contextual toolbar (shown when selection is active) -->
    <f7-toolbar v-if="showCheckboxes" class="contextual-toolbar" :class="{ navbar: theme.md }" bottom-ios bottom-aurora>
      <div v-if="!theme.md && selection.length > 0" class="display-flex justify-content-center" style="width: 100%">
        <f7-link
          color="red"
          class="delete display-flex flex-direction-row"
          icon-ios="f7:trash"
          icon-aurora="f7:trash"
          @click="removeSelected">
          Remove
        </f7-link>
      </div>
      <f7-link v-if="theme.md" icon-md="material:close" icon-color="white" @click="toggleCheck()" />
      <div v-if="theme.md" class="title">{{ selection.length }} selected</div>
      <div v-if="theme.md && selection.length > 0" class="right">
        <f7-link icon-md="material:delete" icon-color="white" @click="removeSelected" />
      </div>
    </f7-toolbar>

    <f7-block class="block-narrow">
      <!-- Skeleton loading -->
      <f7-col v-if="!ready">
        <f7-block-title>&nbsp;Loading...</f7-block-title>
        <f7-list>
          <f7-list-item
            v-for="n in 5"
            :key="n"
            :class="'skeleton-text skeleton-effect-blink'"
            title="Username placeholder"
            subtitle="user, administrator" />
        </f7-list>
      </f7-col>

      <f7-col v-show="ready">
        <f7-block-title class="no-margin-top">
          <span>{{ listTitle }}</span>
          <template v-if="showCheckboxes && filteredUsers.length">
            -
            <f7-link @click="selectDeselectAll" :text="allSelected ? 'Deselect all' : 'Select all'" />
          </template>
        </f7-block-title>

        <f7-list v-if="filteredUsers.length === 0 && searchQuery" class="searchbar-not-found">
          <f7-list-item title="Nothing found" />
        </f7-list>

        <f7-list v-show="filteredUsers.length > 0" media-list class="users-list">
          <f7-list-item
            v-for="user in filteredUsers"
            :key="user.name"
            media-item
            :checkbox="showCheckboxes"
            :checked="isChecked(user.name) ? true : null"
            prevent-router
            @click.ctrl="ctrlClick($event, user)"
            @click.meta="ctrlClick($event, user)"
            @click.exact="click($event, user)"
            :link="`/security/users/${encodeURIComponent(user.name)}`"
            :title="user.name"
            :after="user.roles.join(', ')">
          </f7-list-item>
        </f7-list>
      </f7-col>
    </f7-block>

    <!-- FAB for creating new user -->
    <template #fixed>
      <f7-fab v-show="ready && !showCheckboxes" position="right-bottom" color="blue" href="add">
        <f7-icon ios="f7:plus" md="material:add" aurora="f7:plus" />
      </f7-fab>
    </template>
  </f7-page>
</template>

<style lang="stylus"></style>

<script setup lang="ts">
// --- Constants/Store/Types ---
import { computed, ref } from 'vue'
import type { Router } from 'framework7'
import { f7, theme } from 'framework7-vue'
import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/js/i18n'
import { client } from '@/api/client.gen'
import { showToast } from '@/js/dialog-promises'

interface UserDTO {
  name: string
  roles: string[]
}

// --- Defines ---
const props = defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
loadLocaleMessages('security', mergeLocaleMessage)

// --- State/Data ---
const ready = ref(false)
const loading = ref(false)
const users = ref<UserDTO[]>([])
const selectedItems = ref<string[]>([])
const showCheckboxes = ref(false)
const searchQuery = ref('')
// set when a reload is asked for while a request is running
let reloadRequested = false

// --- Computed ---
const filteredUsers = computed(() => {
  if (!searchQuery.value) return users.value
  const query = searchQuery.value.toLowerCase()
  return users.value.filter((user) => user.name.toLowerCase().includes(query) || user.roles.join(', ').toLowerCase().includes(query))
})

const allSelected = computed(() => {
  return filteredUsers.value.length > 0 && filteredUsers.value.every((u) => selectedItems.value.includes(u.name))
})

const selection = computed(() => {
  return filteredUsers.value.map((u) => u.name).filter((name) => selectedItems.value.includes(name))
})

const listTitle = computed(() => {
  let title = `${filteredUsers.value.length}`
  if (searchQuery.value) {
    title += ` of ${users.value.length} users found`
  } else {
    title += ' users'
  }
  if (selection.value.length > 0) {
    title += `, ${selection.value.length} selected`
  }
  return title
})

// --- Methods ---
async function loadUsers() {
  if (loading.value) {
    // load again once the running request is done, e.g. after users were deleted
    reloadRequested = true
    return
  }
  loading.value = true
  try {
    const response = await client.get({ url: '/auth/users' })
    users.value = ((response.data as UserDTO[]) || []).sort((a, b) => a.name.localeCompare(b.name))
    selectedItems.value = []
    showCheckboxes.value = false
  } catch (error) {
    console.error('Failed to load users:', error)
    showToast(t('users.error.generic'))
  } finally {
    loading.value = false
    ready.value = true
    if (reloadRequested) {
      reloadRequested = false
      void loadUsers()
    }
  }
}

function onSearch(event: { query: string }) {
  searchQuery.value = event?.query || ''
}

function onSearchClear() {
  searchQuery.value = ''
}

function toggleCheck() {
  showCheckboxes.value = !showCheckboxes.value
  if (!showCheckboxes.value) {
    selectedItems.value = []
  }
}

function isChecked(name: string) {
  return selectedItems.value.includes(name)
}

function selectDeselectAll() {
  if (allSelected.value) {
    selectedItems.value = []
  } else {
    selectedItems.value = filteredUsers.value.map((u) => u.name)
  }
}

function click(event: Event, user: UserDTO) {
  if (showCheckboxes.value) {
    toggleItemCheck(user.name)
  } else {
    props.f7router.navigate(`/security/users/${encodeURIComponent(user.name)}`)
  }
}

function ctrlClick(event: Event, user: UserDTO) {
  toggleItemCheck(user.name)
  if (!selectedItems.value.length) showCheckboxes.value = false
}

function toggleItemCheck(name: string) {
  if (!showCheckboxes.value) showCheckboxes.value = true
  if (isChecked(name)) {
    selectedItems.value = selectedItems.value.filter((n) => n !== name)
  } else {
    selectedItems.value = [...selectedItems.value, name]
  }
}

function removeSelected() {
  f7.dialog.confirm(`Remove ${selection.value.length} selected user(s)?`, 'Remove Users', () => {
    doRemoveSelected()
  })
}

async function doRemoveSelected() {
  const dialog = f7.dialog.progress('Deleting Users...')
  let failed = 0

  for (const name of selection.value) {
    try {
      await client.delete({ url: '/auth/users/{userId}', path: { userId: name } })
    } catch {
      failed++
    }
  }

  dialog.close()
  if (failed > 0) {
    showToast(`${failed} user(s) could not be deleted`)
  } else {
    showToast(t('users.delete.success'))
  }
  await loadUsers()
}
</script>
