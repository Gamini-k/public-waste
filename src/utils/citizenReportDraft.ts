export interface CitizenReportDraftFields {
  title: string
  categoryId: string
  wardId: string
  priority: 'low' | 'normal' | 'high' | 'urgent'
  incidentAt: string
  description: string
  address: string
  latitude: number | null
  longitude: number | null
}

export interface CitizenReportDraft {
  savedAt: number
  fields: CitizenReportDraftFields
  images: File[]
}

const databaseName = 'cleancity-citizen-report-drafts'
const storeName = 'drafts'
const maxDraftAgeMs = 7 * 24 * 60 * 60 * 1000

function openDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Draft storage is unavailable.'))
      return
    }

    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open draft storage.'))
  })
}

export async function loadCitizenReportDraft(userId: string): Promise<CitizenReportDraft | null> {
  const database = await openDraftDatabase()
  try {
    const draft = await new Promise<CitizenReportDraft | null>((resolve, reject) => {
      const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(userId)
      request.onsuccess = () => resolve((request.result as CitizenReportDraft | undefined) ?? null)
      request.onerror = () => reject(request.error ?? new Error('Could not read report draft.'))
    })
    if (!draft || Date.now() - draft.savedAt > maxDraftAgeMs) {
      if (draft) await clearCitizenReportDraft(userId)
      return null
    }
    return draft
  } finally {
    database.close()
  }
}

export async function saveCitizenReportDraft(
  userId: string,
  fields: CitizenReportDraftFields,
  images: File[],
): Promise<void> {
  const database = await openDraftDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).put({ savedAt: Date.now(), fields, images }, userId)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save report draft.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('Report draft save was interrupted.'))
    })
  } finally {
    database.close()
  }
}

export async function clearCitizenReportDraft(userId: string): Promise<void> {
  const database = await openDraftDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).delete(userId)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear report draft.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not clear report draft.'))
    })
  } finally {
    database.close()
  }
}
