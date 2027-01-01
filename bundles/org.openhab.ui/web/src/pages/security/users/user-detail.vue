<template>
  <f7-page class="user-detail-page" @page:afterin="loadUserData">
    <f7-navbar no-shadow no-hairline class="user-detail-navbar">
      <oh-nav-content :title="t('users.title')" back-link="Users" back-link-url="/security/users/" :f7router />
      <f7-subnavbar sliding class="user-detail-header">
        <div class="user-detail-icon">
          <f7-icon
            size="60"
            ios="f7:person_alt_circle_fill"
            aurora="f7:person_alt_circle_fill"
            md="f7:person_alt_circle_fill"
            color="gray" />
        </div>
        <h2>{{ userId }}</h2>
        <h5>
          <small>{{ user ? user.roles.join(', ') : '' }}</small>
        </h5>
      </f7-subnavbar>
    </f7-navbar>

    <f7-block v-if="loading" class="block-narrow text-align-center after-user-detail-header">
      <f7-preloader />
    </f7-block>

    <template v-if="!loading && user">
      <!-- Roles -->
      <f7-block class="block-narrow after-user-detail-header">
        <f7-row>
          <f7-col>
            <f7-block-title>{{ t('users.roles') }}</f7-block-title>
            <f7-list no-hairlines-md>
              <f7-list-item
                checkbox
                :title="t('users.roleUser')"
                :checked="editRoles.includes('user')"
                @change="toggleRole('user', $event)" />
              <f7-list-item
                checkbox
                :title="t('users.roleAdmin')"
                :checked="editRoles.includes('administrator')"
                @change="toggleRole('administrator', $event)" />
            </f7-list>
            <f7-list>
              <f7-list-button color="blue" :class="{ disabled: savingRoles }" @click="saveRoles">
                {{ t('users.saveRoles') }}
              </f7-list-button>
            </f7-list>
          </f7-col>
        </f7-row>
      </f7-block>

      <!-- Change Password -->
      <f7-block class="block-narrow">
        <f7-row>
          <f7-col>
            <f7-block-title>{{ t('users.changePassword') }}</f7-block-title>
            <f7-list no-hairlines-md>
              <f7-list-input
                :label="t('users.newPassword')"
                type="password"
                :placeholder="t('users.newPassword')"
                :value="passwordForm.newPassword"
                @input="passwordForm.newPassword = $event.target.value"
                autocomplete="new-password" />
              <f7-list-input
                :label="t('users.confirmNewPassword')"
                type="password"
                :placeholder="t('users.confirmNewPassword')"
                :value="passwordForm.confirmPassword"
                @input="passwordForm.confirmPassword = $event.target.value"
                autocomplete="new-password" />
              <f7-list-item
                checkbox
                :title="t('users.password.endSessions')"
                :footer="t('users.password.endSessions.footer')"
                :checked="passwordForm.endSessions"
                @change="onEndSessionsChange($event)" />
            </f7-list>
            <f7-list>
              <f7-list-button color="blue" @click="changePassword">
                {{ t('users.changePassword') }}
              </f7-list-button>
            </f7-list>
          </f7-col>
        </f7-row>
      </f7-block>

      <!-- Sessions -->
      <f7-block class="block-narrow">
        <f7-row>
          <f7-col>
            <f7-block-title>{{ t('userDetail.sessions') }}</f7-block-title>
            <f7-card v-if="sessions.length > 0">
              <f7-list media-list swipeout>
                <f7-list-item
                  v-for="session in sessions"
                  media-item
                  swipeout
                  :key="session.sessionId"
                  :title="session.clientId"
                  :subtitle="t('sessions.sort.created') + ': ' + formatDate(session.createdTime)"
                  :text="t('sessions.sort.lastRefresh') + ': ' + formatDate(session.lastRefreshTime)">
                  <template #media>
                    <f7-link
                      icon-color="red"
                      icon-aurora="f7:minus_circle_filled"
                      icon-ios="f7:minus_circle_filled"
                      icon-md="material:remove_circle_outline"
                      @click="showSwipeout($event)" />
                  </template>
                  <f7-swipeout-actions right>
                    <f7-swipeout-button
                      @click="revokeSession($event, session)"
                      style="background-color: var(--f7-swipeout-delete-button-bg-color)">
                      {{ t('dialogs.delete') }}
                    </f7-swipeout-button>
                  </f7-swipeout-actions>
                </f7-list-item>
              </f7-list>
            </f7-card>
            <f7-block-footer v-else class="padding-horizontal">
              <template v-if="sessionsFailed">
                {{ t('userDetail.sessions.error') }}
                <f7-link :class="{ disabled: reloadingSessions }" @click="reloadSessions">{{ $t('dialogs.retry') }}</f7-link>
              </template>
              <template v-else>{{ t('userDetail.sessions.empty') }}</template>
            </f7-block-footer>
          </f7-col>
        </f7-row>
      </f7-block>

      <!-- API Tokens -->
      <f7-block class="block-narrow">
        <f7-row>
          <f7-col>
            <f7-block-title>{{ t('userDetail.tokens') }}</f7-block-title>
            <f7-card v-if="tokens.length > 0">
              <f7-list media-list swipeout>
                <f7-list-item
                  v-for="token in tokens"
                  media-item
                  swipeout
                  :key="token.name"
                  :title="token.name"
                  :subtitle="t('sessions.sort.created') + ': ' + formatDate(token.createdTime)"
                  :text="'Scope: ' + (token.scope || '(all)')">
                  <template #media>
                    <f7-link
                      icon-color="red"
                      icon-aurora="f7:minus_circle_filled"
                      icon-ios="f7:minus_circle_filled"
                      icon-md="material:remove_circle_outline"
                      @click="showSwipeout($event)" />
                  </template>
                  <f7-swipeout-actions right>
                    <f7-swipeout-button
                      @click="revokeToken($event, token)"
                      style="background-color: var(--f7-swipeout-delete-button-bg-color)">
                      {{ t('dialogs.delete') }}
                    </f7-swipeout-button>
                  </f7-swipeout-actions>
                </f7-list-item>
              </f7-list>
            </f7-card>
            <f7-block-footer v-else class="padding-horizontal">
              <template v-if="tokensFailed">
                {{ t('userDetail.tokens.error') }}
                <f7-link :class="{ disabled: reloadingTokens }" @click="reloadTokens">{{ $t('dialogs.retry') }}</f7-link>
              </template>
              <template v-else>{{ t('userDetail.tokens.empty') }}</template>
            </f7-block-footer>
          </f7-col>
        </f7-row>
      </f7-block>

      <!-- Delete User -->
      <f7-block class="block-narrow margin-bottom padding-bottom">
        <f7-row>
          <f7-col>
            <f7-list>
              <f7-list-button color="red" @click="deleteUser">
                {{ t('users.deleteUser') }}
              </f7-list-button>
            </f7-list>
          </f7-col>
        </f7-row>
      </f7-block>
    </template>
  </f7-page>
</template>

<style lang="stylus">
.user-detail-header.subnavbar
  height auto !important
  .subnavbar-inner
    flex-direction column !important
    .user-detail-icon
      height 60px
      width 60px
      padding 10px
      border-radius 40px
      background white
      span
        width 100%
        display block
        text-align center
        color #c0c0c0
        font-size 40px
        font-weight thin
    h2
      white-space nowrap
      text-overflow ellipsis
      overflow-x hidden
      width 95%
      font-weight normal
      text-align center
      margin 0
    h4
      font-weight normal
      text-align center
      margin 0
    h5
      font-weight normal
      text-align center
      margin-top 0
.after-user-detail-header
  margin-top 10rem !important
</style>

<script setup lang="ts">
// --- Constants/Store/Types ---
import { reactive, ref } from 'vue'
import type { Router } from 'framework7'
import { f7 } from 'framework7-vue'
import escape from 'lodash/escape'
import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/js/i18n'
import { client } from '@/api/client.gen'
import { showToast, showConfirmDialog } from '@/js/dialog-promises'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { serverErrorMessage } from '../error-message'

interface UserDTO {
  name: string
  roles: string[]
}

interface UserSessionDTO {
  sessionId: string
  createdTime: string
  lastRefreshTime: string
  clientId: string
  scope: string
}

interface UserTokenDTO {
  name: string
  createdTime: string
  scope: string
}

// --- Defines ---
const props = defineProps<{
  f7router: Router.Router
  userId: string
}>()

// --- Composables ---
const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
loadLocaleMessages('security', mergeLocaleMessage)

const runtimeStore = useRuntimeStore()

// --- State/Data ---
const loading = ref(false)
const user = ref<UserDTO | null>(null)
const editRoles = ref<string[]>([])
const sessions = ref<UserSessionDTO[]>([])
const tokens = ref<UserTokenDTO[]>([])
const sessionsFailed = ref(false)
const tokensFailed = ref(false)
const savingRoles = ref(false)
const reloadingSessions = ref(false)
const reloadingTokens = ref(false)
// bumped on every change of a list, so a retry that started before the change can't overwrite it
let sessionsVersion = 0
let tokensVersion = 0

const passwordForm = reactive({
  newPassword: '',
  confirmPassword: '',
  endSessions: false
})

// --- Methods ---
function setSessions(list: UserSessionDTO[]) {
  sessionsVersion++
  sessions.value = list
}

function setTokens(list: UserTokenDTO[]) {
  tokensVersion++
  tokens.value = list
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString(runtimeStore.locale || 'default')
}

async function loadUserData() {
  loading.value = true
  try {
    const [userRes, sessionsRes, tokensRes] = await Promise.allSettled([
      client.get({ url: '/auth/users/{userId}', path: { userId: props.userId } }),
      client.get({ url: '/auth/users/{userId}/sessions', path: { userId: props.userId } }),
      client.get({ url: '/auth/users/{userId}/apitokens', path: { userId: props.userId } })
    ])

    if (userRes.status === 'fulfilled' && userRes.value.data) {
      user.value = userRes.value.data as UserDTO
      editRoles.value = [...user.value.roles]
    } else {
      showToast(t('users.error.notFound'))
      props.f7router.back()
      return
    }

    // a failed request must not look like an empty list
    sessionsFailed.value = sessionsRes.status === 'rejected'
    tokensFailed.value = tokensRes.status === 'rejected'
    setSessions(sessionsRes.status === 'fulfilled' ? (sessionsRes.value.data as UserSessionDTO[]) || [] : [])
    setTokens(tokensRes.status === 'fulfilled' ? (tokensRes.value.data as UserTokenDTO[]) || [] : [])
  } catch (error) {
    console.error('Failed to load user data:', error)
    showToast(t('users.error.generic'))
  } finally {
    loading.value = false
  }
}

// The retries load only the list that failed, so role checkboxes changed meanwhile are kept. Only one retry per list
// runs at a time, and its answer is dropped when the list changed meanwhile, e.g. because a session was revoked.
async function reloadSessions() {
  if (reloadingSessions.value) return
  reloadingSessions.value = true
  const version = sessionsVersion
  try {
    const response = await client.get({ url: '/auth/users/{userId}/sessions', path: { userId: props.userId } })
    if (version !== sessionsVersion) return
    setSessions((response.data as UserSessionDTO[]) || [])
    sessionsFailed.value = false
  } catch {
    if (version === sessionsVersion) showToast(t('userDetail.sessions.error'))
  } finally {
    reloadingSessions.value = false
  }
}

async function reloadTokens() {
  if (reloadingTokens.value) return
  reloadingTokens.value = true
  const version = tokensVersion
  try {
    const response = await client.get({ url: '/auth/users/{userId}/apitokens', path: { userId: props.userId } })
    if (version !== tokensVersion) return
    setTokens((response.data as UserTokenDTO[]) || [])
    tokensFailed.value = false
  } catch {
    if (version === tokensVersion) showToast(t('userDetail.tokens.error'))
  } finally {
    reloadingTokens.value = false
  }
}

function toggleRole(role: string, event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  if (checked) {
    if (!editRoles.value.includes(role)) {
      editRoles.value.push(role)
    }
  } else {
    editRoles.value = editRoles.value.filter((r) => r !== role)
  }
}

async function saveRoles() {
  // a second save could overtake the first one and leave the header with older roles
  if (savingRoles.value) return
  if (editRoles.value.length === 0) {
    showToast(t('users.validation.roleRequired'))
    return
  }

  // the roles of this request, the checkboxes may change while it runs
  const roles = [...editRoles.value]
  savingRoles.value = true
  try {
    await client.put({
      url: '/auth/users/{userId}/roles',
      path: { userId: props.userId },
      body: roles
    })
    if (user.value) user.value.roles = roles
    showToast(t('users.roles.success'))
  } catch (error) {
    showToast(await serverErrorMessage(error, t('users.error.generic')))
  } finally {
    savingRoles.value = false
  }
}

async function changePassword() {
  if (!passwordForm.newPassword) {
    showToast(t('users.validation.passwordRequired'))
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    showToast(t('users.password.mismatch'))
    return
  }

  const newPassword = passwordForm.newPassword
  const endSessions = passwordForm.endSessions
  try {
    await client.put({
      url: '/auth/users/{userId}/password',
      path: { userId: props.userId },
      body: { newPassword }
    })
    // keep what was typed while the request ran
    if (passwordForm.newPassword === newPassword) passwordForm.newPassword = ''
    if (passwordForm.confirmPassword === newPassword) passwordForm.confirmPassword = ''
  } catch (error) {
    showToast(await serverErrorMessage(error, t('users.error.generic')))
    return
  }

  if (!endSessions) {
    showToast(t('users.password.success'))
    return
  }
  const failed = await endAllSessions()
  showToast(failed === 0 ? t('users.password.success.signedOut') : t('users.password.success.notSignedOut'))
}

function onEndSessionsChange(event: Event) {
  passwordForm.endSessions = (event.target as HTMLInputElement).checked
}

/**
 * Ends every session the user has now, e.g. after someone else learned the password. API tokens are left alone,
 * and an access token that was already issued stays valid until it expires.
 *
 * @returns the number of sessions that could not be ended
 */
async function endAllSessions(): Promise<number> {
  let current: UserSessionDTO[]
  try {
    const response = await client.get({ url: '/auth/users/{userId}/sessions', path: { userId: props.userId } })
    current = (response.data as UserSessionDTO[]) || []
    setSessions(current)
    sessionsFailed.value = false
  } catch {
    return 1
  }
  let failed = 0
  for (const session of current) {
    try {
      await client.delete({
        url: '/auth/users/{userId}/sessions/{sessionId}',
        path: { userId: props.userId, sessionId: session.sessionId }
      })
      setSessions(sessions.value.filter((s) => s.sessionId !== session.sessionId))
    } catch {
      failed++
    }
  }
  return failed
}

function showSwipeout(ev: Event) {
  let swipeoutElement = ev.target as HTMLElement
  ev.cancelBubble = true
  while (swipeoutElement && !swipeoutElement.classList.contains('swipeout')) {
    swipeoutElement = swipeoutElement.parentElement as HTMLElement
  }
  if (swipeoutElement) {
    f7.swipeout.open(swipeoutElement)
  }
}

function revokeSession(ev: Event, session: UserSessionDTO) {
  let swipeoutElement = ev.target as HTMLElement
  ev.cancelBubble = true
  while (swipeoutElement && !swipeoutElement.classList.contains('swipeout')) {
    swipeoutElement = swipeoutElement.parentElement as HTMLElement
  }
  client
    .delete({
      url: '/auth/users/{userId}/sessions/{sessionId}',
      path: { userId: props.userId, sessionId: session.sessionId }
    })
    .then(() => {
      const remove = () => {
        setSessions(sessions.value.filter((s) => s.sessionId !== session.sessionId))
      }
      if (swipeoutElement) {
        f7.swipeout.delete(swipeoutElement, remove)
      } else {
        remove()
      }
      showToast(t('userDetail.revoke.session.success'))
    })
    .catch(() => {
      showToast(t('userDetail.revoke.session.error'))
    })
}

function revokeToken(ev: Event, token: UserTokenDTO) {
  let swipeoutElement = ev.target as HTMLElement
  ev.cancelBubble = true
  while (swipeoutElement && !swipeoutElement.classList.contains('swipeout')) {
    swipeoutElement = swipeoutElement.parentElement as HTMLElement
  }
  client
    .delete({
      url: '/auth/users/{userId}/apitokens/{tokenName}',
      path: { userId: props.userId, tokenName: token.name }
    })
    .then(() => {
      const remove = () => {
        setTokens(tokens.value.filter((tok) => tok.name !== token.name))
      }
      if (swipeoutElement) {
        f7.swipeout.delete(swipeoutElement, remove)
      } else {
        remove()
      }
      showToast(t('userDetail.revoke.token.success'))
    })
    .catch(() => {
      showToast(t('userDetail.revoke.token.error'))
    })
}

async function deleteUser() {
  const confirmed = await showConfirmDialog(t('users.delete.confirm', { name: escape(props.userId) }), t('users.deleteUser'))
  if (!confirmed) return

  try {
    await client.delete({
      url: '/auth/users/{userId}',
      path: { userId: props.userId }
    })
    showToast(t('users.delete.success'))
    props.f7router.navigate('/security/users/', { reloadCurrent: true, clearPreviousHistory: false })
  } catch (error) {
    // e.g. "Cannot delete your own account." or "At least one administrator is required."
    showToast(await serverErrorMessage(error, t('users.error.generic')))
  }
}
</script>
