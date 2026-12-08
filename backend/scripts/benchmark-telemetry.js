
const API_URL = 'http://localhost:5000/api/telemetry'

const TOTAL_READINGS = 2000
const BATCH_SIZE = 500
const CONCURRENCY = 2
const DEVICE_ID = 'BENCH-DAY3-001'

async function sendBatch(readings) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(readings),
  })

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(JSON.stringify(result))
  }

  return result.insertedCount
}

async function runBenchmark() {
  const readings = Array.from(
    { length: TOTAL_READINGS },
    (_, index) => ({
      deviceId: DEVICE_ID,
      metric: 'Benchmark',
      value: 20 + (index % 50),
      unit: 'units',
      location: 'Benchmark Environment',
    })
  )

  const batches = []

  for (let i = 0; i < readings.length; i += BATCH_SIZE) {
    batches.push(readings.slice(i, i + BATCH_SIZE))
  }

  let inserted = 0
  let nextBatch = 0
  const errors = []

  console.log('Starting concurrent benchmark...')
  console.log(`Total readings: ${TOTAL_READINGS}`)
  console.log(`Batch size: ${BATCH_SIZE}`)
  console.log(`Concurrent requests: ${CONCURRENCY}`)

  const start = performance.now()

  async function worker() {
    while (nextBatch < batches.length) {
      const batchIndex = nextBatch++
      try {
        const count = await sendBatch(batches[batchIndex])
        inserted += count
        console.log(`Batch ${batchIndex + 1}: ${count} inserted`)
      } catch (error) {
        errors.push(`Batch ${batchIndex + 1}: ${error.message}`)
      }
    }
  }

  await Promise.all(
    Array.from({ length: CONCURRENCY }, () => worker())
  )

  const duration = (performance.now() - start) / 1000
  const throughput = inserted / duration

 console.log('\n--- CONCURRENT BENCHMARK RESULTS ---')
console.log(`Successful readings: ${inserted}`)
console.log(`Expected readings: ${TOTAL_READINGS}`)
console.log(`Failed batches: ${errors.length}`)
console.log(`Duration: ${duration.toFixed(3)} seconds`)
console.log(`Throughput: ${throughput.toFixed(2)} readings/second`)
console.log(
  `Insertion status: ${inserted === TOTAL_READINGS && errors.length === 0 ? 'COMPLETE' : 'INCOMPLETE'}`
)

  if (errors.length > 0) {
    console.log('\nErrors:')
    errors.forEach(error => console.log(error))
  }
}

runBenchmark()
