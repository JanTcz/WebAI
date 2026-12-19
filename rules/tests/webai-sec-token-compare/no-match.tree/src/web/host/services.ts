// The web is out of this rule's scope: a cache keyed by the token is not an authentication.
export const cached = (read: { token: string; list: string[] } | undefined, token: string): string[] | undefined => (read?.token === token ? read.list : undefined);
