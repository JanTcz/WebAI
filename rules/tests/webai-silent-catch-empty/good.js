export function remove(path) {
  try {
    rmSync(path);
  } catch {
    // may be gone already
  }
  try {
    rmSync(path);
  } catch (err) { /* may be gone already */ }
}
