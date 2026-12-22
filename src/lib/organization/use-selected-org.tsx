import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { useUserOrgs } from './use-user-orgs'
import { storage } from '@/lib/storage'

interface SelectedOrgContextValue {
  selectedOrgId: string | null
  setSelectedOrgId: (id: string | null) => void
}

const SelectedOrgContext = createContext<SelectedOrgContextValue>({
  selectedOrgId: null,
  setSelectedOrgId: () => {}
})

const STORAGE_KEY = 'selected-org-id'

export function SelectedOrgProvider({ children }: { children: ReactNode }) {
  const { userOrgs, isOrgsLoading } = useUserOrgs()
  const [storedOrgId, setStoredOrgId] = useState<string | null>(
    () => storage.getString(STORAGE_KEY) ?? null
  )

  const selectedOrgId =
    userOrgs.find(o => o.id === storedOrgId)?.id ?? userOrgs[0]?.id ?? null

  // Keep the first org a user lands on. Without a stored choice, the selection
  // would move whenever another org starts sorting first.
  if (storedOrgId === null && selectedOrgId !== null && !isOrgsLoading)
    setStoredOrgId(selectedOrgId)

  useEffect(() => {
    if (storedOrgId) storage.set(STORAGE_KEY, storedOrgId)
    else storage.remove(STORAGE_KEY)
  }, [storedOrgId])

  return (
    <SelectedOrgContext.Provider
      value={{ selectedOrgId, setSelectedOrgId: setStoredOrgId }}
    >
      {children}
    </SelectedOrgContext.Provider>
  )
}

export function useSelectedOrg() {
  return useContext(SelectedOrgContext)
}
