declare function send(line: string): Promise<void>;

export const shipped = async (line: string): Promise<boolean> => await send(line).then(() => true);
export const handlers = { catch: (): void => {} };
