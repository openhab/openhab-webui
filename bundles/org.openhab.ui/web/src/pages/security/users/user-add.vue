<template>
  <f7-page class="user-add-page">
    <f7-navbar>
      <oh-nav-content title="Create User" back-link="Cancel" save-link="Create" @save="createUser()" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-list no-hairlines-md>
          <f7-list-input
            :label="t('users.username')"
            type="text"
            :placeholder="t('users.username')"
            :value="form.name"
            @input="onUsernameInput($event.target.value)"
            @blur="checkUsernameUnique"
            autocomplete="off"
            required
            clear-button
            :error-message="usernameError"
            :error-message-force="!!usernameError" />
          <f7-list-input
            :label="t('users.password')"
            type="password"
            :placeholder="t('users.password')"
            :value="form.password"
            @input="onPasswordInput($event.target.value)"
            autocomplete="new-password"
            required />
          <f7-list-input
            :label="t('users.confirmPassword')"
            type="password"
            :placeholder="t('users.confirmPassword')"
            :value="form.confirmPassword"
            @input="onConfirmPasswordInput($event.target.value)"
            autocomplete="new-password"
            required
            :error-message="passwordMismatchError"
            :error-message-force="!!passwordMismatchError" />
        </f7-list>

        <f7-block-title>{{ t('users.roles') }}</f7-block-title>
        <f7-list no-hairlines-md>
          <f7-list-item checkbox :title="t('users.roleUser')" value="user" :checked="true" :disabled="true" />
          <f7-list-item
            checkbox
            :title="t('users.roleAdmin')"
            value="administrator"
            :checked="form.roles.includes('administrator')"
            @change="toggleRole('administrator', $event)" />
        </f7-list>

        <f7-block v-if="!formValid && formTouched" class="text-color-red no-margin-top">
          <small v-if="!form.name.trim()">{{ t('users.validation.nameRequired') }}</small>
          <small v-else-if="usernameError">{{ usernameError }}</small>
          <small v-else-if="!form.password">{{ t('users.validation.passwordRequired') }}</small>
          <small v-else-if="form.password !== form.confirmPassword">{{ t('users.password.mismatch') }}</small>
          <small v-else-if="form.roles.length === 0">{{ t('users.validation.roleRequired') }}</small>
        </f7-block>

        <div class="display-flex justify-content-center">
          <f7-button style="width: 150px" class="margin-horizontal" color="blue" raised fill :disabled="!formValid" @click="createUser">
            Create
          </f7-button>
          <f7-button text="Cancel" color="blue" @click="f7router.back()" />
        </div>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<script setup lang="ts">
// --- Constants/Store/Types ---
import { computed, reactive, ref } from 'vue'
import type { Router } from 'framework7'
import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/js/i18n'
import { client } from '@/api/client.gen'
import { ApiError } from '@/js/hey-api'
import { serverErrorMessage } from '../error-message'
import { showToast } from '@/js/dialog-promises'

// --- Defines ---
const props = defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
loadLocaleMessages('security', mergeLocaleMessage)

// --- State/Data ---
const form = reactive({
  name: '',
  password: '',
  confirmPassword: '',
  roles: ['user'] as string[]
})
const usernameError = ref('')
const formTouched = ref(false)

// --- Computed ---
const passwordMismatchError = computed(() => {
  if (form.confirmPassword && form.password !== form.confirmPassword) {
    return t('users.password.mismatch')
  }
  return ''
})

const formValid = computed(() => {
  return form.name.trim().length > 0 && !usernameError.value && form.password.length > 0 && form.password === form.confirmPassword
})

// --- Methods ---
function onUsernameInput(value: string) {
  form.name = value
  usernameError.value = ''
  formTouched.value = true
}

function onPasswordInput(value: string) {
  form.password = value
  formTouched.value = true
}

function onConfirmPasswordInput(value: string) {
  form.confirmPassword = value
  formTouched.value = true
}

async function checkUsernameUnique() {
  usernameError.value = ''
  const name = form.name.trim()
  if (!name) return

  try {
    const response = await client.get({ url: '/auth/users/{userId}', path: { userId: name } })
    // the name may have changed while the request ran
    if (form.name.trim() !== name) return
    if (response.data) {
      usernameError.value = t('users.error.conflict')
    }
  } catch {
    if (form.name.trim() !== name) return
    // 404 means user doesn't exist — that's what we want
    usernameError.value = ''
  }
}

function toggleRole(role: string, event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  if (checked) {
    if (!form.roles.includes(role)) {
      form.roles.push(role)
    }
  } else {
    form.roles = form.roles.filter((r) => r !== role)
  }
}

async function createUser() {
  if (!form.name.trim()) {
    showToast(t('users.validation.nameRequired'))
    return
  }
  if (!form.password) {
    showToast(t('users.validation.passwordRequired'))
    return
  }
  if (form.password !== form.confirmPassword) {
    showToast(t('users.password.mismatch'))
    return
  }
  if (form.roles.length === 0) {
    showToast(t('users.validation.roleRequired'))
    return
  }

  // the name of this request, the field may change while it runs
  const name = form.name.trim()
  try {
    await client.post({
      url: '/auth/users',
      body: {
        name,
        password: form.password,
        roles: form.roles
      }
    })
    showToast(t('users.create.success'))
    props.f7router.navigate(`/security/users/${encodeURIComponent(name)}`, { reloadCurrent: false })
  } catch (error) {
    if (error instanceof ApiError && error.response.status === 409) {
      showToast(t('users.error.conflict'))
    } else {
      // e.g. "This name cannot be used for a user."
      showToast(await serverErrorMessage(error, t('users.error.generic')))
    }
  }
}
</script>
