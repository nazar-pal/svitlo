export function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out after ${ms} ms`)),
      ms
    )
    task.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
