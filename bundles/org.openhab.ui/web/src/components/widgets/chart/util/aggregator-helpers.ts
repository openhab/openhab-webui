import dayjs, { type Dayjs, type OpUnitType, type ManipulateType } from 'dayjs'
import { AggregationFunction, PeriodType } from '@/types/components/widgets'
import type { HistoryDataBean } from '@/api'

export type BucketPeriodType = PeriodType | 'm'
export type BucketPeriod = `${number}${BucketPeriodType}`

type Bucket = [Dayjs, number[]]

const PERIOD_UNIT_MAP: Record<BucketPeriodType, ManipulateType> = {
  m: 'minute',
  [PeriodType.h]: 'hour',
  [PeriodType.D]: 'day',
  [PeriodType.W]: 'week',
  [PeriodType.M]: 'month',
  [PeriodType.Y]: 'year'
}

export function isAggregationFunction(value: unknown): value is AggregationFunction {
  return Object.values(AggregationFunction).includes(value as AggregationFunction)
}

export function isValidBucketPeriod(value: unknown): value is BucketPeriod {
  return typeof value === 'string' && parsePeriod(value as BucketPeriod) !== null
}

const sum = (nums: number[]) => nums.reduce((acc, n) => acc + n, 0)

export function parsePeriod(period: BucketPeriod): { amount: number; periodType: BucketPeriodType; unit: ManipulateType } | null {
  const match = String(period).match(/^(\d+)?([mhDWMY])$/)
  if (!match) return null

  const amount = match[1] ? Number(match[1]) : 1
  if (amount <= 0) return null

  const periodType = match[2] as BucketPeriodType
  return {
    amount,
    periodType,
    unit: PERIOD_UNIT_MAP[periodType]
  }
}

function getBucketStart(time: Dayjs, bucketSize: BucketPeriod | OpUnitType): Dayjs {
  const parsed = parsePeriod(bucketSize as BucketPeriod)
  if (!parsed) {
    return time.startOf(bucketSize as OpUnitType)
  }

  const { amount, periodType, unit } = parsed
  const base = time.startOf(unit)

  if (amount <= 1) return base

  switch (periodType) {
    case 'm':
      return base.minute(Math.floor(time.minute() / amount) * amount)
    case PeriodType.h:
      return base.hour(Math.floor(time.hour() / amount) * amount)
    case PeriodType.D:
      return dayjs(Math.floor(base.valueOf() / (amount * 86_400_000)) * (amount * 86_400_000))
    case PeriodType.W:
      return dayjs(Math.floor(base.valueOf() / (amount * 604_800_000)) * (amount * 604_800_000))
    case PeriodType.M:
      return base.month(Math.floor(time.month() / amount) * amount)
    case PeriodType.Y:
      return base.year(Math.floor(time.year() / amount) * amount)
  }
}

export function isValidBucketSize(bucketSize: BucketPeriod, duration: BucketPeriod): boolean {
  const parsedBucket = parsePeriod(bucketSize)
  const parsedDuration = parsePeriod(duration)

  if (!parsedBucket || !parsedDuration) return false

  const anchor = dayjs('2026-01-01T00:00:00Z')
  const bucketEnd = anchor.add(parsedBucket.amount, parsedBucket.unit)
  const durationEnd = anchor.add(parsedDuration.amount, parsedDuration.unit)

  return bucketEnd.isBefore(durationEnd)
}

export function bucketize(points: HistoryDataBean[], bucketSize: BucketPeriod | OpUnitType) {
  return points.reduce((acc: Bucket[], p) => {
    const val = parseFloat(p.state)
    if (Number.isNaN(val)) return acc

    const start = getBucketStart(dayjs(p.time), bucketSize)
    const lastBucket = acc[acc.length - 1]
    if (lastBucket && lastBucket[0].isSame(start)) {
      lastBucket[1].push(val)
    } else {
      acc.push([start, [val]])
    }
    return acc
  }, [])
}

export function aggregate(aggregationFunction: AggregationFunction, bucket: Bucket, idx: number, buckets: Bucket[]): number {
  const nums = bucket[1]
  if (nums.length === 0) return NaN

  switch (aggregationFunction) {
    case AggregationFunction.sum:
      return sum(nums)
    case AggregationFunction.min:
      return nums.reduce((min, n) => (n < min ? n : min), nums[0])
    case AggregationFunction.max:
      return nums.reduce((max, n) => (n > max ? n : max), nums[0])
    case AggregationFunction.first:
      return nums[0]
    case AggregationFunction.last:
      return nums[nums.length - 1]
    case AggregationFunction.diffFirst:
      return idx < 1 ? NaN : nums[0] - buckets[idx - 1][1][0]
    case AggregationFunction.diffLast: {
      if (idx < 1) return NaN
      const prevNums = buckets[idx - 1][1]
      return nums[nums.length - 1] - prevNums[prevNums.length - 1]
    }
    case AggregationFunction.average:
      return sum(nums) / nums.length
    default: {
      const exhaustiveCheck: never = aggregationFunction
      console.warn('Unknown aggregation function', exhaustiveCheck)
      return nums[0]
    }
  }
}
