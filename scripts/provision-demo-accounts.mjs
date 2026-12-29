import { createClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const DEMO_USERS = [
  { email: 'admin@cleancity.com', full_name: 'CleanCity Super Admin', role: 'super_admin' },
  { email: 'rahul@gmail.com', full_name: 'Rahul Kumar', role: 'citizen', ward: 1, phone: '+1 202-555-0101' },
  { email: 'priya@gmail.com', full_name: 'Priya Shetty', role: 'citizen', ward: 2, phone: '+1 202-555-0102' },
  { email: 'arjun@gmail.com', full_name: 'Arjun Gowda', role: 'citizen', ward: 3, phone: '+1 202-555-0103' },
  { email: 'ramesh@cleancity.com', full_name: 'Ramesh Kumar', role: 'worker', ward: 1, employee: 'DEMO-WK-001' },
  { email: 'suresh@cleancity.com', full_name: 'Suresh Kumar', role: 'worker', ward: 2, employee: 'DEMO-WK-002' },
]

const DEMO_WARDS = [
  [1, 'MG Road'],
  [2, 'Gandhi Nagar'],
  [3, 'Railway Road'],
  [4, 'Market Area'],
  [5, 'Bus Stand'],
  [6, 'College Road'],
]

async function ask(question) {
  const terminal = createInterface({ input: stdin, output: stdout })
  try {
    const value = (await terminal.question(`${question} (or type !clipboard): `)).trim()
    return value === '!clipboard' ? readClipboard() : value
  } finally {
    terminal.close()
  }
}

function readClipboard() {
  if (process.platform !== 'win32') {
    throw new Error('Clipboard input is only available on Windows; paste or type the value instead.')
  }
  const value = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Raw'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  ).trim()
  if (!value) throw new Error('Clipboard is empty. Copy the value first, then type !clipboard.')
  return value
}

function askSecret(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this script in an interactive terminal to enter secrets safely.')
  }
  stdout.write(`${label} (hidden; type !clipboard to read copied value): `)
  stdin.setRawMode(true)
  stdin.resume()
  return new Promise((resolve, reject) => {
    let value = ''
    const cleanup = () => {
      stdin.removeListener('data', onData)
      stdin.setRawMode(false)
      stdout.write('\n')
    }
    const onData = (chunk) => {
      for (const character of chunk.toString()) {
        if (character === '\u0003') {
          cleanup()
          reject(new Error('Demo account provisioning cancelled.'))
          return
        }
        if (character === '\r' || character === '\n') {
          cleanup()
          try {
            resolve(value === '!clipboard' ? readClipboard() : value)
          } catch (error) {
            reject(error)
          }
          return
        }
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1)
        else if (character >= ' ') value += character
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const url = await ask('Supabase project URL')
  const publishableKey = await ask('Supabase publishable key')
  const serviceRoleKey = await askSecret('Supabase service-role key (hidden)')
  const password = await askSecret('Demo password (hidden)')
  if (!url || !publishableKey || !serviceRoleKey || !password) {
    throw new Error('All values are required.')
  }
  if (password.length < 8) throw new Error('The demo password must be at least 8 characters.')

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const publicClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Refuse the whole run before writing if any requested Auth identity already exists.
  const existing = []
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    existing.push(...data.users)
    if (data.users.length < 1000) break
  }
  const existingEmails = new Set(existing.map((user) => user.email?.toLowerCase()))
  const conflicts = DEMO_USERS.map((user) => user.email).filter((email) => existingEmails.has(email))
  if (conflicts.length) {
    throw new Error(`No changes made. These Auth accounts already exist: ${conflicts.join(', ')}. Inspect them before provisioning.`)
  }

  const wards = new Map()
  for (const [number, name] of DEMO_WARDS) {
    const { data, error } = await admin.from('wards').select('id, ward_number, ward_name').eq('ward_number', number).maybeSingle()
    if (error) throw error
    if (data && data.ward_name !== name) {
      throw new Error(`Ward ${number} already exists as “${data.ward_name}”. No demo accounts were created.`)
    }
    if (data) wards.set(number, data.id)
  }
  for (const [number, name] of DEMO_WARDS) {
    if (wards.has(number)) continue
    const { data, error } = await admin.from('wards').insert({ ward_number: number, ward_name: name }).select('id').single()
    if (error) throw error
    wards.set(number, data.id)
  }

  const created = []
  for (const user of DEMO_USERS) {
    const { data, error } = await admin.auth.admin.createUser({
      email: user.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: user.full_name },
    })
    if (error) throw error
    created.push({ ...user, id: data.user.id })
    const update = {
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      ...(user.phone ? { phone: user.phone } : {}),
      ...(user.ward ? { ward_id: wards.get(user.ward) } : {}),
    }
    const { error: profileError } = await admin.from('profiles').update(update).eq('id', data.user.id)
    if (profileError) throw profileError
    if (user.role === 'worker') {
      const { error: workerError } = await admin.from('workers').insert({
        profile_id: data.user.id,
        employee_number: user.employee,
        ward_id: wards.get(user.ward),
      })
      if (workerError) throw workerError
    }
  }

  // Verify each credential through the same public password flow the portals use.
  for (const user of created) {
    const { data, error } = await publicClient.auth.signInWithPassword({ email: user.email, password })
    if (error) throw new Error(`Login verification failed for ${user.email}: ${error.message}`)
    const { data: profile, error: profileError } = await publicClient
      .from('profiles').select('role, account_status').eq('id', data.user.id).single()
    if (profileError) throw profileError
    if (profile.role !== user.role || profile.account_status !== 'active') {
      throw new Error(`Role/status verification failed for ${user.email}.`)
    }
    await publicClient.auth.signOut({ scope: 'local' })
  }

  console.log('All six demo Auth accounts and role profiles were created and password-login verified.')
  console.log('This script does not seed complaints, photographs, feedback, or workflow history.')
}

main().catch((error) => {
  console.error('Demo account provisioning failed:', error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
