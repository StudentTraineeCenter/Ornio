export function localTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const datePart = (value: string) => localTime(value).slice(0, 10)

const asDate = (value: string) => {
  const date = new Date(`${datePart(value)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function cas(value: string) {
  return localTime(value).slice(11)
}

export function datum(value: string) {
  const date = asDate(value)
  return date
    ? new Intl.DateTimeFormat('cs-CZ', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      }).format(date)
    : ''
}

export function denMesic(value: string) {
  const date = asDate(value)
  if (!date) return { den: '', mesic: '' }

  return {
    den: new Intl.DateTimeFormat('cs-CZ', { day: 'numeric' }).format(date),
    mesic: new Intl.DateTimeFormat('cs-CZ', { month: 'short' }).format(date),
  }
}
