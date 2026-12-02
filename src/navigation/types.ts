import { PairingQrPayload } from '../protocol/types';

export type RootStackParamList = {
  Home: undefined;
  PairIntro: undefined;
  ScanQr: undefined;
  PairSetup: { qr: PairingQrPayload };
  Captcha: { pcId: string };
  RenamePc: { pcId: string };
  Help: undefined;
};
