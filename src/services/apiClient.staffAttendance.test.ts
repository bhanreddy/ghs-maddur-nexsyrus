/* eslint-disable import/first */
jest.mock('../constants/school', () => ({ SCHOOL_ID: 12, API_URL: 'https://pilot.invalid/api/v1' }));
jest.mock('../components/CustomAlert', () => ({ showAlert: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })) }));
jest.mock('./supabaseConfig', () => ({ supabase: { auth: {
  getSession: jest.fn(async () => ({ data: { session: { access_token: 'test-token', expires_at: Date.now() / 1000 + 3600 } } })),
  refreshSession: jest.fn(),
} } }));
jest.mock('./deviceId', () => ({ getOrCreateDeviceId: jest.fn(async () => 'installation-1') }));
jest.mock('./activeContextStore', () => ({ getActiveContextId: jest.fn(async () => null) }));
jest.mock('./staffBiometricService', () => ({ staffBiometricService: {
  getStoredRegistration: jest.fn(), signDeviceSession: jest.fn(),
} }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'nonce-1') }));
import { api } from './apiClient';
import { classroomApi } from '../features/textbook/classroom';
import { createTextbookClient } from '../features/textbook/client';
import { staffBiometricService } from './staffBiometricService';
import { supabase } from './supabaseConfig';
const pem = '-----BEGIN PUBLIC KEY-----\nABCDEF\n-----END PUBLIC KEY-----';
const fetchMock = global.fetch as jest.Mock;
const response = (status: number, body: unknown) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body });
beforeEach(() => {
  jest.clearAllMocks();
  (staffBiometricService.getStoredRegistration as jest.Mock).mockResolvedValue({ keyAlias: 'alias', devicePublicKey: pem, status: 'approved' });
  (staffBiometricService.signDeviceSession as jest.Mock).mockResolvedValue('proof-signature');
  fetchMock.mockResolvedValue(response(200, { success: true, school_id: 12, data: { success: true } }));
});
it('strips a redundant /api/v1 prefix so daily content is not requested twice', async () => {
  await api.get('/api/v1/content/daily', undefined, { silent: true });
  const [url] = fetchMock.mock.calls[0];
  expect(url).toBe('https://pilot.invalid/api/v1/content/daily?school_id=12');
});
it('uses single-line key headers and signs the backend-normalized method/path', async () => {
  await api.post('/attendance/v2/challenge', { action: 'check_in' });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe('https://pilot.invalid/api/v1/attendance/v2/challenge');
  expect(options.headers['X-Device-Session-Key']).not.toMatch(/[\r\n]/);
  expect(options.headers['X-Device-Session-Key'].replace(/\\n/g, '\n')).toBe(pem);
  expect(options.headers['X-Device-Public-Key']).toBe(options.headers['X-Device-Session-Key']);
  expect(options.headers['X-Device-Id']).toBe('installation-1');
  expect(staffBiometricService.signDeviceSession).toHaveBeenCalledWith(
    `staff-device-session:v1:${options.headers['X-Device-Proof-Timestamp']}:nonce-1:POST:/attendance/v2/challenge`, 'alias');
  expect(JSON.parse(options.body)).toMatchObject({ action: 'check_in', school_id: '12' });
});
it.each(['INVALID_SIGNATURE', 'PAYLOAD_CONTEXT_MISMATCH', 'CHALLENGE_NOT_FOUND', 'CHALLENGE_ALREADY_USED', 'CHALLENGE_EXPIRED', 'DEVICE_NOT_APPROVED'])(
  'preserves 401 %s without triggering session recovery', async code => {
    fetchMock.mockResolvedValue(response(401, { error: 'Protocol failed', code }));
    await expect(api.post('/attendance/v2/verify', {})).rejects.toMatchObject({ code, statusCode: 401 });
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
it.each([[409, 'POLICY_CHANGED'], [409, 'CHECK_IN_REQUIRED'], [422, 'OUTSIDE_CAMPUS'], [403, 'DEVICE_PROOF_REQUIRED']])(
  'preserves HTTP %s error code %s', async (status, code) => {
    fetchMock.mockResolvedValue(response(Number(status), { error: 'Protocol failed', code }));
    await expect(api.post('/attendance/v2/verify', {}, { silent: true })).rejects.toMatchObject({ code });
  });
it('fails closed when device proof signing fails', async () => {
  jest.useFakeTimers();
  try {
    (staffBiometricService.signDeviceSession as jest.Mock).mockRejectedValue(new Error('key unavailable'));
    await expect(api.post('/attendance/v2/challenge', {})).rejects.toMatchObject({ code: 'DEVICE_PROOF_FAILED' });
    expect(fetchMock).not.toHaveBeenCalled();
  } finally { jest.clearAllTimers(); jest.useRealTimers(); }
});
it('keeps ordinary expired-token recovery available', async () => {
  fetchMock.mockResolvedValueOnce(response(401, { error: 'Unauthorized' }));
  (supabase.auth.refreshSession as jest.Mock).mockResolvedValue({ data: { session: { access_token: 'refreshed', refresh_token: 'refresh' } } });
  await api.post('/attendance/v2/verify', {});
  expect(supabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('media uses trusted JWT scope and never injects school_id into strict contracts', async () => {
  await api.post('/media/qr/resolve', { token:'qr_'+'a'.repeat(43), platform:'android', appVersion:'1' }, {silent:true});
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('school_id');
  await api.get('/media/playback/session/test', undefined, {silent:true});
  expect(fetchMock.mock.calls[1][0]).not.toContain('school_id');
});
it('sends the strict PaperForge generation body and idempotency header intact', async () => {
  const payload = { class_level: 'Class 10', subject: 'Biological Science', blueprint: { source: 'question_bank' } };
  await api.post('/paperforge/generate', payload, { silent: true, headers: { 'Idempotency-Key': 'paper-bank-key' } });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe('https://pilot.invalid/api/v1/paperforge/generate');
  expect(JSON.parse(options.body)).toEqual(payload);
  expect(options.headers).toMatchObject({ 'Idempotency-Key': 'paper-bank-key', Authorization: 'Bearer test-token' });
});
it('media queue rejects a switched account before making a request', async () => {
  (supabase.auth.getSession as jest.Mock).mockResolvedValueOnce({data:{session:{user:{id:'learner-b'},access_token:'test-token',expires_at:Date.now()/1000+3600}}});
  await expect(api.patch('/media/playback/session/test', {}, {silent:true,transportIdentity:{authUserId:'learner-a',contextId:null}})).rejects.toThrow('Tracking identity changed');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('uses session scope for page links and keeps simultaneous account reads separate', async () => {
  const client = createTextbookClient(api.get);
  const context = { class_section_id: 'section', subject_id: 'subject', class_name: '3', section_name: 'A', subject_name: 'Maths' };
  fetchMock.mockResolvedValueOnce(response(200, { success: true, data: { contexts: [context] } }))
    .mockResolvedValueOnce(response(200, { success: true, data: { contexts: [] } }));
  const [first, second] = await Promise.all([client.contexts(), client.contexts()]);
  expect(first.contexts).toEqual([context]);
  expect(second.contexts).toEqual([]);
  await client.resolve(' nx3m42 ', context);
  const base = 'https://pilot.invalid/api/v1/curriculum/published/page-links';
  expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
    base + '/contexts', base + '/contexts', base + '/resolve?code=NX3M42&class_section_id=section&subject_id=subject',
  ]);
});

it('binds lesson confirmations to the current login and sends only the strict event payload', async () => {
  const session={user:{id:'teacher-a'},access_token:'test-token',expires_at:Date.now()/1000+3600};
  const mockSession=supabase.auth.getSession as jest.Mock;
  const original=mockSession.getMockImplementation();
  mockSession.mockResolvedValue({data:{session}});
  try {
    const owner={authUserId:session.user.id,schoolId:1,role:'teacher',contextId:null};
    const event={grantId:'grant',eventId:'event',confirmedAt:new Date().toISOString(),digest:'verified',
      activities:[{activityId:'one',code:'NX3M42'}]};
    await classroomApi(api,owner).confirm(event);
    const [url,options]=fetchMock.mock.calls[0];
    expect(url).toBe('https://pilot.invalid/api/v1/curriculum/textbook-deliveries');
    expect(JSON.parse(options.body)).toEqual(event);
    await expect(classroomApi(api,{...owner,authUserId:'teacher-b'}).confirm(event))
      .rejects.toThrow('Tracking identity changed');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally { mockSession.mockImplementation(original!); }
});

it('sends class votes and named replay only for the original account and portal, without injecting school_id',async()=>{
  const session={user:{id:'teacher'},access_token:'test-token',expires_at:Date.now()/1000+3600};
  const auth=supabase.auth.getSession as jest.Mock;
  const original=auth.getMockImplementation();
  auth.mockResolvedValue({data:{session}});
  try {
    const owner={schoolId:1,authUserId:'teacher',contextId:null,role:'teacher'};
    const body={eventId:'vote',deliveryEventId:'lesson',baseRevision:0,itemDigest:'pin',reviewed:true as const,
      reviewedAt:new Date().toISOString(),discussion:'compare' as const,responses:[]};
    const client=classroomApi(api,owner);
    await client.vote(body);
    await client.replay('lesson-id',true);
    const url='https://pilot.invalid/api/v1/curriculum/class-votes';
    expect(fetchMock.mock.calls[0][0]).toBe(url);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(body);
    expect(fetchMock.mock.calls[1][0]).toBe(url+'?deliveryId=lesson-id&detail=1');
    await expect(classroomApi(api,{...owner,contextId:'other'}).vote(body)).rejects.toThrow('Tracking identity changed');
    await expect(classroomApi(api,{...owner,authUserId:'other'}).replay('lesson-id',true)).rejects.toThrow('Tracking identity changed');
    const context={class_section_id:'sec',subject_id:'math',class_name:'3',section_name:'A',subject_name:'Maths'};
    await client.pilot(context);
    expect(fetchMock.mock.calls[2][0]).toBe(url+'/pilot?class_section_id=sec&subject_id=math');
    await expect(classroomApi(api,{...owner,authUserId:'other'}).pilot(context)).rejects.toThrow('Tracking identity changed');
    const input={class_section_id:'sec',subject_id:'math',deliveryId:'delivery'};
    await client.openWeek(input);
    const review={...input,checkId:'check',eventId:'id',baseRevision:0,reviewed:true as const,unseen:true,
      reviewedAt:new Date().toISOString(),responses:[]};
    await client.reviewWeek(review);
    const decision={class_section_id:'sec',subject_id:'math',eventId:'decision',baseRevision:0,group:'g',evidence:'e',
      checks:{field:false,records:true,access:true,privacy:true,phone:false},outcome:'repeat' as const};
    await client.decidePilot(decision);
    for(const [i,path] of ['open','review','decision'].entries()) {
      const [endpoint,options]=fetchMock.mock.calls[i+3];
      expect(endpoint).toBe(url+'/pilot/'+path);
      expect(JSON.parse(options.body)).toEqual([input,review,decision][i]);
    }
    await expect(classroomApi(api,{...owner,contextId:'other'}).reviewWeek(review)).rejects.toThrow('Tracking identity changed');
    expect(fetchMock).toHaveBeenCalledTimes(6);
  } finally { auth.mockImplementation(original!); }
});

it('sends private rescue commands and list requests with original login and no school injection',async()=>{
  const session={user:{id:'teacher'},access_token:'test-token',expires_at:Date.now()/1000+3600};
  const auth=supabase.auth.getSession as jest.Mock;
  const original=auth.getMockImplementation();
  auth.mockResolvedValue({data:{session}});
  try {
    const owner={schoolId:1,authUserId:'teacher',contextId:null,role:'teacher'};
    const context={class_section_id:'section',subject_id:'math',subject_name:'Maths',class_name:'Class 3',section_name:'A'};
    const request={eventId:'event',caseId:'case',token:'evidence',revision:2,action:'approve' as const,
      class_section_id:'section',subject_id:'math',enrollmentId:'pupil',practice:'Trade a ten.'};
    const client=classroomApi(api,owner);
    await client.rescues(context);
    await client.rescueAction(request);
    const path='https://pilot.invalid/api/v1/curriculum/lesson-rescues';
    expect(fetchMock.mock.calls[0][0]).toBe(path+'?class_section_id=section&subject_id=math');
    expect(fetchMock.mock.calls[1][0]).toBe(path+'/actions');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(request);
    await expect(classroomApi(api,{...owner,contextId:'other'}).rescues(context)).rejects.toThrow('Tracking identity changed');
    await expect(classroomApi(api,{...owner,authUserId:'other'}).rescueAction(request)).rejects.toThrow('Tracking identity changed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  } finally {auth.mockImplementation(original!);}
});
