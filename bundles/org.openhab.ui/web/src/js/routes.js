import { authorize, isLoggedIn, enforceAdminForRoute } from '@/js/openhab/auth'
import { beforeLeave } from '@/pages/useDirty'

import HomePage from '../pages/home.vue'
import NotFoundPage from '../pages/not-found.vue'
import PageViewPage from '../pages/page/page-view.vue'
import AnalyzerPopup from '../pages/analyzer/analyzer-popup.vue'
import { AddonTitles } from '@/assets/addon-store.ts'

const AboutPage = () => import('@/pages/about.vue')
const UserProfilePage = () => import('@/pages/profile.vue')
const ChatPage = () => import('@/pages/chat/chat-page.vue')

const SettingsMenuPage = () => import('@/pages/settings/menu/settings-menu.vue')
const ServiceSettingsPage = () => import('@/pages/settings/services/service-settings.vue')
const AddonsConfigureBindingPage = () => import('@/pages/addons/addon-config.vue')
const AddonsStorePage = () => import('@/pages/addons/addons-store.vue')
const AddonDetailsPage = () => import('@/pages/addons/addon-details.vue')

const ItemsListPage = () => import('@/pages/settings/items/items-list-vlist.vue')
const ItemDetailsPage = () => import('@/pages/settings/items/item-details.vue')
const ItemEditPage = () => import('@/pages/settings/items/item-edit.vue')
const ItemMetadataEditPage = () => import('@/pages/settings/items/metadata/item-metadata-edit.vue')
const ItemsAddFromTextualDefinition = () => import('@/pages/settings/items/parser/items-add-from-textual-definition.vue')

const HealthOverviewPage = () => import('@/pages/settings/health/health-overview.vue')
const HealthOrphanLinksPage = () => import('@/pages/settings/health/health-orphanlinks.vue')
const HealthSemanticsPage = () => import('@/pages/settings/health/health-semantics.vue')
const HealthPersistencePage = () => import('../pages/settings/health/health-persistence.vue')
const ThingsListPage = () => import('@/pages/settings/things/things-list.vue')
const ThingDetailsPage = () => import('@/pages/settings/things/thing-details.vue')
const ChannelEditPage = () => import('@/pages/settings/things/link/link-edit.vue')
const AddThingChooseBindingPage = () => import('@/pages/settings/things/add/choose-binding.vue')
const AddThingChooseThingTypePage = () => import('@/pages/settings/things/add/choose-thing-type.vue')
const AddThingPage = () => import('@/pages/settings/things/add/thing-add.vue')

const InboxListPage = () => import('@/pages/settings/things/inbox/inbox-list.vue')

const TransformationsListPage = () => import('@/pages/settings/transformations/transformations-list.vue')
const TransformationsEditPage = () => import('@/pages/settings/transformations/transformation-edit.vue')

const PersistenceSettingsPage = () => import('@/pages/settings/persistence/persistence-settings.vue')
const PersistenceEditPage = () => import('@/pages/settings/persistence/persistence-edit.vue')

const SemanticModelPage = () => import('@/pages/settings/model/model.vue')

const PagesListPage = () => import('@/pages/settings/pages/pages-list.vue')
const PageEditors = {
  home: () => import('@/pages/settings/pages/home/home-edit.vue'),
  layout: () => import('@/pages/settings/pages/layout/layout-edit.vue'),
  tabs: () => import('@/pages/settings/pages/tabs/tabs-edit.vue'),
  map: () => import('@/pages/settings/pages/map/map-edit.vue'),
  plan: () => import('@/pages/settings/pages/plan/plan-edit.vue'),
  chart: () => import('@/pages/settings/pages/chart/chart-edit.vue'),
  unknown: () => import('@/pages/settings/pages/unknown/unknown-edit.vue')
}

const SitemapsListPage = () => import('@/pages/settings/pages/sitemaps-list.vue')
const SitemapEditPage = () => import('@/pages/settings/pages/sitemap/sitemap-edit.vue')

const RulesListPage = () => import('@/pages/settings/rules/rules-list.vue')
const RuleEditPage = () => import('@/pages/settings/rules/rule-edit.vue')
const SceneEditPage = () => import('@/pages/settings/rules/scene/scene-edit.vue')
const ScriptEditPage = () => import('@/pages/settings/rules/script/script-edit.vue')
const SchedulePage = () => import('@/pages/settings/schedule/schedule.vue')

const DeveloperToolsPage = () => import('@/pages/developer/developer-tools.vue')
const WidgetsListPage = () => import('@/pages/developer/widgets/widget-list.vue')
const WidgetEditPage = () => import('@/pages/developer/widgets/widget-edit.vue')
const BlocksListPage = () => import('@/pages/developer/blocks/blocks-list.vue')
const BlocksEditPage = () => import('@/pages/developer/blocks/blocks-edit.vue')
const SemanticsEditPage = () => import('@/pages/developer/semantics/semantic-tags-edit.vue')
const ApiExplorerPage = () => import('@/pages/developer/api-explorer.vue')
const LogViewerPage = () => import('@/pages/developer/log-viewer/log-viewer-page.vue')

const SetupWizardPage = () => import('@/pages/wizards/setup-wizard.vue')

const SecurityMenuPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/security-menu.vue')
const UsersListPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/users/users-list.vue')
const UserAddPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/users/user-add.vue')
const UserDetailPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/users/user-detail.vue')
const SessionsListPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/sessions/sessions-list.vue')
const TokensListPage = () => import(/* webpackChunkName: "admin-security" */ '@/pages/security/tokens/tokens-list.vue')

const checkDirtyBeforeLeave = async function ({ router, to, from, resolve, reject }) {
  // Check if not navigating to a sub-path of current path
  if (to.path.startsWith(from.path)) {
    resolve()
    return
  }

  // Check if there's unsaved changes in the component
  const dirtyRef = this.currentPageEl?.__dirty
  if (dirtyRef?.value) {
    await beforeLeave({ resolve, reject, router, from, dirty: dirtyRef })
  } else {
    resolve()
  }
}

const loadAsync = (page, props) => {
  return async ({ router, to, from, resolve, reject }) => {
    if (!props) {
      page()
        .then((c) => {
          resolve({ component: c.default })
        })
        .catch((err) => {
          console.error('Failed to load page component:', err)
          reject(err)
        })
    } else if (typeof props === 'object') {
      page()
        .then((c) => {
          resolve({ component: c.default }, { props })
        })
        .catch((err) => {
          console.error('Failed to load page component:', err)
          reject(err)
        })
    } else if (typeof props === 'function') {
      page()
        .then((c) => {
          resolve({ component: c.default }, { props: props({ router, to, from, resolve, reject }) })
        })
        .catch((err) => {
          console.error('Failed to load page component:', err)
          reject(err)
        })
    }
  }
}

const PageRoutes = Object.entries(PageEditors)
  .flatMap(([k, v]) => {
    return [
      {
        path: `${k}/add`,
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(v, { createMode: true })
      },
      {
        path: `${k}/duplicate`,
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(v, { createMode: true })
      },
      {
        path: `${k}/:uid`,
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(v)
      }
    ]
  })
  .reduce((acc, route) => acc.concat(route), [])

export default [
  {
    path: '/',
    redirect: '/overview/',
    routes: [
      {
        path: 'overview/',
        component: HomePage,
        options: {
          props: {
            initialTab: 'overview'
          }
        }
      },
      {
        path: 'overview',
        redirect: '/overview/'
      },
      {
        path: 'locations/',
        component: HomePage,
        options: {
          props: {
            initialTab: 'locations'
          }
        }
      },
      {
        path: 'equipment/',
        component: HomePage,
        options: {
          props: {
            initialTab: 'equipment'
          }
        }
      },
      {
        path: 'properties/',
        component: HomePage,
        options: {
          props: {
            initialTab: 'properties'
          }
        }
      }
    ]
  },
  {
    path: '/page/:uid/:initialTab',
    component: PageViewPage
  },
  {
    path: '/page/:uid',
    component: PageViewPage
  },
  {
    path: '/chat/',
    async: loadAsync(ChatPage)
  },
  {
    path: '/chat',
    redirect: '/chat/'
  },
  {
    path: '/about/',
    async: loadAsync(AboutPage),
    options: {
      animate: false
    }
  },
  {
    path: '/setup-wizard/',
    beforeEnter: [enforceAdminForRoute],
    async: loadAsync(SetupWizardPage)
  },
  {
    path: '/profile/',
    beforeEnter: [
      ({ resolve, reject }) => {
        if (isLoggedIn()) {
          resolve()
        } else {
          reject()
          authorize()
        }
      }
    ],
    async: loadAsync(UserProfilePage),
    options: {
      animate: false
    }
  },
  {
    path: '/settings/',
    beforeEnter: [enforceAdminForRoute],
    async: loadAsync(SettingsMenuPage),
    // keepAlive: true, // keepAlive is not supported for async routes
    routes: [
      {
        path: 'items/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(ItemsListPage),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(ItemEditPage, { createMode: true })
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(ItemEditPage, { createMode: true })
          },
          {
            path: 'add-from-textual-definition',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(ItemsAddFromTextualDefinition)
          },
          {
            path: ':itemName',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(ItemDetailsPage),
            routes: [
              {
                path: 'edit',
                beforeEnter: [enforceAdminForRoute],
                beforeLeave: [checkDirtyBeforeLeave],
                async: loadAsync(ItemEditPage)
              },
              {
                path: 'metadata/:namespace',
                beforeEnter: [enforceAdminForRoute],
                beforeLeave: [checkDirtyBeforeLeave],
                async: loadAsync(ItemMetadataEditPage)
              },
              {
                path: 'links/edit/:thingId/:channelId',
                beforeEnter: [enforceAdminForRoute],
                beforeLeave: [checkDirtyBeforeLeave],
                async: loadAsync(ChannelEditPage)
              }
            ]
          }
        ]
      },
      {
        path: 'pages/',
        async: loadAsync(PagesListPage),
        beforeEnter: [enforceAdminForRoute],
        routes: PageRoutes
      },
      {
        path: 'sitemaps/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(SitemapsListPage),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SitemapEditPage, { createMode: true })
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SitemapEditPage, { createMode: true })
          },
          {
            path: ':uid',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SitemapEditPage)
          }
        ]
      },
      {
        path: 'transformations/',
        async: loadAsync(TransformationsListPage),
        routes: [
          {
            path: ':transformationId',
            beforeLeave: checkDirtyBeforeLeave,
            async: loadAsync(TransformationsEditPage, ({ to }) => (to.params.transformationId === 'add' ? { createMode: true } : {}))
          }
        ]
      },
      {
        path: 'health/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(HealthOverviewPage),
        routes: [
          {
            path: 'orphanlinks',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(HealthOrphanLinksPage)
          },
          {
            path: 'semantics',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(HealthSemanticsPage)
          },
          {
            path: 'persistence',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(HealthPersistencePage)
          }
        ]
      },
      {
        path: 'things/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(ThingsListPage),
        routes: [
          {
            path: 'add/',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(AddThingChooseBindingPage),
            routes: [
              {
                path: ':bindingId',
                beforeEnter: [enforceAdminForRoute],
                async: loadAsync(AddThingChooseThingTypePage),
                routes: [
                  {
                    path: ':thingTypeId',
                    beforeEnter: [enforceAdminForRoute],
                    async: loadAsync(AddThingPage)
                  }
                ]
              }
            ]
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(AddThingPage)
          },
          {
            path: 'inbox',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(InboxListPage)
          },
          {
            path: ':thingId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(ThingDetailsPage),
            routes: [
              {
                path: '/links/:itemName/:channelId',
                beforeEnter: [enforceAdminForRoute],
                beforeLeave: [checkDirtyBeforeLeave],
                async: loadAsync(ChannelEditPage, { source: 'thing' })
              }
            ]
          }
        ]
      },
      {
        path: 'model/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(SemanticModelPage)
      },
      {
        path: 'persistence/',
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(PersistenceSettingsPage),
        routes: [
          {
            path: ':serviceId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(PersistenceEditPage)
          }
        ]
      },
      {
        path: 'rules/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(RulesListPage),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(RuleEditPage, { createMode: true })
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(RuleEditPage, { createMode: true })
          },
          {
            path: 'stub',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(RuleEditPage, { createMode: false, stubMode: true })
          },
          {
            path: ':ruleId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(RuleEditPage),
            routes: [
              {
                path: 'script/:moduleId',
                beforeEnter: [enforceAdminForRoute],
                beforeLeave: [checkDirtyBeforeLeave],
                async: loadAsync(ScriptEditPage, ({ to }) => (to.params.ruleId === 'add' ? { createMode: true } : {}))
              }
            ]
          }
        ]
      },
      {
        path: 'scenes/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(RulesListPage, { showType: 'Scene' }),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SceneEditPage, { createMode: true })
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SceneEditPage, { createMode: true })
          },
          {
            path: ':ruleId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(SceneEditPage)
          }
        ]
      },
      {
        path: 'scripts/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(RulesListPage, { showType: 'Script' }),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(ScriptEditPage, { createMode: true })
          },
          {
            path: 'duplicate',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(ScriptEditPage, { createMode: true })
          },
          {
            path: ':ruleId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(ScriptEditPage)
          }
        ]
      },
      {
        path: 'schedule/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(SchedulePage),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(RuleEditPage, { createMode: true, schedule: true })
          }
        ]
      },
      {
        path: 'addons/',
        routes: [
          {
            path: ':addonId',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(AddonsConfigureBindingPage)
          }
        ]
      },
      {
        path: 'services/:serviceId',
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(ServiceSettingsPage)
      }
    ]
  },
  {
    path: '/addons/',
    beforeEnter: [enforceAdminForRoute],
    async: loadAsync(AddonsStorePage),
    tabs: [
      {
        path: '/',
        id: 'main'
      }
    ].concat(
      Object.keys(AddonTitles).map((section) => {
        return {
          path: section,
          id: section
        }
      })
    ),
    routes: [
      {
        path: ':section/:addonId',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(AddonDetailsPage)
      }
    ]
  },
  {
    path: '/security/',
    beforeEnter: [enforceAdminForRoute],
    async: loadAsync(SecurityMenuPage),
    routes: [
      {
        path: 'users/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(UsersListPage),
        routes: [
          {
            path: 'add',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(UserAddPage)
          },
          {
            path: ':userId',
            beforeEnter: [enforceAdminForRoute],
            async: loadAsync(UserDetailPage)
          }
        ]
      },
      {
        path: 'sessions/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(SessionsListPage)
      },
      {
        path: 'tokens/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(TokensListPage)
      }
    ]
  },
  {
    path: '/developer/',
    beforeEnter: [enforceAdminForRoute],
    async: loadAsync(DeveloperToolsPage),
    routes: [
      {
        path: 'widgets/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(WidgetsListPage),
        routes: [
          {
            path: ':uid',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(WidgetEditPage, ({ to }) => (to.params.uid === 'add' ? { createMode: true } : {})),
            options: {
              animate: false
            }
          }
        ]
      },
      {
        path: 'blocks/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(BlocksListPage),
        routes: [
          {
            path: ':uid',
            beforeEnter: [enforceAdminForRoute],
            beforeLeave: [checkDirtyBeforeLeave],
            async: loadAsync(BlocksEditPage, ({ to }) => (to.params.uid === 'add' ? { createMode: true } : {}))
          }
        ]
      },
      {
        path: 'semantics/',
        beforeEnter: [enforceAdminForRoute],
        beforeLeave: [checkDirtyBeforeLeave],
        async: loadAsync(SemanticsEditPage)
      },
      {
        path: 'add-items-dsl/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(ItemsAddFromTextualDefinition)
      },
      {
        path: 'api-explorer/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(ApiExplorerPage)
      },
      {
        path: 'log-viewer/',
        beforeEnter: [enforceAdminForRoute],
        async: loadAsync(LogViewerPage),
        options: {
          animate: false
        }
      }
    ]
  },
  {
    path: '/analyzer/',
    popup: {
      component: AnalyzerPopup
    }
  },
  {
    path: '(.*)',
    component: NotFoundPage
  }
]
