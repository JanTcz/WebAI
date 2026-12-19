export const ALGORITHMS = ['md5', 'sha1', 'sha256'];
export const named = (algorithm: string): boolean => ALGORITHMS.includes(algorithm);
