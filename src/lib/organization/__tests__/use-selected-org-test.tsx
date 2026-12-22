import { act, renderHook } from '@testing-library/react-native'

import { storage } from '@/lib/storage'

import { SelectedOrgProvider, useSelectedOrg } from '../use-selected-org'
import { useUserOrgs } from '../use-user-orgs'

jest.mock('../use-user-orgs', () => ({ useUserOrgs: jest.fn() }))
const useUserOrgsMock = useUserOrgs as jest.Mock

function mockOrgs(ids: string[], isOrgsLoading = false) {
  useUserOrgsMock.mockReturnValue({
    userOrgs: ids.map(id => ({ id })),
    isOrgsLoading
  })
}

const render = () =>
  renderHook(() => useSelectedOrg(), { wrapper: SelectedOrgProvider })

describe('useSelectedOrg', () => {
  it('keeps the initial selection when another org starts sorting first', async () => {
    mockOrgs(['a', 'b'])
    const { result, rerender, unmount } = await render()
    expect(result.current.selectedOrgId).toBe('a')

    mockOrgs(['joined-later', 'a', 'b'])
    await rerender({})
    expect(result.current.selectedOrgId).toBe('a')

    await unmount()
    expect((await render()).result.current.selectedOrgId).toBe('a')
  })

  it('does not settle on an org while the list is still loading', async () => {
    mockOrgs(['own'], true)
    const { result, rerender } = await render()

    mockOrgs(['member', 'own'])
    await rerender({})
    expect(result.current.selectedOrgId).toBe('member')
  })

  it('stores an explicit choice', async () => {
    mockOrgs(['a', 'b'])
    const { result } = await render()

    await act(() => result.current.setSelectedOrgId('b'))

    expect(result.current.selectedOrgId).toBe('b')
    expect(storage.getString('selected-org-id')).toBe('b')
  })

  it('selects a new org as soon as its row arrives', async () => {
    mockOrgs(['a'])
    const { result, rerender } = await render()

    await act(() => result.current.setSelectedOrgId('new'))
    expect(result.current.selectedOrgId).toBe('a')

    mockOrgs(['a', 'new'])
    await rerender({})
    expect(result.current.selectedOrgId).toBe('new')
  })
})
