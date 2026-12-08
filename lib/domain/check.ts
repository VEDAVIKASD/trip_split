export function check(value: unknown, msg: string): asserts value {
  if (!value) throw Error(msg);
}
