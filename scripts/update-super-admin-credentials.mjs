import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const CURRENT_SUPER_ADMIN_EMAIL = 'admin.demo@example.com'
const NEW_SUPER_ADMIN_EMAIL = 'admini123@gmail.com'

async function ask(question) {
  const terminal = createInterface({ input: stdin, output: stdout })
  try {
    return (await terminal.question(question)).trim()
  } finally {
    terminal.close()
  }
}

function askSecret(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this script in an interactive terminal to enter secrets safely.')
  }

  stdout.write(`${label}: `)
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
          reject(new Error('Credential update cancelled.'))
          return
        }
        if (character === '\r' || character === '\n') {
          cleanup()
          resolve(value)
          return
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1)
          continue
        }
        if (character >= ' ') {
          value += character
        }
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const supabaseUrl = await ask('Supabase project URL')
  const publishableKey = await ask('Supabase publishable key')
  const serviceRoleKey = await askSecret('Supabase service-role key (input hidden)')
  const newPassword = await askSecret('New Super Admin password (input hidden)')

  if (!supabaseUrl || !publishableKey || !serviceRoleKey || !newPassword) {
    throw new Error('Project URL, publishable key, service-role key, and password are required.')
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: currentProfile, error: profileError } = await adminClient
    .from('profiles')
    .select('id, email, role, account_status')
    .eq('email', CURRENT_SUPER_ADMIN_EMAIL)
    .maybeSingle()

  if (profileError) throw profileError
  if (!currentProfile) {
    throw new Error('The existing Super Admin profile was not found; no account was changed.')
  }
  if (!['super_admin', 'admin'].includes(currentProfile.role)) {
    throw new Error('The existing account does not have a Super Admin role; no account was changed.')
  }
  if (currentProfile.account_status !== 'active') {
    throw new Error('The existing Super Admin account is not active; no account was changed.')
  }

  const { data: duplicateProfile, error: duplicateError } = await adminClient
    .from('profiles')
    .select('id')
    .eq('email', NEW_SUPER_ADMIN_EMAIL)
    .maybeSingle()

  if (duplicateError) throw duplicateError
  if (duplicateProfile && duplicateProfile.id !== currentProfile.id) {
    throw new Error('The new email already belongs to another profile; no account was changed.')
  }

  const { data: authUser, error: authUserError } = await adminClient.auth.admin.getUserById(
    currentProfile.id,
  )
  if (authUserError) throw authUserError
  if (authUser.user.email?.toLowerCase() !== CURRENT_SUPER_ADMIN_EMAIL) {
    throw new Error('The Auth account does not match the existing Super Admin email; no account was changed.')
  }

  const { data: updatedUser, error: updateError } =
    await adminClient.auth.admin.updateUserById(currentProfile.id, {
      email: NEW_SUPER_ADMIN_EMAIL,
      password: newPassword,
    })
  if (updateError) throw updateError
  if (updatedUser.user.email?.toLowerCase() !== NEW_SUPER_ADMIN_EMAIL) {
    console.log('Supabase is waiting for confirmation of the new email.')
    await ask('Complete the confirmation from your inbox, then press Enter to verify login.')
    const { data: confirmedUser, error: confirmedUserError } =
      await adminClient.auth.admin.getUserById(currentProfile.id)
    if (confirmedUserError) throw confirmedUserError
    if (confirmedUser.user.email?.toLowerCase() !== NEW_SUPER_ADMIN_EMAIL) {
      throw new Error('Supabase has not activated the new email; credentials were not verified.')
    }
  }

  const { data: updatedProfile, error: updatedProfileError } = await adminClient
    .from('profiles')
    .select('id, email, role, account_status')
    .eq('id', currentProfile.id)
    .single()

  if (updatedProfileError) throw updatedProfileError
  if (
    updatedProfile.email !== NEW_SUPER_ADMIN_EMAIL ||
    updatedProfile.role !== currentProfile.role ||
    updatedProfile.account_status !== 'active'
  ) {
    throw new Error('The updated profile did not preserve the active Super Admin identity.')
  }

  const publicClient = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: signIn, error: signInError } = await publicClient.auth.signInWithPassword({
    email: NEW_SUPER_ADMIN_EMAIL,
    password: newPassword,
  })
  if (signInError) throw signInError
  if (signIn.user.email?.toLowerCase() !== NEW_SUPER_ADMIN_EMAIL) {
    throw new Error('Supabase sign-in returned an unexpected account.')
  }

  const { data: loginProfile, error: loginProfileError } = await publicClient
    .from('profiles')
    .select('role, account_status')
    .eq('id', signIn.user.id)
    .single()
  if (loginProfileError) throw loginProfileError
  if (
    loginProfile.role !== currentProfile.role ||
    loginProfile.account_status !== 'active'
  ) {
    throw new Error('Login succeeded, but the profile role or active status did not match.')
  }

  const { error: signOutError } = await publicClient.auth.signOut({ scope: 'local' })
  if (signOutError) throw signOutError

  console.log(
    `Credentials updated and Supabase sign-in verified for ${NEW_SUPER_ADMIN_EMAIL}. Role preserved: ${currentProfile.role}.`,
  )
}

main().catch((error) => {
  console.error(
    'Super Admin credential update failed:',
    error instanceof Error ? error.message : String(error),
  )
  process.exitCode = 1
})
