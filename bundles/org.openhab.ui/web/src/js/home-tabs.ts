import type { RootUiComponent } from '@/api'

type HomePage = Pick<RootUiComponent, 'slots'> | null | undefined

/** Whether an administrator took the card off its tab of the Home page; `home` is the stored Home page, if there is one. */
export function isCardExcluded(home: HomePage, tab: string, key: string): boolean {
  const config = home?.slots?.[tab]?.[0]?.config as { excludedCards?: string[] } | undefined
  return !!config?.excludedCards?.includes(key)
}
