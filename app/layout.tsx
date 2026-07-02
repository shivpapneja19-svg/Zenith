import type { Metadata } from 'next'
import { Fira_Code } from 'next/font/google'
import './globals.css'
import AppShell from '@/components/AppShell'
import { AuthProvider } from '@/app/lib/AuthContext'

const firaCode = Fira_Code({ subsets: ['latin'], variable: '--font-fira' })

export const metadata: Metadata = {
  title: 'Zenith — Portfolio Command Center',
  description: 'AI-powered trading dashboard',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={firaCode.variable}>
      <body className="bg-page text-bright font-mono min-h-screen flex flex-col antialiased">
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  )
}
