'use client'

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

const options = [
  { value: 'system', label: 'Device setting', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
] as const

/**
 * Follows the device (prefers-color-scheme) until the visitor picks Light or Dark.
 * next-themes stores the choice, and "Device setting" hands control back to the device.
 */
export default function ThemeMenu({ buttonClassName }: { buttonClassName: string }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const current = options.find(option => option.value === (mounted ? theme : 'system')) ?? options[0]
  const CurrentIcon = current.Icon

  return (
    <Menu as="div" className="relative">
      <MenuButton className={buttonClassName} aria-label={`Theme: ${current.label}. Change theme`} title="Theme">
        <CurrentIcon size={20} aria-hidden="true" />
      </MenuButton>
      <MenuItems className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-1.5 text-sm text-[var(--text-color)] shadow-lg focus:outline-none">
        {options.map(({ value, label, Icon }) => {
          const selected = current.value === value
          return (
            <MenuItem key={value}>
              <button
                type="button"
                onClick={() => setTheme(value)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left data-[focus]:bg-[var(--surface-soft)]"
              >
                <Icon size={17} aria-hidden="true" className="text-[var(--accent-color)]" />
                <span className="flex-1 whitespace-nowrap">{label}</span>
                {selected && <Check size={16} aria-hidden="true" />}
                {selected && <span className="sr-only">(selected)</span>}
              </button>
            </MenuItem>
          )
        })}
      </MenuItems>
    </Menu>
  )
}
