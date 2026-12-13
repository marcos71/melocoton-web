import { jsonResponse, requestsTo, stubApi } from '../test/utils'
import { studentHome, myProfile } from '../screens/homeFixtures'
import { getMyHome, getMyProfile } from './me'

describe('me api: paths', () => {
  it('CU21_getMyHomeCallsTheHomeEndpoint', async () => {
    const fetchFn = stubApi({ 'GET /api/v1/students/me/home': () => jsonResponse(200, studentHome()) })

    expect(await getMyHome()).toEqual(studentHome())
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me/home')).toHaveLength(1)
  })

  it('DI223_getMyProfileCallsMe', async () => {
    const fetchFn = stubApi({ 'GET /api/v1/students/me': () => jsonResponse(200, myProfile()) })

    expect(await getMyProfile()).toEqual(myProfile())
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me')).toHaveLength(1)
  })
})
