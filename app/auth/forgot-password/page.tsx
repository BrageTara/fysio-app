'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supabase = createClient()

  async function handleReset() {
    setLoading(true)
    setError(null)

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    setSent(true)
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold mb-2 text-center">Glemt passord</h1>
        <p className="text-sm text-gray-500 text-center mb-6">
          Skriv inn e-posten din, så sender vi en lenke for å tilbakestille passordet.
        </p>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded mb-4 text-sm">
            {error}
          </div>
        )}

        {sent ? (
          <div className="bg-green-50 text-green-700 p-4 rounded text-sm text-center">
            <p className="font-medium mb-1">E-post sendt!</p>
            <p>Sjekk innboksen din for en lenke til å tilbakestille passordet.</p>
          </div>
        ) : (
          <>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">E-post</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="din@epost.no"
              />
            </div>

            <button
              onClick={handleReset}
              disabled={loading || !email}
              className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Sender...' : 'Send tilbakestillingslenke'}
            </button>
          </>
        )}

        <p className="text-center text-sm mt-4 text-gray-600">
          <Link href="/auth/login" className="text-blue-600 hover:underline">
            Tilbake til innlogging
          </Link>
        </p>
      </div>
    </div>
  )
}
