import { namedStaffEmail } from './identity'

export const workEmailSuffix = '@zbc.co.zw'

/** Accept a mailbox prefix or a complete ZBC work address. */
export function workEmail(value: string): string | undefined {
  const input = value.trim().toLowerCase()
  const local = input.endsWith(workEmailSuffix) ? input.slice(0, -workEmailSuffix.length) : input
  if (!local || local.length > 64 || !/^[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*$/.test(local)) return
  return local + workEmailSuffix
}

export function accountEmail(actor: string, staff?: { email: string }): string | undefined {
  const email = staff?.email.trim()
  return (email?.includes('@') && workEmail(email)) || namedStaffEmail(actor) || workEmail(actor)
}
