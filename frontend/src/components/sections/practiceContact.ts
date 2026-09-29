import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js'

const PREFERRED: CountryCode[] = ['US', 'CA', 'GB', 'IN', 'AU', 'AE', 'DE', 'FR']

export type CountryOption = {
  iso: CountryCode
  name: string
  dial: string
}

export function countryOptions(): CountryOption[] {
  const names = new Intl.DisplayNames(['en'], { type: 'region' })
  const options = getCountries().map((iso) => ({
    iso,
    name: names.of(iso) || iso,
    dial: getCountryCallingCode(iso),
  }))
  const preferred = PREFERRED.map((iso) => options.find((item) => item.iso === iso)).filter(
    (item): item is CountryOption => Boolean(item),
  )
  const rest = options
    .filter((item) => !PREFERRED.includes(item.iso))
    .sort((a, b) => a.name.localeCompare(b.name))
  return [...preferred, ...rest]
}

export function isDeliverableEmail(value: string): boolean {
  const email = value.trim()
  if (email.length < 6 || email.length > 254) return false
  return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(
    email,
  )
}

export function toE164(national: string, country: CountryCode): string | null {
  const parsed = parsePhoneNumberFromString(national.trim(), country)
  if (!parsed || !parsed.isValid()) return null
  return parsed.number
}

export function phoneLooksValid(national: string, country: CountryCode): boolean {
  const trimmed = national.trim()
  if (!trimmed) return false
  return isValidPhoneNumber(trimmed, country)
}
