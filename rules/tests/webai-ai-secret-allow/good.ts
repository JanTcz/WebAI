export type Settings = { readonly token: string };
export const authorization = (settings: Settings): string => `Bearer ${settings.token}`;
