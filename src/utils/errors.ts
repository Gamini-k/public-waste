import { SupabaseConfigurationError } from '../lib/supabase.ts'

export interface AppErrorInfo {
  code: string
  message: string
  isConfigurationError: boolean
  isNetworkError: boolean
}

export function getFriendlyAuthError(error: unknown, action?: 'register'): string {
  if (error instanceof SupabaseConfigurationError) return error.message

  const authError =
    typeof error === 'object' && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : undefined
  const code = typeof authError?.code === 'string' ? authError.code.toLowerCase() : ''
  const message =
    typeof authError?.message === 'string' ? authError.message.toLowerCase() : ''

  // Data pages also use this helper while loading. Keep database failures
  // actionable instead of collapsing them into the generic auth message.
  if (code === 'pgrst202' || code === 'pgrst203') {
    return message.includes('pwm_admin_upsert_schedule')
      ? 'Supabase is missing the current schedule save function. Apply the latest collection-scheduling migration, then reload the dashboard.'
      : message.includes('pwm_get_ward_admin_dashboard')
        ? 'Supabase is missing required function pwm_get_ward_admin_dashboard. Apply migration 20261231120000_workflow_worker_assignment_hardening.sql, then reload the dashboard.'
        : message.includes('pwm_get_assignable_workers')
          ? 'Supabase is missing required function pwm_get_assignable_workers. Apply migration 20261231120000_workflow_worker_assignment_hardening.sql, then reload the page.'
      : 'Supabase is missing a required database function. Apply the latest project migrations, then reload the dashboard.'
  }
  if (code === 'pgrst204' || code === '42703' || code === '42p01') {
    return 'The Supabase database schema is missing a field or table required by this page. Apply the latest project migrations.'
  }
  if (code === '42501') return 'Your account is not authorized to access this data.'
  if (code === '22023' || code === '55000') {
    return typeof authError?.message === 'string'
      ? authError.message
      : 'The request contains invalid data.'
  }

  if (
    code === 'email_exists' ||
    code === 'user_already_exists' ||
    (action === 'register' && message.includes('already registered'))
  ) {
    return 'An account with this email already exists. Sign in or reset your password.'
  }
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'The email or password is incorrect. Check your details and try again.'
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'Verify your email using the link we sent before signing in.'
  }
  if (code === 'weak_password' || message.includes('password should be')) {
    return 'Choose a stronger password that meets the password requirements.'
  }
  if (code === 'otp_expired' || code === 'access_denied') {
    return 'This link has expired or was already used. Request a new password reset link.'
  }
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return 'Too many attempts. Wait a little while before trying again.'
  }
  if (message.includes('failed to fetch') || message.includes('network')) {
    return 'The account-creation function is unavailable. Deploy create-staff-account and try again.'
  }
  if (
    error instanceof Error &&
    (error.message.startsWith('Supabase is missing required function pwm_get_ward_admin_dashboard') ||
      error.message.startsWith('Your account profile') ||
      error.message.startsWith('Invalid input'))
  ) {
    return error.message
  }

  return 'We could not complete that request. Check your details and try again.'
}

export function getFriendlyWorkflowError(error: unknown): string {
  const workflowError =
    typeof error === 'object' && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : undefined
  const code = typeof workflowError?.code === 'string' ? workflowError.code : ''
  const message = typeof workflowError?.message === 'string' ? workflowError.message : ''
  const normalizedMessage = message.toLowerCase()

  if (
    normalizedMessage.includes('already registered') ||
    normalizedMessage.includes('user already exists')
  ) {
    return 'This email is already registered. Use a different email address.'
  }
  if (normalizedMessage.includes('duplicate employee number')) {
    return 'That employee number is already assigned. Choose a unique number.'
  }
  if (
    normalizedMessage.includes('only a super admin can create ward admin') ||
    normalizedMessage.includes('can only create worker credentials for their assigned wards')
  ) {
    return 'This ward is not permitted for your account. Choose one of your assigned wards.'
  }
  if (normalizedMessage.includes('function is unavailable')) return message

  if (code === '42501') return 'Your account is not authorized for this workflow action.'
  if (code === 'P0002')
    return 'The complaint or task no longer exists. Refresh and try again.'
  if (
    code === '23505' &&
    (message.toLowerCase().includes('employee_number') ||
      message.toLowerCase().includes('employee number') ||
      message.includes('workers_employee_number_lower_unique'))
  ) {
    return 'That employee number is already assigned. Choose a unique number.'
  }
  if (code === '23505' && message.includes('profile already has a worker record')) {
    return 'This account already has a worker record. Refresh the worker list.'
  }
  if (
    code === '23505' &&
    (message.includes('collection_schedules_slot_unique') ||
      message.includes(
        'collection_schedules_ward_id_category_id_scheduled_date_scheduled_time',
      ))
  ) {
    return 'A schedule already exists for this ward and category at that date and time. Choose another time or date.'
  }
  if (code === '23505') {
    return 'An active assignment or collection record already exists. Refresh before retrying.'
  }
  if (code === '23P01') {
    return 'This worker already has a collection scheduled at that date and time. Choose another time or worker.'
  }
  if (code === 'PGRST202' || code === 'PGRST203') {
    if (message.includes('pwm_admin_upsert_schedule')) {
      return 'Supabase is missing the current schedule save function. Apply the latest collection-scheduling migration, then reload the dashboard.'
    }
    if (
      message.includes('pwm_admin_assign_complaint') ||
      message.includes('pwm_admin_reassign_complaint')
    ) {
      return 'Supabase is missing a complaint assignment function. Apply migration 20261217120700_complaint_lifecycle_enhancements.sql, then retry the assignment.'
    }
    if (message.includes('pwm_get_ward_admin_dashboard')) {
      return 'Supabase is missing required function pwm_get_ward_admin_dashboard. Apply migration 20261231120000_workflow_worker_assignment_hardening.sql, then reload the dashboard.'
    }
    if (message.includes('pwm_get_assignable_workers')) {
      return 'Supabase is missing required function pwm_get_assignable_workers. Apply migration 20261231120000_workflow_worker_assignment_hardening.sql, then reload the page.'
    }
    return 'Supabase is missing a required database function. Apply the latest project migrations, then reload the dashboard.'
  }
  if (code === 'PGRST204' || code === '42703' || code === '42P01') {
    return 'The Supabase database schema is missing a field or table required by this page. Apply the latest project migrations.'
  }
  if (code === '23503') {
    return 'The required private evidence is missing. Upload the evidence and retry.'
  }
  if (['22023', '55000'].includes(code) && message) return message

  if (error instanceof Error && error.name === 'ZodError') {
    return 'Check the entered values and try again.'
  }
  if (
    error instanceof Error &&
    (error.message.startsWith('Your worker account') ||
      error.message.startsWith('Your complaint') ||
      error.message.startsWith('Enter a valid') ||
      error.message.startsWith('Evidence must') ||
      error.message.startsWith('Each evidence') ||
      error.message.startsWith('A rejection reason') ||
      error.message.startsWith('An after-collection') ||
      error.message.startsWith('The end date'))
  ) {
    return error.message
  }
  return getFriendlyAuthError(error)
}

export function normalizeAppError(error: unknown, fallback?: string): string {
  const friendly = getFriendlyWorkflowError(error)
  if (
    friendly ===
      'We could not complete that request. Check your details and try again.' &&
    error instanceof Error &&
    error.message.trim().length > 0 &&
    error.message.length < 220
  ) {
    return error.message
  }
  return friendly || fallback || 'An unexpected error occurred.'
}

export function describeAppError(error: unknown): AppErrorInfo {
  const raw =
    typeof error === 'object' && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : undefined
  const code = typeof raw?.code === 'string' ? raw.code : 'unknown'
  const rawMessage = typeof raw?.message === 'string' ? raw.message.toLowerCase() : ''

  return {
    code,
    message: normalizeAppError(error),
    isConfigurationError: error instanceof SupabaseConfigurationError,
    isNetworkError:
      rawMessage.includes('failed to fetch') || rawMessage.includes('network'),
  }
}
