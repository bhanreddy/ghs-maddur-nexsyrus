import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { notificationManager } from './notificationManager';

jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn() }));
jest.mock('@react-native-firebase/messaging', () => ({}));
jest.mock('./apiClient', () => ({ api: {} }));
jest.mock('./pushFanout', () => ({ registerAllVaultedAccountsForPush: jest.fn() }));
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return Object.defineProperty(Object.create(native), 'Platform', {
    value: { ...native.Platform, OS: 'android', Version: 35 },
  });
});
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getNotificationChannelsAsync: jest.fn().mockResolvedValue([{ id: 'voice_alert_custom' }]),
  deleteNotificationChannelAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('local-notification'),
  AndroidImportance: { MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  AndroidNotificationPriority: { HIGH: 1 },
}));

let manager: typeof notificationManager;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  const Manager = notificationManager.constructor as new () => typeof notificationManager;
  manager = new Manager();
});

test('upgrading channels adds the diary sound without deleting existing notification settings', async () => {
  await AsyncStorage.setItem('notification_channel_version', '3');
  await manager.createChannels();

  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('diary_alert_custom', expect.objectContaining({
    name: 'Diary Alerts', sound: 'diary_alert.wav',
  }));
  expect(Notifications.deleteNotificationChannelAsync).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('notification_channel_version')).toBe('4');
  const channelCalls = (Notifications.setNotificationChannelAsync as jest.Mock).mock.calls.length;
  await manager.createChannels();
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(channelCalls);
});

test.each(['diary_alert_custom', 'voice_alert_custom', 'emergency_custom'])(
  'diary foreground notifications use their dedicated sound even when payload channel is %s',
  async (channelId) => {
    await manager.displayNotification({ data: {
      type: 'DIARY_UPDATED', title: 'Diary ready', body: 'Please check the diary.',
      channelId, sound: 'emergency', deepLink: '/Screen/diary',
    } }, 'foreground');

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ sound: 'diary_alert.wav', data: expect.objectContaining({ type: 'DIARY_UPDATED' }) }),
      trigger: { channelId: 'diary_alert_custom' },
    }));
  },
);

test('background data-only diary notifications use the dedicated diary channel', async () => {
  await manager.displayNotification({ data: { type: 'DIARY_UPDATED', title: 'Diary ready' } }, 'background');
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('diary_alert_custom', expect.objectContaining({ sound: 'diary_alert.wav' }));
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ sound: 'diary_alert.wav' }),
    trigger: { channelId: 'diary_alert_custom' },
  }));
});

test('background diary alerts rendered by the OS are not displayed a second time', async () => {
  await manager.displayNotification({
    notification: { title: 'Diary ready', body: 'Please check the diary.' },
    data: { type: 'DIARY_UPDATED', channelId: 'diary_alert_custom', sound: 'diary_alert' },
  }, 'background');
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('complaint notifications keep their existing emergency sound', async () => {
  await manager.displayNotification({ data: {
    type: 'COMPLAINT_CREATED', title: 'New complaint', channelId: 'emergency_custom', sound: 'emergency',
  } }, 'foreground');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ sound: 'emergency.wav' }),
    trigger: { channelId: 'emergency_custom' },
  }));
});

test.each([
  ['foreground', 'MESSAGE_RECEIVED', 'notification_default', 'notification_default'],
  ['foreground', 'MESSAGE_RECEIVED', 'voice_alert', 'voice_alert'],
  ['background', 'MESSAGE_RECEIVED', 'voice_alert', 'voice_alert'],
  ['foreground', 'FINE_PAID', 'fee_reminder', 'voice_alert'],
] as const)(
  '%s %s uses the default sound when sent to the %s channel',
  async (source, type, channel, sound) => {
    await manager.displayNotification({ data: {
      type, channelId: `${channel}_custom`, sound,
    } }, source);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ sound: 'notification_default.wav' }),
      trigger: { channelId: 'notification_default_custom' },
    }));
  },
);

test.each(['NOTICE_ADMIN_STUDENT', 'POPUP_ANNOUNCEMENT'])(
  '%s uses the voice alert sound even with an older default-sound payload',
  async (type) => {
    await manager.displayNotification({ data: {
      type, channelId: 'notification_default_custom', sound: 'notification_default',
    } }, 'foreground');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ sound: 'voice_alert.wav' }),
      trigger: { channelId: 'voice_alert_custom' },
    }));
  },
);

test.each([
  ['diary_alert', 'diary_alert.wav'],
  ['attendance_absent_alert', 'attendance_absent_alert.wav'],
  ['emergency', 'emergency.wav'],
  ['fee_reminder', 'fee_reminder.wav'],
  ['bus_present', 'bus_present.wav'],
  ['bus_confirmation', 'busconfirmation.wav'],
])('existing %s alerts preserve their channel and full sound filename', async (channel, sound) => {
  await manager.displayNotification({ data: {
    channelId: `${channel}_custom`, sound,
  } }, 'foreground');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ sound }),
    trigger: { channelId: `${channel}_custom` },
  }));
});

test('present attendance uses the default sound in the foreground', async () => {
  await manager.displayNotification({ data: {
    type: 'ATTENDANCE_PRESENT', channelId: 'notification_default', sound: 'notification_default.wav',
  } }, 'foreground');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ sound: 'notification_default.wav' }),
    trigger: { channelId: 'notification_default_custom' },
  }));
});


test.each(['foreground', 'background'] as const)(
  '%s approaching alerts select the bus sound even with an older default payload',
  async (source) => {
    await manager.displayNotification({ data: {
      type: 'TRANSPORT_BUS_APPROACHING', channelId: 'notification_default_custom',
      sound: 'notification_default', title: 'Bus approaching Stop 3',
    } }, source);
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('bus_confirmation_custom',
      expect.objectContaining({ sound: 'busconfirmation.wav' }));
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ sound: 'busconfirmation.wav' }),
      trigger: { channelId: 'bus_confirmation_custom' },
    }));
  },
);

test('approaching alerts without sound metadata repair a missing channel despite a saved version', async () => {
  await AsyncStorage.setItem('notification_channel_version', '4');
  await manager.displayNotification({ data: { type: 'TRANSPORT_BUS_APPROACHING' } }, 'background');
  expect(Notifications.getNotificationChannelsAsync).toHaveBeenCalled();
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('bus_confirmation_custom',
    expect.objectContaining({ sound: 'busconfirmation.wav' }));
  expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalledWith('voice_alert_custom', expect.anything());
  expect(Notifications.deleteNotificationChannelAsync).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ sound: 'busconfirmation.wav' }),
    trigger: { channelId: 'bus_confirmation_custom' },
  }));
});

test('background approaching alerts displayed by the OS do not ring a second time', async () => {
  await manager.displayNotification({
    notification: { title: 'Bus approaching', body: 'Be ready at Stop 3.' },
    data: { type: 'TRANSPORT_BUS_APPROACHING', sound: 'busconfirmation', channelId: 'bus_confirmation_custom' },
  }, 'background');
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('repeated approaching messages schedule only one audible notification', async () => {
  const message = { data: { type: 'TRANSPORT_BUS_APPROACHING', messageId: 'same-stop-alert' } };
  await Promise.all([manager.displayNotification(message, 'foreground'), manager.displayNotification(message, 'foreground')]);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});


test('a failed local approaching alert can retry with the same message ID', async () => {
  (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(new Error('OS scheduling failed'));
  const message = { data: { type: 'TRANSPORT_BUS_APPROACHING', messageId: 'retry-stop-alert' } };
  await expect(manager.displayNotification(message, 'foreground')).rejects.toThrow('OS scheduling failed');
  await manager.displayNotification(message, 'foreground');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});
