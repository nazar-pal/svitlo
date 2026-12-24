/**
 * What to count requests by. One IPv6 connection owns a whole /64, so counting
 * single addresses would let a caller start over with a new one every time.
 */
export function callerNetwork(ip: string): string {
  if (!ip.includes(':')) return ip
  // IPv4 written as IPv6, for example ::ffff:203.0.113.7
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1)

  const [head, tail] = ip.toLowerCase().split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const zeros = Array<string>(Math.max(0, 8 - start.length - end.length)).fill(
    '0'
  )
  return `${[...start, ...zeros, ...end].slice(0, 4).join(':')}::/64`
}
