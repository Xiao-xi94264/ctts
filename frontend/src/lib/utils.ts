import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * shadcn-vue 组件的 className 合并函数。
 * clsx 处理条件拼接（false / undefined 会自动丢掉），
 * twMerge 处理冲突覆盖（后写的 p-4 会盖掉前面的 p-2，而不是两个都留着）。
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
