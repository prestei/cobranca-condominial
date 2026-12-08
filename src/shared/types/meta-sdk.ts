export type MetaFbLoginResponse = {
  authResponse?: { code?: string };
  status?: string;
};

export type MetaFacebookSdk = {
  init: (params: Record<string, unknown>) => void;
  login: (callback: (response: MetaFbLoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    FB?: MetaFacebookSdk;
    fbAsyncInit?: () => void;
  }
}

export {};