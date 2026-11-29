/**
 * Stop the request with an error.
 *
 * It always throws, and it says so: a function that never returns
 * lets the code after it know that the line before it did not
 * continue.
 */
export default function errorinCuy(status?: number, message?: string): never {
  throw { status, message };
}
