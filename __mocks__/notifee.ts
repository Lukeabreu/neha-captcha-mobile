export const AuthorizationStatus = {
  NOT_DETERMINED: -1,
  DENIED: 0,
  AUTHORIZED: 1,
  PROVISIONAL: 2,
  EPHEMERAL: 3,
};

export const AndroidImportance = {
  NONE: 0,
  MIN: 1,
  LOW: 2,
  DEFAULT: 3,
  HIGH: 4,
};

let authorizationStatus: number = AuthorizationStatus.NOT_DETERMINED;

const notifee = {
  requestPermission: jest.fn(async () => {
    authorizationStatus = AuthorizationStatus.AUTHORIZED;
    return { authorizationStatus };
  }),
  getNotificationSettings: jest.fn(async () => ({ authorizationStatus })),
  displayNotification: jest.fn(async (_notification: unknown) => 'id'),
  cancelNotification: jest.fn(async (_id: string) => undefined),
  createChannel: jest.fn(async (channel: { id: string }) => channel.id),
  __setAuthorizationStatus(status: number) {
    authorizationStatus = status;
  },
};

export default notifee;
