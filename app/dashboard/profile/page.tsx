'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function ProfilePage() {
  const supabase = createClient()
  const router = useRouter()
  const [email, setEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      setEmail(user?.email ?? null)
      setLoading(false)
    }
    load()
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/auth/login')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-400">Laster...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-md mx-auto">
        <Link href="/dashboard/plan" className="text-sm text-slate-400 hover:text-slate-600 mb-6 inline-block">← Tilbake</Link>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 rounded-full bg-slate-200 flex items-center justify-center text-xl text-slate-500">
              {email ? email[0].toUpperCase() : '?'}
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-800">Min profil</h1>
              <p className="text-sm text-slate-500">{email}</p>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">E-post</p>
              <p className="text-sm text-slate-700">{email}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="mt-6 w-full bg-red-50 text-red-600 hover:bg-red-100 rounded-lg px-4 py-2.5 text-sm font-medium transition"
          >
            Logg ut
          </button>
        </div>
      </div>
    </div>
  )
}
