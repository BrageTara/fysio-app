'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'

type ExerciseOption = {
  id: string
  name: string
}

type Props = {
  onSelect: (exercise: ExerciseOption) => void
  placeholder?: string
}

export default function ExerciseSearch({ onSelect, placeholder = 'Søk etter øvelse...' }: Props) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<ExerciseOption[]>([])
  const [open, setOpen] = useState(false)
  const supabase = useMemo(() => createClient(), [])
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (query.length < 1) {
      setOptions([])
      setOpen(false)
      return
    }

    const timeout = setTimeout(async () => {
      const { data, error } = await supabase
        .from('exercise_library')
        .select('id, name')
        .ilike('name', `%${query}%`)
        .order('name')
        .limit(10)

      if (error) {
        console.error('Exercise search failed:', error)
        setOptions([])
        return
      }
      setOptions(data ?? [])
      setOpen(true)
    }, 150)

    return () => clearTimeout(timeout)
  }, [query])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function handleSelect(exercise: ExerciseOption) {
    onSelect(exercise)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative flex-1">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && options.length > 0) handleSelect(options[0])
        }}
        className="w-full border rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder={placeholder}
      />
      {open && options.length > 0 && (
        <ul className="absolute z-10 left-0 right-0 bg-white border rounded-lg shadow-md mt-1 max-h-48 overflow-y-auto">
          {options.map((opt) => (
            <li
              key={opt.id}
              onMouseDown={() => handleSelect(opt)}
              className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm"
            >
              {opt.name}
            </li>
          ))}
        </ul>
      )}
      {open && options.length === 0 && query.length > 0 && (
        <div className="absolute z-10 left-0 right-0 bg-white border rounded-lg shadow-md mt-1 px-3 py-2 text-sm text-gray-400">
          Ingen øvelser funnet
        </div>
      )}
    </div>
  )
}
